import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { cleanPhone } from "@/lib/gym";
import { PHOTO_MAX_CHARS } from "@/lib/image-resize";

// Member / plan form ki jaanch — API routes saajha use karte hain

// Photo — browser 100 KB se kam karke data URL bhejta hai (server Blob pe daal ke link rakhta hai);
// edit pe purana Blob link wapas aata hai. Usse badi / bahar ka link nahi chalta (photo-store.ts)
export const photoField = z
  .string()
  .max(PHOTO_MAX_CHARS, "Photo is too big — please choose it again")
  .regex(/^(data:image\/(jpeg|png|webp);base64,|https:\/\/)/, "Please choose a photo")
  .nullable()
  .optional();

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional();

export const memberFields = z.object({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(10).max(15),
  email: z.string().trim().email().max(120).nullable().optional().or(z.literal("")),
  gender: z.string().max(10).nullable().optional(),
  dob: dateStr,
  anniversary: dateStr,
  address: z.string().max(300).nullable().optional(),
  emergencyName: z.string().max(100).nullable().optional(),
  emergencyPhone: z.string().max(15).nullable().optional(),
  bloodGroup: z.string().max(5).nullable().optional(),
  medicalNotes: z.string().max(500).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  photo: photoField,
  trainerId: z.string().nullable().optional(),
  referredById: z.string().nullable().optional(),
  source: z.string().max(20).optional(),
  joinedAt: dateStr,
});

export const membershipFields = z.object({
  planId: z.string().nullable().optional(),
  planName: z.string().max(80).optional(),
  category: z.string().max(40).optional(),
  durationDays: z.number().int().min(1).max(3660).optional(),
  price: z.number().min(0).max(10_000_000).optional(),
  admissionFee: z.number().min(0).max(1_000_000).optional(),
  ptSessions: z.number().int().min(0).max(1000).optional(),
  startDate: dateStr,
  discount: z.number().min(0).max(10_000_000).optional(),
  trainerId: z.string().nullable().optional(),
  note: z.string().max(300).nullable().optional(),
  payAmount: z.number().min(0).max(10_000_000).optional(),
  payMethod: z.enum(["CASH", "UPI", "CARD", "BANK"]).optional(),
  utr: z.string().trim().max(40).nullable().optional(),
});

// Form → DB fields. Sirf bheje gaye fields (PATCH mein baaki na badlein)
export function memberData(d: Partial<z.infer<typeof memberFields>>) {
  const { dob, anniversary, joinedAt, email, phone, ...rest } = d;
  const toDate = (v: string | null) => (v ? new Date(`${v}T00:00:00Z`) : null);
  const out: Partial<Prisma.GymMemberUncheckedCreateInput> = { ...rest };
  if (phone !== undefined) out.phone = cleanPhone(phone);
  if (email !== undefined) out.email = email || null;
  if (dob !== undefined) out.dob = toDate(dob);
  if (anniversary !== undefined) out.anniversary = toDate(anniversary);
  if (joinedAt) out.joinedAt = toDate(joinedAt)!;
  for (const k of Object.keys(out) as (keyof typeof out)[]) if (out[k] === undefined) delete out[k];
  return out;
}
