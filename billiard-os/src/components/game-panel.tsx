"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CircleCheck, CircleDot, Clock, Hourglass, Smartphone, UserPlus, Wallet, X } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { ACTIVE_GAME_STATUSES, CURRENCY_SYMBOL, clockLabel, durationLabel, liveGame, loserPays, minTopUp, money, pricingLabel, round2, setCurrency, tableRate, withTax, type GamePricing, type GameView } from "@/lib/game-calc";

// Customer ka game panel (table QR page pe, menu ke upar) — game shuru, live timer, player jodo, payment.
// Payment ka paisa staff confirm karta hai; tab tak "waiting" dikhta hai.

interface PanelData {
  isGame: boolean;
  table?: GamePricing & { label: string; kindLabel: string; minCharge: number; taxPercent: number };
  needsApproval?: boolean;
  upiEnabled?: boolean;
  maxPlayers?: number;
  currency?: string;
  game?: GameView | null;
}

// Club ki currency (₹ / Rs) — load pe setCurrency
const inr = (n: number) => money(n);

async function post(body: object) {
  try {
    const res = await fetch("/billiard/api/public/game", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return await res.json();
  } catch {
    return { success: false, error: "Network problem — please try again" };
  }
}

export function GamePanel({ tableQrId }: { tableQrId: string }) {
  const [data, setData] = useState<PanelData | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [names, setNames] = useState<string[]>(["", ""]);
  const [sheet, setSheet] = useState<null | "add" | "pay">(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [method, setMethod] = useState<"CASH" | "UPI">("CASH");
  const [busy, setBusy] = useState(false);
  const [upi, setUpi] = useState<{ link: string; qr: string; upiId: string; amount: number } | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = async () => {
    try {
      const j = await (await fetch(`/billiard/api/public/game?tableQrId=${encodeURIComponent(tableQrId)}`)).json();
      if (j.success) {
        if (j.data.currency && CURRENCY_SYMBOL[j.data.currency]) setCurrency(j.data.currency);
        setData(j.data);
        if (j.data.game?.serverTime) setOffset(new Date(j.data.game.serverTime).getTime() - Date.now());
      }
    } catch {}
  };
  const active = !!data?.game;
  usePolling(load, active ? 5000 : 20000, { key: tableQrId });

  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);

  if (!data?.isGame || !data.table) return null;
  const table = data.table;
  const max = data.maxPlayers ?? 12;
  const game = data.game ? liveGame(data.game, now + offset) : null;

  const setCount = (n: number, limit = max) => {
    const c = Math.min(limit, Math.max(1, n));
    setNames(Array.from({ length: c }, (_, i) => names[i] ?? ""));
  };

  // Sab ne pay kar diya (owner ka OK baaki ho tab bhi) — table free, agla group shuru kar sake
  const apply = (g: GameView | null) => setData((d) => (d ? { ...d, game: g && ACTIVE_GAME_STATUSES.includes(g.status) ? g : null } : d));

  const start = async () => {
    setBusy(true);
    const d = await post({ action: "start", tableQrId, names: names.map((n) => n.trim() || null) });
    setBusy(false);
    if (!d.success) return toast.error(d.error || "Could not start");
    setDone(null);
    apply(d.data);
    if (d.data?.serverTime) setOffset(new Date(d.data.serverTime).getTime() - Date.now());
  };

  const add = async () => {
    if (!game) return;
    setBusy(true);
    const d = await post({ action: "add", tableQrId, gameId: game.id, names: names.map((n) => n.trim() || null) });
    setBusy(false);
    if (!d.success) return toast.error(d.error || "Could not add");
    toast.success("Player added — timer started");
    setSheet(null);
    apply(d.data);
  };

  // Payment preview — staff wale hisaab jaisa (minimum sirf aakhri payment pe)
  const unpaid = game?.players.filter((p) => !p.paymentId) ?? [];
  const targets = unpaid.filter((p) => picked.includes(p.id));
  const isFinal = targets.length > 0 && targets.length === unpaid.length;
  const play = isFinal && game ? game.dueNow : targets.reduce((a, p) => a + p.amount, 0);
  const topUp = isFinal && game ? minTopUp(game.playTotal, game.minCharge) : 0;
  const { tax, total } = withTax(round2(play + topUp), table.taxPercent);

  const pay = async () => {
    if (!game || targets.length === 0) return toast.error("Choose who is paying");
    setBusy(true);
    const d = await post({ action: "pay", tableQrId, gameId: game.id, playerIds: isFinal ? "ALL" : targets.map((p) => p.id), method });
    setBusy(false);
    if (!d.success) return toast.error(d.error || "Could not send");
    setSheet(null);
    apply(d.data.game);
    if (d.data.upi) setUpi({ ...d.data.upi, amount: d.data.amount });
    else setDone(`Please pay ${inr(d.data.amount)} in cash at the counter. Staff will confirm.`);
  };

  const pendingPays = game?.payments.filter((p) => p.status === "PENDING") ?? [];
  const elapsed = game?.startedAt ? now + offset - new Date(game.startedAt).getTime() : 0;

  return (
    <div className="rounded-3xl bg-gradient-to-br from-emerald-700 to-emerald-900 text-white p-5 shadow-lg">
      <div className="flex items-center justify-between mb-3">
        <p className="font-bold text-lg flex items-center gap-2">
          <CircleDot className="w-5 h-5" aria-hidden="true" /> {table.kindLabel} · {table.label}
        </p>
        {game && <span className="text-xs bg-white/15 rounded-full px-2 py-1">Game #{game.number}</span>}
      </div>
      <p className="text-sm text-emerald-100 mb-4">
        {pricingLabel(table)}
        {loserPays(table.mode) ? " · the loser pays" : " · shared by the players, charged by the minute"}
        {table.minCharge > 0 && table.mode !== "FRAME" ? ` · minimum ${inr(table.minCharge)} per game` : ""}
      </p>

      {done && (
        <p className="bg-white/15 rounded-xl p-3 text-sm mb-4 flex gap-2">
          <CircleCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /> {done}
        </p>
      )}

      {!game && (
        <div className="bg-white text-gray-900 rounded-2xl p-4">
          <p className="font-semibold mb-2">How many players?</p>
          <div className="flex items-center gap-3 mb-3">
            <button type="button" onClick={() => setCount(names.length - 1)} aria-label="Fewer players" className="w-11 h-11 rounded-xl border text-xl font-bold">−</button>
            <span className="text-2xl font-bold w-10 text-center" aria-live="polite">{names.length}</span>
            <button type="button" onClick={() => setCount(names.length + 1)} aria-label="More players" className="w-11 h-11 rounded-xl border text-xl font-bold">+</button>
          </div>
          <p className="text-sm text-gray-600 mb-2">Names (optional)</p>
          <div className="space-y-2 mb-4">
            {names.map((n, i) => (
              <input key={i} value={n} maxLength={40} onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Player ${i + 1}`} aria-label={`Player ${i + 1} name`} className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm" />
            ))}
          </div>
          <button onClick={start} disabled={busy} className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50">
            {busy ? "Starting…" : "Start game"}
          </button>
          {data.needsApproval && <p className="text-xs text-gray-500 mt-2">Staff will start your timer.</p>}
        </div>
      )}

      {game?.status === "PENDING" && (
        <p className="bg-white/15 rounded-xl p-3 text-sm flex gap-2">
          <Hourglass className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /> Waiting for staff to start your timer ({game.players.length} player{game.players.length === 1 ? "" : "s"}). You are not charged until then.
        </p>
      )}

      {game && game.status !== "PENDING" && (
        <>
          {game.status === "RUNNING" && (
            <>
              <p className="text-4xl font-bold tabular-nums flex items-center gap-2">
                <Clock className="w-6 h-6" aria-hidden="true" /> {clockLabel(elapsed)}
              </p>
              <p className="text-xs text-emerald-200 mb-3">{game.mode === "FRAME" ? `${inr(game.frameRate ?? 0)} this frame` : `Table now ${inr(game.currentRate)}/hour`}</p>
            </>
          )}
          <ul className="bg-white/10 rounded-2xl divide-y divide-white/10 mb-3">
            {game.players.map((p) => (
              <li key={p.id} className="flex items-center justify-between px-3 py-2 text-sm">
                <span className={p.running ? "" : "text-emerald-200"}>
                  {p.label} · {durationLabel(p.minutes)}
                  {p.paymentStatus === "PAID" && " · paid"}
                  {p.paymentStatus === "PENDING" && " · confirming"}
                </span>
                <span className="font-semibold tabular-nums">{inr(p.amount)}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-baseline justify-between mb-1">
            <span className="text-sm text-emerald-100">To pay now</span>
            <span className="text-2xl font-bold">{inr(game.dueNow + (game.dueNow > 0 ? game.topUpNow : 0))}</span>
          </div>
          {game.topUpNow > 0 && game.dueNow > 0 && <p className="text-xs text-emerald-200 mb-3">Includes {inr(game.topUpNow)} to reach the {inr(game.minCharge)} minimum</p>}

          {pendingPays.map((p) => (
            <p key={p.id} className="bg-amber-400/20 border border-amber-300/40 rounded-xl p-3 text-sm mb-3 flex gap-2">
              <Hourglass className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /> {inr(p.amount)} by {p.method === "UPI" ? "UPI" : "cash"} — waiting for staff to confirm
            </p>
          ))}

          {game.status === "RUNNING" && (
            <div className="grid grid-cols-2 gap-2 mt-3">
              <button
                onClick={() => {
                  setNames([""]);
                  setSheet("add");
                }}
                className="h-12 rounded-xl bg-white/15 hover:bg-white/25 font-semibold flex items-center justify-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" /> Add player
              </button>
              <button
                onClick={() => {
                  setPicked(unpaid.map((p) => p.id));
                  setMethod(data.upiEnabled ? "UPI" : "CASH");
                  setSheet("pay");
                }}
                disabled={unpaid.length === 0}
                className="h-12 rounded-xl bg-white text-emerald-800 font-semibold disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <Wallet className="w-4 h-4" aria-hidden="true" /> Pay
              </button>
            </div>
          )}
        </>
      )}

      {sheet && game && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setSheet(null)}>
          <div role="dialog" aria-modal="true" className="bg-white text-gray-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-lg">{sheet === "add" ? "Add player" : "Pay for the game"}</h2>
              <button onClick={() => setSheet(null)} aria-label="Close" className="w-9 h-9 rounded-lg hover:bg-gray-100 flex items-center justify-center"><X className="w-4 h-4" aria-hidden="true" /></button>
            </div>

            {sheet === "add" ? (
              <>
                <div className="flex items-center gap-3 mb-3">
                  <button type="button" onClick={() => setCount(names.length - 1, Math.max(1, max - game.players.filter((p) => p.running).length))} aria-label="Fewer" className="w-11 h-11 rounded-xl border text-xl font-bold">−</button>
                  <span className="text-2xl font-bold w-10 text-center">{names.length}</span>
                  <button type="button" onClick={() => setCount(names.length + 1, Math.max(1, max - game.players.filter((p) => p.running).length))} aria-label="More" className="w-11 h-11 rounded-xl border text-xl font-bold">+</button>
                </div>
                <div className="space-y-2 mb-4">
                  {names.map((n, i) => (
                    <input key={i} value={n} maxLength={40} onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`New player ${i + 1} (optional)`} className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm" />
                  ))}
                </div>
                <p className="text-xs text-gray-500 mb-4">
                  {loserPays(game.mode)
                    ? "They join this game."
                    : `Their timer starts now. Table rate becomes ${inr(tableRate(game.players.filter((p) => p.running).length + names.length, game))}/hour, shared by everyone playing.`}
                </p>
                <button onClick={add} disabled={busy} className="w-full h-12 rounded-xl bg-emerald-600 text-white font-semibold disabled:opacity-50">{busy ? "Adding…" : "Add"}</button>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-500 mb-3">Who is paying? Their timer stops now; the others keep playing.</p>
                <div className="space-y-2 mb-3">
                  {unpaid.map((p) => (
                    <label key={p.id} className={`flex items-center gap-3 border rounded-xl px-3 py-2.5 ${picked.includes(p.id) ? "border-emerald-600 bg-emerald-50" : ""}`}>
                      <input type="checkbox" checked={picked.includes(p.id)} onChange={() => setPicked((x) => (x.includes(p.id) ? x.filter((i) => i !== p.id) : [...x, p.id]))} className="w-4 h-4" />
                      <span className="flex-1">{p.label} <span className="text-xs text-gray-500">· {durationLabel(p.minutes)}</span></span>
                      <span className="font-semibold">{inr(p.amount)}</span>
                    </label>
                  ))}
                </div>
                {unpaid.length > 1 && (
                  <button type="button" onClick={() => setPicked(unpaid.map((p) => p.id))} className="text-sm text-emerald-700 font-semibold mb-4">Everyone (full payment)</button>
                )}
                <div className={`grid ${data.upiEnabled ? "grid-cols-2" : "grid-cols-1"} gap-2 mb-4`}>
                  {data.upiEnabled && (
                    <button type="button" aria-pressed={method === "UPI"} onClick={() => setMethod("UPI")} className={`h-11 rounded-xl border font-semibold flex items-center justify-center gap-1.5 ${method === "UPI" ? "bg-emerald-600 text-white border-emerald-600" : ""}`}>
                      <Smartphone className="w-4 h-4" aria-hidden="true" /> UPI
                    </button>
                  )}
                  <button type="button" aria-pressed={method === "CASH"} onClick={() => setMethod("CASH")} className={`h-11 rounded-xl border font-semibold ${method === "CASH" ? "bg-emerald-600 text-white border-emerald-600" : ""}`}>
                    Cash at counter
                  </button>
                </div>
                <div className="rounded-xl bg-gray-50 p-3 text-sm space-y-1 mb-4">
                  <div className="flex justify-between"><span>Play ({targets.length})</span><span>{inr(play)}</span></div>
                  {topUp > 0 && <div className="flex justify-between text-amber-700"><span>Minimum game charge</span><span>+{inr(topUp)}</span></div>}
                  {tax > 0 && <div className="flex justify-between"><span>GST {table.taxPercent}%</span><span>{inr(tax)}</span></div>}
                  <div className="flex justify-between font-bold text-base border-t pt-1"><span>Total</span><span>{inr(total)}</span></div>
                </div>
                <button onClick={pay} disabled={busy || targets.length === 0} className="w-full h-12 rounded-xl bg-emerald-600 text-white font-semibold disabled:opacity-50">
                  {busy ? "Sending…" : `Pay ${inr(total)}`}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {upi && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setUpi(null)}>
          <div role="dialog" aria-modal="true" className="bg-white text-gray-900 w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 text-center" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-bold text-lg mb-1">Pay {inr(upi.amount)} by UPI</h2>
            <p className="text-sm text-gray-500 mb-3">Scan with any UPI app, or tap the button on this phone.</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={upi.qr} alt="UPI QR code" className="mx-auto w-56 h-56" />
            <p className="text-xs text-gray-500 mt-1">{upi.upiId}</p>
            <a href={upi.link} className="mt-4 block h-12 leading-[3rem] rounded-xl bg-emerald-600 text-white font-semibold">Open UPI app</a>
            <p className="text-xs text-gray-500 mt-3">After paying, show the staff — they will confirm.</p>
            <button onClick={() => setUpi(null)} className="mt-3 text-sm text-gray-600">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
