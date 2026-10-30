"use client";

import { useState } from "react";
import { toast } from "sonner";
import { BedDouble, Pencil, Trash2 } from "lucide-react";
import { confirmDialog, promptDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { peekCache, putCache } from "@/lib/page-cache";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { ROOM_STATUS, api, btnPrimary, btnSoft, inr, input, type RoomStatus } from "@/lib/hotel/ui";
import { RatesChangeDialog, UndoRatesChange } from "./price-change";

interface RoomType {
  id: string;
  name: string;
  baseRate: number;
  maxAdults: number;
  maxChildren: number;
  extraBedRate: number;
  weekendRate: number | null;
  // Meal plan — har guest har raat (khaali = plan nahi)
  cpRate: number | null;
  mapRate: number | null;
  apRate: number | null;
  amenities: string[];
  description: string | null;
}
interface Room {
  id: string;
  number: string;
  floor: string | null;
  status: RoomStatus;
  roomTypeId: string;
}
interface Data {
  roomTypes: RoomType[];
  rooms: Room[];
}

const AMENITIES = ["AC", "Wi-Fi", "TV", "Geyser", "Balcony", "Mini fridge", "Breakfast", "Room service"];
// Room type ke meal plan — " · CP +₹300 · MAP +₹600/guest"
const mealText = (t: { cpRate: number | null; mapRate: number | null; apRate: number | null }) => {
  const parts = [t.cpRate != null && `CP +${inr(t.cpRate)}`, t.mapRate != null && `MAP +${inr(t.mapRate)}`, t.apRate != null && `AP +${inr(t.apRate)}`].filter(Boolean);
  return parts.length ? ` · ${parts.join(" · ")}/guest` : "";
};

const emptyType = { name: "", baseRate: "", weekendRate: "", maxAdults: "2", maxChildren: "1", extraBedRate: "0", cpRate: "", mapRate: "", apRate: "", amenities: [] as string[], description: "" };

// Room types (rate) + rooms (number, floor) — hotel ka setup
export default function RoomsSetupPage() {
  const [data, setData] = useState<Data | null>(() => peekCache<Data>("hotel-rooms") ?? null);
  const [typeForm, setTypeForm] = useState(emptyType);
  const [editingType, setEditingType] = useState<string | null>(null);
  const [showTypeForm, setShowTypeForm] = useState(false);
  const [roomForm, setRoomForm] = useState({ roomTypeId: "", numbers: "", floor: "" });
  const [saving, setSaving] = useState(false);
  const [showRates, setShowRates] = useState(false);
  const [ratesKey, setRatesKey] = useState(0);

  const load = async () => {
    const r = await api<Data>("/hotel/api/rooms");
    if (r.ok) {
      setData(r.data);
      putCache("hotel-rooms", r.data);
      setRoomForm((f) => (f.roomTypeId || !r.data.roomTypes[0] ? f : { ...f, roomTypeId: r.data.roomTypes[0].id }));
    }
  };
  usePolling(load, 60000);

  const openNewType = () => {
    setEditingType(null);
    setTypeForm(emptyType);
    setShowTypeForm(true);
  };
  const openEditType = (t: RoomType) => {
    setEditingType(t.id);
    setTypeForm({
      name: t.name,
      baseRate: String(t.baseRate),
      weekendRate: t.weekendRate == null ? "" : String(t.weekendRate),
      cpRate: t.cpRate == null ? "" : String(t.cpRate),
      mapRate: t.mapRate == null ? "" : String(t.mapRate),
      apRate: t.apRate == null ? "" : String(t.apRate),
      maxAdults: String(t.maxAdults),
      maxChildren: String(t.maxChildren),
      extraBedRate: String(t.extraBedRate),
      amenities: t.amenities,
      description: t.description ?? "",
    });
    setShowTypeForm(true);
  };

  const saveType = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body = { ...typeForm, ...(editingType ? { roomTypeId: editingType } : {}) };
    const r = await api("/hotel/api/room-types", editingType ? "PATCH" : "POST", body);
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(editingType ? "Room type updated" : "Room type added");
    setShowTypeForm(false);
    load();
  };

  const deleteType = async (t: RoomType) => {
    if (!(await confirmDialog(`Delete room type "${t.name}"?`))) return;
    const r = await api(`/hotel/api/room-types?roomTypeId=${t.id}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    load();
  };

  const addRooms = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const r = await api<{ added: number }>("/hotel/api/rooms", "POST", roomForm);
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(`${r.data.added} room${r.data.added === 1 ? "" : "s"} added`);
    setRoomForm((f) => ({ ...f, numbers: "" }));
    load();
  };

  const editRoom = async (room: Room) => {
    const number = await promptDialog("Room number", room.number);
    if (number === null) return;
    const floor = await promptDialog("Floor (leave empty if none)", room.floor ?? "");
    if (floor === null) return;
    const r = await api("/hotel/api/rooms", "PATCH", { roomId: room.id, number: number.trim() || room.number, floor });
    if (!r.ok) return toast.error(r.error);
    load();
  };

  const moveRoom = async (room: Room, roomTypeId: string) => {
    const r = await api("/hotel/api/rooms", "PATCH", { roomId: room.id, roomTypeId });
    if (!r.ok) return toast.error(r.error);
    load();
  };

  const deleteRoom = async (room: Room) => {
    if (!(await confirmDialog(`Delete room ${room.number}?`))) return;
    const r = await api(`/hotel/api/rooms?roomId=${room.id}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    load();
  };

  if (!data) return <PageSkeleton />;

  const toggleAmenity = (a: string) =>
    setTypeForm((f) => ({ ...f, amenities: f.amenities.includes(a) ? f.amenities.filter((x) => x !== a) : [...f.amenities, a] }));

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Rooms & rates</h1>
      <p className="text-gray-500 mb-6">Add room types with their rate, then add room numbers under each type</p>

      {/* Room types */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-semibold text-gray-900">1. Room types</h2>
          {!showTypeForm && (
            <div className="flex flex-wrap gap-2">
              {data.roomTypes.length > 0 && <button onClick={() => setShowRates(true)} className={btnSoft}>Change rates</button>}
              <button onClick={openNewType} className={btnPrimary}>+ Add room type</button>
            </div>
          )}
        </div>

        <UndoRatesChange refreshKey={ratesKey} onDone={load} />

        {showTypeForm && (
          <form onSubmit={saveType} className="border rounded-xl p-4 mb-4 bg-gray-50/60 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-sm font-medium text-gray-700">
                Name *
                <input className={`${input} mt-1`} value={typeForm.name} onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })} placeholder="Deluxe AC" required maxLength={60} />
              </label>
              <label className="text-sm font-medium text-gray-700">
                Rate per night (₹, without GST) *
                <input className={`${input} mt-1`} type="number" min={0} inputMode="decimal" value={typeForm.baseRate} onChange={(e) => setTypeForm({ ...typeForm, baseRate: e.target.value })} placeholder="2500" required />
              </label>
              <label className="text-sm font-medium text-gray-700">
                Weekend rate per night (₹)
                <input className={`${input} mt-1`} type="number" min={0} inputMode="decimal" value={typeForm.weekendRate} onChange={(e) => setTypeForm({ ...typeForm, weekendRate: e.target.value })} placeholder="Same as normal" />
              </label>
              <label className="text-sm font-medium text-gray-700">
                Max adults
                <input className={`${input} mt-1`} type="number" min={1} max={20} value={typeForm.maxAdults} onChange={(e) => setTypeForm({ ...typeForm, maxAdults: e.target.value })} />
              </label>
              <label className="text-sm font-medium text-gray-700">
                Max children
                <input className={`${input} mt-1`} type="number" min={0} max={20} value={typeForm.maxChildren} onChange={(e) => setTypeForm({ ...typeForm, maxChildren: e.target.value })} />
              </label>
              <label className="text-sm font-medium text-gray-700">
                Extra bed per night (₹)
                <input className={`${input} mt-1`} type="number" min={0} value={typeForm.extraBedRate} onChange={(e) => setTypeForm({ ...typeForm, extraBedRate: e.target.value })} />
              </label>
              {/* Meal plans — har guest har raat ka extra; khaali = woh plan nahi */}
              <div className="sm:col-span-2 grid grid-cols-3 gap-3">
                <p className="col-span-3 text-sm font-medium text-gray-700 -mb-2">Meal plans — extra per guest per night (leave empty if you don&apos;t offer it)</p>
                {([["cpRate", "CP · breakfast"], ["mapRate", "MAP · breakfast + 1 meal"], ["apRate", "AP · all meals"]] as const).map(([k, label]) => (
                  <label key={k} className="text-xs font-medium text-gray-600">
                    {label} (₹)
                    <input className={`${input} mt-1`} type="number" min={0} inputMode="decimal" value={typeForm[k]} onChange={(e) => setTypeForm({ ...typeForm, [k]: e.target.value })} placeholder="Not offered" />
                  </label>
                ))}
              </div>
              <label className="text-sm font-medium text-gray-700">
                Short description
                <input className={`${input} mt-1`} value={typeForm.description} onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })} placeholder="King bed, city view" maxLength={300} />
              </label>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700 mb-1.5">Amenities</p>
              <div className="flex flex-wrap gap-2">
                {Array.from(new Set([...AMENITIES, ...typeForm.amenities])).map((a) => (
                  <button
                    type="button"
                    key={a}
                    onClick={() => toggleAmenity(a)}
                    aria-pressed={typeForm.amenities.includes(a)}
                    className={`px-3 py-1.5 rounded-full border text-xs font-medium ${typeForm.amenities.includes(a) ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white hover:bg-gray-50"}`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button disabled={saving} className={btnPrimary}>{saving ? "Saving..." : editingType ? "Save changes" : "Add room type"}</button>
              <button type="button" onClick={() => setShowTypeForm(false)} className={btnSoft}>Cancel</button>
            </div>
            {editingType && <p className="text-xs text-gray-500">A new rate applies to new bookings only. Existing bookings keep their rate.</p>}
          </form>
        )}

        {data.roomTypes.length === 0 ? (
          !showTypeForm && <p className="text-sm text-gray-500">No room types yet. Example: Standard Non-AC ₹1,200, Deluxe AC ₹2,500.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.roomTypes.map((t) => {
              const count = data.rooms.filter((r) => r.roomTypeId === t.id).length;
              return (
                <div key={t.id} className="border rounded-xl p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 truncate">{t.name}</p>
                      <p className="text-lg font-bold text-[#1558B0]">{inr(t.baseRate)}<span className="text-xs font-normal text-gray-500"> / night</span></p>
                      {t.weekendRate != null && <p className="text-xs text-indigo-700">Weekend {inr(t.weekendRate)}</p>}
                    </div>
                    <div className="flex">
                      <button onClick={() => openEditType(t)} className="w-9 h-9 rounded-lg hover:bg-gray-100 flex items-center justify-center" aria-label={`Edit ${t.name}`}><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => deleteType(t)} className="w-9 h-9 rounded-lg hover:bg-red-50 text-red-600 flex items-center justify-center" aria-label={`Delete ${t.name}`}><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {t.maxAdults} adults · {t.maxChildren} children{t.extraBedRate > 0 ? ` · extra bed ${inr(t.extraBedRate)}` : ""} · {count} room{count === 1 ? "" : "s"}
                    {mealText(t)}
                  </p>
                  {t.amenities.length > 0 && <p className="text-xs text-gray-600 mt-1">{t.amenities.join(" · ")}</p>}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Rooms jodo */}
      {data.roomTypes.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
          <h2 className="font-semibold text-gray-900 mb-1">2. Add rooms</h2>
          <p className="text-xs text-gray-500 mb-3">Add many at once: <b>101-110</b> or <b>101, 102, 105</b></p>
          <form onSubmit={addRooms} className="grid sm:grid-cols-[1fr_1fr_8rem_auto] gap-3">
            <select className={input} value={roomForm.roomTypeId} onChange={(e) => setRoomForm({ ...roomForm, roomTypeId: e.target.value })} aria-label="Room type">
              {data.roomTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <input className={input} value={roomForm.numbers} onChange={(e) => setRoomForm({ ...roomForm, numbers: e.target.value })} placeholder="Room numbers, e.g. 101-110" aria-label="Room numbers" required />
            <input className={input} value={roomForm.floor} onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })} placeholder="Floor" aria-label="Floor" maxLength={20} />
            <button disabled={saving} className={btnPrimary}>+ Add</button>
          </form>
        </div>
      )}

      {/* Rooms list */}
      {data.rooms.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <BedDouble className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          <p className="text-gray-500">No rooms yet.</p>
        </div>
      ) : (
        data.roomTypes.map((t) => {
          const rooms = data.rooms.filter((r) => r.roomTypeId === t.id);
          if (!rooms.length) return null;
          return (
            <div key={t.id} className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
              <h3 className="font-semibold text-gray-900 mb-3">{t.name} <span className="text-sm font-normal text-gray-500">({rooms.length})</span></h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {rooms.map((room) => (
                  <div key={room.id} className="border rounded-xl p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-gray-900">{room.number}</span>
                      <span className={`text-[10px] font-semibold rounded-full px-1.5 py-0.5 ${ROOM_STATUS[room.status].badge}`}>{ROOM_STATUS[room.status].label}</span>
                    </div>
                    <p className="text-xs text-gray-500 mb-2">{room.floor ? `Floor ${room.floor}` : "No floor"}</p>
                    {data.roomTypes.length > 1 && (
                      <select value={room.roomTypeId} onChange={(e) => moveRoom(room, e.target.value)} className="w-full text-xs border rounded-lg px-1 h-8 mb-1" aria-label={`Type for room ${room.number}`}>
                        {data.roomTypes.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                      </select>
                    )}
                    <div className="flex justify-end">
                      <button onClick={() => editRoom(room)} className="w-9 h-9 rounded-lg hover:bg-gray-100 flex items-center justify-center" aria-label={`Edit room ${room.number}`}><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => deleteRoom(room)} className="w-9 h-9 rounded-lg hover:bg-red-50 text-red-600 flex items-center justify-center" aria-label={`Delete room ${room.number}`}><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })
      )}

      {showRates && (
        <RatesChangeDialog
          roomTypes={data.roomTypes}
          onClose={() => setShowRates(false)}
          onDone={() => {
            setShowRates(false);
            setRatesKey((k) => k + 1);
            load();
          }}
        />
      )}
    </div>
  );
}
