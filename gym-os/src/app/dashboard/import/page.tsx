"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CheckCircle2, Download, FileUp } from "lucide-react";
import { api, btnPrimary, btnSoft, Card, Field, inputCls } from "../gym-ui";

// Purane software se members — Excel / CSV upload → column milao → jaanch → import

const FIELDS: { key: string; label: string; guess: RegExp; required?: boolean }[] = [
  { key: "name", label: "Name", guess: /^(member\s*)?(full\s*)?name|client|customer/i, required: true },
  { key: "phone", label: "Mobile / Phone", guess: /mobile|phone|contact|whatsapp|cell/i, required: true },
  { key: "memberNo", label: "Member no / ID", guess: /(member|client|reg).*(no|id|code)|^id$|^sr/i },
  { key: "gender", label: "Gender", guess: /gender|sex/i },
  { key: "dob", label: "Date of birth", guess: /dob|birth/i },
  { key: "email", label: "Email", guess: /mail/i },
  { key: "address", label: "Address", guess: /address|area|city/i },
  { key: "emergencyPhone", label: "Emergency phone", guess: /emergency|guardian|alternate/i },
  { key: "joinedAt", label: "Joining date", guess: /join|admission|registration|reg.*date/i },
  { key: "planName", label: "Plan / package", guess: /plan|package|membership|scheme/i },
  { key: "planStart", label: "Plan start date", guess: /start|from|renew(al)?\s*date/i },
  { key: "planEnd", label: "Plan end / expiry date", guess: /end|expir|valid|due\s*date|till|to\s*date/i },
  { key: "planAmount", label: "Plan amount ₹", guess: /amount|fee|price|total/i },
  { key: "paid", label: "Paid ₹", guess: /paid|received/i },
  { key: "dues", label: "Balance / dues ₹", guess: /balance|due(s)?$|pending|outstanding/i },
  { key: "payDate", label: "Payment date", guess: /pay(ment)?\s*date|paid\s*on|receipt\s*date|txn\s*date|collection\s*date/i },
  { key: "payMode", label: "Payment mode (Cash / UPI / Card)", guess: /mode|method|pay(ment)?\s*type|paid\s*by/i },
  { key: "utr", label: "UTR / Txn ID", guess: /utr|txn|transaction|ref(erence)?/i },
  { key: "receiptNo", label: "Old receipt no", guess: /receipt|invoice|bill\s*no/i },
  { key: "notes", label: "Notes", guess: /note|remark|comment/i },
];

interface Parsed {
  headers: string[];
  rows: string[][];
  total: number;
}

interface Check {
  ok: number;
  withPlan: number;
  morePlans: number;
  instalments: number;
  payments: number;
  duplicates: number;
  errorCount: number;
  errors: { row: number; reason: string }[];
  sample: { memberNo: number; name: string; phone: string; joinedAt: string | null }[];
  imported?: number;
}

function guessMapping(headers: string[]) {
  const used = new Set<number>();
  const m: Record<string, number | null> = {};
  for (const f of FIELDS) {
    const i = headers.findIndex((h, idx) => !used.has(idx) && f.guess.test(h.trim()));
    m[f.key] = i >= 0 ? i : null;
    if (i >= 0) used.add(i);
  }
  return m;
}

// Ek member ki har plan / har kisht alag row — same mobile se poori history banti hai
const TEMPLATE =
  "Member No,Name,Mobile,Gender,DOB,Joining Date,Plan,Plan Start,Plan End,Amount,Paid,Balance,Payment Date,Payment Mode,UTR,Receipt No\n" +
  "1,Rahul Sharma,9876543210,Male,15-08-1995,01-12-2024,Quarterly,01-12-2024,28-02-2025,2500,2500,0,01-12-2024,Cash,,88\n" +
  "1,Rahul Sharma,9876543210,Male,15-08-1995,01-12-2024,Half Yearly,10-05-2026,09-11-2026,5000,3000,2000,10-05-2026,UPI,412345678901,245\n" +
  "1,Rahul Sharma,9876543210,Male,15-08-1995,01-12-2024,Half Yearly,10-05-2026,09-11-2026,5000,2000,0,25-05-2026,Cash,,251\n";

export default function ImportPage() {
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [mapping, setMapping] = useState<Record<string, number | null>>({});
  const [defaultDays, setDefaultDays] = useState(30);
  const [check, setCheck] = useState<Check | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Check | null>(null);

  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setCheck(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const p = await api<Parsed>("import", { method: "POST", body: fd });
      setParsed(p);
      setMapping(guessMapping(p.headers));
      toast.success(`${p.total} rows found`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const run = async (commit: boolean) => {
    if (!parsed) return;
    setBusy(true);
    try {
      const r = await api<Check>("import", { method: "POST", json: { mapping, rows: parsed.rows, defaultDays, commit } });
      if (commit) {
        setDone(r);
        toast.success(`${r.imported} members imported`);
      } else setCheck(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="max-w-lg">
        <Card>
          <div className="text-center py-6">
            <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto" />
            <h1 className="text-xl font-bold mt-2">{done.imported} members imported</h1>
            <p className="text-sm text-gray-500">{done.withPlan} plans · {done.payments} payments ·{done.duplicates} already existed (skipped) · {done.errorCount} rows had problems</p>
            <div className="flex justify-center gap-2 mt-4">
              <Link href="/dashboard/members" className={btnPrimary}>See members</Link>
              <button className={btnSoft} onClick={() => { setDone(null); setParsed(null); setCheck(null); }}>Import another file</button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Import members from old software</h1>
      <p className="text-sm text-gray-500 mb-4">In your old software, export members to Excel / CSV. Upload it here — we match the columns, show you a check, then import. Old payments are saved on their own payment date (they don&apos;t add to today&apos;s collection).</p>
      <p className="text-sm text-gray-500 mb-4">Full history: put <b>one row per plan</b> with the same mobile (joined → left → came back = 2–3 rows). Paid in parts? Add another row for the same plan with its payment date. See the sample template.</p>

      <Card title="1. Upload file" className="mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className={`${btnPrimary} cursor-pointer`}>
            <FileUp className="w-4 h-4" />{busy && !parsed ? "Reading…" : "Choose Excel / CSV"}
            <input type="file" accept=".xlsx,.csv,.txt" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
          </label>
          <a className={btnSoft} href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`} download="gym-members-template.csv"><Download className="w-4 h-4" />Sample template</a>
        </div>
        <p className="text-xs text-gray-400 mt-2">.xlsx or .csv · up to 5000 members per file. Old .xls? Open it in Excel and Save As .xlsx.</p>
      </Card>

      {parsed && (
        <Card title={`2. Match columns (${parsed.total} rows)`} className="mb-4">
          <p className="text-xs text-gray-500 mb-3">We guessed the matching. Fix anything wrong. Only Name and Mobile are required.</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {FIELDS.map((f) => (
              <Field key={f.key} label={`${f.label}${f.required ? " *" : ""}`}>
                <select className={inputCls} value={mapping[f.key] ?? ""} onChange={(e) => { setMapping({ ...mapping, [f.key]: e.target.value === "" ? null : Number(e.target.value) }); setCheck(null); }}>
                  <option value="">— not in file —</option>
                  {parsed.headers.map((h, i) => (
                    <option key={i} value={i}>{h || `Column ${i + 1}`}{parsed.rows[0]?.[i] ? `  (e.g. ${parsed.rows[0][i].slice(0, 20)})` : ""}</option>
                  ))}
                </select>
              </Field>
            ))}
            <Field label="If plan start date is missing, plan length (days)">
              <input type="number" className={inputCls} value={defaultDays} onChange={(e) => setDefaultDays(Number(e.target.value) || 30)} />
            </Field>
          </div>
          <button disabled={busy} className={`${btnPrimary} mt-4`} onClick={() => run(false)}>{busy ? "Checking…" : "Check data"}</button>
        </Card>
      )}

      {check && (
        <Card title="3. Check & import">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
            <div className="bg-emerald-50 rounded-lg p-3"><p className="text-xs text-emerald-700">Will import</p><p className="text-xl font-bold text-emerald-700">{check.ok}</p></div>
            <div className="bg-blue-50 rounded-lg p-3"><p className="text-xs text-blue-700">Plans · payments</p><p className="text-xl font-bold text-blue-700">{check.withPlan} · {check.payments}</p></div>
            <div className="bg-gray-50 rounded-lg p-3"><p className="text-xs text-gray-600">Already exist (skip)</p><p className="text-xl font-bold">{check.duplicates}</p></div>
            <div className="bg-red-50 rounded-lg p-3"><p className="text-xs text-red-700">Problems (skip)</p><p className="text-xl font-bold text-red-700">{check.errorCount}</p></div>
          </div>
          {check.morePlans > 0 && (
            <p className="text-sm text-blue-700 mb-3">{check.morePlans} older / repeat plans found for the same mobile — added to that member&apos;s plan history.</p>
          )}
          {check.instalments > 0 && (
            <p className="text-sm text-blue-700 mb-3">{check.instalments} part payments (same plan, another payment date) — added to that plan.</p>
          )}
          {check.sample.length > 0 && (
            <div className="text-sm mb-3">
              <p className="font-semibold mb-1">Preview</p>
              {check.sample.map((s, i) => <p key={i} className="text-gray-600">#{s.memberNo} · {s.name} · {s.phone}{s.joinedAt ? ` · joined ${s.joinedAt}` : ""}</p>)}
            </div>
          )}
          {check.errors.length > 0 && (
            <details className="text-sm mb-3">
              <summary className="cursor-pointer text-red-600 font-semibold">See rows with problems</summary>
              <div className="max-h-48 overflow-y-auto mt-1">
                {check.errors.map((e, i) => <p key={i} className="text-gray-600">Row {e.row}: {e.reason}</p>)}
              </div>
            </details>
          )}
          <button disabled={busy || check.ok === 0} className={`${btnPrimary} w-full py-3`} onClick={() => run(true)}>{busy ? "Importing…" : `Import ${check.ok} members`}</button>
        </Card>
      )}
    </div>
  );
}
