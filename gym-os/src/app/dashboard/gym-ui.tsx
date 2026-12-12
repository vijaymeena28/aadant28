"use client";

import { useEffect, type ReactNode } from "react";
import { MessageCircle, X } from "lucide-react";
import { STATUS_LABEL, waLink } from "@/lib/gym-shared";
import { clearPrefetched, peekCache, putCache, rememberPrefetch, takePrefetched } from "@/lib/page-cache";

// Gym dashboard ke chhote saajhe tukde — WhatsApp button, status badge, modal, card

// Member ka personal link — aadant28.in/gym/m/<token> (dev pe localhost)
export function portalUrl(token: string) {
  if (typeof window === "undefined") return `/gym/m/${token}`;
  return `${window.location.origin}/gym/m/${token}`;
}

export function WaButton({ phone, text, label = "WhatsApp", small }: { phone: string; text: string | (() => string); label?: string; small?: boolean }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        window.open(waLink(phone, typeof text === "function" ? text() : text), "_blank");
      }}
      className={`inline-flex items-center gap-1 rounded-lg bg-[#25D366]/10 text-[#128C4B] font-semibold hover:bg-[#25D366]/20 transition ${small ? "px-2 py-1 text-xs" : "px-3 py-1.5 text-sm"}`}
      title="Send on WhatsApp"
    >
      <MessageCircle className={small ? "w-3.5 h-3.5" : "w-4 h-4"} />
      {label}
    </button>
  );
}

export function StatusBadge({ status, daysLeft }: { status: string; daysLeft?: number | null }) {
  const s = STATUS_LABEL[status] ?? STATUS_LABEL.NO_PLAN;
  let extra = "";
  if (status === "ACTIVE" && daysLeft != null) extra = daysLeft === 0 ? " · ends today" : ` · ${daysLeft}d left`;
  if (status === "EXPIRED" && daysLeft != null) extra = ` · ${-daysLeft}d ago`;
  const urgent = status === "ACTIVE" && daysLeft != null && daysLeft <= 7;
  return (
    <span className={`inline-block text-[11px] font-bold rounded-full px-2 py-0.5 whitespace-nowrap ${urgent ? "bg-orange-50 text-orange-700" : s.tone}`}>
      {s.label}
      {extra}
    </span>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        className={`bg-white w-full ${wide ? "sm:max-w-2xl" : "sm:max-w-md"} rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white border-b px-5 py-3 flex items-center justify-between">
          <h2 className="font-bold text-gray-900">{title}</h2>
          <button onClick={onClose} className="p-1 text-gray-500" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Card({ title, action, children, className = "" }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`bg-white rounded-xl border border-gray-200 ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
          {title && <h2 className="font-semibold text-gray-900">{title}</h2>}
          {action}
        </div>
      )}
      <div className="px-4 pb-4">{children}</div>
    </div>
  );
}

export const inputCls = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]/30 focus:border-[#1E6FD9]";
export const btnPrimary = "inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold hover:bg-[#1558B0] disabled:opacity-50 transition";
export const btnSoft = "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gray-100 text-gray-700 text-sm font-medium hover:bg-gray-200 disabled:opacity-50 transition";

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-gray-600 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-gray-400 mt-0.5">{hint}</span>}
    </label>
  );
}

// fetch + JSON + galti ka sandesh
async function send<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(`/gym/api/gym/${url}`, {
    ...init,
    headers: init?.json !== undefined ? { "Content-Type": "application/json" } : init?.headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) throw new Error(json.error || "Something went wrong");
  return json.data as T;
}

// GET ka jawab yaad (page dobara khule toh peekApi se turant dikhe). Pehle se mangwaya (prefetchApi) ho toh wahi —
// sirf ek baar, taaza (20 sec) ho tab. Kuch bhi badla (POST/PATCH/DELETE) toh pehle se mangwaya sab hata do.
export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  if ((init?.method || "GET").toUpperCase() !== "GET") {
    clearPrefetched();
    return send<T>(url, init);
  }
  let data: T;
  const early = takePrefetched<T>(url);
  if (early) {
    try {
      data = await early;
    } catch {
      data = await send<T>(url, init);
    }
  } else {
    data = await send<T>(url, init);
  }
  putCache(`api:${url}`, data);
  return data;
}

// Sidebar link pe ungli/mouse aate hi us page ka data mangwa lo — click tak aadha raasta ho chuka
export function prefetchApi(url: string) {
  rememberPrefetch(url, () => {
    const p = send(url);
    p.catch(() => {});
    return p;
  });
}

// Pichhli baar ka data (isi tab mein) — khaali dhaanche ki jagah turant dikhao, naya peeche se aa jaata hai
export function peekApi<T>(url: string): T | null {
  return peekCache<T>(`api:${url}`) ?? null;
}
