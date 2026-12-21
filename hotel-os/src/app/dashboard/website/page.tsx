"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { upload } from "@vercel/blob/client";
import { Camera, Copy, ExternalLink, ImageIcon, Star, Trash2 } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { MAX_SOURCE_BYTES, isAllowedImage, resizeToFit } from "@/lib/image-resize";
import { api, btnPrimary, btnSoft, input } from "@/lib/hotel/ui";
import { SITE_ABOUT_MAX, SITE_CAPTION_MAX, SITE_TAGLINE_MAX, siteNameProblem } from "@/lib/hotel/site-rules";

// My Website — hotel ki apni site (aadant28.in/hotel/site/<name>). Naam, logo, rooms, rate apne aap; yahan sirf site ki
// apni jaankari aur photos. Abhi sirf preview wale hotels ko dikhta hai.
interface Photo {
  id: string;
  url: string;
  caption: string | null;
  roomTypeId: string | null;
}
interface Site {
  saved: boolean;
  name: string;
  published: boolean;
  tagline: string;
  about: string;
  mapUrl: string;
  coverUrl: string | null;
  photos: Photo[];
  roomTypes: { id: string; name: string }[];
  linkBase: string;
  maxPhotos: number;
  restaurantId: string;
  photoStorageReady: boolean;
  mainProperty: string | null;
  properties: number;
}

export default function WebsitePage() {
  const [s, setS] = useState<Site | null>(null);
  const [off, setOff] = useState<string | null>(null);
  // Jo abhi live hai (save ho chuka) — link / "Open" isi se
  const [live, setLive] = useState<{ name: string; published: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    api<Site>("/hotel/api/site").then((r) => {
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
    const r = await api<{ name: string; published: boolean }>("/hotel/api/site", "PATCH", {
      name: s.name,
      published: s.published,
      tagline: s.tagline,
      about: s.about,
      mapUrl: s.mapUrl,
      coverUrl: s.coverUrl,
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
        const blob = await upload(`site/${s.restaurantId}/photo.jpg`, small, { access: "public", handleUploadUrl: "/hotel/api/site/upload", contentType: "image/jpeg" });
        const r = await api<Photo>("/hotel/api/site/photos", "POST", { url: blob.url });
        if (r.ok) added.push(r.data);
        else toast.error(r.error);
      } catch (err) {
        toast.error(err instanceof Error && err.message ? `Photo upload failed: ${err.message}` : "Photo upload failed");
      }
    }
    setUploading(false);
    if (added.length) setS((cur) => (cur ? { ...cur, photos: [...cur.photos, ...added] } : cur));
  };

  const editPhoto = async (id: string, change: { caption?: string; roomTypeId?: string | null }) => {
    setS({ ...s, photos: s.photos.map((p) => (p.id === id ? { ...p, ...change } : p)) });
    const r = await api("/hotel/api/site/photos", "PATCH", { id, ...change });
    if (!r.ok) toast.error(r.error);
  };

  const removePhoto = async (p: Photo) => {
    if (!(await confirmDialog("Remove this photo from your website?", { confirmLabel: "Remove", danger: true }))) return;
    const r = await api(`/hotel/api/site/photos?id=${p.id}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    setS({ ...s, photos: s.photos.filter((x) => x.id !== p.id), coverUrl: s.coverUrl === p.url ? null : s.coverUrl });
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">My Website</h1>
        <p className="text-sm text-gray-500">Your hotel&apos;s own web page. Guests see your rooms, rates and photos, and send a booking request from it.</p>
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
                className="flex-1 min-w-0 px-3 py-2.5 text-sm focus:outline-none" placeholder="hotel-sunrise" />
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
            <label htmlFor="site-tagline" className="block text-sm font-medium text-gray-700">One line about your hotel</label>
            <input id="site-tagline" className={`${input} mt-1`} value={s.tagline} onChange={(e) => setS({ ...s, tagline: e.target.value })} maxLength={SITE_TAGLINE_MAX} placeholder="A calm family stay, 5 minutes from the railway station" />
          </div>
          <div>
            <label htmlFor="site-about" className="block text-sm font-medium text-gray-700">About your hotel</label>
            <textarea id="site-about" className={`${input} mt-1 min-h-32`} value={s.about} onChange={(e) => setS({ ...s, about: e.target.value })} maxLength={SITE_ABOUT_MAX}
              placeholder="What makes your hotel a good stay: the location, the rooms, food, parking, nearby places." />
            <p className="mt-1 text-xs text-gray-500 text-right">{s.about.length} / {SITE_ABOUT_MAX}</p>
          </div>
          <div>
            <label htmlFor="site-map" className="block text-sm font-medium text-gray-700">Google Maps link</label>
            <input id="site-map" className={`${input} mt-1`} value={s.mapUrl} onChange={(e) => setS({ ...s, mapUrl: e.target.value })} maxLength={500} inputMode="url" placeholder="https://maps.app.goo.gl/…" />
            <p className="mt-1 text-xs text-gray-500">Open your hotel in Google Maps, tap Share, copy the link and paste it here.</p>
          </div>
          <p className="text-xs text-gray-500 border-t pt-3">
            Hotel name, logo, address, phone, WhatsApp and check-in time come from <Link href="/dashboard/settings" className="text-[#1E6FD9] font-medium">Settings</Link>. Rooms and rates come from{" "}
            <Link href="/dashboard/rooms" className="text-[#1E6FD9] font-medium">Rooms &amp; rates</Link>.
            {s.properties > 1 && s.mainProperty ? ` Your website shows your main property (${s.mainProperty}).` : ""}
          </p>
        </div>

        <div className="bg-white rounded-xl border p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-gray-900">Photos</h2>
              <p className="text-xs text-gray-500">{s.photos.length} of {s.maxPhotos}. Choose one as the big cover photo, and mark room photos with their room type.</p>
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
              No photos yet. A website with photos gets many more bookings.
            </div>
          ) : (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {s.photos.map((p) => {
                const cover = s.coverUrl === p.url;
                return (
                  <li key={p.id} className={`rounded-lg border overflow-hidden ${cover ? "ring-2 ring-[#1E6FD9]" : ""}`}>
                    <div className="relative bg-gray-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt={p.caption || "Hotel photo"} className="w-full h-40 object-cover" loading="lazy" />
                      {cover && <span className="absolute left-2 top-2 rounded-full bg-[#1E6FD9] px-2 py-0.5 text-xs font-semibold text-white">Cover</span>}
                      <button type="button" onClick={() => removePhoto(p)} aria-label="Remove photo" className="absolute right-2 top-2 w-8 h-8 rounded-full bg-white/95 border flex items-center justify-center text-gray-700 hover:text-red-600">
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="p-2.5 space-y-2">
                      <input className={input} defaultValue={p.caption ?? ""} maxLength={SITE_CAPTION_MAX} placeholder="Caption (optional)" aria-label="Photo caption"
                        onBlur={(e) => { if ((e.target.value.trim() || null) !== (p.caption || null)) editPhoto(p.id, { caption: e.target.value.trim() }); }} />
                      <div className="flex gap-2">
                        <select className={`${input} flex-1 min-w-0`} value={p.roomTypeId ?? ""} aria-label="Where this photo shows" onChange={(e) => editPhoto(p.id, { roomTypeId: e.target.value || null })}>
                          <option value="">Gallery</option>
                          {s.roomTypes.map((t) => <option key={t.id} value={t.id}>Room: {t.name}</option>)}
                        </select>
                        <button type="button" onClick={() => setS({ ...s, coverUrl: cover ? null : p.url })} className={`${btnSoft} inline-flex items-center gap-1 whitespace-nowrap !px-3`}>
                          <Star className={`w-4 h-4 ${cover ? "fill-current text-[#1E6FD9]" : ""}`} aria-hidden="true" /> {cover ? "Cover" : "Use as cover"}
                        </button>
                      </div>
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
