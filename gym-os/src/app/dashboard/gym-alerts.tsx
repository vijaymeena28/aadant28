"use client";

import { useRef } from "react";
import { toast } from "sonner";
import { usePolling } from "@/lib/use-polling";

// QR se aaye UPI payments (owner ko pakka karna hai) ki ginti — sidebar "Billing & Dues" pe laal badge.
// Nayi payment / nayi join request aaye toh chhota toast. Members page apni ginti "restroos:join-requests" se leta hai.
export function GymAlerts() {
  const last = useRef<{ pay: number; join: number } | null>(null);
  usePolling(async () => {
    const res = await fetch("/gym/api/gym/alerts").catch(() => null);
    if (!res?.ok) return;
    const json = await res.json();
    const n = Number(json?.data?.pendingPayments) || 0;
    const j = Number(json?.data?.joinRequests) || 0;
    window.dispatchEvent(new CustomEvent("restroos:pending", { detail: n }));
    window.dispatchEvent(new CustomEvent("restroos:join-requests", { detail: j }));
    if (last.current && n > last.current.pay) {
      toast.info("New UPI payment from a member — please confirm in Billing & Dues");
    }
    if (last.current && j > last.current.join) {
      toast.info("New join request — see Members → Join requests", { action: { label: "Open", onClick: () => (window.location.href = "/gym/dashboard/members/requests") } });
    }
    last.current = { pay: n, join: j };
  }, 30000);
  return null;
}
