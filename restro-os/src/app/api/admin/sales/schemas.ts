import { z } from "zod";
import { PARTNER_TYPES } from "@/lib/sales-types";

// Sales person ke form — naya banate waqt aur badalte waqt ek jaisi jaanch

const opt = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));
const percent = z.coerce.number().min(0, "Commission % cannot be negative").max(100, "Commission % can be at most 100");

export const nameSchema = z.string().trim().min(2, "Please enter the name").max(80);

// +91, space, dash hata ke aakhri 10 ank
export const phoneSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""))
  .refine((v) => /^[6-9]\d{9}$/.test(v), "Please enter a valid 10-digit mobile number");

// Deal — pehli payment %, renewal % (khaali = aadha), monthly kitne mahine, yearly kitni payments
export const agentRulesSchema = z.object({
  firstPercent: percent,
  renewPercent: percent.optional(),
  monthlyMonths: z.coerce.number().int().min(1).max(120).default(12),
  yearlyPayments: z.coerce.number().int().min(1).max(20).default(2),
});

// City Sales Partner ya Sales Partner (purana form bina type ke = Sales Partner)
export const partnerTypeSchema = z.enum(PARTNER_TYPES, { message: "Please choose City Sales Partner or Sales Partner" });

export const agentDetailsSchema = z.object({
  type: partnerTypeSchema.default("SALES_PARTNER"),
  city: opt(80),
  address: opt(300),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v), "PAN should look like ABCDE1234F")
    .optional(),
  bankName: opt(100),
  bankAccount: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{6,20}$/.test(v), "Bank account number should be digits only")
    .optional(),
  bankIfsc: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), "IFSC should look like SBIN0001234")
    .optional(),
  upiId: z
    .string()
    .trim()
    .refine((v) => v === "" || /^[\w.-]{2,}@[A-Za-z]{2,}$/.test(v), "UPI ID should look like name@bank")
    .optional(),
  note: opt(500),
});
