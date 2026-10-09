// Server UTC mein chal sakta hai (Vercel), isliye "aaj" hamesha IST se decide karo
export const APP_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// IST ke hisaab se aaj ki date — "2026-09-28"
export function todayKey(now: Date = new Date()) {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// IST midnight as UTC Date — DB queries mein `createdAt >= startOfToday()`
export function startOfToday(now: Date = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - IST_OFFSET_MS);
}
