"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Camera, Plus, X } from "lucide-react";
import { idPhotoDataUrl } from "@/lib/hotel/photo";
import { STAFF_ID_PHOTOS } from "@/lib/hotel/id-photos";

// Ek request mein sab photos milake — server (Vercel) 4.5 MB tak leta hai
const MAX_TOTAL_CHARS = 4_000_000;

// Front desk — guest ki ID ki photo (aage + peeche). Phone pe camera ya gallery, chhoti karke data URL.
export function IdPhotoPicker({
  photos,
  onChange,
  max = STAFF_ID_PHOTOS,
  disabled,
}: {
  photos: string[];
  onChange: (photos: string[]) => void;
  max?: number;
  disabled?: boolean;
}) {
  const [reading, setReading] = useState(false);

  const add = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    if (files.some((f) => !f.type.startsWith("image/"))) return toast.error("Please choose photos only");
    const room = max - photos.length;
    if (files.length > room) toast.error(`You can add up to ${max} ID photos`);
    setReading(true);
    try {
      const next = [...photos];
      for (const f of files.slice(0, room)) {
        const url = await idPhotoDataUrl(f, 1000, 0.72);
        if (next.reduce((n, p) => n + p.length, 0) + url.length > MAX_TOTAL_CHARS) {
          toast.error("These photos are too large together. Please add fewer photos.");
          break;
        }
        next.push(url);
      }
      onChange(next);
    } catch {
      toast.error("Could not read this photo. Please try another one.");
    } finally {
      setReading(false);
    }
  };

  return (
    <div>
      {photos.length > 0 && (
        <div className="mt-1 grid grid-cols-3 sm:grid-cols-4 gap-2">
          {photos.map((p, i) => (
            <div key={i} className="relative rounded-lg border overflow-hidden bg-gray-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p} alt={`ID photo ${i + 1}`} className="w-full h-24 object-cover" />
              <button
                type="button"
                onClick={() => onChange(photos.filter((_, j) => j !== i))}
                disabled={disabled}
                aria-label={`Remove ID photo ${i + 1}`}
                className="absolute right-1 top-1 w-7 h-7 rounded-full bg-white/90 border flex items-center justify-center text-gray-700"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
      {photos.length < max && (
        <label
          className={`mt-1 flex items-center justify-center gap-2 h-12 rounded-xl border-2 border-dashed text-sm font-medium border-[#9CC4F0] text-[#1558B0] ${
            disabled || reading ? "opacity-60" : "cursor-pointer hover:bg-[#F2F7FD]"
          }`}
        >
          {photos.length ? <Plus className="w-4 h-4" aria-hidden="true" /> : <Camera className="w-4 h-4" aria-hidden="true" />}
          {reading ? "Reading photo…" : photos.length ? "Add back side / another photo" : "Take or upload ID photo"}
          <input type="file" accept="image/*" multiple onChange={add} disabled={disabled || reading} className="hidden" />
        </label>
      )}
    </div>
  );
}
