import { z } from "zod";
import { db } from "@/lib/db";
import { cityPartnerIn, inviteProblem, inviteTokenHash } from "@/lib/sales";
import { cleanCity } from "@/lib/sales-types";
import { cannotReceiveMail, emailProblem } from "@/lib/signup-checks";
import { agentDetailsSchema } from "@/app/api/admin/sales/schemas";

// Join link ka form — "code bhejo" aur "form bhejo" dono isi jaanch se guzarte hain.
// Naam, mobile aur type link mein tay hain (admin ne daale) — form unhe badal nahi sakta.

export const joinFormSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Please enter a valid email").max(200),
    password: z.string().min(8, "Password must be at least 8 characters").max(100),
    agree: z.literal(true, { message: "Please tick the box to agree to the terms" }),
    // Email pe aaya 6 ank ka code + "code bhejo" ka diya token (form bhejte waqt)
    code: z.string().trim().max(10).optional(),
    verifyToken: z.string().trim().max(200).optional(),
  })
  .merge(agentDetailsSchema.pick({ city: true, address: true, pan: true, bankName: true, bankAccount: true, bankIfsc: true, upiId: true }));

export type JoinForm = z.infer<typeof joinFormSchema>;

export async function findInvite(token: string) {
  if (!token || token.length > 100) return null;
  return db.salesInvite.findUnique({ where: { tokenHash: inviteTokenHash(token) } });
}

type Checked =
  | { ok: true; invite: NonNullable<Awaited<ReturnType<typeof findInvite>>>; data: JoinForm; city: string }
  | { ok: false; error: string; status: number };

export async function checkJoinForm(token: string, body: unknown): Promise<Checked> {
  const invite = await findInvite(token);
  const problem = inviteProblem(invite);
  if (!invite || problem) return { ok: false, error: problem || "This link is not valid.", status: 410 };

  const parsed = joinFormSchema.safeParse(body);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message || "Please check the details", status: 400 };
  const data = parsed.data;

  const city = cleanCity(data.city);
  if (invite.type === "CITY_PARTNER") {
    if (!city) return { ok: false, error: "Please enter your city", status: 400 };
    if (await cityPartnerIn(city)) {
      return { ok: false, error: `${city} already has an AADANT28 City Sales Partner. Please contact the AADANT28 team.`, status: 400 };
    }
  }

  const bad = emailProblem(data.email);
  if (bad) return { ok: false, error: bad, status: 400 };
  const [user, other] = await Promise.all([
    db.user.findUnique({ where: { email: data.email }, select: { id: true } }),
    db.salesInvite.findFirst({ where: { email: data.email, status: "SUBMITTED", id: { not: invite.id } }, select: { id: true } }),
  ]);
  if (user || other) return { ok: false, error: "This email is already used on AADANT28. Please use another email.", status: 409 };
  if (await cannotReceiveMail(data.email)) {
    return { ok: false, error: "This email address can't receive mail. Please check the spelling.", status: 400 };
  }

  return { ok: true, invite, data, city };
}
