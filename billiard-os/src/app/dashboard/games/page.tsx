"use client";

import { useState } from "react";
import { CircleDot } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { peekCache, putCache } from "@/lib/page-cache";
import { GAME_PAY_LABEL, setCurrency, type GameView } from "@/lib/game-calc";
import { PageSkeleton } from "../page-skeleton";
import { inr, useServerClock, type BoardTable } from "./ui";
import { TableCard } from "./table-card";
import { DuesPanel, type Due } from "./dues-panel";
import { HistoryTab } from "./history-tab";
import { SetupTab } from "./setup-tab";

interface Board {
  canSetup: boolean;
  canDiscount: boolean;
  isOwner: boolean;
  canTakePay?: boolean;
  // Aaj ka sale dikhe? (owner ko hamesha; staff ko owner ki setting se)
  showSales: boolean;
  currency: string;
  needsApproval: boolean;
  maxPlayers: number;
  tables: BoardTable[];
  // QR payments jinpe owner ka OK baaki + nahi mila paisa
  dues: Due[];
  today: { total: number; byMethod: { method: string; amount: number; count: number }[] } | null;
  serverTime: string;
}

// Billiard — saari game tables live: timer, players, paisa; QR se aaye game/payment yahin confirm
export default function GamesPage() {
  const [board, setBoard] = useState<Board | null>(() => {
    const cached = peekCache<Board>("games") ?? null;
    if (cached) setCurrency(cached.currency);
    return cached;
  });
  const [tab, setTab] = useState<"live" | "history" | "setup">("live");
  const now = useServerClock(board?.serverTime);

  const load = async () => {
    try {
      const j = await (await fetch("/billiard/api/games")).json();
      if (j.success) {
        setCurrency(j.data.currency);
        setBoard(j.data);
        putCache("games", j.data);
        // Pehli baar — koi game table nahi toh seedha setup
        if (j.data.tables.length === 0 && j.data.canSetup) setTab((t) => (t === "live" ? "setup" : t));
      }
    } catch {}
  };
  // QR se naya game / payment jaldi dikhe — har 5 sec (tab chhupa ho toh band)
  usePolling(load, 5000);

  const updateGame = (tableId: string, game: GameView | null) => {
    setBoard((b) => (b ? { ...b, tables: b.tables.map((t) => (t.id === tableId ? { ...t, game } : t)) } : b));
    load();
  };

  if (!board) return <PageSkeleton />;

  const running = board.tables.filter((t) => t.game?.status === "RUNNING").length;
  const waiting = board.tables.filter((t) => t.game?.status === "PENDING").length + (board.dues ?? []).filter((d) => d.status === "PENDING").length;

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <CircleDot className="w-6 h-6 text-emerald-600" aria-hidden="true" /> Game tables
          </h1>
          <p className="text-sm text-gray-500">
            {running} playing · {board.tables.length - running} free
            {waiting > 0 && <span className="text-amber-700 font-semibold"> · {waiting} need your OK</span>}
          </p>
        </div>
        {board.today && (
          <div className="text-right">
            <p className="text-xs text-gray-500">Collected today</p>
            <p className="text-xl font-bold text-emerald-700">{inr(board.today.total)}</p>
            {board.today.byMethod.length > 0 && (
              <p className="text-xs text-gray-500">{board.today.byMethod.map((m) => `${GAME_PAY_LABEL[m.method] ?? m.method} ${inr(m.amount)}`).join(" · ")}</p>
            )}
          </div>
        )}
      </div>

      <div role="tablist" className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-5 w-fit">
        {(
          [
            ["live", "Live"],
            ["history", "History"],
            ...(board.canSetup ? ([["setup", "Setup"]] as const) : []),
          ] as const
        ).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`h-9 px-4 rounded-lg text-sm font-semibold ${tab === k ? "bg-white shadow-sm text-gray-900" : "text-gray-600"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "live" &&
        (board.tables.length === 0 ? (
          <p className="text-sm text-gray-500 bg-white border rounded-xl p-6 text-center">
            No game tables yet.{board.canSetup ? " Add them in Setup." : " Ask the owner to add them."}
          </p>
        ) : (
          <>
            <DuesPanel dues={board.dues ?? []} isOwner={board.isOwner} canTakePay={!!board.canTakePay} onChange={load} />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {board.tables.map((t) => (
                <TableCard key={t.id} table={t} now={now} canDiscount={board.canDiscount} isOwner={board.isOwner} maxPlayers={board.maxPlayers} onChange={(g) => updateGame(t.id, g)} />
              ))}
            </div>
          </>
        ))}
      {tab === "history" && <HistoryTab />}
      {tab === "setup" && board.canSetup && <SetupTab onSaved={load} />}
    </div>
  );
}
