"use client";

import { toast } from "sonner";
import { api } from "@/lib/hotel/ui";

// WhatsApp (free) — staff ke phone/PC pe WhatsApp khulta hai, message likha hua, bas Send
export type ShareKind = "confirm" | "reminder" | "welcome" | "bill" | "review";

export async function sendWhatsApp(bookingId: string, kind: ShareKind) {
  // Pehle khaali tab kholo (popup blocker), phir message aane pe usme WhatsApp
  const w = window.open("", "_blank");
  const r = await api<{ phone: string; text: string }>(`/hotel/api/bookings/${bookingId}/share?kind=${kind}`);
  if (!r.ok) {
    w?.close();
    toast.error(r.error);
    return false;
  }
  const url = `https://wa.me/91${r.data.phone}?text=${encodeURIComponent(r.data.text)}`;
  if (w) w.location.href = url;
  else window.location.href = url;
  return true;
}
