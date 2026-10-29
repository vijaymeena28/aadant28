// "Kal ki tayari" notification ke samay — Settings dropdown aur cron dono yahi use karte hain (IST ghanta)
export const PREP_HOURS = [18, 19, 20, 21, 22, 23, 0, 6, 7, 8, 9, 10];

// Raat 12 aur subah wale = aaj ki tayari; shaam wale = kal ki
export const isMorningHour = (h: number) => h < 12;

export function prepHourLabel(h: number) {
  const t = `${((h + 11) % 12) + 1}:00 ${h < 12 ? "AM" : "PM"}`;
  return isMorningHour(h) ? `${t} — today's prep` : `${t} — tomorrow's prep`;
}

// Is waqt (IST ghanta) ye restaurant bhejne layak hai? Chune ghante pe, ya chhoote toh thodi der baad tak
// (Vercel ka roz ek baar wala cron raat 10 baje shaam ke chhoote hue bhi bhej deta hai).
// Din ka hisaab (daily report) — raat 9 se 2 baje; 12–2 = pichhle din ka hisaab
export const REPORT_HOURS = [21, 22, 23, 0, 1, 2];
export function reportHourLabel(h: number) {
  return `${((h + 11) % 12) + 1}:00 ${h < 12 ? "AM" : "PM"}${h < 12 ? " (after midnight)" : ""}`;
}

export function prepDue(hour: number, nowHour: number) {
  if (isMorningHour(hour)) return nowHour >= hour && nowHour <= hour + 3;
  return nowHour >= hour && nowHour <= 23;
}
