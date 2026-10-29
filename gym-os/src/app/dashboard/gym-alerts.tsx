"use client";

import { useRef } from "react";
import { toast } from "sonner";
import { usePolling } from "@/lib/use-polling";

// QR se aaye UPI payments (owner ko pakka karna hai) ki ginti — sidebar "Billing & Dues" pe laal badge.
// Nayi aaye toh chhota toast.
export function GymAlerts() {
  const last = useRef<number | null>(null);
  usePolling(async () => {
    const res = await fetch("/gym/api/gym/alerts").catch(() => null);
    if (!res?.ok) return;
    const json = await res.json();
    const n = Number(json?.data?.pendingPayments) || 0;
    window.dispatchEvent(new CustomEvent("restroos:pending", { detail: n }));
    if (last.current !== null && n > last.current) {
      toast.info("New UPI payment from a member — please confirm in Billing & Dues");
    }
    last.current = n;
  }, 30000);
  return null;
}
