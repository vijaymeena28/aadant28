"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CircleCheck, Hourglass, X } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { GAME_PAY_LABEL, GAME_PAY_METHODS } from "@/lib/game-calc";
import { gameApi, inr } from "./ui";

export interface Due {
  id: string;
  // PENDING = customer ne QR se pay bola, owner ka OK baaki / UNPAID = paisa nahi mila, baad mein lena
  status: string;
  amount: number;
  method: string;
  // Kiske naam (haarne wala / udhaar wala) — null = group
  payerName: string | null;
  createdAt: string;
  gameId: string;
  gameNumber: number;
  tableLabel: string;
  players: string[];
  playerIds: string[];
  // QR payment — abhi tak ke time ka bill (customer ke band karne ke baad ka time bhi); null = nahi dikhana
  tillNow?: { amount: number; extraMinutes: number } | null;
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

// QR se aaye payment — table turant free ho jaati hai; game tables wala koi bhi staff/owner yahin paisa accept karta hai.
// Udhaar (Unpaid) ka Collected / Write off sirf owner.
export function DuesPanel({ dues, isOwner, canTakePay, onChange }: { dues: Due[]; isOwner: boolean; canTakePay: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [methodFor, setMethodFor] = useState<Record<string, string>>({});
  if (dues.length === 0) return null;

  const run = async (body: object, ok: string) => {
    setBusy(true);
    const d = await gameApi(body);
    setBusy(false);
    if (!d.success) return toast.error(d.error || "Something went wrong");
    toast.success(ok);
    onChange();
  };

  // Kisi ne galti/masti se QR pe "Pay" daba diya par group abhi khel raha hai — timer wapas (beech ka time bhi lagta hai)
  const stillPlaying = async (d: Due) => {
    if (!(await confirmDialog(`${d.tableLabel}: ${d.players.join(", ")} still playing? This QR payment is removed and their timers carry on.`))) return;
    setBusy(true);
    for (const playerId of d.playerIds) {
      const r = await gameApi({ action: "resume", gameId: d.gameId, playerId });
      if (!r.success) {
        setBusy(false);
        onChange();
        return toast.error(r.error || "Could not resume");
      }
    }
    setBusy(false);
    toast.success("Timers running again");
    onChange();
  };

  const waiting = dues.filter((d) => d.status === "PENDING");
  const unpaid = dues.filter((d) => d.status === "UNPAID");
  const who = (d: Due) => `${d.tableLabel} · #${d.gameNumber} · ${d.payerName ?? d.players.join(", ")}`;
  // Udhaar — ek naam ka kul kitna baaki (Rahul ₹300 · Amit ₹200)
  const byName = new Map<string, number>();
  for (const d of unpaid) {
    const name = d.payerName ?? d.players.join(", ");
    byName.set(name, (byName.get(name) ?? 0) + d.amount);
  }

  return (
    <div className="space-y-4 mb-5">
      {waiting.length > 0 && (
        <section className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4">
          <h2 className="font-bold text-amber-900 flex items-center gap-2 mb-1">
            <Hourglass className="w-4 h-4" aria-hidden="true" /> Payments to confirm ({waiting.length})
          </h2>
          <p className="text-xs text-amber-800 mb-3">
            {canTakePay
              ? "Customers stopped and paid from the table QR. Their timer stopped at that time. Check you got the money."
              : "Customers paid from the table QR. Waiting for someone the owner has allowed to take game payments."}
          </p>
          <ul className="space-y-2">
            {waiting.map((d) => (
              <li key={d.id} className="bg-white rounded-xl border border-amber-200 p-3 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[12rem]">
                  <p className="font-semibold text-gray-900">
                    {inr(d.amount)} · {GAME_PAY_LABEL[d.method] ?? d.method}
                  </p>
                  <p className="text-xs text-gray-500">{who(d)} · stopped at {timeOf(d.createdAt)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy} onClick={() => stillPlaying(d)} className="h-10 px-3 rounded-lg border bg-white text-sm font-semibold disabled:opacity-50">
                    Still playing
                  </button>
                  {canTakePay && (
                  <div className="flex gap-2">
                    <button disabled={busy} onClick={() => run({ action: "confirm", paymentId: d.id }, "Payment accepted")} className="h-10 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1">
                      <CircleCheck className="w-4 h-4" aria-hidden="true" /> Received
                    </button>
                    <button
                      disabled={busy}
                      onClick={async () => (await confirmDialog("Not received? It moves to Unpaid — you can collect it later or write it off.", { confirmLabel: "Not received", danger: true })) && run({ action: "reject", paymentId: d.id }, "Moved to unpaid")}
                      className="h-10 px-3 rounded-lg border bg-white text-sm font-semibold disabled:opacity-50 flex items-center gap-1"
                    >
                      <X className="w-4 h-4" aria-hidden="true" /> Not received
                    </button>
                  </div>
                  )}
                </div>
                {canTakePay && d.tillNow && (
                  <div className="basis-full flex flex-wrap items-center gap-2 text-xs text-gray-600 border-t border-amber-100 pt-2">
                    <span>
                      Till now ({d.tillNow.extraMinutes} min more): <b className="text-gray-900">{inr(d.tillNow.amount)}</b>
                      <span className="text-amber-700"> · +{inr(Math.round((d.tillNow.amount - d.amount) * 100) / 100)}</span>
                    </span>
                    <button
                      disabled={busy}
                      onClick={async () =>
                        (await confirmDialog(`Take ${inr(d.tillNow!.amount)} instead of ${inr(d.amount)}? The ${d.tillNow!.extraMinutes} minutes after the customer stopped are added, and the payment is marked received.`, { confirmLabel: "Add extra time" })) &&
                        run({ action: "confirmNow", paymentId: d.id }, "Extra time added, payment received")
                      }
                      className="h-8 px-2.5 rounded-lg border border-amber-300 bg-white font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                    >
                      Add extra time
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {unpaid.length > 0 && (
        <section className="bg-white border-2 border-red-200 rounded-2xl p-4">
          <h2 className="font-bold text-red-700 mb-1">Unpaid / credit ({unpaid.length}) · {inr(unpaid.reduce((a, d) => a + d.amount, 0))}</h2>
          <p className="text-xs text-gray-500 mb-2">Money not received yet. {isOwner ? "Mark it collected when they pay, or write it off." : "The owner marks it collected when they pay."}</p>
          <div className="flex flex-wrap gap-2 mb-3">
            {[...byName.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([name, amt]) => (
                <span key={name} className="text-xs font-semibold bg-red-50 text-red-700 rounded-full px-3 py-1">
                  {name} {inr(amt)}
                </span>
              ))}
          </div>
          <ul className="space-y-2">
            {unpaid.map((d) => {
              // Udhaar ka paisa kaise aaya — pehle se cash chuna
              const m = methodFor[d.id] ?? (d.method === "CREDIT" ? "CASH" : d.method);
              return (
                <li key={d.id} className="rounded-xl border p-3 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[12rem]">
                    <p className="font-semibold text-gray-900">
                      {d.payerName ? `${d.payerName} · ` : ""}{inr(d.amount)}
                      {d.method === "CREDIT" && <span className="ml-2 text-xs font-semibold text-amber-700">credit</span>}
                    </p>
                    <p className="text-xs text-gray-500">{who(d)} · {new Date(d.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p>
                  </div>
                  {isOwner && (
                    <div className="flex flex-wrap gap-2">
                      <select value={m} onChange={(e) => setMethodFor((x) => ({ ...x, [d.id]: e.target.value }))} aria-label="Payment method" className="h-10 px-2 border rounded-lg text-sm">
                        {GAME_PAY_METHODS.map((k) => (
                          <option key={k} value={k}>{GAME_PAY_LABEL[k]}</option>
                        ))}
                      </select>
                      <button disabled={busy} onClick={() => run({ action: "confirm", paymentId: d.id, method: m }, "Payment collected")} className="h-10 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50">
                        Collected
                      </button>
                      <button
                        disabled={busy}
                        onClick={async () => (await confirmDialog(`Write off ${inr(d.amount)}? It will not be collected.`, { confirmLabel: "Write off", danger: true })) && run({ action: "writeoff", paymentId: d.id }, "Written off")}
                        className="h-10 px-3 rounded-lg border text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Write off
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
