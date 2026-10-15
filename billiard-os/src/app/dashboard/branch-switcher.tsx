"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Store } from "lucide-react";
import { clearPageCache } from "@/lib/page-cache";

// Sidebar — owner/manager ki branch badalne ka dropdown (ek hi branch ho toh nahi dikhta)
export function BranchSwitcher({ outlets, current, mini }: { outlets: { id: string; name: string }[]; current: { id: string; name: string } | null; mini?: boolean }) {
  const [busy, setBusy] = useState(false);
  if (!current || outlets.length < 2) return null;

  const change = async (id: string) => {
    if (id === current.id || busy) return;
    setBusy(true);
    try {
      const j = await (await fetch("/billiard/api/outlets/switch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ outletId: id }) })).json();
      if (!j.success) {
        toast.error(j.error || "Could not switch branch");
        setBusy(false);
        return;
      }
      // Purani branch ka data cache mein na rahe — poora dashboard naye sire se
      clearPageCache();
      window.location.href = "/billiard/dashboard";
    } catch {
      toast.error("Network problem — please try again");
      setBusy(false);
    }
  };

  if (mini) {
    return (
      <div className="px-3 mt-2" title={`Branch: ${current.name}`}>
        <span className="w-full h-9 rounded-lg bg-amber-50 text-amber-800 flex items-center justify-center">
          <Store className="w-4 h-4" aria-hidden="true" />
        </span>
      </div>
    );
  }
  return (
    <label className="px-3 mt-2 block" translate="no">
      <span className="sr-only">Branch</span>
      <span className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-2.5 h-10">
        <Store className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
        <select
          value={current.id}
          disabled={busy}
          onChange={(e) => change(e.target.value)}
          className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-amber-900 focus:outline-none disabled:opacity-60"
          aria-label="Switch branch"
        >
          {outlets.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </select>
      </span>
    </label>
  );
}
