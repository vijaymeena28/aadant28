"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Clock, Hourglass, MoreVertical, Play, Printer, QrCode, UserMinus, UserPlus, Utensils, Wallet } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { ACTIVE_GAME_STATUSES, FREE_REMOVE_MINUTES, clockLabel, durationLabel, liveGame, loserPays, pricingLabel, round2, tableRate, type GameView } from "@/lib/game-calc";
import { Modal, PlayerNames, gameApi, inr, type BoardTable } from "./ui";
import { SettleDialog } from "./settle-dialog";

// Ek game table ka card — khali / QR se aaya (start karo) / chal raha / payment confirm baaki
export function TableCard({
  table,
  now,
  canDiscount,
  isOwner,
  maxPlayers,
  onChange,
}: {
  table: BoardTable;
  now: number;
  canDiscount: boolean;
  isOwner: boolean;
  maxPlayers: number;
  onChange: (game: GameView | null) => void;
}) {
  const [dialog, setDialog] = useState<null | "start" | "add" | "settle" | "full" | "more">(null);
  const [names, setNames] = useState<string[]>(["", ""]);
  const [busy, setBusy] = useState(false);
  const game = table.game ? liveGame(table.game, now) : null;
  // Frame / minute wali table — ek timer, khatam pe haarne wala deta hai
  const mode = game?.mode ?? table.mode;
  const simple = loserPays(mode);
  const frame = mode === "FRAME";
  const word = frame ? "frame" : "game";
  // Aaj pichhla game isi table pe tha toh wahi players pehle se (naam badal sakte hain)
  const openStart = () => {
    const last = table.lastNames?.length ? table.lastNames : null;
    setNames(last ? [...last] : ["", ""]);
    setDialog("start");
  };

  const run = async (body: object, ok?: string) => {
    setBusy(true);
    const d = await gameApi(body);
    setBusy(false);
    if (!d.success) {
      toast.error(d.error || "Something went wrong");
      return false;
    }
    if (ok) toast.success(ok);
    const g: GameView = d.data.game;
    // Sab ka hisaab ho gaya (owner ka OK baaki ho tab bhi) — table free
    onChange(ACTIVE_GAME_STATUSES.includes(g.status) ? g : null);
    return true;
  };

  const start = async () => {
    if (await run({ action: "start", tableId: table.id, names: names.map((n) => n.trim() || null) }, `${frame ? "Frame" : "Game"} started on ${table.label}`)) setDialog(null);
  };
  const add = async () => {
    if (await run({ action: "add", gameId: game!.id, names: names.map((n) => n.trim() || null) }, "Player added")) setDialog(null);
  };

  const pending = game?.payments.filter((p) => p.status === "PENDING") ?? [];
  const playing = game?.players.filter((p) => p.running) ?? [];
  const elapsed = game?.startedAt ? now - new Date(game.startedAt).getTime() : 0;
  const ranMinutes = Math.round(elapsed / 60_000);

  const tone = !game
    ? "border-gray-200"
    : game.status === "PENDING" || pending.length > 0
      ? "border-amber-400 ring-2 ring-amber-100"
      : "border-emerald-400";

  return (
    <div className={`bg-white rounded-2xl border-2 ${tone} p-4 flex flex-col`}>
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          <h3 className="font-bold text-lg text-gray-900 truncate">{table.label}</h3>
          <p className="text-xs text-gray-500">
            {table.kindLabel} · {pricingLabel(table)}{table.minCharge > 0 ? ` · min bill ${inr(table.minCharge)}` : ""}
          </p>
        </div>
        {game ? (
          <span className={`shrink-0 text-xs font-semibold px-2 py-1 rounded-full ${game.status === "RUNNING" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
            #{game.number} · {game.status === "PENDING" ? "Waiting" : game.status === "BILLING" ? "Payment" : "Playing"}
          </span>
        ) : (
          <span className="shrink-0 text-xs font-semibold px-2 py-1 rounded-full bg-gray-100 text-gray-600">Free</span>
        )}
      </div>

      {!game && (
        <button onClick={openStart} className="mt-auto h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold">
          {frame ? (table.lastNames?.length ? "Next frame" : "Start frame") : "Start game"}
        </button>
      )}

      {game?.status === "PENDING" && (
        <div className="mt-auto">
          <p className="text-sm text-amber-800 bg-amber-50 rounded-lg p-2 mb-3 flex items-center gap-2">
            <Hourglass className="w-4 h-4 shrink-0" aria-hidden="true" />
            {game.players.length} player{game.players.length === 1 ? "" : "s"} asked to start from the QR
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button disabled={busy} onClick={() => run({ action: "approve", gameId: game.id }, "Timer started")} className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50">
              Start timer
            </button>
            <button disabled={busy} onClick={async () => (await confirmDialog("Cancel this game request?")) && run({ action: "cancel", gameId: game.id }, "Game cancelled")} className="h-11 rounded-xl border font-semibold hover:bg-gray-50 disabled:opacity-50">
              Cancel
            </button>
          </div>
        </div>
      )}

      {game && game.status !== "PENDING" && (
        <>
          {game.status === "RUNNING" && game.startedAt && (
            <>
              <p className="text-3xl font-bold tabular-nums text-gray-900 flex items-center gap-2">
                <Clock className="w-5 h-5 text-emerald-600" aria-hidden="true" />
                {clockLabel(elapsed)}
              </p>
              <p className="text-xs text-gray-500 mb-2">
                {frame
                  ? `${inr(game.frameRate ?? 0)} this frame · the loser pays`
                  : mode === "TABLE"
                    ? `${inr(round2(game.ratePerHour / 60))}/min · the loser pays`
                    : `Now ${inr(game.currentRate)}/hr for ${playing.length} player${playing.length === 1 ? "" : "s"}`}
              </p>
            </>
          )}
          <ul className="space-y-1.5 mb-3">
            {game.players.map((p) => (
              <li key={p.id} className="flex items-center justify-between text-sm">
                <span className={`min-w-0 truncate ${p.running ? "text-gray-900" : "text-gray-400"}`}>
                  <span className={`inline-block w-2 h-2 rounded-full mr-2 ${p.running ? "bg-emerald-500" : p.paymentStatus === "PAID" ? "bg-gray-300" : "bg-amber-400"}`} aria-hidden="true" />
                  {p.label}
                  {!simple && <span className="text-xs text-gray-500"> · {durationLabel(p.minutes)}</span>}
                  {p.paymentStatus === "PAID" && <span className="text-xs text-emerald-700"> · paid</span>}
                  {p.paymentStatus === "PENDING" && <span className="text-xs text-amber-700"> · OK pending</span>}
                  {p.paymentStatus === "UNPAID" && <span className="text-xs text-red-600"> · unpaid</span>}
                  {!p.running && !p.paymentId && <span className="text-xs text-amber-700"> · pay later</span>}
                </span>
                {/* Frame / minute table pe player ka alag hissa nahi dikhate — haarne wala pura deta hai */}
                {(!simple || p.paymentId) && <span className="font-medium tabular-nums">{inr(p.amount)}</span>}
              </li>
            ))}
          </ul>

          <div className="flex items-baseline justify-between border-t pt-2 mb-3">
            <span className="text-sm text-gray-600">Due now</span>
            <span className="text-xl font-bold">{inr(game.dueNow + game.topUpNow)}</span>
          </div>
          {game.topUpNow > 0 && game.dueNow > 0 && <p className="text-xs text-amber-700 -mt-2 mb-3">Includes {inr(game.topUpNow)} to reach the {inr(game.minCharge)} minimum</p>}
          {table.foodTotal > 0 && (
            <Link href="/dashboard/billing" className="text-xs text-gray-600 flex items-center gap-1 mb-3 hover:text-[#1E6FD9]">
              <Utensils className="w-3.5 h-3.5" aria-hidden="true" /> Food on this table: {inr(table.foodTotal)} →
            </Link>
          )}

          {/* QR payment ka OK upar "Payments to confirm" mein (game tables wala koi bhi staff) */}
          {pending.length > 0 && (
            <p className="text-xs text-amber-800 bg-amber-50 rounded-lg p-2 mb-3 flex items-center gap-1.5">
              <Hourglass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {inr(pending.reduce((a, p) => a + p.amount, 0))} paid from QR — waiting for OK under &quot;Payments to confirm&quot;
            </p>
          )}

          {game.status === "RUNNING" && simple && (
            <div className="mt-auto grid grid-cols-2 gap-2">
              <button onClick={() => setDialog("full")} disabled={game.players.every((p) => p.paymentId)} className="col-span-2 h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50">
                End {word} — who lost?
              </button>
              {mode === "TABLE" ? (
                <button
                  onClick={() => {
                    setNames([""]);
                    setDialog("add");
                  }}
                  className="h-10 rounded-xl border text-sm font-semibold hover:bg-gray-50 flex items-center justify-center gap-1.5"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" /> Add player
                </button>
              ) : (
                <span />
              )}
              <button onClick={() => setDialog("more")} className="h-10 rounded-xl border text-sm font-semibold hover:bg-gray-50 flex items-center justify-center gap-1.5">
                <MoreVertical className="w-4 h-4" aria-hidden="true" /> More
              </button>
            </div>
          )}

          {game.status === "RUNNING" && !simple && (
            <div className="mt-auto grid grid-cols-2 gap-2">
              <button onClick={() => setDialog("settle")} disabled={game.players.every((p) => p.paymentId)} className="h-11 rounded-xl border font-semibold hover:bg-gray-50 disabled:opacity-50 flex items-center justify-center gap-1.5">
                <Wallet className="w-4 h-4" aria-hidden="true" /> Settle players
              </button>
              <button onClick={() => setDialog("full")} disabled={game.players.every((p) => p.paymentId)} className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50">
                Full payment
              </button>
              <button
                onClick={() => {
                  setNames([""]);
                  setDialog("add");
                }}
                className="h-10 rounded-xl border text-sm font-semibold hover:bg-gray-50 flex items-center justify-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" /> Add player
              </button>
              <button onClick={() => setDialog("more")} className="h-10 rounded-xl border text-sm font-semibold hover:bg-gray-50 flex items-center justify-center gap-1.5">
                <MoreVertical className="w-4 h-4" aria-hidden="true" /> More
              </button>
            </div>
          )}
        </>
      )}

      {dialog === "start" && (
        <Modal title={`Start ${word} — ${table.label}`} onClose={() => setDialog(null)}>
          {table.lastNames?.length ? (
            <p className="text-xs text-gray-600 bg-gray-50 rounded-lg p-2 mb-3 flex items-center justify-between gap-2">
              <span>Same players as the last {word}. Change the names if needed.</span>
              <button type="button" onClick={() => setNames(["", ""])} className="text-[#1E6FD9] font-semibold shrink-0">Clear</button>
            </p>
          ) : null}
          <PlayerNames names={names} setNames={setNames} max={maxPlayers} />
          <p className="text-xs text-gray-500 mt-3">
            {frame
              ? `${inr(table.frameRate ?? 0)} per frame. When it ends, choose who lost — they pay.`
              : mode === "TABLE"
                ? `${inr(round2(table.ratePerHour / 60))} per minute for the table. When it ends, choose who lost — they pay.`
                : `Table rate: ${inr(tableRate(names.length, table))}/hr for ${names.length} player${names.length === 1 ? "" : "s"}, shared equally.`}
          </p>
          <button onClick={start} disabled={busy} className="mt-4 w-full h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold disabled:opacity-50">
            {busy ? "Starting…" : simple ? `Start ${word}` : `Start timer for ${names.length} player${names.length === 1 ? "" : "s"}`}
          </button>
        </Modal>
      )}

      {dialog === "add" && game && (
        <Modal title={`Add player — ${table.label}`} onClose={() => setDialog(null)}>
          <PlayerNames names={names} setNames={setNames} max={Math.max(1, maxPlayers - playing.length)} />
          {!simple && (
            <p className="text-xs text-gray-500 mt-3">
              Their timer starts now. Table rate becomes {inr(tableRate(playing.length + names.length, game))}/hr.
            </p>
          )}
          <button onClick={add} disabled={busy} className="mt-4 w-full h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold disabled:opacity-50">
            {busy ? "Adding…" : "Add"}
          </button>
        </Modal>
      )}

      {(dialog === "settle" || dialog === "full") && game && table.game && (
        <SettleDialog
          game={table.game}
          tableLabel={table.label}
          now={now}
          full={dialog === "full"}
          canDiscount={canDiscount}
          foodTotal={table.foodTotal}
          onClose={() => setDialog(null)}
          onDone={(g) => {
            setDialog(null);
            onChange(ACTIVE_GAME_STATUSES.includes(g.status) ? g : null);
            // Popup blocker await ke baad window.open rok deta hai — isliye button
            if (g.status === "CLOSED") {
              toast("Print the bill?", { action: { label: "Print", onClick: () => window.open(`/billiard/print/game/${g.id}`, "_blank") }, duration: 8000 });
            }
          }}
        />
      )}

      {dialog === "more" && game && (
        <Modal title={`More — ${table.label}`} onClose={() => setDialog(null)}>
          {playing.length > 0 && !simple && (
            <>
              <p className="text-sm font-medium text-gray-700 mb-1">Stop a timer, pay later</p>
              <p className="text-xs text-gray-500 mb-2">The player left but the group pays together at the end.</p>
              <div className="space-y-2 mb-5">
                {playing.map((p) => (
                  <button
                    key={p.id}
                    disabled={busy}
                    onClick={async () => (await run({ action: "stop", gameId: game.id, playerIds: [p.id] }, `${p.label} stopped`)) && setDialog(null)}
                    className="w-full flex items-center justify-between border rounded-xl px-3 h-11 text-sm hover:bg-gray-50 disabled:opacity-50"
                  >
                    <span className="flex items-center gap-2"><UserMinus className="w-4 h-4" aria-hidden="true" /> {p.label}</span>
                    <span className="text-gray-500">{durationLabel(p.minutes)} · {inr(p.amount)}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {/* Galti se ruka timer (ya QR se galat naam pe "Pay") — beech ka time bhi lagta hai */}
          {game.players.some((p) => !p.running && (!p.paymentId || p.paymentStatus === "PENDING")) && (
            <>
              <p className="text-sm font-medium text-gray-700 mb-1">Stopped by mistake?</p>
              <p className="text-xs text-gray-500 mb-2">Their timer carries on as if it never stopped.</p>
              <div className="space-y-2 mb-5">
                {game.players
                  .filter((p) => !p.running && (!p.paymentId || p.paymentStatus === "PENDING"))
                  .map((p) => (
                    <button
                      key={p.id}
                      disabled={busy}
                      onClick={async () =>
                        (p.paymentStatus !== "PENDING" || (await confirmDialog(`${p.label}'s QR payment will be removed and their timer restarts.`))) &&
                        (await run({ action: "resume", gameId: game.id, playerId: p.id }, `${p.label} playing again`)) &&
                        setDialog(null)
                      }
                      className="w-full flex items-center justify-between border rounded-xl px-3 h-11 text-sm hover:bg-gray-50 disabled:opacity-50"
                    >
                      <span className="flex items-center gap-2"><Play className="w-4 h-4" aria-hidden="true" /> Resume {p.label}</span>
                      <span className="text-gray-500">{durationLabel(p.minutes)}</span>
                    </button>
                  ))}
              </div>
            </>
          )}
          <p className="text-sm font-medium text-gray-700 mb-1">Added by mistake?</p>
          {!isOwner && <p className="text-xs text-gray-500 mb-2">After {FREE_REMOVE_MINUTES} minutes of play, only the owner can remove a player.</p>}
          <div className="space-y-2 mb-5">
            {game.players
              .filter((p) => !p.paymentId)
              .map((p) => {
                const locked = !isOwner && p.minutes > FREE_REMOVE_MINUTES;
                return (
                  <button
                    key={p.id}
                    disabled={busy || game.players.length <= 1 || locked}
                    onClick={async () => (await confirmDialog(`Remove ${p.label} from this game? Their ${durationLabel(p.minutes)} is not charged.`)) && (await run({ action: "remove", gameId: game.id, playerId: p.id }, "Player removed")) && setDialog(null)}
                    className="w-full flex items-center justify-between border rounded-xl px-3 h-11 text-sm text-red-600 hover:bg-red-50 disabled:opacity-40"
                  >
                    <span>Remove {p.label}</span>
                    <span className="text-gray-500">{locked ? "owner only" : durationLabel(p.minutes)}</span>
                  </button>
                );
              })}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <a href={`/billiard/print/game/${game.id}`} target="_blank" rel="noopener noreferrer" className="h-11 rounded-xl border text-sm font-semibold hover:bg-gray-50 flex items-center justify-center gap-1.5">
              <Printer className="w-4 h-4" aria-hidden="true" /> Print bill
            </a>
            <Link href="/dashboard/tables" className="h-11 rounded-xl border text-sm font-semibold hover:bg-gray-50 flex items-center justify-center gap-1.5">
              <QrCode className="w-4 h-4" aria-hidden="true" /> Table QR
            </Link>
          </div>
          {game.payments.length === 0 && (
            <>
              <button
                disabled={busy || (!isOwner && ranMinutes > FREE_REMOVE_MINUTES)}
                onClick={async () => (await confirmDialog(`Cancel this ${word}? No one is charged.`)) && (await run({ action: "cancel", gameId: game.id }, `${frame ? "Frame" : "Game"} cancelled`)) && setDialog(null)}
                className="mt-4 w-full h-11 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40"
              >
                Cancel {word}
              </button>
              {!isOwner && <p className="text-xs text-gray-500 text-center">After {FREE_REMOVE_MINUTES} minutes, only the owner can cancel. The owner sees every cancel in History.</p>}
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
