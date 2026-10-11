import { db } from "@/lib/db";
import { counterParts } from "@/lib/invoice-payments";

// Tally ke liye XML — har settle hua bill ek "Sales" voucher. Accountant: Gateway of Tally → Import → Vouchers.
// Ledgers file ke andar hi ban jaate hain (pehle se hon toh Tally unhe chhod deta hai).
// Tally ka niyam: Debit = ISDEEMEDPOSITIVE Yes + minus amount; Credit = No + plus amount.

const IST_MS = 5.5 * 3600_000;
const DAY_MS = 86_400_000;
const r2 = (n: number) => Math.round(n * 100) / 100;
const istStart = (date: string) => new Date(Date.parse(date + "T00:00:00Z") - IST_MS);
const tallyDate = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10).replace(/-/g, "");

export const TALLY_LEDGERS = {
  sales: "Restaurant Sales",
  cgst: "Output CGST",
  sgst: "Output SGST",
  roundOff: "Round Off",
  CASH: "Cash",
  UPI: "UPI Collections",
  CARD: "Card Collections",
  ONLINE: "Online Payments",
  OTHER: "Other Collections",
} as const;

const PARENT: Record<string, string> = {
  [TALLY_LEDGERS.sales]: "Sales Accounts",
  [TALLY_LEDGERS.cgst]: "Duties & Taxes",
  [TALLY_LEDGERS.sgst]: "Duties & Taxes",
  [TALLY_LEDGERS.roundOff]: "Indirect Expenses",
  [TALLY_LEDGERS.CASH]: "Cash-in-Hand",
  [TALLY_LEDGERS.UPI]: "Bank Accounts",
  [TALLY_LEDGERS.CARD]: "Bank Accounts",
  [TALLY_LEDGERS.ONLINE]: "Bank Accounts",
  [TALLY_LEDGERS.OTHER]: "Current Assets",
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const amt = (n: number) => r2(n).toFixed(2);

function entry(ledger: string, amount: number) {
  // amount > 0 = credit, < 0 = debit
  const debit = amount < 0;
  return `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${esc(ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${debit ? "Yes" : "No"}</ISDEEMEDPOSITIVE><AMOUNT>${amt(amount)}</AMOUNT></ALLLEDGERENTRIES.LIST>`;
}

export async function buildTallyXml(restaurantId: string, from: string, to: string, outletId?: string) {
  const start = istStart(from);
  const end = new Date(istStart(to).getTime() + DAY_MS);
  const [restaurant, invoices] = await Promise.all([
    db.restaurant.findUnique({ where: { id: restaurantId }, select: { name: true } }),
    db.invoice.findMany({
      where: { restaurantId, ...(outletId ? { outletId } : {}), paymentStatus: "PAID", paidAt: { gte: start, lt: end } },
      orderBy: { paidAt: "asc" },
      select: {
        invoiceNumber: true, paidAt: true, createdAt: true, tableLabel: true, customerName: true,
        subtotal: true, discount: true, serviceCharge: true, deliveryCharge: true, taxAmount: true, total: true,
        paidOnline: true, paymentMethod: true, payments: true,
      },
    }),
  ]);

  const masters = Object.entries(PARENT)
    .map(([name, parent]) => `<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="${esc(name)}" ACTION="Create"><NAME.LIST><NAME>${esc(name)}</NAME></NAME.LIST><PARENT>${esc(parent)}</PARENT></LEDGER></TALLYMESSAGE>`)
    .join("\n");

  const vouchers = invoices.map((v) => {
    const total = Number(v.total);
    const tax = Number(v.taxAmount);
    const cgst = r2(tax / 2);
    const sgst = r2(tax - cgst);
    // Bikri (GST se pehle) = items − discount + service + delivery
    const taxable = r2(Number(v.subtotal) - Number(v.discount) + Number(v.serviceCharge) + Number(v.deliveryCharge ?? 0));
    // Paisa kahan aaya — counter (split bhi) + online
    const debits: { ledger: string; amount: number }[] = counterParts(v).map((p) => ({
      ledger: TALLY_LEDGERS[p.method as keyof typeof TALLY_LEDGERS] ?? TALLY_LEDGERS.OTHER,
      amount: p.amount,
    }));
    const online = Number(v.paidOnline);
    if (online > 0) debits.push({ ledger: TALLY_LEDGERS.ONLINE, amount: online });
    const debitTotal = r2(debits.reduce((a, d) => a + d.amount, 0) || total);
    if (!debits.length) debits.push({ ledger: TALLY_LEDGERS.CASH, amount: total });
    // Paise ka farak (rounding) — Round Off mein, taaki Dr = Cr
    const roundOff = r2(debitTotal - (taxable + cgst + sgst));
    const party = debits[0].ledger;
    const lines = [
      ...debits.map((d) => entry(d.ledger, -d.amount)),
      entry(TALLY_LEDGERS.sales, taxable),
      ...(cgst ? [entry(TALLY_LEDGERS.cgst, cgst)] : []),
      ...(sgst ? [entry(TALLY_LEDGERS.sgst, sgst)] : []),
      ...(Math.abs(roundOff) >= 0.01 ? [entry(TALLY_LEDGERS.roundOff, roundOff)] : []),
    ].join("");
    const narration = [v.tableLabel ? `Table/token ${v.tableLabel}` : null, v.customerName ? `Customer ${v.customerName}` : null].filter(Boolean).join(" · ");
    return `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="Sales" ACTION="Create" OBJVIEW="Accounting Voucher View"><DATE>${tallyDate(v.paidAt ?? v.createdAt)}</DATE><VOUCHERTYPENAME>Sales</VOUCHERTYPENAME><VOUCHERNUMBER>${esc(v.invoiceNumber)}</VOUCHERNUMBER><PARTYLEDGERNAME>${esc(party)}</PARTYLEDGERNAME><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW><NARRATION>${esc(narration)}</NARRATION>${lines}</VOUCHER></TALLYMESSAGE>`;
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
<HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
<BODY>
<IMPORTDATA>
<REQUESTDESC><REPORTNAME>All Masters</REPORTNAME></REQUESTDESC>
<REQUESTDATA>
${masters}
${vouchers.join("\n")}
</REQUESTDATA>
</IMPORTDATA>
</BODY>
</ENVELOPE>
`;
  return { xml, name: restaurant?.name ?? "restaurant", count: invoices.length };
}
