import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { emailLayout, sendEmail } from "@/lib/email";
import { BUSINESS } from "@/lib/business";
import { cleanLink } from "@/lib/careers";
import { DEFAULT_COUNTRY, cleanPhone, intlDigits } from "@/lib/phone-countries";

const schema = z.object({
  // Khaali = "General application" (koi vacancy nahi chuni)
  jobId: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(2, "Please enter your name").max(80),
  phone: z.string().trim().min(1, "Please enter your mobile number").max(30),
  country: z.string().trim().max(2).optional(),
  email: z.string().trim().toLowerCase().email("Please enter a valid email").max(200),
  city: z.string().trim().max(80).optional(),
  link: z.string().trim().max(500).optional(),
  message: z.string().trim().max(2000).optional(),
  website: z.string().optional(), // chhupa field — bot bhare toh chup-chaap ignore
});

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// POST — Careers page ka "Apply" form; DB mein save + admin ko email
export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`careers:${clientIp(request)}`, 5, 15 * 60_000))) {
      return jsonError("Too many requests. Please try again after some time.", 429);
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const d = parsed.data;
    if (d.website) return NextResponse.json({ success: true });
    const checked = cleanPhone(d.country || DEFAULT_COUNTRY, d.phone);
    if ("error" in checked) return jsonError(checked.error, 400);
    const link = cleanLink(d.link);
    if (link === null) return jsonError("Please paste a full link to your resume or work (for example a Google Drive link)", 400);

    const job = d.jobId ? await db.jobOpening.findFirst({ where: { id: d.jobId, isOpen: true }, select: { id: true, title: true } }) : null;
    if (d.jobId && !job) return jsonError("This vacancy is closed now. Please choose another one.", 400);
    const jobTitle = job?.title ?? "General application";

    // Ek hi vyakti ek vacancy pe baar-baar na bhare (30 din)
    const again = await db.jobApplication.findFirst({
      where: { jobId: job?.id ?? null, phone: checked.phone, createdAt: { gt: new Date(Date.now() - 30 * 86_400_000) } },
      select: { id: true },
    });
    if (again) return jsonError("You have already applied for this. We will contact you if your profile fits.", 400);

    const saved = await db.jobApplication.create({
      data: { jobId: job?.id ?? null, jobTitle, name: d.name, phone: checked.phone, email: d.email, city: d.city || null, link: link || null, message: d.message || null },
    });

    const rows: [string, string][] = [["Applied for", jobTitle], ["Name", d.name], ["Phone", checked.phone], ["Email", d.email], ["City", d.city || "—"], ["Resume / work link", link || "—"], ["Message", d.message || "—"]];
    await sendEmail(
      BUSINESS.email,
      `New job application: ${jobTitle} — ${d.name}`,
      emailLayout(
        "New job application",
        rows.map(([k, v]) => `<p style="margin:6px 0"><b>${k}:</b> ${esc(v).replace(/\n/g, "<br>")}</p>`).join("") +
          `<p style="margin-top:16px"><a href="https://wa.me/${intlDigits(checked.phone)}">WhatsApp ${esc(checked.phone)}</a></p>`
      ),
      rows.map(([k, v]) => `${k}: ${v}`).join("\n")
    ).catch(() => null);

    return NextResponse.json({ success: true, data: { id: saved.id } });
  } catch (error) {
    console.error("Job application failed:", error);
    return jsonError("Could not send. Please email us instead.", 500);
  }
}
