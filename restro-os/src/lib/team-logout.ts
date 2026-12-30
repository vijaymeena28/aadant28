// Team / sales panel ka logout (browser) — team login + charon app mein khula demo. Baaki app ka demo unki apni cookie mein
// hota hai, isliye har app ko alag bolna padta hai. Apna asli business login ho toh use koi nahi chhoota.
export async function teamLogout() {
  await Promise.allSettled([
    fetch("/api/auth/team-logout", { method: "POST" }),
    ...["/hotel", "/billiard", "/gym"].map((b) => fetch(`${b}/api/auth/demo`, { method: "DELETE" })),
  ]);
}
