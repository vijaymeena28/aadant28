// Hotel pages ke common types / rang / labels
import { clearPrefetched, peekCache, putCache, rememberPrefetch, takePrefetched } from "@/lib/page-cache";

export type RoomStatus = "AVAILABLE" | "OCCUPIED" | "CLEANING" | "MAINTENANCE";
export type BookingStatus = "RESERVED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED" | "NO_SHOW";

export const ROOM_STATUS: Record<RoomStatus, { label: string; card: string; badge: string; dot: string }> = {
  AVAILABLE: { label: "Available", card: "border-green-200 bg-green-50/50", badge: "bg-green-100 text-green-800", dot: "bg-green-500" },
  OCCUPIED: { label: "Occupied", card: "border-blue-300 bg-blue-50", badge: "bg-blue-100 text-blue-800", dot: "bg-blue-500" },
  CLEANING: { label: "Cleaning", card: "border-amber-300 bg-amber-50", badge: "bg-amber-100 text-amber-900", dot: "bg-amber-500" },
  MAINTENANCE: { label: "Maintenance", card: "border-gray-300 bg-gray-100", badge: "bg-gray-200 text-gray-700", dot: "bg-gray-500" },
};

export const BOOKING_STATUS: Record<BookingStatus, { label: string; badge: string }> = {
  RESERVED: { label: "Reserved", badge: "bg-indigo-100 text-indigo-700" },
  CHECKED_IN: { label: "In house", badge: "bg-blue-100 text-blue-800" },
  CHECKED_OUT: { label: "Checked out", badge: "bg-green-100 text-green-800" },
  CANCELLED: { label: "Cancelled", badge: "bg-red-100 text-red-700" },
  NO_SHOW: { label: "No-show", badge: "bg-gray-200 text-gray-700" },
};

export const ID_TYPES: { value: string; label: string }[] = [
  { value: "AADHAAR", label: "Aadhaar" },
  { value: "DL", label: "Driving licence" },
  { value: "PASSPORT", label: "Passport" },
  { value: "VOTER", label: "Voter ID" },
  { value: "OTHER", label: "Other" },
];

export const SOURCES: { value: string; label: string }[] = [
  { value: "PHONE", label: "Phone" },
  { value: "WALK_IN", label: "Walk-in" },
  { value: "BOOKING_COM", label: "Booking.com" },
  { value: "MAKEMYTRIP", label: "MakeMyTrip" },
  { value: "GOIBIBO", label: "Goibibo" },
  { value: "AGODA", label: "Agoda" },
  { value: "ONLINE", label: "Online (other site)" },
  { value: "AGENT", label: "Travel agent" },
  { value: "QR", label: "QR (self booking)" },
  { value: "OTHER", label: "Other" },
];

export const PAY_METHODS = ["CASH", "UPI", "CARD", "OTHER"] as const;

export const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

// "2026-10-08" → "8 Oct"
export function shortDate(key: string) {
  const d = new Date(`${key}T00:00:00Z`);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function addDaysKey(key: string, n: number) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function nightsKey(checkIn: string, checkOut: string) {
  return Math.max(1, Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000));
}

export const input =
  "w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] focus:border-transparent text-sm bg-white";
export const btnPrimary =
  "px-4 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm transition";
export const btnSoft = "px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg text-sm transition";

// fetch + JSON — galti ho toh error message
type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function send<T>(url: string, method: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    return json.success ? { ok: true, data: json.data as T } : { ok: false, error: json.error || "Something went wrong" };
  } catch {
    return { ok: false, error: "Something went wrong. Check your internet." };
  }
}

// GET ka jawab yaad (page dobara khule toh peekApi se turant dikhe). Pehle se mangwaya (prefetchApi) ho toh wahi —
// sirf ek baar, taaza (20 sec) ho tab. Kuch bhi badla (POST/PATCH...) toh pehle se mangwaya sab hata do.
export async function api<T = unknown>(url: string, method = "GET", body?: unknown): Promise<ApiResult<T>> {
  if (method !== "GET") {
    clearPrefetched();
    return send<T>(url, method, body);
  }
  const r = (await takePrefetched<ApiResult<T>>(url)) ?? (await send<T>(url, method));
  if (r.ok) putCache(`api:${url}`, r.data);
  return r;
}

// Sidebar link pe ungli/mouse aate hi us page ka data mangwa lo — click tak aadha raasta ho chuka
export function prefetchApi(url: string) {
  rememberPrefetch(url, () => send(url, "GET"));
}

// Pichhli baar ka data (isi tab mein) — page skeleton ki jagah turant dikhao, naya peeche se
export function peekApi<T>(url: string): T | null {
  return peekCache<T>(`api:${url}`) ?? null;
}
