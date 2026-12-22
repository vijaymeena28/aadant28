"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { upload } from "@vercel/blob/client";
import { Camera, Copy, ExternalLink, ImageIcon, Star, Trash2 } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { PageSkeleton } from "../page-skeleton";
import { MAX_SOURCE_BYTES, isAllowedImage, resizeToFit } from "@/lib/image-resize";
import { SITE_ABOUT_MAX, SITE_CAPTION_MAX, SITE_TAGLINE_MAX, SITE_THEMES, SITE_THEME_KEYS, SITE_TIMINGS_MAX, siteNameProblem, type SiteThemeKey } from "@/lib/my-site-rules";

// My Website — restaurant ki apni site (aadant28.in/site/<name>). Naam, logo, address, menu apne aap; yahan sirf site ki
// apni jaankari aur photos. Abhi sirf preview wale restaurants ko dikhta hai (lib/site-preview.ts).
interface Photo {
  id: string;
  url: string;
  caption: string | null;
}
interface Site {
  saved: boolean;
  name: string;
  published: boolean;
  tagline: string;
  about: string;
  timings: string;
  mapUrl: string;
  coverUrl: string | null;
  theme: SiteThemeKey;
  tableBooking: boolean;
  takeaway: boolean;
  payAtPickup: boolean;
  tableDeposit: number;
  tableDepositMax: number;
  // Online payment (Razorpay) Payments screen mein juda hai ya nahi
  payReady: boolean;
  photos: Photo[];
  linkBase: string;
  maxPhotos: number;
  restaurantId: string;
  photoStorageReady: boolean;
  mainBranch: string | null;
  branches: number;
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function api<T = unknown>(url: string, method = "GET", body?: unknown): Promise<Result<T>> {
  try {
    const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    const j = await res.json().catch(() => null);
    if (!j?.success) return { ok: false, error: j?.error || "Something went wrong" };
    return { ok: true, data: j.data as T };
  } catch {
    return { ok: false, error: "Could not connect. Please check your internet." };
  }
}

const input = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const btnPrimary = "h-11 px-6 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold disabled:opacity-60";
const btnSoft = "px-4 py-2.5 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50";

export default function WebsitePage() {
  const [s, setS] = useState<Site | null>(null);
  const [off, setOff] = useState<string | null>(null);
  // Jo abhi live hai (save ho chuka) — link / "Open" isi se
  const [live, setLive] = useState<{ name: string; published: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    api<Site>("/api/site").then((r) => {
      if (!r.ok) return setOff(r.error);
      setS(r.data);
      setLive(r.data.saved ? { name: r.data.name, published: r.data.published } : null);
    });
  }, []);

  if (off) return <p className="max-w-xl text-gray-600">{off}</p>;
  if (!s) return <PageSkeleton />;

  const link = `${s.linkBase}${live?.name ?? s.name}`;
  const nameProblem = siteNameProblem(s.name.trim().toLowerCase());

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nameProblem) return toast.error(nameProblem);
    setSaving(true);
    const r = await api<{ name: string; published: boolean }>("/api/site", "PATCH", {
      name: s.name,
      published: s.published,
      tagline: s.tagline,
      about: s.about,
      timings: s.timings,
      mapUrl: s.mapUrl,
      coverUrl: s.coverUrl,
      tableBooking: s.tableBooking,
      theme: s.theme,
      takeaway: s.takeaway,
      payAtPickup: s.payAtPickup,
      tableDeposit: Number(s.tableDeposit) || 0,
    });
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    setLive(r.data);
    setS({ ...s, saved: true, name: r.data.name });
    toast.success(r.data.published ? "Saved. Your website is on." : "Saved. Your website is off.");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy. Please select the link and copy it.");
    }
  };

  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    const room = s.maxPhotos - s.photos.length;
    if (files.length > room) toast.error(`Only ${room} more photo${room === 1 ? "" : "s"} can be added (${s.maxPhotos} in all)`);
    setUploading(true);
    const added: Photo[] = [];
    for (const file of files.slice(0, room)) {
      if (!isAllowedImage(file)) {
        toast.error(`${file.name}: only JPG, PNG or WebP photos`);
        continue;
      }
      if (file.size > MAX_SOURCE_BYTES * 3) {
        toast.error(`${file.name}: this photo is too big (15 MB at most)`);
        continue;
      }
      try {
        const small = await resizeToFit(file, 1600);
        const blob = await upload(`site/${s.restaurantId}/photo.jpg`, small, { access: "public", handleUploadUrl: "/api/site/upload", contentType: "image/jpeg" });
        const r = await api<Photo>("/api/site/photos", "POST", { url: blob.url });
        if (r.ok) added.push(r.data);
        else toast.error(r.error);
      } catch (err) {
        toast.error(err instanceof Error && err.message ? `Photo upload failed: ${err.message}` : "Photo upload failed");
      }
    }
    setUploading(false);
    if (added.length) setS((cur) => (cur ? { ...cur, photos: [...cur.photos, ...added] } : cur));
  };

  const editCaption = async (id: string, caption: string) => {
    setS({ ...s, photos: s.photos.map((p) => (p.id === id ? { ...p, caption } : p)) });
    const r = await api("/api/site/photos", "PATCH", { id, caption });
    if (!r.ok) toast.error(r.error);
  };

  const removePhoto = async (p: Photo) => {
    if (!(await confirmDialog("Remove this photo from your website?", { confirmLabel: "Remove", danger: true }))) return;
    const r = await api(`/api/site/photos?id=${p.id}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    setS({ ...s, photos: s.photos.filter((x) => x.id !== p.id), coverUrl: s.coverUrl === p.url ? null : s.coverUrl });
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">My Website</h1>
        <p className="text-sm text-gray-500">Your restaurant&apos;s own web page. Guests see your menu, photos and address, and can ask for a table from it.</p>
      </div>

      <form onSubmit={save} className="space-y-5">
        <div className="bg-white rounded-xl border p-4 sm:p-5 space-y-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" checked={s.published} onChange={(e) => setS({ ...s, published: e.target.checked })} className="w-5 h-5 mt-0.5 accent-[#1E6FD9]" />
            <span>
              <span className="block font-semibold text-gray-900">Show my website</span>
              <span className="block text-xs text-gray-500">When this is off, the link shows &ldquo;not available&rdquo;. Save after you change it.</span>
            </span>
          </label>

          <div>
            <label htmlFor="site-name" className="block text-sm font-medium text-gray-700">Website address</label>
            <div className="mt-1 flex items-stretch rounded-lg border border-gray-300 overflow-hidden bg-white focus-within:ring-2 focus-within:ring-[#1E6FD9]">
              <span className="hidden sm:flex items-center px-3 bg-gray-50 text-xs text-gray-500 border-r whitespace-nowrap">{s.linkBase.replace(/^https?:\/\//, "")}</span>
              <input id="site-name" value={s.name} onChange={(e) => setS({ ...s, name: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })} maxLength={40} autoComplete="off" spellCheck={false}
                className="flex-1 min-w-0 px-3 py-2.5 text-sm focus:outline-none" placeholder="royal-rasoi" />
            </div>
            <p className={`mt-1 text-xs ${nameProblem ? "text-red-600" : "text-gray-500"}`}>
              {nameProblem ?? "Small letters, numbers and dashes. If you change it later, the old link stops working."}
            </p>
          </div>

          <div className="rounded-lg bg-[#F6FAFF] border border-[#D6E6FA] p-3">
            <p className="text-xs font-medium text-gray-500">Your link</p>
            <p className="text-sm font-medium text-gray-900 break-all">{link}</p>
            {live?.published ? (
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={copy} className={`${btnSoft} inline-flex items-center gap-1.5 !py-2`}><Copy className="w-4 h-4" aria-hidden="true" /> Copy link</button>
                <a href={link} target="_blank" rel="noopener noreferrer" className={`${btnSoft} inline-flex items-center gap-1.5 !py-2`}><ExternalLink className="w-4 h-4" aria-hidden="true" /> Open website</a>
              </div>
            ) : (
              <p className="mt-1 text-xs text-gray-500">Your website is off. Tick &ldquo;Show my website&rdquo; and save to open this link.</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border p-4 sm:p-5 space-y-4">
          <div>
            <label htmlFor="site-tagline" className="block text-sm font-medium text-gray-700">One line about your restaurant</label>
            <input id="site-tagline" className={`${input} mt-1`} value={s.tagline} onChange={(e) => setS({ ...s, tagline: e.target.value })} maxLength={SITE_TAGLINE_MAX} placeholder="Family restaurant with pure veg North Indian food" />
          </div>
          <div>
            <label htmlFor="site-about" className="block text-sm font-medium text-gray-700">About your restaurant</label>
            <textarea id="site-about" className={`${input} mt-1 min-h-32`} value={s.about} onChange={(e) => setS({ ...s, about: e.target.value })} maxLength={SITE_ABOUT_MAX}
              placeholder="What guests like about your place: the food, the seating, parking, parties, home delivery." />
            <p className="mt-1 text-xs text-gray-500 text-right">{s.about.length} / {SITE_ABOUT_MAX}</p>
          </div>
          <div>
            <label htmlFor="site-timings" className="block text-sm font-medium text-gray-700">Opening hours</label>
            <input id="site-timings" className={`${input} mt-1`} value={s.timings} onChange={(e) => setS({ ...s, timings: e.target.value })} maxLength={SITE_TIMINGS_MAX} placeholder="11 AM to 11 PM, all days" />
          </div>
          <div>
            <label htmlFor="site-map" className="block text-sm font-medium text-gray-700">Google Maps link</label>
            <input id="site-map" className={`${input} mt-1`} value={s.mapUrl} onChange={(e) => setS({ ...s, mapUrl: e.target.value })} maxLength={500} inputMode="url" placeholder="https://maps.app.goo.gl/…" />
            <p className="mt-1 text-xs text-gray-500">Open your restaurant in Google Maps, tap Share, copy the link and paste it here.</p>
          </div>
          <p className="text-xs text-gray-500 border-t pt-3">
            Restaurant name, logo, address, phone and WhatsApp come from <Link href="/dashboard/settings" className="text-[#1E6FD9] font-medium">Settings</Link>. Dishes and prices come from{" "}
            <Link href="/dashboard/menu" className="text-[#1E6FD9] font-medium">Menu</Link>.
            {s.branches > 1 && s.mainBranch ? ` Your website shows your main branch (${s.mainBranch}).` : ""}
          </p>
        </div>

        <fieldset className="bg-white rounded-xl border p-4 sm:p-5">
          <legend className="sr-only">Website colours</legend>
          <h2 className="font-semibold text-gray-900">Website colours</h2>
          <p className="text-xs text-gray-500">Choose the look of your website. Save to apply it.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SITE_THEME_KEYS.map((k) => {
              const t = SITE_THEMES[k];
              const on = s.theme === k;
              return (
                <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-sm font-medium text-gray-800 transition ${on ? "border-[#1E6FD9] bg-[#F6FAFF] ring-1 ring-[#1E6FD9]" : "border-gray-300 hover:bg-gray-50"}`}>
                  <input type="radio" name="site-theme" value={k} checked={on} onChange={() => setS({ ...s, theme: k })} className="sr-only" />
                  <span className="flex h-9 w-14 shrink-0 overflow-hidden rounded-md ring-1 ring-black/10" aria-hidden="true">
                    <span className="flex-[2]" style={{ backgroundColor: t.ink }} />
                    <span className="flex-1" style={{ backgroundColor: t.accent }} />
                    <span className="flex-1" style={{ backgroundColor: t.soft }} />
                  </span>
                  <span className="min-w-0 truncate">{t.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className="bg-white rounded-xl border p-4 sm:p-5">
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" checked={s.tableBooking} onChange={(e) => setS({ ...s, tableBooking: e.target.checked })} className="w-5 h-5 mt-0.5 accent-[#1E6FD9]" />
            <span>
              <span className="block font-semibold text-gray-900">Let guests ask for a table</span>
              <span className="block text-xs text-gray-500">
                Shows a &ldquo;Book a table&rdquo; form on your website. Each request comes to{" "}
                <Link href="/dashboard/reservations" className="text-[#1E6FD9] font-medium">Reservations</Link> under &ldquo;Website requests&rdquo;, and becomes a booking only when you confirm it.
              </span>
            </span>
          </label>
          {s.tableBooking && (
            <div className="mt-4 border-t pt-4">
              <label htmlFor="site-deposit" className="block font-semibold text-gray-900">Booking amount (optional)</label>
              <p className="text-xs text-gray-500">
                Keep 0 for free requests. If you set an amount, the guest pays it online and the table is booked at once, without your confirmation. The amount is not cut from the bill by itself, it shows on the reservation.
              </p>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-sm font-semibold text-gray-700">₹</span>
                <input
                  id="site-deposit"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={s.tableDepositMax}
                  step={1}
                  value={s.tableDeposit === 0 ? "" : s.tableDeposit}
                  placeholder="0"
                  onChange={(e) => setS({ ...s, tableDeposit: Math.max(0, Math.min(s.tableDepositMax, Math.floor(Number(e.target.value) || 0))) })}
                  className={`${input} max-w-[10rem]`}
                />
              </div>
              {s.tableDeposit > 0 && !s.payReady && (
                <p role="alert" className="mt-2 text-xs font-medium text-amber-800">Online payment is not connected, so guests will still send a free request. Connect Razorpay in Payments first.</p>
              )}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border p-4 sm:p-5">
          <h2 className="font-semibold text-gray-900">Online orders (takeaway)</h2>
          <p className="text-xs text-gray-500">Guests order from your menu on the website and collect it themselves. No home delivery.</p>
          <div className={`mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 ${s.payReady ? "border-green-200 bg-green-50" : "border-amber-200 bg-amber-50"}`}>
            <p className="text-sm text-gray-800">
              <span className="font-semibold">{s.payReady ? "Online payment: connected" : "Online payment: not connected"}</span>
              <span className="block text-xs text-gray-600">
                {s.payReady ? "The money goes straight to your own Razorpay account." : "Add your Razorpay Key ID and Secret in Payments. The money goes straight to your own account."}
              </span>
            </p>
            <Link href="/dashboard/payments" className={btnSoft}>{s.payReady ? "Open Payments" : "Connect Razorpay"}</Link>
          </div>
          <label className="mt-4 flex items-start gap-3 cursor-pointer">
            <input type="checkbox" checked={s.takeaway} onChange={(e) => setS({ ...s, takeaway: e.target.checked })} className="w-5 h-5 mt-0.5 accent-[#1E6FD9]" />
            <span>
              <span className="block font-semibold text-gray-900">Take parcel orders on my website</span>
              <span className="block text-xs text-gray-500">
                A paid order comes to <Link href="/dashboard/orders" className="text-[#1E6FD9] font-medium">Orders</Link> and the kitchen as a parcel order marked &ldquo;Website&rdquo;.
              </span>
            </span>
          </label>
          {s.takeaway && (
            <label className="mt-4 flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={s.payAtPickup} onChange={(e) => setS({ ...s, payAtPickup: e.target.checked })} className="w-5 h-5 mt-0.5 accent-[#1E6FD9]" />
              <span>
                <span className="block font-semibold text-gray-900">Also allow &ldquo;Pay at pickup&rdquo;</span>
                <span className="block text-xs text-gray-500">The order comes without payment. Keep this off if you worry about fake orders.</span>
              </span>
            </label>
          )}
          {s.takeaway && !s.payReady && !s.payAtPickup && (
            <p role="alert" className="mt-3 text-xs font-medium text-amber-800">Orders will not show on your website yet: connect online payment, or allow &ldquo;Pay at pickup&rdquo;.</p>
          )}
        </div>

        <div className="bg-white rounded-xl border p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-gray-900">Photos</h2>
              <p className="text-xs text-gray-500">{s.photos.length} of {s.maxPhotos}. Choose one as the big cover photo. Dish photos come from your menu.</p>
            </div>
            {s.photos.length < s.maxPhotos && s.photoStorageReady && (
              <label className={`${btnSoft} inline-flex items-center gap-1.5 cursor-pointer ${uploading ? "opacity-60 pointer-events-none" : ""}`}>
                <Camera className="w-4 h-4" aria-hidden="true" /> {uploading ? "Uploading…" : "Add photos"}
                <input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={addPhotos} disabled={uploading} className="hidden" />
              </label>
            )}
          </div>
          {!s.photoStorageReady && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">Photo upload is not set up on this server yet.</p>}
          {s.photos.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed py-8 text-center text-sm text-gray-500">
              <ImageIcon className="w-6 h-6 text-gray-400" aria-hidden="true" />
              No photos yet. Add photos of your seating, your front and your best dishes.
            </div>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {s.photos.map((p) => {
                const cover = s.coverUrl === p.url;
                return (
                  <li key={p.id} className={`rounded-lg border overflow-hidden ${cover ? "ring-2 ring-[#1E6FD9]" : ""}`}>
                    <div className="relative bg-gray-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt={p.caption || "Restaurant photo"} className="w-full h-40 object-cover" loading="lazy" />
                      {cover && <span className="absolute left-2 top-2 rounded-full bg-[#1E6FD9] px-2 py-0.5 text-xs font-semibold text-white">Cover</span>}
                      <button type="button" onClick={() => removePhoto(p)} aria-label="Remove photo" className="absolute right-2 top-2 w-8 h-8 rounded-full bg-white/95 border flex items-center justify-center text-gray-700 hover:text-red-600">
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="p-2.5 flex gap-2">
                      <input className={`${input} flex-1 min-w-0`} defaultValue={p.caption ?? ""} maxLength={SITE_CAPTION_MAX} placeholder="Caption (optional)" aria-label="Photo caption"
                        onBlur={(e) => { if ((e.target.value.trim() || null) !== (p.caption || null)) editCaption(p.id, e.target.value.trim()); }} />
                      <button type="button" onClick={() => setS({ ...s, coverUrl: cover ? null : p.url })} className={`${btnSoft} inline-flex items-center gap-1 whitespace-nowrap !px-3`}>
                        <Star className={`w-4 h-4 ${cover ? "fill-current text-[#1E6FD9]" : ""}`} aria-hidden="true" /> {cover ? "Cover" : "Use as cover"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-xs text-gray-500">Photos are saved as soon as you add them. The cover choice is saved with the Save button.</p>
        </div>

        <button type="submit" disabled={saving} className={btnPrimary}>{saving ? "Saving…" : "Save"}</button>
      </form>
    </div>
  );
}
