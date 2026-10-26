import { z } from "zod";

// Saath aaye / ruke baaki guests — main guest ke alawa (booking request aur booking ke otherGuests Json mein)
// type (interface nahi) — taaki seedha Prisma Json mein save ho sake
export type OtherGuest = {
  name: string;
  // Bachha — ID zaroori nahi
  child: boolean;
  idType: string;
  idNumber: string;
};

const ID_VALUES = ["AADHAAR", "DL", "PASSPORT", "VOTER", "OTHER"] as const;

// Adult: naam + ID zaroori. Bachha: sirf naam (ID ho toh bhi theek)
export const otherGuestSchema = z
  .object({
    name: z.string().trim().min(2, "Please enter the name of every guest").max(80),
    child: z.boolean().default(false),
    idType: z.enum(ID_VALUES).or(z.literal("")).default(""),
    idNumber: z.string().trim().max(40).default(""),
  })
  .superRefine((g, ctx) => {
    if (g.child) return;
    if (!g.idType) ctx.addIssue({ code: "custom", message: "Please choose the ID type of every adult guest" });
    if (g.idNumber.length < 4) ctx.addIssue({ code: "custom", message: "Please enter the ID number of every adult guest" });
  });

// DB ka Json → saaf list (purani / galat entry chhod do)
export function readOtherGuests(value: unknown): OtherGuest[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((g) => {
    const p = otherGuestSchema.safeParse(g);
    return p.success ? [p.data] : [];
  });
}
