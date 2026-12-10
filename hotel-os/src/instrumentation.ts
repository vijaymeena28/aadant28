// Server shuru hote hi ek baar chalta hai (Next.js) — yahan sirf zod ke galti-message zod 3 jaise set karte hain
export async function register() {
  const { setupZodMessages } = await import("./lib/zod-messages");
  setupZodMessages();
}
