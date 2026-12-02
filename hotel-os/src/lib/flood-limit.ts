// Baadh (flood) se bachav — ek hi user / IP ek minute mein bahut zyada API requests bheje toh 429.
// Middleware mein chalta hai (har API se pehle), isliye database ko chhuta bhi nahi: ginti server ki memory mein.
// Ginti har server instance ki apni hai, isliye limit "lagbhag" hai — maqsad script se aati hazaaron requests rokna hai,
// aam kaam (dashboard har 5 sec refresh, kai tablet ek login pe) isse bahut neeche rehta hai.
// Login / order / payment jaisi nazuk APIs ki apni sakht limit alag hai (lib/rate-limit.ts, database mein).

const hits = new Map<string, { n: number; reset: number }>();

export function floodLimit(key: string, limit: number, windowMs = 60_000) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now >= h.reset) {
    // Memory saaf rakho
    if (hits.size > 20000) {
      hits.forEach((v, k) => {
        if (now >= v.reset) hits.delete(k);
      });
    }
    hits.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  h.n += 1;
  return h.n <= limit;
}

// Ek login se ek minute mein itni API requests (kai device ek hi login pe chal sakte hain)
export const USER_PER_MINUTE = 600;
// Bina login wali (guest / public) APIs — ek IP se ek minute mein (restaurant ke wifi pe sab guest ka IP ek hi hota hai)
export const PUBLIC_PER_MINUTE = 1200;
