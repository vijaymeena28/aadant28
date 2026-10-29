import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { addDays, dateKey, dayDate, MEMBERSHIP_LITE, memberState, num, todayDate } from "@/lib/gym";
import { todayKey } from "@/lib/time";

// Report — tareekh ke beech: collection, plan-wise, kharcha, munafa, joining vs chhodna, inquiry conversion, trainer PT.
// ?export=xlsx → Excel (Summary, Payments, Expenses, Members)

const IST = 5.5 * 3600000;

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("reports");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    const from = url.searchParams.get("from") || `${todayKey().slice(0, 7)}-01`;
    const to = url.searchParams.get("to") || todayKey();
    const start = dayDate(from);
    const end = addDays(dayDate(to), 1);
    const tStart = new Date(start.getTime() - IST);
    const tEnd = new Date(end.getTime() - IST);

    const [payments, expenses, joined, left, newMemberships, inquiries, pt, staff] = await Promise.all([
      db.gymPayment.findMany({
        where: { outletId: ctx.outletId, status: "PAID", createdAt: { gte: tStart, lt: tEnd } },
        orderBy: { createdAt: "asc" },
        include: { member: { select: { name: true, memberNo: true, phone: true } } },
      }),
      db.gymExpense.findMany({ where: { outletId: ctx.outletId, date: { gte: start, lt: end } }, orderBy: { date: "asc" } }),
      db.gymMember.count({ where: { outletId: ctx.outletId, joinedAt: { gte: start, lt: end } } }),
      db.gymMember.count({ where: { outletId: ctx.outletId, leftAt: { gte: tStart, lt: tEnd } } }),
      db.gymMembership.findMany({
        where: { outletId: ctx.outletId, status: "ACTIVE", createdAt: { gte: tStart, lt: tEnd } },
        select: { id: true, planName: true, total: true, trainerId: true, ptSessions: true, memberId: true },
      }),
      db.gymInquiry.groupBy({ by: ["status"], where: { outletId: ctx.outletId, createdAt: { gte: tStart, lt: tEnd } }, _count: true }),
      db.gymPtSession.groupBy({ by: ["byName"], where: { outletId: ctx.outletId, createdAt: { gte: tStart, lt: tEnd } }, _count: true }),
      db.staffMember.findMany({ where: { restaurantId: ctx.restaurantId }, select: { id: true, name: true } }),
    ]);

    const collection = payments.reduce((s, p) => s + num(p.amount), 0);
    const expenseTotal = expenses.reduce((s, e) => s + num(e.amount), 0);
    const sumBy = <T,>(rows: T[], key: (r: T) => string, val: (r: T) => number) => {
      const m: Record<string, number> = {};
      for (const r of rows) m[key(r)] = (m[key(r)] ?? 0) + val(r);
      return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
    };
    // Plan-wise — membership payments ko plan ke naam se
    const msIds = [...new Set(payments.map((p) => p.membershipId).filter(Boolean))] as string[];
    const msRows = msIds.length ? await db.gymMembership.findMany({ where: { id: { in: msIds } }, select: { id: true, planName: true, trainerId: true, ptSessions: true } }) : [];
    const msById = new Map(msRows.map((m) => [m.id, m]));
    const staffName = new Map(staff.map((s) => [s.id, s.name]));
    const byPlan = sumBy(payments.filter((p) => p.kind === "MEMBERSHIP"), (p) => msById.get(p.membershipId ?? "")?.planName ?? "Other", (p) => num(p.amount));
    // Trainer PT ki kamaai — PT wale plan ke payments, trainer ke naam se
    const byTrainer = sumBy(
      payments.filter((p) => { const m = msById.get(p.membershipId ?? ""); return m && m.ptSessions > 0; }),
      (p) => staffName.get(msById.get(p.membershipId!)!.trainerId ?? "") ?? "No trainer",
      (p) => num(p.amount)
    );
    const daily = sumBy(payments, (p) => new Date(p.createdAt.getTime() + IST).toISOString().slice(0, 10), (p) => num(p.amount)).sort((a, b) => a.name.localeCompare(b.name));
    const inq = Object.fromEntries(inquiries.map((g) => [g.status, g._count]));
    const inqTotal = inquiries.reduce((s, g) => s + g._count, 0);

    const report = {
      from, to,
      collection,
      expenseTotal,
      profit: collection - expenseTotal,
      byMethod: sumBy(payments, (p) => p.method, (p) => num(p.amount)),
      byKind: sumBy(payments, (p) => p.kind, (p) => num(p.amount)),
      byPlan,
      byTrainer,
      expensesByCategory: sumBy(expenses, (e) => e.category, (e) => num(e.amount)),
      daily,
      joined,
      left,
      renewals: newMemberships.length,
      salesValue: newMemberships.reduce((s, m) => s + num(m.total), 0),
      inquiries: { total: inqTotal, joined: inq.JOINED ?? 0, lost: inq.LOST ?? 0, rate: inqTotal ? Math.round(((inq.JOINED ?? 0) / inqTotal) * 100) : 0 },
      ptSessions: pt.map((p) => ({ name: p.byName || "-", value: p._count })),
    };

    if (url.searchParams.get("export") !== "xlsx") return NextResponse.json({ success: true, data: report });

    // Excel
    const wb = new ExcelJS.Workbook();
    const sum = wb.addWorksheet("Summary");
    sum.addRows([
      ["Gym report", `${from} to ${to}`],
      [],
      ["Collection", collection],
      ["Expenses", expenseTotal],
      ["Profit", collection - expenseTotal],
      ["New members", joined],
      ["Members left", left],
      ["Plans sold (join + renew)", newMemberships.length],
      ["Inquiries", inqTotal],
      ["Inquiries joined", inq.JOINED ?? 0],
      [],
      ["Plan-wise collection"],
      ...byPlan.map((r) => [r.name, r.value]),
      [],
      ["Expenses by category"],
      ...report.expensesByCategory.map((r) => [r.name, r.value]),
    ]);
    sum.getColumn(1).width = 30;
    sum.getColumn(2).width = 16;
    const pay = wb.addWorksheet("Payments");
    pay.addRow(["Date", "Receipt", "Member no", "Member", "Phone", "Type", "Method", "Amount", "Note"]);
    for (const p of payments) {
      pay.addRow([
        new Date(p.createdAt.getTime() + IST).toISOString().slice(0, 16).replace("T", " "),
        p.receiptNo, p.member?.memberNo ?? "", p.member?.name ?? "", p.member?.phone ?? "", p.kind, p.method, num(p.amount), p.note ?? "",
      ]);
    }
    const exp = wb.addWorksheet("Expenses");
    exp.addRow(["Date", "Category", "Method", "Amount", "Note"]);
    for (const e of expenses) exp.addRow([dateKey(e.date), e.category, e.method, num(e.amount), e.note ?? ""]);
    // Saare members ka haal (aaj ke hisaab se)
    const members = await db.gymMember.findMany({
      where: { outletId: ctx.outletId },
      orderBy: { memberNo: "asc" },
      select: { memberNo: true, name: true, phone: true, gender: true, joinedAt: true, leftAt: true, memberships: { where: { status: "ACTIVE" }, select: MEMBERSHIP_LITE } },
    });
    const mem = wb.addWorksheet("Members");
    mem.addRow(["Member no", "Name", "Phone", "Gender", "Joined", "Status", "Plan", "Plan ends", "Days left", "Dues"]);
    const today = todayDate();
    for (const m of members) {
      const st = memberState(m, today);
      mem.addRow([m.memberNo, m.name, m.phone, m.gender ?? "", dateKey(m.joinedAt), st.status, st.current?.planName ?? "", dateKey(st.lastEnd) ?? "", st.daysLeft ?? "", st.dues]);
    }
    [pay, exp, mem].forEach((ws) => {
      ws.getRow(1).font = { bold: true };
      ws.columns.forEach((c) => (c.width = 16));
    });
    const buf = await wb.xlsx.writeBuffer();
    return new NextResponse(buf as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="gym-report-${from}-to-${to}.xlsx"`,
      },
    });
  } catch (error) {
    console.error("Gym reports GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}
