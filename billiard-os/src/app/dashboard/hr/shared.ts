import { toast } from "sonner";
// HR page ke common helpers

export const STATUS_INFO: Record<string, { short: string; label: string; color: string }> = {
  PRESENT: { short: "P", label: "Present", color: "bg-emerald-500 text-white" },
  HALF_DAY: { short: "½", label: "Half day", color: "bg-amber-400 text-white" },
  ABSENT: { short: "A", label: "Absent", color: "bg-red-500 text-white" },
  LEAVE: { short: "L", label: "Leave", color: "bg-indigo-400 text-white" },
  WEEK_OFF: { short: "Off", label: "Week off", color: "bg-gray-400 text-white" },
};

export const STATUS_ORDER = ["PRESENT", "HALF_DAY", "ABSENT", "LEAVE", "WEEK_OFF"];

export const input =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const timeText = (d: string | null) =>
  d ? new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "—";

export const monthLabel = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
};

export async function api(url: string, method = "GET", body?: object) {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!data.success && method !== "GET") toast.error(data.error);
    return data;
  } catch {
    if (method !== "GET") toast.error("Something went wrong");
    return { success: false };
  }
}

// Salary slip — naye window mein print
export async function printSalarySlip(paymentId: string) {
  const d = await api(`/billiard/api/hr/salary?paymentId=${paymentId}`);
  if (!d.success) return toast.error(d.error || "Could not load the salary slip");
  const s = d.data;
  const row = (l: string, v: string, bold = false) =>
    `<tr><td style="padding:6px 0;color:#5B6B82">${l}</td><td style="padding:6px 0;text-align:right;${bold ? "font-weight:700;font-size:18px" : ""}">${v}</td></tr>`;
  const esc = (t: string) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const w = window.open("", "_blank");
  if (!w) return;
  w.document.write(`<html><head><title>Salary slip ${esc(s.staff.name)} ${s.month}</title></head>
  <body style="font-family:Arial;max-width:560px;margin:24px auto;color:#0B2545">
    <h2 style="margin:0">${esc(s.restaurant?.name || "")}</h2>
    <p style="margin:2px 0 16px;color:#5B6B82">${esc([s.restaurant?.address, s.restaurant?.city].filter(Boolean).join(", "))}</p>
    <h3 style="border-top:2px solid #0F2E57;padding-top:12px">Salary slip — ${monthLabel(s.month)}</h3>
    <p><b>${esc(s.staff.name)}</b> · ${esc(s.staff.designation)}${s.staff.phone ? " · " + esc(s.staff.phone) : ""}<br>
    Salary: ${rupees(s.staff.salaryAmount)} ${s.staff.salaryType === "DAILY" ? "per day" : "per month"}</p>
    <table style="width:100%;border-collapse:collapse">
      ${row("Paid days", String(s.payableDays))}
      ${row("Earned", rupees(s.earned))}
      ${s.bonus ? row("Bonus", "+ " + rupees(s.bonus)) : ""}
      ${s.advance ? row("Advance", "− " + rupees(s.advance)) : ""}
      ${s.deduction ? row("Deduction", "− " + rupees(s.deduction)) : ""}
      <tr><td colspan="2" style="border-top:1px dashed #9FB3C8"></td></tr>
      ${row("Net paid", rupees(s.net), true)}
      ${row("Paid via", s.method)}
      ${row("Paid on", new Date(s.paidAt).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }))}
    </table>
    ${s.note ? `<p style="color:#5B6B82">Note: ${esc(s.note)}</p>` : ""}
    <p style="margin-top:48px;display:flex;justify-content:space-between;color:#5B6B82"><span>Employer signature</span><span>Staff signature</span></p>
    <script>setTimeout(()=>window.print(),300)<\/script>
  </body></html>`);
  w.document.close();
}
