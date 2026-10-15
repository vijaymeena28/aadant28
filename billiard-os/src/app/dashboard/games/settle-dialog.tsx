"use client";

import { useState } from "react";
import { toast } from "sonner";
import { GAME_PAY_LABEL, GAME_PAY_METHODS, durationLabel, liveGame, minTopUp, round2, withTax, type GameView } from "@/lib/game-calc";
import { Modal, gameApi, inr } from "./ui";

// Hisaab — kuch players ka (baaki khelte rahein) ya poora table.
// Aakhri hisaab pe game ka minimum judta hai.
export function SettleDialog({
  game,
  tableLabel,
  now,
  full,
  canDiscount,
  foodTotal,
  onClose,
  onDone,
}: {
  game: GameView;
  tableLabel: string;
  now: number;
  full: boolean;
  canDiscount: boolean;
  foodTotal: number;
  onClose: () => void;
  onDone: (g: GameView) => void;
}) {
  const live = liveGame(game, now);
  const unpaid = live.players.filter((p) => !p.paymentId);
  const [picked, setPicked] = useState<string[]>(() => (full ? unpaid.map((p) => p.id) : []));
  const [method, setMethod] = useState<string>("CASH");
  const [discount, setDiscount] = useState("");
  const [busy, setBusy] = useState(false);

  const targets = unpaid.filter((p) => picked.includes(p.id));
  const isFinal = targets.length > 0 && targets.length === unpaid.length;
  // Aakhri payment = poore game ka baaki (rounding adjust ke saath), warna chune players ka jod
  const play = isFinal ? live.dueNow : targets.reduce((a, p) => a + p.amount, 0);
  const topUp = isFinal ? minTopUp(live.playTotal, game.minCharge) : 0;
  const gross = round2(play + topUp);
  const disc = Math.min(gross, Math.max(0, parseFloat(discount) || 0));
  const { tax, total } = withTax(round2(gross - disc), game.taxPercent);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const submit = async () => {
    if (targets.length === 0) return toast.error("Choose the players who are paying");
    setBusy(true);
    const d = await gameApi({
      action: "settle",
      gameId: game.id,
      playerIds: isFinal ? "ALL" : targets.map((p) => p.id),
      method,
      ...(disc > 0 ? { discount: disc } : {}),
    });
    setBusy(false);
    if (!d.success) return toast.error(d.error || "Could not save payment");
    toast.success(isFinal ? `${tableLabel} settled` : `${targets.length} player${targets.length === 1 ? "" : "s"} settled`);
    onDone(d.data.game);
  };

  return (
    <Modal title={full ? `Full payment — ${tableLabel}` : `Settle players — ${tableLabel}`} onClose={onClose}>
      <p className="text-sm text-gray-500 mb-3">Timers of the chosen players stop now.</p>
      <div className="space-y-2 mb-4">
        {unpaid.map((p) => (
          <label key={p.id} className={`flex items-center gap-3 border rounded-xl px-3 py-2.5 cursor-pointer ${picked.includes(p.id) ? "border-[#1E6FD9] bg-[#F6FAFF]" : ""}`}>
            <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} className="w-4 h-4" />
            <span className="flex-1 min-w-0">
              <span className="font-medium text-gray-900">{p.label}</span>
              <span className="block text-xs text-gray-500">{durationLabel(p.minutes)}{p.running ? " · playing" : " · stopped"}</span>
            </span>
            <span className="font-semibold">{inr(p.amount)}</span>
          </label>
        ))}
      </div>
      {!full && unpaid.length > 1 && (
        <button type="button" onClick={() => setPicked(picked.length === unpaid.length ? [] : unpaid.map((p) => p.id))} className="text-sm text-[#1E6FD9] font-medium mb-4">
          {picked.length === unpaid.length ? "Clear all" : "Select all"}
        </button>
      )}

      <p className="text-sm font-medium text-gray-700 mb-2">Payment</p>
      <div className="grid grid-cols-3 gap-2 mb-4">
        {GAME_PAY_METHODS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMethod(m)}
            aria-pressed={method === m}
            className={`h-10 rounded-lg border text-sm font-semibold ${method === m ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : "hover:bg-gray-50"}`}
          >
            {GAME_PAY_LABEL[m]}
          </button>
        ))}
      </div>

      {canDiscount && (
        <label className="block mb-4">
          <span className="text-sm font-medium text-gray-700">Discount ₹ <span className="text-gray-400 font-normal">(optional)</span></span>
          <input value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" placeholder="0" className="mt-1 w-full h-10 px-3 border border-gray-300 rounded-lg text-sm" />
        </label>
      )}

      <div className="rounded-xl bg-gray-50 p-3 text-sm space-y-1 mb-4">
        <div className="flex justify-between"><span>Play ({targets.length} player{targets.length === 1 ? "" : "s"})</span><span>{inr(play)}</span></div>
        {topUp > 0 && <div className="flex justify-between text-amber-700"><span>Minimum table charge ({inr(game.minCharge)})</span><span>+{inr(topUp)}</span></div>}
        {disc > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span>−{inr(disc)}</span></div>}
        {tax > 0 && <div className="flex justify-between"><span>GST {game.taxPercent}%</span><span>{inr(tax)}</span></div>}
        <div className="flex justify-between font-bold text-base pt-1 border-t"><span>Total</span><span>{inr(total)}</span></div>
        {!isFinal && targets.length > 0 && <p className="text-xs text-gray-500">The others keep playing. The minimum charge is checked on the last payment.</p>}
      </div>
      {isFinal && foodTotal > 0 && (
        <p className="text-xs text-amber-700 bg-amber-50 rounded-lg p-2 mb-4">Food on this table: {inr(foodTotal)} — settle it on the Billing page.</p>
      )}

      <button onClick={submit} disabled={busy || targets.length === 0} className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold">
        {busy ? "Saving…" : `Received ${inr(total)}`}
      </button>
    </Modal>
  );
}
