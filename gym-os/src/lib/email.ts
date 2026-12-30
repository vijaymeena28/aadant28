import { BUSINESS } from "@/lib/business";

// Email bhejna — Resend (resend.com) ka HTTP API, koi package nahi
// .env: RESEND_API_KEY, EMAIL_FROM (jaise "AADANT28 <no-reply@aapka-domain.com>")
// Key set nahi hai (local dev) toh email console mein print hota hai

// Vercel mein galti se space ya "quotes" chale jaayein toh bhi chale
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
const apiKey = () => clean(process.env.RESEND_API_KEY);
export const emailFrom = () => clean(process.env.EMAIL_FROM);

export function emailConfigured() {
  return !!(apiKey() && emailFrom());
}

// Jawab (Reply) seedha business email pe aaye — no-reply pe nahi
// status / code = Resend ka jawab (jaise 403 / "invalid_api_key") — setting ki galti aur thodi der ki dikkat alag pehchaanne ke liye
export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  text: string
): Promise<{ sent: boolean; error?: string; status?: number; code?: string }> {
  // Demo account / mitaya hua account (".invalid" pata) — asli inbox hai hi nahi, bhejne se sirf bounce hota
  if (/\.invalid$/i.test(to.trim())) return { sent: false, error: "This address cannot receive email." };
  if (!emailConfigured()) {
    console.log(`\n[EMAIL NOT CONFIGURED] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return { sent: false, error: "Email is not set up: RESEND_API_KEY or EMAIL_FROM is missing on the server." };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: emailFrom(), to: [to], reply_to: BUSINESS.email, subject, html, text }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("Email send failed:", res.status, body);
      let msg = body;
      let code: string | undefined;
      try {
        const j = JSON.parse(body);
        msg = j.message || body;
        code = typeof j.name === "string" ? j.name : undefined;
      } catch {}
      return { sent: false, error: `Resend error ${res.status}: ${msg || "unknown"}`, status: res.status, code };
    }
    // Din / mahine ki Resend limit ke paas aane pe admin ko chetavani (lib/alert.ts)
    try {
      const { noteEmailSent } = await import("@/lib/alert");
      await noteEmailSent();
    } catch {}
    return { sent: true };
  } catch (err) {
    console.error("Email send error:", err);
    return { sent: false, error: "Could not reach Resend (network error)." };
  }
}

// Saare emails ka ek jaisa saada layout
export function emailLayout(title: string, bodyHtml: string) {
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#0B2545">
  <div style="background:#0F2E57;color:#fff;padding:16px 20px;border-radius:12px 12px 0 0;font-weight:bold;font-size:20px">${BUSINESS.brand}</div>
  <div style="border:1px solid #D5E7FB;border-top:0;padding:20px;border-radius:0 0 12px 12px">
    <h2 style="margin-top:0">${title}</h2>
    ${bodyHtml}
    <p style="color:#5B6B82;font-size:12px;margin-top:24px">${BUSINESS.brand} · ${BUSINESS.addressLines.join(", ")}</p>
  </div>
</div>`;
}
