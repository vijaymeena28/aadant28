"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Check, Copy, Inbox, Printer, X } from "lucide-react";
import { fmtDate, fmtTime, inr, PAY_METHODS, WA } from "@/lib/gym-shared";
import { promptDialog } from "@/components/dialogs";
import { api, peekApi, btnPrimary, btnSoft, Card, Field, inputCls, Modal, portalUrl, WaButton } from "../../gym-ui";

// Gym QR / join page se aaye naye bande — details + plan + UPI dekh ke Accept (member ban jaata hai) ya Reject

interface Req {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  gender: string | null;
  dob: string | null;
  address: string | null;
  emergencyPhone: string | null;
  medicalNotes: string | null;
  photo: string | null;
  interest: string | null;
  planName: string | null;
  amount: number;
  payMethod: string;
  utr: string | null;
  ref: string | null;
  source: string;
  createdAt: string;
}

interface Recent {
  id: string;
  name: string;
  phone: string;
  planName: string | null;
  amount: number;
  status: string;
  reason: string | null;
  memberId: string | null;
  decidedAt: string | null;
}

interface Made {
  id: string;
  memberNo: number;
  pin: string;
  portalToken: string;
  receiptNo: number | null;
  paymentId: string | null;
  name: string;
  phone: string;
}

const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);

export default function JoinRequestsPage() {
  const [d, setD] = useState<{ pending: Req[]; recent: Recent[]; showMoney: boolean } | null>(() => peekApi("join-requests"));
  const [acc, setAcc] = useState<Req | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [gymName, setGymName] = useState("our gym");

  const load = useCallback(async () => {
    try {
      setD(await api("join-requests"));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
    fetch("/gym/api/auth/me").then((r) => r.json()).then((j) => j?.data?.restaurantName && setGymName(j.data.restaurantName)).catch(() => {});
    // Nayi request aaye toh list apne aap
    const on = () => load();
    window.addEventListener("restroos:join-requests", on);
    return () => window.removeEventListener("restroos:join-requests", on);
  }, [load]);

  const reject = async (r: Req) => {
    const reason = await promptDialog(`Reject ${r.name}'s request? Reason (they will see it)`, "");
    if (reason === null) return;
    try {
      await api("join-requests", { method: "PATCH", json: { action: "reject", id: r.id, reason: reason || undefined } });
      toast.success("Request rejected");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  if (!d) return <div className="h-40 bg-white rounded-xl border animate-pulse max-w-4xl" />;

  return (
    <div className="max-w-4xl">
      <Link href="/dashboard/members" className="inline-flex items-center gap-1 text-sm text-gray-500 mb-3"><ArrowLeft className="w-4 h-4" />Members</Link>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Join requests</h1>
      <p className="text-sm text-gray-500 mb-4">New people who filled the form on your gym QR / join page. Check their details and payment, then accept — they become a member with the plan they chose.</p>

      {d.pending.length === 0 && (
        <Card><div className="text-center py-8 text-gray-500"><Inbox className="w-10 h-10 mx-auto text-gray-300 mb-2" />No new requests</div></Card>
      )}

      <div className="space-y-3">
        {d.pending.map((r) => (
          <div key={r.id} className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="flex flex-wrap items-start gap-4">
              {r.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.photo} alt="" className="w-20 h-20 rounded-full object-cover border" />
              ) : (
                <span className="w-20 h-20 rounded-full bg-pink-50 text-pink-700 text-2xl font-bold flex items-center justify-center">{r.name.slice(0, 1)}</span>
              )}
              <div className="flex-1 min-w-[220px]">
                <p className="font-bold text-gray-900 text-lg">{r.name}</p>
                <p className="text-sm text-gray-600">
                  <a href={`tel:${r.phone}`} className="text-[#1E6FD9]">{r.phone}</a>
                  {r.gender && ` · ${r.gender}`}
                  {r.dob && ` · Born ${fmtDate(r.dob)}`}
                </p>
                {r.email && <p className="text-sm text-gray-500">{r.email}</p>}
                {r.address && <p className="text-sm text-gray-500">{r.address}</p>}
                {r.emergencyPhone && <p className="text-sm text-gray-500">Emergency: {r.emergencyPhone}</p>}
                {r.interest && <p className="text-sm text-gray-500">Goal: {r.interest}</p>}
                {r.medicalNotes && <p className="text-sm font-semibold text-amber-700">⚠ {r.medicalNotes}</p>}
                <p className="text-xs text-gray-400 mt-1">
                  {fmtDate(r.createdAt)} {fmtTime(r.createdAt)} · {r.source === "REFERRAL" ? `Referred by member #${r.ref}` : r.source === "QR" ? "Gym QR" : "Online join page"}
                </p>
              </div>
              <div className="text-right min-w-[160px]">
                <p className="text-sm font-semibold text-gray-900">{r.planName ?? "No plan chosen"}</p>
                {d.showMoney && r.amount > 0 && <p className="text-xl font-bold">{inr(r.amount)}</p>}
                {d.showMoney && (r.payMethod === "UPI" ? (
                  <p className="text-xs font-semibold text-violet-700 bg-violet-50 rounded-full px-2 py-0.5 inline-block mt-1">Says paid by UPI{r.utr ? ` · UTR ${r.utr}` : " · no UTR"}</p>
                ) : r.amount > 0 ? (
                  <p className="text-xs font-semibold text-gray-600 bg-gray-100 rounded-full px-2 py-0.5 inline-block mt-1">Will pay at desk</p>
                ) : null)}
              </div>
            </div>
            {d.showMoney && r.payMethod === "UPI" && (
              <p className="text-xs text-gray-500 mt-2">Check your bank / UPI app that {inr(r.amount)} came{r.utr ? ` with UTR ${r.utr}` : ""} before accepting.</p>
            )}
            <div className="flex flex-wrap gap-2 mt-3">
              <button className={btnPrimary} onClick={() => setAcc(r)}><Check className="w-4 h-4" />Accept & make member</button>
              <WaButton phone={r.phone} label="WhatsApp" text={`Hi ${r.name.split(" ")[0]}, this is ${gymName}. We got your joining request.`} />
              <button className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-50 text-red-600 text-sm font-medium" onClick={() => reject(r)}><X className="w-4 h-4" />Reject</button>
            </div>
          </div>
        ))}
      </div>

      {d.recent.length > 0 && (
        <Card title="Recently handled" className="mt-6">
          {d.recent.map((r) => (
            <div key={r.id} className="flex items-center gap-2 py-2 border-b last:border-0 text-sm">
              <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 ${r.status === "ACCEPTED" ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-600"}`}>{r.status === "ACCEPTED" ? "Accepted" : "Rejected"}</span>
              <span className="flex-1 min-w-0 truncate">
                {r.memberId ? <Link className="font-semibold text-[#1E6FD9]" href={`/dashboard/members/${r.memberId}`}>{r.name}</Link> : <b>{r.name}</b>}
                <span className="text-gray-500"> · {r.phone}{r.planName ? ` · ${r.planName}` : ""}{r.reason ? ` · ${r.reason}` : ""}</span>
              </span>
              <span className="text-xs text-gray-400">{r.decidedAt ? fmtDate(r.decidedAt) : ""}</span>
            </div>
          ))}
        </Card>
      )}

      <AcceptModal
        req={acc}
        showMoney={d.showMoney}
        onClose={() => setAcc(null)}
        onDone={(m) => {
          setAcc(null);
          setMade(m);
          load();
        }}
      />

      <Modal open={!!made} onClose={() => setMade(null)} title="Member added ✅">
        {made && (
          <div className="text-center">
            <p className="text-lg font-bold">{made.name} · #{made.memberNo}</p>
            <p className="text-sm text-gray-500">PIN <b className="text-gray-900">{made.pin}</b> — they use this on the gym QR</p>
            {made.receiptNo && <p className="text-sm text-emerald-700 mt-1">Payment saved · Receipt #{made.receiptNo}</p>}
            <p className="text-xs text-gray-500 mt-2">Their request page now shows their member link automatically.</p>
            <div className="flex flex-wrap justify-center gap-2 mt-4">
              <WaButton phone={made.phone} label="Send welcome" text={WA.welcome(made.name, gymName, made.memberNo, made.pin, portalUrl(made.portalToken))} />
              {made.paymentId && <a href={`/gym/print/receipt/${made.paymentId}`} target="_blank" className={btnSoft}><Printer className="w-4 h-4" />Receipt</a>}
              <button className={btnSoft} onClick={() => { navigator.clipboard.writeText(portalUrl(made.portalToken)); toast.success("Member link copied"); }}><Copy className="w-4 h-4" />Copy link</button>
              <Link href={`/dashboard/members/${made.id}`} className={btnPrimary}>Open member</Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function AcceptModal({ req, showMoney, onClose, onDone }: { req: Req | null; showMoney: boolean; onClose: () => void; onDone: (m: Made) => void }) {
  const [start, setStart] = useState(today());
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState("UPI");
  const [utr, setUtr] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!req) return;
    setStart(today());
    // UPI kiya bataya — wahi paisa pakka; desk wala — abhi jitna le rahe ho
    setAmount(req.payMethod === "UPI" ? req.amount : 0);
    setMethod(req.payMethod === "UPI" ? "UPI" : "CASH");
    setUtr(req.utr ?? "");
  }, [req]);
  if (!req) return null;
  const due = Math.max(0, req.amount - amount);
  return (
    <Modal open={!!req} onClose={onClose} title={`Accept ${req.name}`}>
      <div className="space-y-3">
        <p className="text-sm text-gray-600">{req.planName ? <>Plan <b>{req.planName}</b>{showMoney && <> · {inr(req.amount)}</>}</> : "No plan chosen — member is added without a plan (add one later with Renew)."}</p>
        {req.planName && (
          <Field label="Plan starts on">
            <input type="date" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
        )}
        {req.planName && showMoney && req.amount > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Payment received ₹" hint={due > 0 ? `${inr(due)} will show as due` : "Fully paid"}>
                <input type="number" className={inputCls} value={amount || ""} onChange={(e) => setAmount(Math.min(req.amount, Number(e.target.value) || 0))} />
              </Field>
              <Field label="Paid by">
                <select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</select>
              </Field>
            </div>
            {amount > 0 && (method === "UPI" || method === "BANK") && (
              <Field label="UTR / reference no"><input className={inputCls} value={utr} onChange={(e) => setUtr(e.target.value)} maxLength={40} /></Field>
            )}
            <div className="flex gap-2">
              <button type="button" className="text-xs font-semibold text-[#1E6FD9]" onClick={() => setAmount(req.amount)}>Full {inr(req.amount)}</button>
              <button type="button" className="text-xs font-semibold text-gray-500" onClick={() => setAmount(0)}>Not received yet</button>
            </div>
          </>
        )}
        <button
          disabled={saving}
          className={`${btnPrimary} w-full`}
          onClick={async () => {
            setSaving(true);
            try {
              const m = await api<Omit<Made, "name" | "phone">>("join-requests", {
                method: "PATCH",
                json: { action: "accept", id: req.id, startDate: start, payAmount: amount, payMethod: method, utr: utr.trim() || null },
              });
              toast.success(`${req.name} is now member #${m.memberNo}`);
              onDone({ ...m, name: req.name, phone: req.phone });
            } catch (e) {
              toast.error((e as Error).message);
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? "Saving…" : "Accept & make member"}
        </button>
      </div>
    </Modal>
  );
}
