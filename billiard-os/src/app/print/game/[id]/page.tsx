"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { GAME_KIND_LABEL, GAME_PAY_LABEL, durationLabel, pricingLabel, type GameView } from "@/lib/game-calc";

interface Data {
  game: GameView;
  tableLabel: string;
  kind: string | null;
  restaurant: { name: string; logo: string | null; address: string | null; city: string | null; phone: string | null; gstNumber: string | null; taxLabel: string } | null;
}

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }) : "-";

// Game ka bill — thermal printer (80mm / 58mm). Har player ka time + paisa, har payment alag.
// Emoji nahi — ESC/POS printer pe kachra chhapta hai. ?w=58 → 58mm paper
export default function PrintGamePage() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const width = params.get("w") === "58" ? "58mm" : "80mm";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/billiard/api/games/${id}`)
      .then((r) => r.json())
      .then((j) => (j.success ? setData(j.data) : setError(j.error)))
      .catch(() => setError("Could not load bill"));
  }, [id]);

  if (error) return <p className="p-6 text-center text-red-600">{error}</p>;
  if (!data) return <p className="p-6 text-center text-gray-500">Loading bill...</p>;

  const { game: g, restaurant: r } = data;
  const money = (n: number) => n.toFixed(2);
  const payments = g.payments.filter((p) => p.status !== "CANCELLED");
  const sum = (k: "playAmount" | "minTopUp" | "discount" | "tax" | "amount") => payments.reduce((a, p) => a + p[k], 0);
  const unpaid = g.players.filter((p) => !p.paymentId);
  const date = new Date(g.startedAt ?? g.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });
  const tax = sum("tax");
  const taxPct = g.taxPercent;
  const taxLabel = r?.taxLabel || "GST";
  const toggle = new URLSearchParams(params.toString());
  toggle.set("w", width === "80mm" ? "58" : "80");

  return (
    <div className="bg-white min-h-screen">
      <style>{`@media print { .no-print { display: none } @page { size: ${width} auto; margin: 3mm } }`}</style>
      <div className="mx-auto p-3 font-mono text-[12px] leading-snug text-black" style={{ maxWidth: width }}>
        <div className="text-center mb-2">
          {r?.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.logo} alt="" className="mx-auto mb-1 rounded-full object-cover" style={{ width: "20mm", height: "20mm", filter: "grayscale(1) contrast(1.2)" }} />
          )}
          <p className="font-bold text-base">{r?.name}</p>
          {(r?.address || r?.city) && <p>{[r?.address, r?.city].filter(Boolean).join(", ")}</p>}
          {r?.phone && <p>Ph: {r.phone}</p>}
          {r?.gstNumber && <p>GSTIN: {r.gstNumber}</p>}
        </div>
        {g.status !== "CLOSED" && <p className="text-center font-bold border border-black my-1">{g.status === "CANCELLED" ? "GAME CANCELLED" : g.status === "BILLING" ? "PAYMENT NOT CONFIRMED YET" : "GAME RUNNING - NOT FINAL"}</p>}
        <div className="border-t border-dashed border-black my-1" />
        <div className="flex justify-between gap-2">
          <span>Game #{g.number}</span>
          <span>{data.tableLabel}</span>
        </div>
        <p>{date} - {time(g.startedAt)} - {time(g.endedAt)}</p>
        <p>{GAME_KIND_LABEL[data.kind ?? ""] ?? "Game"}: {pricingLabel(g).replace(/₹/g, "Rs.").replace(/ · /g, ", ")}</p>
        <div className="border-t border-dashed border-black my-1" />

        {g.players.map((p) => (
          <div key={p.id} className="flex justify-between gap-2">
            <span>{p.label} ({durationLabel(p.minutes)})</span>
            <span>{money(p.amount)}</span>
          </div>
        ))}

        <div className="border-t border-dashed border-black my-1" />
        <div className="flex justify-between"><span>Play total</span><span>{money(g.playTotal)}</span></div>
        {sum("minTopUp") > 0 && <div className="flex justify-between"><span>Min. table charge</span><span>{money(sum("minTopUp"))}</span></div>}
        {sum("discount") > 0 && <div className="flex justify-between"><span>Discount</span><span>-{money(sum("discount"))}</span></div>}
        {tax > 0 && (
          <>
            <div className="flex justify-between"><span>C{taxLabel} ({taxPct / 2}%)</span><span>{money(tax / 2)}</span></div>
            <div className="flex justify-between"><span>S{taxLabel} ({taxPct / 2}%)</span><span>{money(tax / 2)}</span></div>
          </>
        )}
        <div className="border-t border-dashed border-black my-1" />
        <div className="flex justify-between font-bold text-sm"><span>TOTAL PAID</span><span>Rs. {money(g.paidTotal)}</span></div>

        {payments.length > 0 && (
          <>
            <div className="border-t border-dashed border-black my-1" />
            {payments.map((p) => {
              const who = g.players.filter((x) => p.playerIds.includes(x.id)).map((x) => x.label);
              return (
                <div key={p.id} className="mb-0.5">
                  <div className="flex justify-between gap-2">
                    <span>{time(p.paidAt ?? p.createdAt)} {GAME_PAY_LABEL[p.method] ?? p.method}{p.status === "PENDING" ? " (pending)" : p.status === "UNPAID" ? " (NOT PAID)" : p.status === "WRITTEN_OFF" ? " (written off)" : ""}</span>
                    <span>{money(p.amount)}</span>
                  </div>
                  {p.payerName ? (
                    <p className="pl-3">{p.status === "UNPAID" ? "On credit: " : "Paid by "}{p.payerName}</p>
                  ) : (
                    who.length > 0 && who.length < g.players.length && <p className="pl-3">{who.join(", ")}</p>
                  )}
                </div>
              );
            })}
          </>
        )}
        {unpaid.length > 0 && g.status !== "CANCELLED" && <p className="mt-1 font-bold">Still to pay: {unpaid.map((p) => p.label).join(", ")}</p>}
        <div className="border-t border-dashed border-black my-1" />
        <p className="text-center mt-2">Thank you! Play again</p>

        <div className="no-print mt-6 space-y-2 font-sans text-sm">
          <div className="flex gap-2">
            <button onClick={() => window.print()} className="flex-1 py-2 bg-[#1E6FD9] text-white rounded-lg">Print</button>
            <button onClick={() => window.close()} className="flex-1 py-2 bg-gray-100 rounded-lg">Close</button>
          </div>
          <a href={`?${toggle}`} className="block text-center text-[#1E6FD9]">
            Switch to {width === "80mm" ? "58mm" : "80mm"} paper
          </a>
        </div>
      </div>
    </div>
  );
}
