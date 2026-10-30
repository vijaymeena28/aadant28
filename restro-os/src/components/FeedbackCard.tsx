"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";

// Guest ki rating — bill page pe. 4-5 star → Google review ka button; 1-3 star → "kya galat hua?" (sirf owner ko jaata hai)
export function FeedbackCard({ endpoint, token, placeName }: { endpoint: string; token: string; placeName: string }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  const [reviewUrl, setReviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Pehle diya hua feedback (link dobara khola)
  useEffect(() => {
    fetch(`${endpoint}?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.success || !j.data.feedback) return;
        setRating(j.data.feedback.rating);
        setComment(j.data.feedback.comment ?? "");
        setReviewUrl(j.data.reviewUrl);
        setSent(true);
      })
      .catch(() => {});
  }, [endpoint, token]);

  const send = async (stars: number, text: string) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, rating: stars, comment: text || undefined }) });
      const j = await res.json();
      if (!j.success) throw new Error(j.error);
      setReviewUrl(j.data.reviewUrl);
      setSent(true);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Could not send. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  // Achhi rating — turant save, phir Google ka button
  const pick = (n: number) => {
    setRating(n);
    setSent(false);
    if (n >= 4) send(n, comment);
  };

  return (
    <div className="rounded-2xl border border-[#E3EDF7] bg-white p-5 text-center print:hidden">
      <p className="font-semibold text-[#0B2545]">How was your experience at {placeName}?</p>
      <div className="mt-3 flex justify-center gap-1.5" role="radiogroup" aria-label="Your rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n === 1 ? "" : "s"}`} disabled={busy} onClick={() => pick(n)} className="p-1">
            <Star className={`w-9 h-9 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-gray-300"}`} aria-hidden="true" />
          </button>
        ))}
      </div>

      {rating >= 4 && sent && (
        <div className="mt-4">
          <p className="text-sm text-gray-700">Thank you! 🙏{reviewUrl ? " Would you share it on Google? It helps us a lot." : ""}</p>
          {reviewUrl && (
            <a href={reviewUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center justify-center h-11 px-5 rounded-xl bg-[#1E6FD9] text-white font-semibold">
              Rate us on Google
            </a>
          )}
        </div>
      )}

      {rating > 0 && rating <= 3 && (
        <div className="mt-4 text-left">
          {sent ? (
            <p className="text-sm text-gray-700 text-center">Thank you for telling us. The owner will look into it{comment ? "" : " — you can still add what went wrong below"}.</p>
          ) : (
            <p className="text-sm text-gray-700">Sorry about that. What went wrong? Only the owner will see this.</p>
          )}
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={500} placeholder="Food, service, waiting time…"
            className="mt-2 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
          <button type="button" disabled={busy} onClick={() => send(rating, comment)} className="mt-2 w-full h-11 rounded-xl bg-[#1E6FD9] text-white font-semibold disabled:opacity-60">
            {busy ? "Sending…" : sent ? "Update feedback" : "Send to the owner"}
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
