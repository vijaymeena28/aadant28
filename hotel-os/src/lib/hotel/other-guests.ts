import { z } from "zod";

// Saath aaye / ruke baaki guests — main guest ke alawa (booking request aur booking ke otherGuests Json mein)
// type (interface nahi) — taaki seedha Prisma Json mein save ho sake
export type OtherGuest = {
  name: string;
  idType: string;
  idNumber: string;
};

const ID_VALUES = ["AADHAAR", "DL", "PASSPORT", "VOTER", "OTHER"] as const;

export const otherGuestSchema = z.object({
  name: z.string().trim().min(2, "Please enter the name of every added guest").max(80),
  idType: z.enum(ID_VALUES, { errorMap: () => ({ message: "Please choose the ID type of every added guest" }) }),
  idNumber: z.string().trim().min(4, "Please enter the ID number of every added guest").max(40),
});

// DB ka Json → saaf list (purani / galat entry chhod do)
export function readOtherGuests(value: unknown): OtherGuest[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((g) => {
    const p = otherGuestSchema.safeParse(g);
    return p.success ? [p.data] : [];
  });
}
