import type { Instrumentation } from "next";

// Server shuru hote hi ek baar chalta hai (Next.js) — zod ke galti-message zod 3 jaise, aur galti par admin ko email (lib/alert.ts)
export async function register() {
  const { setupZodMessages } = await import("./lib/zod-messages");
  setupZodMessages();
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { watchServerErrors } = await import("./lib/alert");
    watchServerErrors();
  }
}

// Route / page ka crash jo kisi try-catch ne nahi pakda. Asli address nahi bhejte (usmein guest ka link token ho sakta hai) — sirf route ka naam.
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { alertAdmin, describeError } = await import("./lib/alert");
    await alertAdmin(`Crash in ${context.routePath}`, describeError(err), `${request.method} ${context.routePath} (${context.routeType})`);
  }
};
