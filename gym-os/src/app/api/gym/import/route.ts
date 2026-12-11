import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import ExcelJS from "exceljs";
import { checkXlsxZip } from "@/lib/zip-guard";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { addDays, cleanPhone, dateKey, newPin, newToken } from "@/lib/gym";

// Purane software se members laao.
// 1) multipart file (xlsx / csv) → { headers, rows } — browser column milaata hai
// 2) JSON { mapping, rows, commit:false } → jaanch (kitne aayenge, kaunsi row galat, kaun duplicate)
// 3) Same + commit:true → save. Purana jama paisa payment ban ke jaata hai — payment ki tareekh pe (na ho toh plan shuru ki),
//    isliye aaj ki collection nahi badhti aur member ki poori history dikhti hai.
// Ek member = ek se zyada row ho sakti hai: har plan (chhod ke wapas aaya) aur har kisht (same plan, alag payment date) alag row.

const MAX_ROWS = 5000;

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("text" in v && v.text) return String(v.text);
    if ("result" in v && v.result !== undefined) return cellText(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    return "";
  }
  return String(v).trim();
}

// CSV — quotes ke andar comma / newline sambhalo
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === "," || c === ";" || c === "\t") { row.push(cur.trim()); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur.trim()); cur = "";
      if (row.some((x) => x)) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur.trim());
  if (row.some((x) => x)) rows.push(row);
  return rows;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// Har software ki tareekh alag — 2026-01-31, 31-01-2026, 31/1/26, 31 Jan 2026, Excel ka number
function parseDate(s: string): string | null {
  const t = s.trim();
  if (!t) return null;
  let y: number, m: number, d: number;
  let r: RegExpMatchArray | null;
  if ((r = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) [d, m, y] = [+r[1], +r[2], +r[3]];
  else if ((r = t.match(/^(\d{1,2})[\s-]+([a-z]{3})[a-z]*[\s,-]+(\d{2,4})$/i))) [d, m, y] = [+r[1], MONTHS.indexOf(r[2].toLowerCase()) + 1, +r[3]];
  else if (/^\d{5}$/.test(t)) {
    // Excel serial number
    const dt = new Date(Date.UTC(1899, 11, 30) + Number(t) * 86400000);
    return dt.toISOString().slice(0, 10);
  } else return null;
  if (y < 100) y += 2000;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y > 1900 && y < 2200)) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const money = (s: string | undefined) => {
  const n = Number((s ?? "").replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const IMPORT_FIELDS = [
  "memberNo", "name", "phone", "gender", "dob", "email", "address", "emergencyPhone", "joinedAt",
  "planName", "planStart", "planEnd", "planAmount", "paid", "dues", "notes",
  "payDate", "payMode", "utr", "receiptNo",
] as const;

// Purane software ka mode → hamara
function payMethod(s: string) {
  const t = s.toLowerCase();
  if (/upi|gpay|google|phonepe|paytm|bhim|qr/.test(t)) return "UPI";
  if (/card|debit|credit|pos|swipe/.test(t)) return "CARD";
  if (/bank|neft|imps|rtgs|transfer|cheque|check|online/.test(t)) return "BANK";
  return "CASH";
}

const commitSchema = z.object({
  mapping: z.record(z.enum(IMPORT_FIELDS), z.number().int().min(0).max(200).nullable()),
  rows: z.array(z.array(z.string().max(500))).max(MAX_ROWS),
  // Plan ki shuru tareekh na ho toh khatam se itne din pehle maano
  defaultDays: z.number().int().min(1).max(3660).default(30),
  commit: z.boolean().default(false),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    // Step 1 — file padho
    if ((request.headers.get("content-type") || "").includes("multipart/form-data")) {
      // Poora form padhne se pehle hi size dekho (8 MB file + thoda form)
      if (Number(request.headers.get("content-length") || 0) > 9 * 1024 * 1024) return jsonError("File is too big (max 8 MB)", 413);
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return jsonError("Please choose a file", 400);
      if (file.size > 8 * 1024 * 1024) return jsonError("File is too big (max 8 MB)", 400);
      let table: string[][];
      if (/\.xlsx$/i.test(file.name)) {
        const buf = Buffer.from(await file.arrayBuffer());
        // Kholne se pehle — andar se bahut badi ("zip bomb") ya tooti file server ki memory na bhar de
        const zipError = checkXlsxZip(buf);
        if (zipError) return jsonError(zipError, 400);
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buf as unknown as ArrayBuffer);
        const ws = wb.worksheets.find((w) => w.rowCount > 0);
        if (!ws) return jsonError("The Excel file is empty", 400);
        table = [];
        // Hadd: pehli MAX_ROWS+1 line aur 60 column — bahut chaudi / lambi sheet se function atak na jaaye
        const cols = Math.min(ws.columnCount, 60);
        const lastRow = Math.min(ws.rowCount, MAX_ROWS + 1);
        for (let r = 1; r <= lastRow; r++) {
          const row = ws.getRow(r);
          const cells: string[] = [];
          for (let c = 1; c <= cols; c++) cells.push(cellText(row.getCell(c).value));
          if (cells.some((x) => x)) table.push(cells);
        }
      } else if (/\.(csv|txt)$/i.test(file.name)) {
        table = parseCsv((await file.text()).replace(/^﻿/, ""));
      } else {
        return jsonError("Please upload an .xlsx or .csv file (old .xls — open in Excel and 'Save As' .xlsx)", 400);
      }
      if (table.length < 2) return jsonError("No rows found in the file", 400);
      const [headers, ...rows] = table;
      return NextResponse.json({ success: true, data: { headers, rows: rows.slice(0, MAX_ROWS), total: rows.length } });
    }

    // Step 2/3 — jaanch / save
    const parsed = commitSchema.safeParse(await request.json());
    if (!parsed.success) return jsonError("Invalid import data", 400);
    const { mapping, rows, defaultDays, commit } = parsed.data;
    if (mapping.name == null || mapping.phone == null) return jsonError("Please match the Name and Phone columns", 400);
    const get = (r: string[], f: (typeof IMPORT_FIELDS)[number]) => (mapping[f] == null ? "" : (r[mapping[f]!] ?? "").trim());

    const existing = await db.gymMember.findMany({ where: { outletId: ctx.outletId }, select: { phone: true, memberNo: true } });
    const phones = new Set(existing.map((e) => e.phone));
    const usedNos = new Set(existing.map((e) => e.memberNo));
    let nextNo = Math.max(0, ...existing.map((e) => e.memberNo));

    const errors: { row: number; reason: string }[] = [];
    let duplicates = 0;
    // File mein same mobile dobara — usi member ka agla plan (chhod ke wapas aaya)
    const filePhones = new Map<string, string>();
    // Same plan ki agli row = usi plan ki agli kisht
    const filePlans = new Map<string, Prisma.GymMembershipCreateManyInput>();
    const filePays = new Set<string>();
    let morePlans = 0;
    let instalments = 0;
    const members: Prisma.GymMemberCreateManyInput[] = [];
    const memberships: Prisma.GymMembershipCreateManyInput[] = [];
    const payments: Prisma.GymPaymentCreateManyInput[] = [];
    const fileNos = new Set<number>();
    const today = new Date();

    rows.forEach((r, i) => {
      const line = i + 2; // Excel row number (heading = 1)
      const name = get(r, "name");
      const phone = cleanPhone(get(r, "phone"));
      if (!name) return void errors.push({ row: line, reason: "Name missing" });
      if (phone.length !== 10) return void errors.push({ row: line, reason: `Phone "${get(r, "phone")}" is not 10 digits` });
      const sameFileId = filePhones.get(phone);
      if (!sameFileId && phones.has(phone)) return void duplicates++;
      phones.add(phone);

      const id = sameFileId ?? randomUUID();
      if (!sameFileId) {
        filePhones.set(phone, id);
        let memberNo = Number(get(r, "memberNo").replace(/\D/g, "")) || 0;
        if (!memberNo || usedNos.has(memberNo) || fileNos.has(memberNo) || memberNo > 9_999_999) memberNo = 0;
        if (memberNo) fileNos.add(memberNo);
        const genderRaw = get(r, "gender").toLowerCase();
        const gender = genderRaw.startsWith("m") ? "Male" : genderRaw.startsWith("f") ? "Female" : genderRaw ? "Other" : null;
        const dob = parseDate(get(r, "dob"));
        const joined = parseDate(get(r, "joinedAt"));
        const email = get(r, "email");
        members.push({
          id,
          restaurantId: ctx.restaurantId,
          outletId: ctx.outletId,
          memberNo,
          name: name.slice(0, 100),
          phone,
          gender,
          dob: dob ? new Date(`${dob}T00:00:00Z`) : null,
          email: /\S+@\S+\.\S+/.test(email) ? email.slice(0, 120) : null,
          address: get(r, "address").slice(0, 300) || null,
          emergencyPhone: get(r, "emergencyPhone").slice(0, 15) || null,
          notes: get(r, "notes").slice(0, 1000) || null,
          joinedAt: joined ? new Date(`${joined}T00:00:00Z`) : today,
          pin: newPin(),
          portalToken: newToken(),
          source: "IMPORT",
        });
      }

      const endKey = parseDate(get(r, "planEnd"));
      if (endKey) {
        const end = new Date(`${endKey}T00:00:00Z`);
        const startKey = parseDate(get(r, "planStart"));
        const start = startKey ? new Date(`${startKey}T00:00:00Z`) : addDays(end, -(defaultDays - 1));
        const planKey = `${id}|${dateKey(start)}|${endKey}`;
        const paid = money(get(r, "paid"));
        const dues = money(get(r, "dues"));
        const payKey = parseDate(get(r, "payDate"));
        const utr = get(r, "utr").replace(/\s/g, "").slice(0, 40);
        const oldReceipt = get(r, "receiptNo").slice(0, 30);
        const addPayment = (ms: Prisma.GymMembershipCreateManyInput, amount: number) => {
          if (!(amount > 0)) return;
          // Payment ki tareekh na ho toh plan shuru ki — dopahar 12 baje IST (din sahi rahe)
          const at = new Date(`${payKey ?? dateKey(ms.startDate as Date)}T06:30:00Z`);
          payments.push({
            restaurantId: ctx.restaurantId,
            outletId: ctx.outletId,
            memberId: id,
            membershipId: ms.id,
            amount,
            method: payMethod(get(r, "payMode")),
            kind: "MEMBERSHIP",
            utr: utr || null,
            // Purani receipt number note mein — hamari receipt numbering na bigde
            note: oldReceipt ? `Imported · old receipt ${oldReceipt}` : "Imported from old software",
            createdById: ctx.userId,
            confirmedAt: at,
            createdAt: at,
          });
        };

        const samePlan = filePlans.get(planKey);
        if (samePlan) {
          // Same plan dobara — alag payment (kisht) ho toh jodo, warna bilkul wahi row hai
          const k = `${planKey}|${payKey ?? ""}|${utr}|${paid}`;
          if (!paid || !payKey || filePays.has(k)) return void duplicates++;
          filePays.add(k);
          const amount = Math.min(paid, Number(samePlan.total) - Number(samePlan.paid));
          if (!(amount > 0)) return void duplicates++;
          samePlan.paid = Number(samePlan.paid) + amount;
          addPayment(samePlan, amount);
          instalments++;
          return;
        }
        if (sameFileId) {
          morePlans++;
          // File mein naya plan pehle likha ho — joining sabse purane plan ki
          const m = members.find((x) => x.id === sameFileId);
          if (m && start < (m.joinedAt as Date)) m.joinedAt = start;
        }
        const total = money(get(r, "planAmount")) || paid + dues;
        // Dues column ho toh baaki = dues; nahi toh paid jitna diya (paid na likha ho toh poora)
        const paidNow = Math.min(total, dues ? Math.max(0, total - dues) : paid || total);
        const ms: Prisma.GymMembershipCreateManyInput = {
          id: randomUUID(),
          restaurantId: ctx.restaurantId,
          outletId: ctx.outletId,
          memberId: id,
          planName: get(r, "planName").slice(0, 80) || "Imported plan",
          startDate: start <= end ? start : end,
          endDate: end,
          price: total,
          total,
          paid: paidNow,
          note: "Imported from old software",
          createdById: ctx.userId,
        };
        memberships.push(ms);
        filePlans.set(planKey, ms);
        filePays.add(`${planKey}|${payKey ?? ""}|${utr}|${paid}`);
        addPayment(ms, paidNow);
      }
    });

    // File mein number nahi / takra raha — aage ke number do
    nextNo = Math.max(nextNo, ...fileNos, 0);
    for (const m of members) if (!m.memberNo) m.memberNo = ++nextNo;

    const summary = {
      ok: members.length,
      withPlan: memberships.length,
      morePlans,
      instalments,
      payments: payments.length,
      duplicates,
      errors: errors.slice(0, 200),
      errorCount: errors.length,
      sample: members.slice(0, 5).map((m) => ({ memberNo: m.memberNo, name: m.name, phone: m.phone, joinedAt: dateKey(m.joinedAt as Date) })),
    };
    if (!commit) return NextResponse.json({ success: true, data: summary });

    // 500-500 karke — bada file bhi ek baar mein
    for (let i = 0; i < members.length; i += 500) {
      await db.gymMember.createMany({ data: members.slice(i, i + 500) });
    }
    for (let i = 0; i < memberships.length; i += 500) {
      await db.gymMembership.createMany({ data: memberships.slice(i, i + 500) });
    }
    for (let i = 0; i < payments.length; i += 500) {
      await db.gymPayment.createMany({ data: payments.slice(i, i + 500) });
    }
    return NextResponse.json({ success: true, data: { ...summary, imported: members.length } });
  } catch (error) {
    console.error("Gym import error:", error);
    return jsonError("Something went wrong while importing", 500);
  }
}
