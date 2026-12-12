// Dashboard pages ka aakhri data (browser memory mein) — page dobara khule toh turant dikhe,
// naya data peeche se aa ke update kare. Page reload pe khaali; logout/login pe saaf.

const cache = new Map<string, unknown>();

export function peekCache<T>(key: string): T | undefined {
  return cache.get(key) as T | undefined;
}

export function putCache(key: string, value: unknown) {
  cache.set(key, value);
}

// Pehle se mangwaya data (link pe hover) — sirf ek baar kaam aata hai, 20 sec tak taaza
const PREFETCH_MS = 20_000;
const prefetched = new Map<string, { at: number; promise: Promise<unknown> }>();

export function rememberPrefetch(key: string, load: () => Promise<unknown>) {
  const hit = prefetched.get(key);
  if (hit && Date.now() - hit.at < PREFETCH_MS) return;
  prefetched.set(key, { at: Date.now(), promise: load() });
}

export function takePrefetched<T>(key: string): Promise<T> | undefined {
  const hit = prefetched.get(key);
  if (!hit) return undefined;
  prefetched.delete(key);
  return Date.now() - hit.at < PREFETCH_MS ? (hit.promise as Promise<T>) : undefined;
}

export function clearPrefetched() {
  prefetched.clear();
}

export function clearPageCache() {
  cache.clear();
  prefetched.clear();
}
