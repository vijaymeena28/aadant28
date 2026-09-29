import { BUSINESS } from "@/lib/business";

// Email bhejna — Resend (resend.com) ka HTTP API, koi package nahi
// .env: RESEND_API_KEY, EMAIL_FROM (jaise "AADANT28 <no-reply@aapka-domain.com>")
// Key set nahi hai (local dev) toh email console mein print hota hai

export function emailConfigured() {
  return !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail(to: string, subject: string, html: string, text: string) {
  if (!emailConfigured()) {
    console.log(`\n[EMAIL NOT CONFIGURED] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return { sent: false };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html, text }),
  });
  if (!res.ok) {
    console.error("Email send failed:", res.status, await res.text().catch(() => ""));
    return { sent: false };
  }
  return { sent: true };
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
