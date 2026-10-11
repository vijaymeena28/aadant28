"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Sparkle, Wrench } from "lucide-react";
import { promptDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { peekCache, putCache } from "@/lib/page-cache";
import { usePendingPatches } from "@/lib/optimistic";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { ROOM_STATUS, api, type RoomStatus } from "@/lib/hotel/ui";

interface Room {
  id: string;
  number: string;
  floor: string | null;
  status: RoomStatus;
  statusUpdatedAt: string;
  note: string | null;
  roomTypeId: string;
}
interface Data {
  roomTypes: { id: string; name: string }[];
  rooms: Room[];
}

function since(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m} min`;
  if (m < 60 * 24) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${Math.floor(m / 1440)} days`;
}

// Housekeeping — check-out ke baad room safai list mein; saaf hone pe "Ready"
export default function HousekeepingPage() {
  const [data, setData] = useState<Data | null>(() => peekCache<Data>("hotel-hk") ?? null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const pendingPatches = usePendingPatches<Room>();

  const load = async () => {
    const r = await api<Data>("/hotel/api/rooms");
    if (r.ok) {
      setData({ ...r.data, rooms: pendingPatches.apply(r.data.rooms) });
      putCache("hotel-hk", r.data);
    }
  };
  usePolling(load, 20000);

  const setStatus = async (room: Room, status: RoomStatus) => {
    let note: string | null | undefined;
    if (status === "MAINTENANCE" || status === "CLEANING") {
      note = await promptDialog(
        status === "MAINTENANCE" ? `What is wrong in room ${room.number}?` : `Note for room ${room.number} (optional)`,
        room.note ?? "",
        { confirmLabel: status === "MAINTENANCE" ? "Mark maintenance" : "Needs cleaning" }
      );
      if (note === null) return;
    }
    // Room turant sahi list mein chala jaaye — server peeche se; galti pe wapas
    setBusyId(room.id);
    pendingPatches.begin(room.id, { status, statusUpdatedAt: new Date().toISOString(), ...(note !== undefined ? { note } : {}) } as Partial<Room>);
    setData((d) => (d ? { ...d, rooms: pendingPatches.apply(d.rooms) } : d));
    const r = await api("/hotel/api/rooms/status", "POST", { roomId: room.id, status, note });
    pendingPatches.end(room.id);
    setBusyId(null);
    if (!r.ok) toast.error(r.error);
    else toast.success(`Room ${room.number}: ${ROOM_STATUS[status].label}`);
    load();
  };

  if (!data) return <PageSkeleton />;

  const typeName = (id: string) => data.roomTypes.find((t) => t.id === id)?.name ?? "";
  const cleaning = data.rooms.filter((r) => r.status === "CLEANING").sort((a, b) => a.statusUpdatedAt.localeCompare(b.statusUpdatedAt));
  const maintenance = data.rooms.filter((r) => r.status === "MAINTENANCE");
  const ready = data.rooms.filter((r) => r.status === "AVAILABLE");
  const occupied = data.rooms.filter((r) => r.status === "OCCUPIED").length;

  const card = (room: Room) => (
    <div key={room.id} className={`border-2 rounded-xl p-4 ${ROOM_STATUS[room.status].card}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xl font-bold text-gray-900">{room.number}</p>
          <p className="text-xs text-gray-500">{typeName(room.roomTypeId)}{room.floor ? ` · Floor ${room.floor}` : ""}</p>
        </div>
        <span className="text-[11px] text-gray-500">{since(room.statusUpdatedAt)}</span>
      </div>
      {room.note && <p className="text-sm bg-white/70 border rounded-lg p-2 mt-2">{room.note}</p>}
      <div className="grid gap-2 mt-3">
        <button
          disabled={busyId === room.id}
          onClick={() => setStatus(room, "AVAILABLE")}
          className="h-11 rounded-lg bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> {room.status === "MAINTENANCE" ? "Fixed · ready" : "Cleaned · ready"}
        </button>
        {room.status === "CLEANING" && (
          <button disabled={busyId === room.id} onClick={() => setStatus(room, "MAINTENANCE")} className="h-10 rounded-lg bg-white border text-sm font-medium inline-flex items-center justify-center gap-2">
            <Wrench className="w-4 h-4" aria-hidden="true" /> Report a problem
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Housekeeping</h1>
      <p className="text-gray-500 mb-4">Rooms go here after check-out. Mark them ready once cleaned.</p>

      <div className="flex flex-wrap gap-2 mb-6 text-sm">
        <span className="px-3 py-1.5 rounded-full bg-amber-100 text-amber-900 font-medium">{cleaning.length} to clean</span>
        <span className="px-3 py-1.5 rounded-full bg-gray-200 text-gray-700 font-medium">{maintenance.length} maintenance</span>
        <span className="px-3 py-1.5 rounded-full bg-green-100 text-green-800 font-medium">{ready.length} ready</span>
        <span className="px-3 py-1.5 rounded-full bg-blue-100 text-blue-800 font-medium">{occupied} occupied</span>
      </div>

      <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2"><Sparkle className="w-4 h-4 text-amber-600" aria-hidden="true" /> To clean</h2>
      {cleaning.length === 0 ? (
        <p className="text-sm text-gray-500 bg-white border rounded-xl p-4 mb-6">All rooms are clean.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">{cleaning.map(card)}</div>
      )}

      {maintenance.length > 0 && (
        <>
          <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2"><Wrench className="w-4 h-4 text-gray-600" aria-hidden="true" /> Maintenance</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">{maintenance.map(card)}</div>
        </>
      )}

      {ready.length > 0 && (
        <details className="bg-white rounded-xl border border-gray-200 p-4">
          <summary className="font-semibold text-gray-900 cursor-pointer">Ready rooms ({ready.length})</summary>
          <div className="flex flex-wrap gap-2 mt-3">
            {ready.map((r) => (
              <span key={r.id} className="inline-flex items-center gap-1 border rounded-lg pl-3 pr-1 h-10 text-sm">
                <b>{r.number}</b>
                <button onClick={() => setStatus(r, "CLEANING")} className="ml-1 px-2 h-8 rounded-md hover:bg-amber-50 text-amber-700 text-xs" title="Needs cleaning">Clean</button>
                <button onClick={() => setStatus(r, "MAINTENANCE")} className="px-2 h-8 rounded-md hover:bg-gray-100 text-gray-600 text-xs" title="Report a problem">Fix</button>
              </span>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
