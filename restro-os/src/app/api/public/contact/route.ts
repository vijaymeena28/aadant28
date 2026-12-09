import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { emailLayout, sendEmail } from "@/lib/email";
import { BUSINESS } from "@/lib/business";
import { CONTACT_BUSINESSES, CONTACT_BUSINESS_LABEL, CONTACT_TOPICS } from "@/lib/contact";
import { DEFAULT_COUNTRY, cleanPhone } from "@/lib/phone-countries";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(80),
  // Desh ke hisaab se check neeche cleanPhone mein — India 10 ank, baaki "+977..." code ke saath save
  phone: z.string().trim().min(1, "Please enter your mobile number").max(30),
  country: z.string().trim().max(2).optional(),
  business: z.enum(CONTACT_BUSINESSES, { message: "Please choose your business" }),
  restaurant: z.string().trim().max(120).optional(),
  topic: z.enum(CONTACT_TOPICS),
  message: z.string().trim().min(5, "Please write a short message").max(1000),
  website: z.string().optional(), // chhupa field — bot bhare toh chup-chaap ignore
});

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// POST — website ke "Contact Us" se request; DB mein save + admin ko email
export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`contact:${clientIp(request)}`, 5, 15 * 60_000))) {
      return jsonError("Too many requests. Please try again after some time.", 429);
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;
    if (d.website) return NextResponse.json({ success: true });
    const checked = cleanPhone(d.country || DEFAULT_COUNTRY, d.phone);
    if ("error" in checked) return jsonError(checked.error, 400);
    d.phone = checked.phone;

    const req = await db.contactRequest.create({
      data: { name: d.name, phone: d.phone, business: d.business, restaurant: d.restaurant || null, topic: d.topic, message: d.message },
    });

    const rows: [string, string][] = [["Name", d.name], ["Phone", d.phone], ["Business", CONTACT_BUSINESS_LABEL[d.business]], ["Business name", d.restaurant || "—"], ["Topic", d.topic], ["Message", d.message]];
    await sendEmail(
      BUSINESS.email,
      `New enquiry (${CONTACT_BUSINESS_LABEL[d.business]}): ${d.topic} — ${d.name}`,
      emailLayout(
        "New Contact Us request",
        rows.map(([k, v]) => `<p style="margin:6px 0"><b>${k}:</b> ${esc(v).replace(/\n/g, "<br>")}</p>`).join("") +
          `<p style="margin-top:16px"><a href="https://wa.me/91${d.phone}">WhatsApp ${d.phone}</a></p>`
      ),
      rows.map(([k, v]) => `${k}: ${v}`).join("\n")
    ).catch(() => null);

    return NextResponse.json({ success: true, data: { id: req.id } });
  } catch (error) {
    console.error("Contact request failed:", error);
    return jsonError("Could not send. Please call or email us instead.", 500);
  }
}
