"use client";

import { useState } from "react";
import { HandHeart } from "lucide-react";

// Bill link pe "Tip your server" — UPI app seedha khulta hai, paisa seedha waiter (ya team) ke UPI pe.
// Computer pe UPI link nahi khulta — wahan QR scan karo.
export function TipCard({ name, upiId, team, qr }: { name: string; upiId: string; team: boolean; qr: string }) {
  const [amount, setAmount] = useState<number | null>(null);
  const link = (amt?: number) =>
    `upi://pay?pa=${upiId}&pn=${encodeURIComponent(team ? name : `${name} (tip)`)}${amt ? `&am=${amt.toFixed(2)}` : ""}&cu=INR&tn=${encodeURIComponent("Tip")}`;

  return (
    <div className="rounded-2xl border border-[#E3EDF7] bg-white p-5 text-center print:hidden">
      <HandHeart className="w-8 h-8 mx-auto text-pink-500" aria-hidden="true" />
      <p className="font-semibold text-[#0B2545] mt-1">{team ? `Tip the ${name} team` : `Tip your server, ${name}`}</p>
      <p className="text-sm text-gray-500">Optional. The tip goes straight to {team ? "the staff" : name} by UPI.</p>
      <div className="mt-3 flex justify-center gap-2">
        {[20, 50, 100].map((a) => (
          <a key={a} href={link(a)} onClick={() => setAmount(a)}
            className={`h-11 px-4 rounded-xl border-2 font-semibold inline-flex items-center ${amount === a ? "border-pink-500 bg-pink-50 text-pink-700" : "border-gray-200 text-gray-800"}`}>
            ₹{a}
          </a>
        ))}
        <a href={link()} onClick={() => setAmount(null)} className="h-11 px-4 rounded-xl border-2 border-gray-200 font-semibold text-gray-800 inline-flex items-center">
          Other
        </a>
      </div>
      {/* Computer pe — phone se scan */}
      <details className="mt-3 text-sm text-gray-500">
        <summary className="cursor-pointer">On a computer? Scan to tip</summary>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt={`UPI QR to tip ${name}`} className="w-40 h-40 mx-auto mt-2" />
        <p className="mt-1">{upiId}</p>
      </details>
    </div>
  );
}
