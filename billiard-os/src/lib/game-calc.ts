// Billiard game ka hisaab — server aur browser (live timer) dono yahi use karte hain.
// Is file mein server-only import mat daalna.

export const GAME_KINDS = ["SNOOKER", "POOL", "CAROM", "OTHER"] as const;
export type GameKind = (typeof GAME_KINDS)[number];
export const GAME_KIND_LABEL: Record<string, string> = {
  SNOOKER: "Snooker",
  POOL: "Pool",
  CAROM: "Carom",
  OTHER: "Game",
};

export const GAME_PAY_METHODS = ["CASH", "UPI", "CARD"] as const;
export type GamePayMethod = (typeof GAME_PAY_METHODS)[number] | "CREDIT";
// CREDIT = udhaar — paisa abhi nahi mila, kisi ke naam pe baaki (owner baad mein "Collected" kare)
export const GAME_PAY_LABEL: Record<string, string> = { CASH: "Cash", UPI: "UPI / Online", CARD: "Card", CREDIT: "Credit (udhaar)" };

// Table pe paisa kaise lagta hai:
// PLAYER = har player ka apna timer (beech mein aaye/jaaye) / TABLE = poori table ka ek timer, flat rate /
// FRAME = har frame ka fix rate (time se farak nahi). TABLE aur FRAME mein aam taur pe haarne wala pura paisa deta hai.
export const GAME_MODES = ["FRAME", "TABLE", "PLAYER"] as const;
export type GameMode = (typeof GAME_MODES)[number];
export const GAME_MODE_LABEL: Record<string, string> = { FRAME: "Per frame", TABLE: "Per minute (whole table)", PLAYER: "Per player timer" };
// Haarne wala dega — game khatam pe "Who lost?" puchte hain
export const loserPays = (mode: string | undefined) => mode === "FRAME" || mode === "TABLE";

// Currency — club ki setting (Restaurant.currency). Sirf browser mein setCurrency chalao (server pe ek hi module sab requests mein share hota hai).
export const CURRENCY_SYMBOL: Record<string, string> = { INR: "₹", PKR: "Rs " };
let symbol = "₹";
export function setCurrency(code: string | null | undefined) {
  symbol = CURRENCY_SYMBOL[code ?? ""] ?? "₹";
}
export const currencySymbol = () => symbol.trim();
export const money = (n: number, sym = symbol) => `${sym}${Number.isInteger(n) ? n : n.toFixed(2)}`;

// Ek game mein zyada se zyada players (ek saath khel rahe)
export const MAX_PLAYERS = 12;

// Table pe abhi game chal raha hai (naya shuru nahi ho sakta).
// BILLING (sab ne pay bol diya, owner ka OK baaki) table nahi rokta — agla group turant khel sake.
export const ACTIVE_GAME_STATUSES = ["PENDING", "RUNNING"];

// Itne minute tak khela player koi bhi staff hata sakta hai (galti se joda); usse zyada pe sirf owner
export const FREE_REMOVE_MINUTES = 5;

// Table ka rate — players ki ginti ke hisaab se (ghante ka):
// basePlayers tak = ratePerHour; har extra player pe + extraRate; capFrom ya zyada players pe capRate fix
export interface GamePricing {
  ratePerHour: number;
  basePlayers: number;
  extraRate: number;
  capFrom: number | null;
  capRate: number | null;
  // Purane data mein nahi hota = PLAYER
  mode?: string;
  frameRate?: number | null;
}

export function tableRate(players: number, p: GamePricing) {
  if (players <= 0) return 0;
  if (p.mode === "FRAME") return 0;
  if (p.mode === "TABLE") return p.ratePerHour;
  if (p.capFrom && p.capRate != null && players >= p.capFrom) return p.capRate;
  return p.ratePerHour + Math.max(0, players - p.basePlayers) * p.extraRate;
}

// "₹300/hr up to 2 players · +₹20/hr each extra · ₹450/hr for 8+"
export function pricingLabel(p: GamePricing) {
  const r = (n: number) => money(n);
  if (p.mode === "FRAME") return `${r(p.frameRate ?? 0)} per frame`;
  if (p.mode === "TABLE") return `${r(round2(p.ratePerHour / 60))}/min for the table`;
  const parts = [`${r(p.ratePerHour)}/hr${p.basePlayers > 1 ? ` up to ${p.basePlayers} players` : " for 1 player"}`];
  if (p.extraRate > 0) parts.push(`+${r(p.extraRate)}/hr each extra player`);
  if (p.capFrom && p.capRate != null) parts.push(`${r(p.capRate)}/hr for ${p.capFrom}+ players`);
  return parts.join(" · ");
}

// Har player ka hissa — har waqt ka table rate us waqt khel rahe players mein barabar baanta jaata hai.
// Player aaye/jaaye toh usi pal se rate badalta hai. Returns id → { ms khela, paisa (bina round) }
export function playerShares(
  players: { id: string; joinedAt: string | Date; leftAt: string | Date | null }[],
  pricing: GamePricing,
  nowMs: number
) {
  const spans = players.map((p) => {
    const start = new Date(p.joinedAt).getTime();
    const end = Math.max(start, p.leftAt ? new Date(p.leftAt).getTime() : nowMs);
    return { id: p.id, start, end };
  });
  const out = new Map(spans.map((s) => [s.id, { ms: s.end - s.start, amount: 0 }]));
  const cuts = [...new Set(spans.flatMap((s) => [s.start, s.end]))].sort((a, b) => a - b);
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i];
    const b = cuts[i + 1];
    const active = spans.filter((s) => s.start <= a && s.end >= b);
    if (active.length === 0) continue;
    const each = (tableRate(active.length, pricing) / active.length) * ((b - a) / 3_600_000);
    for (const s of active) out.get(s.id)!.amount += each;
  }
  return out;
}

// Khela hua time minute mein (dikhane / bill ke liye)
export const msToMinutes = (ms: number) => Math.round(ms / 60_000);

export const round2 = (n: number) => Math.round(n * 100) / 100;

// Poore rupaye n hisson mein barabar — bacha hua ₹1-₹1 pehle walon pe (200 / 3 = 67 + 67 + 66)
export function splitEven(total: number, n: number) {
  if (n <= 0) return [];
  const each = Math.floor(total / n);
  const parts = Array.from({ length: n }, () => each);
  let left = Math.round(total - each * n);
  for (let i = 0; left > 0 && i < n; i++, left--) parts[i] += 1;
  return parts;
}

// Poore game ka minimum — saare players ka jod minimum se kam ho toh baaki aakhri payment mein judta hai
export function minTopUp(totalPlay: number, minCharge: number) {
  return Math.max(0, round2(minCharge - totalPlay));
}

// Discount ke baad GST
export function withTax(base: number, taxPercent: number) {
  const tax = round2((base * taxPercent) / 100);
  return { tax, total: round2(base + tax) };
}

// "1h 05m" / "12m"
export function durationLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

// Live timer ke liye "01:05:09"
export function clockLabel(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export const playerLabel = (p: { name: string | null }, index: number) => p.name?.trim() || `Player ${index + 1}`;

// API se aane wala game (server sessionView ka JSON)
export interface GamePlayerView {
  id: string;
  name: string | null;
  label: string;
  joinedAt: string;
  leftAt: string | null;
  // Ruka hua ho toh jama hua; chal raha ho toh abhi tak ka
  minutes: number;
  amount: number;
  running: boolean;
  paymentId: string | null;
  paymentStatus: string | null;
}

export interface GamePaymentView {
  id: string;
  // Kisne diya / kiske naam udhaar (null = group)
  payerName: string | null;
  kind: string;
  playAmount: number;
  minTopUp: number;
  discount: number;
  tax: number;
  amount: number;
  method: string;
  status: string;
  requestedVia: string;
  paidAt: string | null;
  createdAt: string;
  playerIds: string[];
}

export interface GameView {
  id: string;
  number: number;
  status: string;
  startedVia: string;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  ratePerHour: number;
  basePlayers: number;
  extraRate: number;
  capFrom: number | null;
  capRate: number | null;
  mode: string;
  frameRate: number | null;
  minCharge: number;
  taxPercent: number;
  // Abhi jitne khel rahe hain unke hisaab se table ka ghante ka rate
  currentRate: number;
  players: GamePlayerView[];
  payments: GamePaymentView[];
  // Sab players ka abhi tak ka jod (jinka ho gaya unka bhi)
  playTotal: number;
  // Jinka hisaab abhi baaki hai unka abhi tak ka
  dueNow: number;
  // Abhi sab band karein toh minimum ka extra
  topUpNow: number;
  // Paisa mil chuka (PAID)
  paidTotal: number;
  serverTime: string;
}

// Chalte players ka minute/paisa abhi tak ka (server aur browser dono) — ruke players ka jama hua hi rehta hai
export function liveGame(game: GameView, nowMs: number): GameView {
  const running = game.status === "RUNNING";
  if (game.mode === "FRAME") return liveFrame(game, nowMs, running);
  const shares = running ? playerShares(game.players, game, nowMs) : null;
  const players = game.players.map((p) => {
    if (!p.running) return p;
    const sh = shares?.get(p.id);
    return { ...p, minutes: sh ? msToMinutes(sh.ms) : 0, amount: sh ? Math.round(sh.amount) : 0 };
  });
  const sumOf = (list: GamePlayerView[]) => list.reduce((a, p) => a + p.amount, 0);
  // Chalte game ka jod = table ke asli rate ka (har player ki rounding se ₹1-2 ka fark aakhri payment mein adjust hota hai)
  const playTotal = shares ? Math.round([...shares.values()].reduce((a, sh) => a + sh.amount, 0)) : sumOf(players);
  const dueNow = Math.max(0, playTotal - sumOf(players.filter((p) => p.paymentId)));
  const playing = running ? players.filter((p) => p.running).length : 0;
  return { ...game, players, playTotal, dueNow, topUpNow: minTopUp(playTotal, game.minCharge), currentRate: tableRate(playing, game) };
}

// FRAME — paisa time se nahi: frame ka fix rate, players mein barabar (haarne wala dega toh payment mein uske naam).
// Minute sirf dikhane / record ke liye.
function liveFrame(game: GameView, nowMs: number, running: boolean): GameView {
  const rate = game.frameRate ?? 0;
  const shares = splitEven(rate, game.players.length);
  const players = game.players.map((p, i) => {
    if (!p.running) return p;
    const ms = running ? Math.max(0, nowMs - new Date(p.joinedAt).getTime()) : 0;
    return { ...p, minutes: msToMinutes(ms), amount: shares[i] ?? 0 };
  });
  const settled = players.filter((p) => p.paymentId).reduce((a, p) => a + p.amount, 0);
  return { ...game, players, playTotal: rate, dueNow: Math.max(0, rate - settled), topUpNow: 0, currentRate: 0 };
}

// Staff ko sale nahi dikhana — game ki detail (kaun, kab, kitni der) rehti hai, paisa hata do
export function hideMoney<T extends GameView>(g: T): T {
  return {
    ...g,
    players: g.players.map((p) => ({ ...p, amount: 0 })),
    payments: g.payments.map((p) => ({ ...p, playAmount: 0, minTopUp: 0, discount: 0, tax: 0, amount: 0 })),
    playTotal: 0,
    dueNow: 0,
    topUpNow: 0,
    paidTotal: 0,
  };
}
