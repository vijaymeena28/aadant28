"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CirclePlay, Plus, Trash2 } from "lucide-react";
import { MAX_TUTORIALS, TUTORIAL_BUSINESSES, youTubeId, type TutorialBusiness } from "@/lib/tutorial-videos";

const input = "w-full h-11 px-3 border rounded-lg text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
type Row = { title: string; url: string };
type Form = Record<TutorialBusiness, Row[]>;
const EMPTY: Form = { restaurant: [], hotel: [], billiard: [], gym: [] };

// "How to use" videos — charon apps ke menu aur website ke landing pages pe dikhti hain
export function TutorialSettings() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/tutorials")
      .then((r) => r.json())
      .then((j) => (j.success ? setForm(j.data) : toast.error(j.error)))
      .catch(() => toast.error("Could not load videos"))
      .finally(() => setLoading(false));
  }, []);

  const setRow = (b: TutorialBusiness, i: number, patch: Partial<Row>) =>
    setForm((f) => ({ ...f, [b]: f[b].map((r, j) => (j === i ? { ...r, ...patch } : r)) }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const j = await (await fetch("/api/admin/tutorials", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) })).json();
      if (!j.success) setError(j.error || "Could not save");
      else {
        setForm(j.data);
        toast.success("Saved — the apps and website now show these videos");
      }
    } catch {
      setError("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="mt-6 bg-white rounded-xl border p-5 sm:p-6 grid gap-6">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#0B2545]">
          <span className="w-7 h-7 rounded-lg bg-[#FF0033] text-white flex items-center justify-center"><CirclePlay className="w-4 h-4" aria-hidden="true" /></span>
          Tutorial videos
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Shown in each app’s “How to use” menu and on the website’s landing pages. Paste any YouTube link. Remove all videos of a business to hide them.
        </p>
      </div>

      {TUTORIAL_BUSINESSES.map(({ key, label }) => (
        <fieldset key={key} className="grid gap-3" disabled={loading}>
          <legend className="text-sm font-semibold text-[#0B2545] mb-1">{label}</legend>
          {form[key].length === 0 && <p className="text-sm text-gray-500">No video — nothing is shown for {label}.</p>}
          {form[key].map((r, i) => {
            const id = r.url ? youTubeId(r.url) : null;
            return (
              <div key={i} className="flex gap-3 items-start rounded-lg border p-3">
                <div className="w-24 shrink-0 aspect-video rounded-md overflow-hidden bg-gray-100 flex items-center justify-center text-[11px] text-gray-400 text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {id ? <img src={`https://i.ytimg.com/vi/${id}/default.jpg`} alt="" className="w-full h-full object-cover" /> : r.url ? "Not a YouTube link" : "No link"}
                </div>
                <div className="flex-1 grid gap-2 min-w-0">
                  <input value={r.title} onChange={(e) => setRow(key, i, { title: e.target.value })} placeholder="Title, e.g. Full training" maxLength={100} className={input} aria-label={`${label} video ${i + 1} title`} />
                  <input value={r.url} onChange={(e) => setRow(key, i, { url: e.target.value })} placeholder="https://youtu.be/…" autoCapitalize="none" inputMode="url" className={input} aria-label={`${label} video ${i + 1} YouTube link`} />
                </div>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, [key]: f[key].filter((_, j) => j !== i) }))}
                  aria-label={`Remove ${label} video ${i + 1}`}
                  className="w-10 h-10 shrink-0 rounded-lg border flex items-center justify-center text-gray-500 hover:text-red-600 hover:border-red-200"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
          {form[key].length < MAX_TUTORIALS && (
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, [key]: [...f[key], { title: "", url: "" }] }))}
              className="justify-self-start inline-flex items-center gap-1.5 text-sm font-medium text-[#1558B0] hover:underline"
            >
              <Plus className="w-4 h-4" aria-hidden="true" /> Add video
            </button>
          )}
        </fieldset>
      ))}

      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <button type="submit" disabled={saving || loading} className="h-11 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
        {saving ? "Saving…" : "Save videos"}
      </button>
    </form>
  );
}
