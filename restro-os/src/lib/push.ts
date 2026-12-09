import webpush from "web-push";
import { db } from "@/lib/db";
import { rolesFor, type Section } from "@/lib/permissions";

// Web Push — browser band ho tab bhi staff ke phone pe notification
// Keys .env mein: VAPID_SUBJECT, VAPID_PRIVATE_KEY, NEXT_PUBLIC_VAPID_PUBLIC_KEY

let configured = false;

function setup() {
  if (configured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", publicKey, privateKey);
  configured = true;
  return true;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

// Restaurant ke un sab staff ko bhejo jinko orders dekhne ki permission hai
// (section diya ho toh sirf us section wale — jaise sales report sirf owner/manager ko)
// outletId diya ho toh sirf us branch ka staff + sab-branch wale (owner/manager)
export async function notifyRestaurant(restaurantId: string, payload: PushPayload, section: Section = "orders", outletId?: string) {
  if (!setup()) return;

  const members = await db.restaurantUser.findMany({
    where: {
      restaurantId,
      isActive: true,
      role: { in: rolesFor(section) },
      user: { isActive: true },
      ...(outletId ? { OR: [{ outletId: null }, { outletId }] } : {}),
    },
    select: { userId: true },
  });
  if (members.length === 0) return;

  const subs = await db.pushSubscription.findMany({
    where: { restaurantId, userId: { in: members.map((m) => m.userId) } },
  });

  const body = JSON.stringify(payload);

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        if (!isPushEndpoint(sub.endpoint)) return;
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          body,
          { TTL: 300, urgency: "high", timeout: 5000 }
        );
      } catch (err) {
        // Phone ne permission hata di / subscription expire — DB se hatao
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await db.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
        } else {
          console.error("Push send error:", status, (err as Error).message);
        }
      }
    })
  );
}

// Sirf asli push services ke link (Chrome/Android, Firefox, Safari/iPhone, Windows) — warna koi bhi apna "endpoint"
// daal ke server se kisi bhi andar ke address pe request bhijwa sakta tha
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /(^|\.)push\.apple\.com$/, /\.notify\.windows\.com$/];
export function isPushEndpoint(endpoint: string) {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}
