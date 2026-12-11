import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, randomUUID } from "crypto";
import { del, list, put } from "@vercel/blob";
import { db } from "@/lib/db";
import { blobConfigured } from "@/lib/menu-images";

// Guest ki ID photo (Aadhaar wagairah) — database mein nahi, Vercel Blob mein, aur taale (AES-256-GCM) ke saath.
// Blob ka link kisi ko mil bhi jaaye toh sirf ulti-seedhi bytes milti hain; chaabi sirf server ke paas hai.
// Chaabi PAYMENT_ENCRYPTION_KEY se banti hai — usko kabhi mat badlo, warna Blob wali photo khulengi nahi.
// Database (aur uske har backup / copy) mein sirf Blob ka pata (blobUrl). Blob ya chaabi na ho (laptop) → pehle
// jaisa database mein (data). Purani database wali photo roz ka cron thodi thodi Blob mein le jaata hai.

const ROOT = "hotel-id/";
const MAGIC = Buffer.from("AID1");
const DAY_MS = 86_400_000;

// Har database ka apna folder — laptop (dev database) aur live ek hi Blob store use karein toh bhi roz ki safai
// sirf apne database ki photo dekhe; laptop se chali safai live ki photo kabhi na hataye
function folder() {
  let id = "local";
  try {
    const u = new URL(process.env.DATABASE_URL || "");
    id = createHash("sha256").update(`${u.hostname}${u.pathname}`).digest("hex").slice(0, 12);
  } catch {}
  return `${ROOT}${id}/`;
}

function photoKey(): Buffer | null {
  const raw = process.env.PAYMENT_ENCRYPTION_KEY;
  if (!raw) return null;
  const master = Buffer.from(raw, "base64");
  if (master.length !== 32) return null;
  // Payment secrets wali chaabi se alag chaabi — ek ka kaam doosre mein na aaye
  return Buffer.from(hkdfSync("sha256", master, Buffer.alloc(0), "aadant28 hotel id photo v1", 32));
}

// Format: "AID1" + iv (12) + tag (16) + band photo
function seal(data: Buffer, key: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]);
}

function unseal(sealed: Buffer, key: Buffer) {
  if (sealed.length < 32 || !sealed.subarray(0, 4).equals(MAGIC)) throw new Error("Not a sealed ID photo");
  const decipher = createDecipheriv("aes-256-gcm", key, sealed.subarray(4, 16));
  decipher.setAuthTag(sealed.subarray(16, 32));
  return Buffer.concat([decipher.update(sealed.subarray(32)), decipher.final()]);
}

// Pata hamare Blob store ka aur ID photo folder ka hai? (koi bahar ka link na khole)
function isOwnIdPhotoUrl(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com") && u.pathname.startsWith(`/${ROOT}`);
  } catch {
    return false;
  }
}

async function upload(data: Buffer, key: Buffer) {
  // Naam ka andaza na lage — random naam + Blob ka random hissa
  const r = await put(`${folder()}${randomUUID()}.bin`, seal(data, key), {
    access: "public",
    contentType: "application/octet-stream",
    addRandomSuffix: true,
  });
  return r.url;
}

type Decoded = { mimeType: string; data: Buffer; guestIndex: number };
export type StoredIdPhoto = { mimeType: string; guestIndex: number; data: Buffer | null; blobUrl: string | null };

// Save se pehle — har photo Blob mein (taale ke saath). Blob kaam na kare toh database mein rakho (guest ki booking
// kabhi na ruke); console.error = admin ko alert email. Save fail ho toh Blob mein bachi photo roz ki safai hatati hai.
export async function storeIdPhotos(docs: Decoded[]): Promise<StoredIdPhoto[]> {
  const inDb = () => docs.map((d) => ({ mimeType: d.mimeType, guestIndex: d.guestIndex, data: d.data, blobUrl: null }));
  if (!docs.length || !blobConfigured()) return inDb();
  const key = photoKey();
  if (!key) {
    console.error("ID photos: PAYMENT_ENCRYPTION_KEY is missing, so guest ID photos are kept in the database");
    return inDb();
  }
  try {
    const urls = await Promise.all(docs.map((d) => upload(d.data, key)));
    return docs.map((d, i) => ({ mimeType: d.mimeType, guestIndex: d.guestIndex, data: null, blobUrl: urls[i] }));
  } catch (err) {
    console.error("ID photo upload to Blob failed, kept in the database:", err);
    return inDb();
  }
}

// Staff ko dikhane ke liye — Blob wali laake taala kholo; purani (database wali) seedhe
export async function readIdPhoto(doc: { data: Uint8Array | null; blobUrl: string | null }): Promise<Uint8Array> {
  if (!doc.blobUrl) {
    if (!doc.data) throw new Error("ID photo has no data");
    return doc.data;
  }
  const key = photoKey();
  if (!key) throw new Error("PAYMENT_ENCRYPTION_KEY is not set");
  if (!isOwnIdPhotoUrl(doc.blobUrl)) throw new Error("Not an ID photo address of this app");
  const res = await fetch(doc.blobUrl, { cache: "no-store" });
  if (!res.ok) throw new Error(`ID photo download failed (${res.status})`);
  return new Uint8Array(unseal(Buffer.from(await res.arrayBuffer()), key));
}

// Photo Blob se bhi hatao. Fail ho toh roz ki safai baad mein hata degi
export async function deleteIdPhotoBlobs(urls: (string | null | undefined)[]) {
  const own = urls.filter((u): u is string => !!u && isOwnIdPhotoUrl(u));
  if (!own.length || !blobConfigured()) return;
  try {
    await del(own);
  } catch (err) {
    console.error("ID photo delete from Blob failed (the daily cleanup will retry):", err);
  }
}

// Purani photo (database mein) — roz thodi thodi Blob mein (taale ke saath), database se hat jaati hai
export async function moveOldIdPhotos(limit = 100) {
  const key = photoKey();
  if (!blobConfigured() || !key) return 0;
  let moved = 0;
  while (moved < limit) {
    const docs = await db.guestDocument.findMany({
      where: { blobUrl: null, NOT: { data: null } },
      select: { id: true, data: true },
      orderBy: { id: "asc" },
      take: Math.min(10, limit - moved),
    });
    if (!docs.length) break;
    for (const d of docs) {
      const url = await upload(Buffer.from(d.data!), key);
      // Beech mein photo hat gayi (30 din wali safai / staff ne hataayi) toh Blob wali bhi hatao
      const { count } = await db.guestDocument.updateMany({ where: { id: d.id, blobUrl: null }, data: { blobUrl: url, data: null } });
      if (!count) await deleteIdPhotoBlobs([url]);
      moved++;
    }
  }
  return moved;
}

// Blob mein aisi photo jiska database mein record nahi (save fail hua, ya booking / account hat gaya) — 1 din purani ho
// toh hatao. Sirf is database ka folder dekhta hai.
export async function sweepOrphanIdPhotos(minAgeMs = DAY_MS, maxPages = 20) {
  if (!blobConfigured()) return 0;
  const before = Date.now() - minAgeMs;
  let cursor: string | undefined;
  let removed = 0;
  for (let page = 0; page < maxPages; page++) {
    const res = await list({ prefix: folder(), cursor, limit: 1000 });
    const old = res.blobs.filter((b) => new Date(b.uploadedAt).getTime() < before);
    if (old.length) {
      const known = await db.guestDocument.findMany({ where: { blobUrl: { in: old.map((b) => b.url) } }, select: { blobUrl: true } });
      const keep = new Set(known.map((k) => k.blobUrl));
      const orphans = old.map((b) => b.url).filter((u) => !keep.has(u));
      if (orphans.length) {
        await del(orphans);
        removed += orphans.length;
      }
    }
    if (!res.hasMore || !res.cursor) break;
    cursor = res.cursor;
  }
  return removed;
}
