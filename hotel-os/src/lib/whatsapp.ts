// WhatsApp bhejna — Meta WhatsApp Cloud API (graph.facebook.com), koi package nahi.
// .env: WHATSAPP_TOKEN (system user ka permanent token), WHATSAPP_PHONE_NUMBER_ID
// Optional: WHATSAPP_TEMPLATE_LANG (default "en"). Key set nahi hai toh message console mein print hota hai, bhejta nahi.
// Meta ke niyam: business pehle message sirf approved template se bhej sakta hai; template ke {{1}} {{2}} params mein newline nahi chalti.

const GRAPH = "https://graph.facebook.com/v21.0";

// Vercel mein galti se space ya "quotes" chale jaayein toh bhi chale
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
const token = () => clean(process.env.WHATSAPP_TOKEN);
const phoneId = () => clean(process.env.WHATSAPP_PHONE_NUMBER_ID);
const lang = () => clean(process.env.WHATSAPP_TEMPLATE_LANG) || "en";

export function whatsappConfigured() {
  return !!(token() && phoneId());
}

// "98765 43210" / "+91-9876543210" / "09876543210" → "919876543210"; galat number → null
export function waNumber(raw: string | null | undefined) {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return d.length >= 11 && d.length <= 15 ? d : null;
}

// Template param — newline / tab / lambi khaali jagah Meta reject karta hai; lambai bhi seemit
export const waParam = (v: string | number) =>
  String(v).replace(/[\r\n\t]+/g, " · ").replace(/ {4,}/g, " ").trim().slice(0, 900) || "-";

export async function sendTemplate(to: string, template: string, params: (string | number)[]): Promise<{ sent: boolean; id?: string; error?: string }> {
  const body = {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: template,
      language: { code: lang() },
      components: params.length ? [{ type: "body", parameters: params.map((p) => ({ type: "text", text: waParam(p) })) }] : [],
    },
  };
  if (!whatsappConfigured()) {
    console.log(`\n[WHATSAPP NOT CONFIGURED] To: ${to}\nTemplate: ${template}\n${params.map((p, i) => `{{${i + 1}}} ${waParam(p)}`).join("\n")}\n`);
    return { sent: false, error: "WhatsApp is not set up: WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID is missing on the server." };
  }
  try {
    const res = await fetch(`${GRAPH}/${phoneId()}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const j = (await res.json().catch(() => null)) as { messages?: { id: string }[]; error?: { message?: string } } | null;
    if (!res.ok) {
      console.error("WhatsApp send failed:", res.status, j?.error?.message);
      return { sent: false, error: (j?.error?.message || `WhatsApp answered ${res.status}`).slice(0, 300) };
    }
    return { sent: true, id: j?.messages?.[0]?.id };
  } catch (error) {
    console.error("WhatsApp send error:", error);
    return { sent: false, error: error instanceof Error ? error.message.slice(0, 300) : "Could not reach WhatsApp" };
  }
}
