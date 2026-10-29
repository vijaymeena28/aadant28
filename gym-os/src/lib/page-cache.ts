// Dashboard pages ka aakhri data (browser memory mein) — page dobara khule toh turant dikhe,
// naya data peeche se aa ke update kare. Page reload pe khaali; logout/login pe saaf.

const cache = new Map<string, unknown>();

export function peekCache<T>(key: string): T | undefined {
  return cache.get(key) as T | undefined;
}

export function putCache(key: string, value: unknown) {
  cache.set(key, value);
}

export function clearPageCache() {
  cache.clear();
}
