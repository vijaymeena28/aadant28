// Gym — browser aur server dono ke kaam ka (koi server import nahi)

export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "-";
  const x = typeof d === "string" ? new Date(d.length === 10 ? `${d}T00:00:00Z` : d) : d;
  return x.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function fmtTime(d: Date | string | null | undefined) {
  if (!d) return "-";
  return new Date(d).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

export const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  ACTIVE: { label: "Active", tone: "bg-emerald-50 text-emerald-700" },
  EXPIRED: { label: "Expired", tone: "bg-red-50 text-red-700" },
  FROZEN: { label: "Frozen", tone: "bg-sky-50 text-sky-700" },
  LEFT: { label: "Left", tone: "bg-gray-100 text-gray-600" },
  NO_PLAN: { label: "No plan", tone: "bg-amber-50 text-amber-700" },
};

export const PAY_METHODS = ["CASH", "UPI", "CARD", "BANK"] as const;

// WhatsApp click-to-chat — staff ke phone se khulta hai, message pehle se bhara
export function waLink(phone: string, text: string) {
  const d = phone.replace(/\D/g, "");
  const to = d.length === 10 ? `91${d}` : d;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

// Renewal reminder ka message — owner ka apna text ({name} {gym} {when} {date} {plan} {link}) ya default.
// daysLeft: 7 / 3 / 0 = khatam hone mein; minus = khatam ho chuka
export const REMIND_DEFAULT_BEFORE = "Hi {name}, your membership at {gym} {when} ({date}). Please renew to keep training 💪\nRenew here: {link}";
export const REMIND_DEFAULT_AFTER = "Hi {name}, your membership at {gym} ended on {date}. We miss you at the gym! 💪\nRenew here: {link}";

export function remindWhen(daysLeft: number) {
  if (daysLeft > 1) return `ends in ${daysLeft} days`;
  if (daysLeft === 1) return "ends tomorrow";
  if (daysLeft === 0) return "ends today";
  return `ended ${-daysLeft} day${daysLeft === -1 ? "" : "s"} ago`;
}

export function reminderText(
  v: { name: string; gym: string; daysLeft: number; endDate: string | Date; plan?: string | null; link: string; offer?: string | null },
  custom?: { before?: string | null; after?: string | null }
) {
  const after = v.daysLeft < 0;
  const own = after ? custom?.after : custom?.before;
  const tpl = own?.trim() || (after ? REMIND_DEFAULT_AFTER : REMIND_DEFAULT_BEFORE);
  const text = tpl
    .replace(/\{name\}/g, v.name.split(" ")[0])
    .replace(/\{gym\}/g, v.gym)
    .replace(/\{when\}/g, remindWhen(v.daysLeft))
    .replace(/\{date\}/g, fmtDate(v.endDate))
    .replace(/\{plan\}/g, v.plan || "plan")
    .replace(/\{link\}/g, v.link);
  // Owner ne apna text nahi likha toh renewal offer bhi jodo
  return !own?.trim() && v.offer ? `${text}\n🎁 ${v.offer}` : text;
}

export const WA = {
  welcome: (name: string, gym: string, no: number, pin: string, link: string) =>
    `Hi ${name}, welcome to ${gym}! 💪\nMember no: ${no}\nYour PIN: ${pin}\nSee your plan, payments & workout here: ${link}`,
  renewal: (name: string, gym: string, days: number, link: string, offer?: string | null) =>
    `Hi ${name}, your ${gym} plan ${days > 0 ? `ends in ${days} day${days === 1 ? "" : "s"}` : days === 0 ? "ends today" : `ended ${-days} day${days === -1 ? "" : "s"} ago`}.${offer ? `\n🎁 ${offer}` : ""}\nRenew here: ${link}`,
  dues: (name: string, gym: string, amount: number, link: string) =>
    `Hi ${name}, ${inr(amount)} is pending at ${gym}. Pay by UPI here: ${link}`,
  birthday: (name: string, gym: string) => `Happy Birthday ${name}! 🎂 Wishing you a strong and healthy year — team ${gym}`,
  anniversary: (name: string, gym: string) => `Happy Anniversary ${name}! 💐 Best wishes from team ${gym}`,
  absent: (name: string) => `Hi ${name}, we missed you at the gym! Sab theek? Kal milte hain 💪`,
  receipt: (name: string, gym: string, amount: number, no: number | null, link: string) =>
    `Hi ${name}, payment of ${inr(amount)} received at ${gym}${no ? ` (Receipt #${no})` : ""}. Thank you! 🙏\nYour plan: ${link}`,
  // Trainer ne workout / diet diya — member page ka link (wahi QR se bhi khulta hai)
  plan: (name: string, gym: string, trainer: string | null, link: string) =>
    `Hi ${name.split(" ")[0]}, your workout & diet plan${trainer ? ` from ${trainer}` : ""} at ${gym} is ready 💪\nOpen it here (or scan the gym QR → your plan): ${link}`,
  followUp: (name: string, gym: string) => `Hi ${name}, this is ${gym}. Aap gym join karne ke baare mein pooch rahe the — kab aa rahe ho? Free trial bhi le sakte ho 💪`,
};
