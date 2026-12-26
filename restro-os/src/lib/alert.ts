import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { after } from "next/server";
import { db } from "@/lib/db";
import { emailLayout, sendEmail } from "@/lib/email";
import { PRODUCT } from "@/lib/product";
import { todayKey } from "@/lib/time";

// Galti par AADANT28 admin ko email — payment, cron, server ki galti, email ki limit.
// Kis pate pe: ALERT_EMAIL (.env / Vercel; kai pate comma se). Khaali ho toh koi alert nahi jaata.
// Sirf live (Vercel production) pe; laptop / preview pe nahi.
// Inbox na bhare: ek hi galti ka ek ghante mein ek email aur din mein 3 se zyada nahi; saare apps milake din mein 10.
// Gintee counters table mein (chaaron apps ka ek DB) — DB hi na mile toh is server ki apni yaad se rokte hain.

const APPS: Record<string, { label: string; project: string }> = {
  RESTAURANT: { label: "Restaurant", project: "aadant28" },
  HOTEL: { label: "Hotel", project: "aadant28-hotel" },
  BILLIARD: { label: "Billiard", project: "aadant28-billiard" },
  GYM: { label: "Gym", project: "aadant28-gym" },
};
const GAP_SECONDS = 60 * 60; // ek hi galti — ghante mein ek email
const PER_KIND_A_DAY = 3; // ek hi galti — din mein itne se zyada nahi
const PER_DAY = 10; // saare alert, chaaron apps milake
const MAIL_DAY_WARN = 80; // Resend free: 100 email / din (chaaron apps ka ek account)
const MAIL_MONTH_WARN = 2700; // Resend free: 3,000 email / mahina

const inAlert = new AsyncLocalStorage<boolean>(); // alert bhejte waqt ki galti pe phir alert nahi (chakkar na bane)
const lastSent = new Map<string, number>();
let memDay = "";
let memCount = 0;

function recipients() {
  return (process.env.ALERT_EMAIL || "")
    .split(",")
    .map((s) => s.trim().replace(/^["']+|["']+$/g, "").trim())
    .filter((s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s));
}

export function alertsOn() {
  return recipients().length > 0 && (!process.env.VERCEL || process.env.VERCEL_ENV === "production");
}

// "Prep forecast failed for 3f2a…:" aur "…for 9b1c…:" ek hi galti gine jaayein
const normalize = (s: string) =>
  s
    .replace(/\s+/g, " ")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "#")
    .replace(/\d+/g, "#")
    .replace(/[\s:,.\-—]+$/, "")
    .trim()
    .slice(0, 140);

// Galti ka chhota sa hissa — pehli aur aakhri line (Prisma ki beech wali lines mein customer ka data ho sakta hai)
export function describeError(v: unknown): string {
  if (v instanceof Error || (v && typeof v === "object" && "message" in v)) {
    const e = v as { name?: unknown; message?: unknown; code?: unknown };
    const lines = String(e.message ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
    const msg = lines.length > 1 ? `${lines[0]} … ${lines[lines.length - 1]}` : lines[0] || "";
    const code = typeof e.code === "string" || typeof e.code === "number" ? ` (${e.code})` : "";
    return `${typeof e.name === "string" ? e.name : "Error"}${code}: ${msg}`.slice(0, 400);
  }
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v).slice(0, 400);
  // Razorpay ki galti mein "message" nahi hota: { statusCode, error: { code, description, field, reason } } —
  // pehle aisi galti ka email bina "Details" ke jaata tha (wajah sirf Vercel logs mein milti thi)
  if (v && typeof v === "object") {
    const o = v as { statusCode?: unknown; error?: unknown; description?: unknown };
    const inner = (o.error && typeof o.error === "object" ? o.error : o) as Record<string, unknown>;
    const text = (x: unknown) => (typeof x === "string" || typeof x === "number" ? String(x) : "");
    const desc = text(inner.description);
    if (desc) {
      const extra = [
        text(inner.code),
        text(o.statusCode) && `status ${text(o.statusCode)}`,
        text(inner.field) && `field ${text(inner.field)}`,
        text(inner.reason) && `reason ${text(inner.reason)}`,
      ].filter(Boolean);
      return `Razorpay: ${desc}${extra.length ? ` (${extra.join(", ")})` : ""}`.slice(0, 400);
    }
  }
  return "";
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const one = async (key: string) => {
  const rows = await db.$queryRaw<{ value: number }[]>`
    INSERT INTO counters (key, value) VALUES (${key}, 1)
    ON CONFLICT (key) DO UPDATE SET value = counters.value + 1
    RETURNING value`;
  return Number(rows[0]?.value ?? 0);
};

async function mayAlert(kind: string) {
  const now = Math.floor(Date.now() / 1000);
  const id = createHash("sha1").update(`${PRODUCT}|${kind}`).digest("hex").slice(0, 16);
  if ((lastSent.get(id) ?? 0) > now - GAP_SECONDS) return false;
  lastSent.set(id, now);
  const day = todayKey();
  if (memDay !== day) {
    memDay = day;
    memCount = 0;
  }
  if (memCount >= PER_DAY) return false;
  let ok: boolean;
  try {
    // Ghante ka gap — value = pichhla email kab gaya (epoch seconds)
    const gap = await db.$queryRaw<{ key: string }[]>`
      INSERT INTO counters (key, value) VALUES (${`alert:${id}`}, ${now})
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE counters.value <= ${now - GAP_SECONDS}
      RETURNING key`;
    ok =
      gap.length > 0 &&
      (await one(`alert-n:${id}:${day}`)) <= PER_KIND_A_DAY &&
      (await one(`alert-day:${day}`)) <= PER_DAY;
  } catch {
    ok = true; // DB hi nahi mil raha — yeh khud badi galti hai, batao (upar wali server ki yaad baar baar hone se rokti hai)
  }
  if (ok) memCount++;
  return ok;
}

export async function alertAdmin(kind: string, detail = "", where = "") {
  if (!alertsOn() || inAlert.getStore()) return;
  await inAlert.run(true, async () => {
    try {
      const problem = normalize(kind) || "Unknown error";
      if (!(await mayAlert(problem))) return;
      const app = APPS[PRODUCT] ?? { label: PRODUCT, project: "" };
      const when = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "medium" });
      const rows: [string, string][] = [
        ["Problem", problem],
        ["App", app.label],
        ["When (India time)", when],
      ];
      if (where) rows.push(["Where", where.slice(0, 200)]);
      if (detail) rows.push(["Details", detail.slice(0, 500)]);
      const note = `You get at most one email an hour for the same problem (and at most ${PER_KIND_A_DAY} a day), and at most ${PER_DAY} alert emails a day for all apps together. Full details: Vercel → project ${app.project} → Logs, around this time.`;
      const html = emailLayout(
        "Something needs a look",
        `<table style="border-collapse:collapse;font-size:14px">${rows
          .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#5B6B82;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0">${esc(v)}</td></tr>`)
          .join("")}</table><p style="color:#5B6B82;font-size:13px">${esc(note)}</p>`
      );
      const text = `${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\n${note}`;
      const subject = `AADANT28 alert (${app.label}): ${problem}`.slice(0, 150);
      for (const to of recipients()) await sendEmail(to, subject, html, text);
    } catch (err) {
      console.error("[alert] could not send the alert:", err);
    }
  });
}

// Kaam response ke baad bhi poora ho (Vercel function band na ho jaaye); request ke bahar ho toh seedha chalao
function runSoon(task: () => Promise<void>) {
  try {
    after(task);
  } catch {
    void task().catch(() => {});
  }
}

// Har route ki galti pe pehle se console.error("X error:", error) likha hai — wahi pakad ke alert.
// Bina label wali (Next.js ki apni, route ka crash) onRequestError (instrumentation.ts) dekhta hai.
// prisma:error — route ki apni console.error usi galti ko already batati hai. Email ki galti — email se batayi nahi ja sakti.
let watching = false;
export function watchServerErrors() {
  if (watching || !alertsOn() || process.env.NEXT_PHASE === "phase-production-build") return;
  watching = true;
  const original = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    original(...args);
    try {
      const first = args[0];
      if (typeof first !== "string" || inAlert.getStore()) return;
      if (/^(prisma:|Email send |\[alert\])/.test(first)) return;
      // Node ki apni chetavani (jaise DeprecationWarning) — kisi library ki purani cheez, galti nahi
      if (/^\(node:\d+\) (\[\w+\] )?\w*Warning:/.test(first)) return;
      const detail = args.slice(1).map(describeError).filter(Boolean).join(" · ");
      runSoon(() => alertAdmin(first, detail));
    } catch {}
  };
}

// Resend ki limit se pehle chetavani — limit poori hone ke baad email se batana mumkin nahi
export async function noteEmailSent() {
  if (!alertsOn() || inAlert.getStore()) return;
  try {
    const day = todayKey();
    const today = await one(`mail-day:${day}`);
    const month = await one(`mail-month:${day.slice(0, 7)}`);
    if (today === MAIL_DAY_WARN) {
      await alertAdmin(
        `Email limit: ${MAIL_DAY_WARN} of 100 emails used today`,
        "The Resend free plan sends 100 emails a day for all 4 apps together. After 100, emails stop until tomorrow; sign-up then carries on without the email code."
      );
    }
    if (month === MAIL_MONTH_WARN) {
      await alertAdmin(
        `Email limit: ${MAIL_MONTH_WARN} of 3,000 emails used this month`,
        "The Resend free plan sends 3,000 emails a month. After that, emails stop until next month; sign-up then carries on without the email code."
      );
    }
  } catch {}
}
