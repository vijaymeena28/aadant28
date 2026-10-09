import { Prisma } from "@prisma/client";
import { nextSeq } from "@/lib/counter";

// Maintenance ticket — room ko block karne wala ticket khula ho toh room "Ready" nahi hota.
type Tx = Prisma.TransactionClient;

export async function createTicket(
  tx: Tx,
  who: { restaurantId: string; outletId: string; userId: string },
  data: { roomId?: string | null; place?: string | null; title: string; details?: string | null; priority?: string; blocksRoom?: boolean; assignedToId?: string | null }
) {
  const seq = await nextSeq(tx, `ticket:${who.outletId}`);
  const t = await tx.maintenanceTicket.create({
    data: {
      restaurantId: who.restaurantId,
      outletId: who.outletId,
      ticketNumber: `TK-${String(seq).padStart(4, "0")}`,
      roomId: data.roomId || null,
      place: data.place || null,
      title: data.title,
      details: data.details || null,
      priority: data.priority || "NORMAL",
      blocksRoom: !!data.roomId && !!data.blocksRoom,
      assignedToId: data.assignedToId || null,
      createdById: who.userId,
    },
  });
  // Room khaali / safai mein ho toh Maintenance mein daalo (guest ruka ho toh jaisa hai — check-out ke baad bhi Ready nahi hoga)
  if (t.roomId && t.blocksRoom) {
    await tx.room.updateMany({
      where: { id: t.roomId, status: { in: ["AVAILABLE", "CLEANING"] } },
      data: { status: "MAINTENANCE", statusUpdatedAt: new Date(), note: t.title },
    });
  }
  return t;
}

// Is room ka koi block karne wala ticket abhi khula hai?
export function openBlockingTicket(tx: Tx, roomId: string, exceptId?: string) {
  return tx.maintenanceTicket.findFirst({
    where: { roomId, blocksRoom: true, status: { in: ["OPEN", "IN_PROGRESS"] }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { ticketNumber: true, title: true },
  });
}

// Ticket band — aur koi block karne wala na bacha ho toh room Ready
export async function releaseRoom(tx: Tx, roomId: string, exceptId?: string) {
  if (await openBlockingTicket(tx, roomId, exceptId)) return;
  await tx.room.updateMany({ where: { id: roomId, status: "MAINTENANCE" }, data: { status: "AVAILABLE", statusUpdatedAt: new Date(), note: null } });
}
