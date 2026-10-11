"use client";

import { useCallback, useRef } from "react";

// Button dabate hi screen badle (server ka intezaar nahi). Jab tak server jawab na de, beech mein aaya
// purana poll data bhi yahi badlav dikhata hai. Galti hui toh end() + dobara load = asli haalat wapas.
export function usePendingPatches<T extends { id: string }>() {
  // null = list se hata do (jaise Ready hua order KOT se)
  const pending = useRef(new Map<string, Partial<T> | null>());

  const apply = useCallback((list: T[]): T[] => {
    if (!pending.current.size) return list;
    const out: T[] = [];
    for (const item of list) {
      const patch = pending.current.get(item.id);
      if (patch === null) continue;
      out.push(patch ? { ...item, ...patch } : item);
    }
    return out;
  }, []);

  const begin = useCallback((id: string, patch: Partial<T> | null) => {
    pending.current.set(id, patch);
  }, []);

  const end = useCallback((id: string) => {
    pending.current.delete(id);
  }, []);

  const isPending = useCallback((id: string) => pending.current.has(id), []);

  return { apply, begin, end, isPending };
}
