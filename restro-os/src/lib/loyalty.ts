import { Prisma, StampSource } from "@prisma/client";
import { db } from "@/lib/db";
import { startOfToday } from "@/lib/time";

// Digital stamp card — har visit pe stamp, owner ke banaye rewards
// Rule: har reward ek card-cycle mein ek hi baar. Sabse bada reward lene pe card 0 se shuru.

type Tx = Prisma.TransactionClient;

export const DEFAULT_PROGRAM = {
  enabled: false,
  cardName: "Loyalty Card",
  stampIcon: "☕",
  minBillAmount: 0,
  maxStampsPerDay: 1,
  expiryDays: null as number | null,
};

export async function getProgram(restaurantId: string, tx: Tx | typeof db = db) {
  const p = await tx.loyaltyProgram.findUnique({ where: { restaurantId } });
  if (!p) return { restaurantId, ...DEFAULT_PROGRAM };
  return {
    restaurantId,
    enabled: p.enabled,
    cardName: p.cardName,
    stampIcon: p.stampIcon,
    minBillAmount: Number(p.minBillAmount),
    maxStampsPerDay: p.maxStampsPerDay,
    expiryDays: p.expiryDays,
  };
}

export async function getActiveRewards(restaurantId: string, tx: Tx | typeof db = db) {
  return tx.loyaltyReward.findMany({
    where: { restaurantId, isActive: true },
    orderBy: { stampsRequired: "asc" },
  });
}

type RewardRow = Awaited<ReturnType<typeof getActiveRewards>>[number];

// Card kitne stamps ka hai = sabse bade reward ke stamps
export function cardSize(rewards: RewardRow[]) {
  return rewards.reduce((max, r) => Math.max(max, r.stampsRequired), 0);
}

// Reward se kitni chhoot — FREE_ITEM mein menu item ki price
export async function rewardDiscount(reward: RewardRow, billSubtotal: number, tx: Tx | typeof db = db) {
  let amount = 0;
  if (reward.type === "FLAT") amount = Number(reward.value);
  if (reward.type === "PERCENT") {
    amount = (billSubtotal * Number(reward.value)) / 100;
    if (reward.maxDiscount != null) amount = Math.min(amount, Number(reward.maxDiscount));
  }
  if (reward.type === "FREE_ITEM" && reward.menuItemId) {
    const item = await tx.menuItem.findUnique({ where: { id: reward.menuItemId }, select: { basePrice: true } });
    amount = item ? Number(item.basePrice) : 0;
  }
  return Math.round(Math.min(Math.max(amount, 0), billSubtotal) * 100) / 100;
}

async function findOrCreateCard(tx: Tx, restaurantId: string, customerId: string) {
  return (
    (await tx.loyaltyCard.findUnique({ where: { customerId } })) ??
    tx.loyaltyCard.create({ data: { restaurantId, customerId } })
  );
}

// Bahut din se nahi aaya toh card reset (owner ne expiry set ki ho)
async function applyExpiry<T extends { id: string; stamps: number; cycle: number; lastStampAt: Date | null }>(
  tx: Tx,
  card: T,
  expiryDays: number | null
): Promise<T> {
  if (!expiryDays || !card.lastStampAt || card.stamps === 0) return card;
  const expiresAt = card.lastStampAt.getTime() + expiryDays * 86400000;
  if (Date.now() <= expiresAt) return card;
  await tx.loyaltyCard.update({ where: { id: card.id }, data: { stamps: 0, cycle: { increment: 1 } } });
  return { ...card, stamps: 0, cycle: card.cycle + 1 };
}

type Program = Awaited<ReturnType<typeof getProgram>>;

// Customer ka card — dashboard aur customer page dono ke liye
// preloaded: kai customers ek saath (billing) — program/rewards har baar DB se na aayein
export async function cardState(
  restaurantId: string,
  customerId: string,
  preloaded?: { program: Program; rewards: RewardRow[] }
) {
  const [program, rewards] = preloaded
    ? [preloaded.program, preloaded.rewards]
    : await Promise.all([getProgram(restaurantId), getActiveRewards(restaurantId)]);
  return db.$transaction(async (tx) => {
    let card = await tx.loyaltyCard.findUnique({ where: { customerId } });
    if (card) card = await applyExpiry(tx, card, program.expiryDays);
    const redeemed = card
      ? await tx.loyaltyRedemption.findMany({ where: { cardId: card.id, cycle: card.cycle }, select: { rewardId: true } })
      : [];
    const redeemedIds = new Set(redeemed.map((r) => r.rewardId));
    const stamps = card?.stamps ?? 0;
    return {
      enabled: program.enabled,
      cardName: program.cardName,
      stampIcon: program.stampIcon,
      minBillAmount: program.minBillAmount,
      stamps,
      totalStamps: card?.totalStamps ?? 0,
      size: cardSize(rewards),
      rewards: rewards.map((r) => ({
        id: r.id,
        title: r.title,
        type: r.type,
        stampsRequired: r.stampsRequired,
        unlocked: stamps >= r.stampsRequired && !redeemedIds.has(r.id),
        redeemed: redeemedIds.has(r.id),
      })),
    };
  });
}

export type StampResult = { added: boolean; reason?: string; stamps?: number };

// Stamp do — bill settle (AUTO) ya staff (MANUAL). Din ki limit aur card size ka dhyan
export async function addStamp(
  tx: Tx,
  params: { restaurantId: string; customerId: string; source: StampSource; invoiceId?: string; givenBy?: string }
): Promise<StampResult> {
  const program = await getProgram(params.restaurantId, tx);
  if (!program.enabled) return { added: false, reason: "The stamp card is turned off" };
  const rewards = await getActiveRewards(params.restaurantId, tx);
  const size = cardSize(rewards);
  if (size === 0) return { added: false, reason: "Add at least one reward first" };

  let card = await findOrCreateCard(tx, params.restaurantId, params.customerId);
  // Ek saath do settle (do counter) — card ki line pe taala, phir taaza card padho; warna "aaj ka stamp" do baar lag jaata
  card = await lockCard(tx, card.id);
  card = await applyExpiry(tx, card, program.expiryDays);

  const today = await tx.loyaltyStamp.count({
    where: { cardId: card.id, createdAt: { gte: startOfToday() } },
  });
  if (today >= program.maxStampsPerDay) {
    return { added: false, reason: "This customer already got today's stamp", stamps: card.stamps };
  }
  if (card.stamps >= size) {
    return { added: false, reason: "Card is full — redeem the reward first", stamps: card.stamps };
  }

  await tx.loyaltyStamp.create({
    data: { cardId: card.id, source: params.source, invoiceId: params.invoiceId, givenBy: params.givenBy },
  });
  const updated = await tx.loyaltyCard.update({
    where: { id: card.id },
    data: { stamps: { increment: 1 }, totalStamps: { increment: 1 }, lastStampAt: new Date() },
  });
  return { added: true, stamps: updated.stamps };
}

// Reward lo — unlocked hona chahiye aur is cycle mein pehle na liya ho
export async function redeemReward(
  tx: Tx,
  params: { restaurantId: string; customerId: string; rewardId: string; discount: number; invoiceId?: string; redeemedBy?: string }
) {
  const program = await getProgram(params.restaurantId, tx);
  const rewards = await getActiveRewards(params.restaurantId, tx);
  const reward = rewards.find((r) => r.id === params.rewardId);
  if (!program.enabled || !reward) throw new LoyaltyError("This reward is not available");

  let card = await tx.loyaltyCard.findUnique({ where: { customerId: params.customerId } });
  if (!card) throw new LoyaltyError("This customer has no stamps yet");
  // Ek saath do settle — card pe taala, taaki ek hi reward do baar na lage (check aur likhna beech mein koi aur na ghuse)
  card = await lockCard(tx, card.id);
  card = await applyExpiry(tx, card, program.expiryDays);

  if (card.stamps < reward.stampsRequired) throw new LoyaltyError("Not enough stamps for this reward");
  const already = await tx.loyaltyRedemption.count({
    where: { cardId: card.id, cycle: card.cycle, rewardId: reward.id },
  });
  if (already > 0) throw new LoyaltyError("This reward was already used on this card");

  await tx.loyaltyRedemption.create({
    data: {
      cardId: card.id,
      rewardId: reward.id,
      rewardTitle: reward.title,
      stampsRequired: reward.stampsRequired,
      cycle: card.cycle,
      discount: params.discount,
      invoiceId: params.invoiceId,
      redeemedBy: params.redeemedBy,
    },
  });

  // Sabse bada reward — naya card
  if (reward.stampsRequired >= cardSize(rewards)) {
    await tx.loyaltyCard.update({ where: { id: card.id }, data: { stamps: 0, cycle: { increment: 1 } } });
  }
  return reward;
}

export class LoyaltyError extends Error {}

// Transaction khatam hone tak is card ki line pe taala — doosra settle intezaar karega, phir taaza card dekhega
async function lockCard(tx: Tx, cardId: string) {
  await tx.$queryRaw`SELECT id FROM loyalty_cards WHERE id = ${cardId} FOR UPDATE`;
  return (await tx.loyaltyCard.findUnique({ where: { id: cardId } }))!;
}
