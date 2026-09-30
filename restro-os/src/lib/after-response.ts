import { after } from "next/server";

// Kaam response bhejne ke BAAD chalao (jaise push notifications) — customer ko uska wait na karna pade.
// Request ke bahar call hua (script/test) toh turant background mein chala do.
export function afterResponse(task: () => Promise<unknown>) {
  try {
    after(task);
  } catch {
    void task().catch((err) => console.error("Background task error:", err));
  }
}
