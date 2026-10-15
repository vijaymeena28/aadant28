import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { lockTable } from "@/lib/locks";
import { nextSeq } from "@/lib/counter";
import { todayKey } from "@/lib/time";
import {
  ACTIVE_GAME_STATUSES,
  FREE_REMOVE_MINUTES,
  MAX_PLAYERS,
  liveGame,
  minTopUp,
  msToMinutes,
  playerLabel,
  playerShares,
  round2,
  withTax,
  type GamePayMethod,
  type GamePricing,
  type GameView,
} from "@/lib/game-calc";

// Billiard — game shuru / player jodo / hisaab / payment.
// Har badlav table ke lock ke andar (lockTable) — do phone ek saath dabayein toh bhi hisaab do baar na bane.
// Payment status: PENDING (QR se aaya, owner ka OK baaki) / PAID / UNPAID (owner: paisa nahi mila — baad mein lena)
// / WRITTEN_OFF (owner ne chhod diya) / CANCELLED (galti se bana, players wapas baaki mein)

export class GameError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const num = (d: Prisma.Decimal | number | null | undefined) => Number(d ?? 0);

export const gameInclude = {
  // Ek saath jude players ka order har baar same rahe
  players: { orderBy: [{ joinedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }] },
  payments: { orderBy: { createdAt: "asc" }, include: { players: { select: { id: true } } } },
} satisfies Prisma.GameSessionInclude;

type GameRow = Prisma.GameSessionGetPayload<{ include: typeof gameInclude }>;

// Game ka rate (shuru hote waqt table se copy hua)
function pricingOf(s: { ratePerHour: Prisma.Decimal; basePlayers: number; extraRate: Prisma.Decimal; capFrom: number | null; capRate: Prisma.Decimal | null }): GamePricing {
  return {
    ratePerHour: num(s.ratePerHour),
    basePlayers: s.basePlayers,
    extraRate: num(s.extraRate),
    capFrom: s.capFrom,
    capRate: s.capRate == null ? null : num(s.capRate),
  };
}

// Browser ko bhejne layak — chalte players ka minute/paisa abhi tak ka (liveGame bharta hai)
export function sessionView(s: GameRow, now = new Date()): GameView {
  const payStatus = new Map(s.payments.map((p) => [p.id, p.status]));
  const players = s.players.map((p, i) => ({
    id: p.id,
    name: p.name,
    label: playerLabel(p, i),
    joinedAt: p.joinedAt.toISOString(),
    leftAt: p.leftAt?.toISOString() ?? null,
    minutes: p.minutes ?? 0,
    amount: num(p.amount),
    running: !p.leftAt,
    paymentId: p.paymentId,
    paymentStatus: p.paymentId ? payStatus.get(p.paymentId) ?? null : null,
  }));
  const payments = s.payments
    .filter((p) => p.status !== "CANCELLED")
    .map((p) => ({
      id: p.id,
      kind: p.kind,
      playAmount: num(p.playAmount),
      minTopUp: num(p.minTopUp),
      discount: num(p.discount),
      tax: num(p.tax),
      amount: num(p.amount),
      method: p.method,
      status: p.status,
      requestedVia: p.requestedVia,
      paidAt: p.paidAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
      playerIds: p.players.map((x) => x.id),
    }));
  return liveGame(
    {
      id: s.id,
      number: s.number,
      status: s.status,
      startedVia: s.startedVia,
      startedAt: s.startedAt?.toISOString() ?? null,
      endedAt: s.endedAt?.toISOString() ?? null,
      createdAt: s.createdAt.toISOString(),
      ...pricingOf(s),
      minCharge: num(s.minCharge),
      taxPercent: num(s.taxPercent),
      currentRate: 0,
      players,
      payments,
      playTotal: 0,
      dueNow: 0,
      topUpNow: 0,
      paidTotal: round2(payments.filter((p) => p.status === "PAID").reduce((a, p) => a + p.amount, 0)),
      serverTime: now.toISOString(),
    },
    now.getTime()
  );
}

// In players ka timer abhi rok do — har ek ka minute/paisa jama (baaki players ke saath baanta hua)
async function freezePlayers(tx: Prisma.TransactionClient, game: GameRow, ids: string[], now: Date) {
  const shares = playerShares(game.players, pricingOf(game), now.getTime());
  const amounts = new Map<string, number>();
  for (const p of game.players) {
    if (!ids.includes(p.id) || p.leftAt) continue;
    const sh = shares.get(p.id)!;
    const amount = Math.round(sh.amount);
    await tx.gamePlayer.update({ where: { id: p.id }, data: { leftAt: now, minutes: msToMinutes(sh.ms), amount } });
    amounts.set(p.id, amount);
  }
  return amounts;
}

// Table pe abhi chal raha game (ya null)
export async function activeGame(tableId: string, tx: Prisma.TransactionClient = db) {
  return tx.gameSession.findFirst({
    where: { tableId, status: { in: ACTIVE_GAME_STATUSES } },
    orderBy: { createdAt: "desc" },
    include: gameInclude,
  });
}

async function loadForUpdate(tx: Prisma.TransactionClient, sessionId: string, outletId: string) {
  const s = await tx.gameSession.findFirst({ where: { id: sessionId, outletId }, select: { tableId: true } });
  if (!s) throw new GameError("Game not found", 404);
  await lockTable(tx, s.tableId);
  const game = await tx.gameSession.findUnique({ where: { id: sessionId }, include: gameInclude });
  if (!game) throw new GameError("Game not found", 404);
  return game;
}

// Khaali naam → "Player 3" (DB mein hi) — refresh pe label na badle; naya player pichhle number ke aage
function cleanNames(names: (string | null | undefined)[], existing: { name: string | null }[] = []) {
  let next = existing.reduce((m, p) => Math.max(m, Number(/^Player (\d+)$/.exec(p.name ?? "")?.[1] ?? 0)), existing.length) + 1;
  return names.map((n) => (n ?? "").trim().slice(0, 40) || `Player ${next++}`);
}

// Sab players ka hisaab ho gaya (koi baaki nahi) toh game band — table free.
// Owner ka OK baaki ho toh BILLING (table phir bhi free), warna CLOSED.
async function closeIfSettled(tx: Prisma.TransactionClient, sessionId: string, now = new Date()) {
  const game = await tx.gameSession.findUniqueOrThrow({ where: { id: sessionId }, include: gameInclude });
  if (game.status !== "RUNNING" || game.players.length === 0 || game.players.some((p) => !p.paymentId)) return game;
  const pending = game.payments.some((p) => p.status === "PENDING");
  return tx.gameSession.update({ where: { id: sessionId }, data: { status: pending ? "BILLING" : "CLOSED", endedAt: now }, include: gameInclude });
}

// Naya game — players ki ginti = names.length (naam khaali ho sakte hain)
export async function startGame(params: {
  tableId: string;
  outletId: string;
  names: (string | null)[];
  via: "QR" | "STAFF";
  needsApproval: boolean;
}) {
  const { tableId, outletId, via } = params;
  const names = cleanNames(params.names);
  if (names.length < 1) throw new GameError("Add at least 1 player");
  if (names.length > MAX_PLAYERS) throw new GameError(`At most ${MAX_PLAYERS} players`);

  return db.$transaction(async (tx) => {
    await lockTable(tx, tableId);
    const table = await tx.table.findFirst({
      where: { id: tableId, outletId, isActive: true },
      select: {
        gameKind: true,
        gameRatePerHour: true,
        gameBasePlayers: true,
        gameExtraRate: true,
        gameCapFrom: true,
        gameCapRate: true,
        gameMinCharge: true,
        outlet: { select: { restaurant: { select: { gameTaxPercent: true } } } },
      },
    });
    if (!table?.gameKind || table.gameRatePerHour == null) throw new GameError("This is not a game table", 404);
    if (await activeGame(tableId, tx)) throw new GameError("A game is already running on this table", 409);

    const pending = via === "QR" && params.needsApproval;
    const now = new Date();
    const number = await nextSeq(tx, `game:${outletId}:${todayKey()}`);
    const game = await tx.gameSession.create({
      data: {
        outletId,
        tableId,
        number,
        status: pending ? "PENDING" : "RUNNING",
        ratePerHour: table.gameRatePerHour,
        basePlayers: table.gameBasePlayers,
        extraRate: table.gameExtraRate,
        capFrom: table.gameCapFrom,
        capRate: table.gameCapRate,
        minCharge: table.gameMinCharge,
        taxPercent: table.outlet.restaurant.gameTaxPercent,
        startedVia: via,
        startedAt: pending ? null : now,
        players: { create: names.map((name) => ({ name, joinedAt: now, addedVia: via })) },
      },
      include: gameInclude,
    });
    return game;
  });
}

// QR se aaya game — staff "Start" dabaye tab timer chale (sabka shuru abhi se)
export async function approveGame(sessionId: string, outletId: string) {
  return db.$transaction(async (tx) => {
    const game = await loadForUpdate(tx, sessionId, outletId);
    if (game.status !== "PENDING") throw new GameError("This game has already started");
    const now = new Date();
    await tx.gamePlayer.updateMany({ where: { sessionId }, data: { joinedAt: now } });
    await tx.gameSession.update({ where: { id: sessionId }, data: { status: "RUNNING", startedAt: now } });
    return tx.gameSession.findUniqueOrThrow({ where: { id: sessionId }, include: gameInclude });
  });
}

// Beech mein naya player — uska timer abhi se
export async function addPlayers(sessionId: string, outletId: string, rawNames: (string | null)[], via: "QR" | "STAFF") {
  if (rawNames.length < 1) throw new GameError("Add at least 1 player");
  return db.$transaction(async (tx) => {
    const game = await loadForUpdate(tx, sessionId, outletId);
    const names = cleanNames(rawNames, game.players);
    if (game.status !== "RUNNING" && game.status !== "PENDING") throw new GameError("This game has ended");
    const playing = game.players.filter((p) => !p.leftAt).length;
    if (playing + names.length > MAX_PLAYERS) throw new GameError(`At most ${MAX_PLAYERS} players at a time`);
    const now = new Date();
    await tx.gamePlayer.createMany({ data: names.map((name) => ({ sessionId, name, joinedAt: now, addedVia: via })) });
    return tx.gameSession.findUniqueOrThrow({ where: { id: sessionId }, include: gameInclude });
  });
}

// Player ka timer roko, paisa baad mein (group ke saath) — sirf staff
export async function stopPlayers(sessionId: string, outletId: string, playerIds: string[]) {
  return db.$transaction(async (tx) => {
    const game = await loadForUpdate(tx, sessionId, outletId);
    if (game.status !== "RUNNING") throw new GameError("This game is not running");
    await freezePlayers(tx, game, playerIds, new Date());
    return tx.gameSession.findUniqueOrThrow({ where: { id: sessionId }, include: gameInclude });
  });
}

// Galti se joda player hatao (jiska payment nahi hua) — sirf staff.
// FREE_REMOVE_MINUTES se zyada khela ho toh sirf owner (warna khela hua paisa chupchaap gayab ho sakta hai).
export async function removePlayer(sessionId: string, outletId: string, playerId: string, isOwner: boolean) {
  return db.$transaction(async (tx) => {
    const game = await loadForUpdate(tx, sessionId, outletId);
    if (!ACTIVE_GAME_STATUSES.includes(game.status)) throw new GameError("This game has ended");
    const p = game.players.find((x) => x.id === playerId);
    if (!p) throw new GameError("Player not found", 404);
    if (p.paymentId) throw new GameError("This player has already paid");
    if (game.players.length <= 1) throw new GameError("A game needs at least 1 player — cancel the game instead");
    const now = new Date();
    const minutes = game.status === "PENDING" ? 0 : msToMinutes((p.leftAt ?? now).getTime() - p.joinedAt.getTime());
    if (minutes > FREE_REMOVE_MINUTES && !isOwner) {
      throw new GameError(`${p.name ?? "This player"} has played ${minutes} min — only the owner can remove them`, 403);
    }
    await tx.gamePlayer.delete({ where: { id: playerId } });
    // Baaki sab ka hisaab ho chuka tha toh game band — table atki na rahe
    const updated = await closeIfSettled(tx, sessionId, now);
    return { game: updated, removed: { name: p.name, minutes } };
  });
}

// Galti se roka timer wapas chalu — beech ka time bhi lagta hai (jaise kabhi ruka hi nahi).
// QR se kisi ne galat naam chun ke "Pay" daba diya ho toh woh payment (owner ka OK baaki) hat jaata hai.
export async function resumePlayer(sessionId: string, outletId: string, playerId: string) {
  return db.$transaction(async (tx) => {
    const game = await loadForUpdate(tx, sessionId, outletId);
    const p = game.players.find((x) => x.id === playerId);
    if (!p) throw new GameError("Player not found", 404);
    if (!p.leftAt) throw new GameError("This player is already playing");
    const pay = p.paymentId ? game.payments.find((x) => x.id === p.paymentId) : null;
    if (pay && pay.status !== "PENDING") throw new GameError("This player has already paid");
    if (game.status === "BILLING") {
      // Sab ne pay bola tha — table free ho gayi; naya game chal raha ho toh purana wapas nahi khul sakta
      if (await activeGame(game.tableId, tx)) throw new GameError("A new game has started on this table — start a new game for this player", 409);
    } else if (game.status !== "RUNNING") {
      throw new GameError("This game has ended");
    }
    if (game.players.filter((x) => !x.leftAt).length >= MAX_PLAYERS) throw new GameError(`At most ${MAX_PLAYERS} players at a time`);

    if (pay) {
      await tx.gamePlayer.updateMany({ where: { paymentId: pay.id }, data: { paymentId: null } });
      await tx.gamePayment.update({ where: { id: pay.id }, data: { status: "CANCELLED" } });
    }
    await tx.gamePlayer.update({ where: { id: playerId }, data: { leftAt: null, minutes: null, amount: null } });
    if (game.status === "BILLING") {
      await tx.gameSession.update({ where: { id: sessionId }, data: { status: "RUNNING", endedAt: null } });
    }
    return tx.gameSession.findUniqueOrThrow({ where: { id: sessionId }, include: gameInclude });
  });
}

// Bina payment game band (galti se shuru hua) — koi payment hua ho toh nahi
export async function cancelGame(sessionId: string, outletId: string) {
  return db.$transaction(async (tx) => {
    const game = await loadForUpdate(tx, sessionId, outletId);
    if (!ACTIVE_GAME_STATUSES.includes(game.status)) throw new GameError("This game has already ended");
    if (game.payments.some((p) => p.status !== "CANCELLED")) throw new GameError("Some players have paid — settle the rest instead of cancelling");
    await tx.gameSession.update({ where: { id: sessionId }, data: { status: "CANCELLED", endedAt: new Date() } });
    return tx.gameSession.findUniqueOrThrow({ where: { id: sessionId }, include: gameInclude });
  });
}

// Hisaab — kuch players (playerIds) ya sab baaki (all). Unka timer abhi rukta hai.
// Aakhri payment (koi baaki nahi bacha) pe game ka minimum lagta hai aur game band.
// QR se: payment PENDING — staff paisa milne pe confirm kare. Staff se: seedha PAID.
export async function settleGame(params: {
  sessionId: string;
  outletId: string;
  playerIds: string[] | "ALL";
  method: GamePayMethod;
  via: "QR" | "STAFF";
  discount?: number;
  staffId?: string;
}) {
  const { sessionId, outletId, method, via } = params;
  return db.$transaction(async (tx) => {
    const game = await loadForUpdate(tx, sessionId, outletId);
    if (game.status !== "RUNNING") {
      throw new GameError(game.status === "PENDING" ? "This game has not started yet" : "Nothing left to pay on this game");
    }
    const now = new Date();
    const unpaid = game.players.filter((p) => !p.paymentId);
    const targets = params.playerIds === "ALL" ? unpaid : unpaid.filter((p) => (params.playerIds as string[]).includes(p.id));
    if (targets.length === 0) throw new GameError("Choose the players who are paying");

    // Timer roko, minute/paisa jamao
    const amounts = new Map(game.players.map((p) => [p.id, num(p.amount)]));
    const frozen = await freezePlayers(tx, game, targets.map((p) => p.id), now);
    frozen.forEach((v, k) => amounts.set(k, v));

    const isFinal = targets.length === unpaid.length;
    // Aakhri payment — har player ka hissa rupaye mein round hua tha; poore game ka jod table ke asli rate ke barabar karo
    // (jaise ₹380 ko 6 mein baanto toh 63×6 = 378 — baaki ₹2 aakhri player pe)
    if (isFinal) {
      const exact = [...playerShares(game.players, pricingOf(game), now.getTime()).values()].reduce((a, sh) => a + sh.amount, 0);
      const diff = Math.round(exact) - [...amounts.values()].reduce((a, n) => a + n, 0);
      const last = targets[targets.length - 1];
      if (diff !== 0 && amounts.get(last.id)! + diff >= 0) {
        amounts.set(last.id, amounts.get(last.id)! + diff);
        await tx.gamePlayer.update({ where: { id: last.id }, data: { amount: amounts.get(last.id)! } });
      }
    }
    const play = targets.reduce((a, p) => a + amounts.get(p.id)!, 0);
    // Aakhri payment — sab players ka jod minimum se kam ho toh baaki yahin
    const allPlay = [...amounts.values()].reduce((a, n) => a + n, 0);
    const topUp = isFinal ? minTopUp(allPlay, num(game.minCharge)) : 0;
    const gross = round2(play + topUp);
    const discount = Math.min(Math.max(0, round2(params.discount ?? 0)), gross);
    const { tax, total } = withTax(round2(gross - discount), num(game.taxPercent));
    const status = via === "QR" ? "PENDING" : "PAID";

    const payment = await tx.gamePayment.create({
      data: {
        sessionId,
        outletId,
        kind: isFinal && targets.length === game.players.length ? "FULL" : "PLAYERS",
        playAmount: play,
        minTopUp: topUp,
        discount,
        tax,
        amount: total,
        method,
        status,
        requestedVia: via,
        confirmedById: status === "PAID" ? params.staffId ?? null : null,
        paidAt: status === "PAID" ? now : null,
        players: { connect: targets.map((p) => ({ id: p.id })) },
      },
    });

    if (isFinal) {
      const pendingLeft = status === "PENDING" || game.payments.some((p) => p.status === "PENDING");
      await tx.gameSession.update({ where: { id: sessionId }, data: { status: pendingLeft ? "BILLING" : "CLOSED", endedAt: now } });
    }
    const updated = await tx.gameSession.findUniqueOrThrow({ where: { id: sessionId }, include: gameInclude });
    return { game: updated, paymentId: payment.id, amount: total };
  });
}

// Owner ka OK baaki wala aakhri payment nipat gaya toh BILLING → CLOSED
async function closeBilling(tx: Prisma.TransactionClient, game: GameRow, paymentId: string) {
  const stillPending = game.payments.some((p) => p.id !== paymentId && p.status === "PENDING");
  if (game.status === "BILLING" && !stillPending) {
    await tx.gameSession.update({ where: { id: game.id }, data: { status: "CLOSED" } });
  }
}

async function loadPayment(tx: Prisma.TransactionClient, paymentId: string, outletId: string) {
  const pay = await tx.gamePayment.findFirst({ where: { id: paymentId, outletId }, select: { sessionId: true } });
  if (!pay) throw new GameError("Payment not found", 404);
  const game = await loadForUpdate(tx, pay.sessionId, outletId);
  return { game, row: game.payments.find((p) => p.id === paymentId)! };
}

// Owner ne paisa le liya — QR wala (PENDING) ya baad mein mila (UNPAID). Method badal bhi sakta hai.
export async function confirmPayment(paymentId: string, outletId: string, staffId: string, method?: GamePayMethod) {
  return db.$transaction(async (tx) => {
    const { game, row } = await loadPayment(tx, paymentId, outletId);
    if (row.status !== "PENDING" && row.status !== "UNPAID") throw new GameError("This payment is already done");
    await tx.gamePayment.update({
      where: { id: paymentId },
      data: { status: "PAID", paidAt: new Date(), confirmedById: staffId, ...(method ? { method } : {}) },
    });
    await closeBilling(tx, game, paymentId);
    return tx.gameSession.findUniqueOrThrow({ where: { id: game.id }, include: gameInclude });
  });
}

// Paisa nahi mila — players ja chuke, timer wapas nahi chalta; payment UNPAID (owner baad mein le ya chhod de)
export async function rejectPayment(paymentId: string, outletId: string) {
  return db.$transaction(async (tx) => {
    const { game, row } = await loadPayment(tx, paymentId, outletId);
    if (row.status !== "PENDING") throw new GameError("Only a waiting payment can be marked not received");
    await tx.gamePayment.update({ where: { id: paymentId }, data: { status: "UNPAID" } });
    await closeBilling(tx, game, paymentId);
    return tx.gameSession.findUniqueOrThrow({ where: { id: game.id }, include: gameInclude });
  });
}

// Unpaid paisa chhod do (nahi milega) — record rehta hai
export async function writeOffPayment(paymentId: string, outletId: string) {
  return db.$transaction(async (tx) => {
    const { game, row } = await loadPayment(tx, paymentId, outletId);
    if (row.status !== "UNPAID") throw new GameError("Only an unpaid amount can be written off");
    await tx.gamePayment.update({ where: { id: paymentId }, data: { status: "WRITTEN_OFF" } });
    return { game: await tx.gameSession.findUniqueOrThrow({ where: { id: game.id }, include: gameInclude }), amount: num(row.amount) };
  });
}
