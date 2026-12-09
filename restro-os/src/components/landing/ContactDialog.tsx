"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { CONTACT_BUSINESSES, CONTACT_BUSINESS_LABEL, CONTACT_TOPICS } from "@/lib/contact";
import { trackPixel } from "@/lib/meta-pixel";
import { SocialButtons, type SocialHrefs } from "./SocialButtons";
import { PhoneInput } from "@/components/phone-input";
import { DEFAULT_COUNTRY, cleanPhone } from "@/lib/phone-countries";

const input =
  "w-full h-11 px-3 rounded-xl border border-[#D5E7FB] bg-white text-[15px] text-[#0B2545] placeholder:text-[#8A9AB0] focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const empty = { name: "", phone: "", business: "", restaurant: "", topic: CONTACT_TOPICS[0] as string, message: "", website: "" };

// Jis page se form khula, wahi business pehle se chuna ho (home page pe khud chunna hoga)
const businessFromPage = () => {
  const p = typeof window === "undefined" ? "" : window.location.pathname;
  if (p.startsWith("/hotel")) return "HOTEL";
  if (p.startsWith("/billiard")) return "BILLIARD";
  if (p.startsWith("/gym")) return "GYM";
  if (p.startsWith("/restaurant") || p.startsWith("/cafe") || p.startsWith("/kot")) return "RESTAURANT";
  return "";
};

// "Contact Us" form — mobile pe neeche se sheet, desktop pe beech mein popup
export function ContactDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState(() => ({ ...empty, business: businessFromPage() }));
  // Mobile kis desh ka — India pehle se; "Thank you" mein wahi number dikhe jo save hua (+977... code ke saath)
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [savedPhone, setSavedPhone] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [links, setLinks] = useState<SocialHrefs | null>(null);
  const firstField = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    fetch("/api/public/social")
      .then((r) => r.json())
      .then((j) => j.success && setLinks(j.data))
      .catch(() => {});
  }, []);

  // Phone ka Back button sirf form band kare; Esc bhi
  useEffect(() => {
    firstField.current?.focus();
    history.pushState({ contactForm: true }, "");
    const onPop = () => closeRef.current();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && history.back();
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, []);

  const close = () => history.back();
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: k === "phone" ? e.target.value.replace(/[^\d+\-\s]/g, "").slice(0, 20) : e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (form.name.trim().length < 2) return setError("Please enter your name");
    const phone = cleanPhone(country, form.phone);
    if ("error" in phone) return setError(phone.error);
    if (!form.business) return setError("Please choose your business");
    if (form.message.trim().length < 5) return setError("Please write a short message");
    setSending(true);
    try {
      const res = await fetch("/api/public/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, country, restaurant: form.restaurant.trim() || undefined }),
      });
      const j = await res.json();
      if (!j.success) setError(j.error || "Could not send. Please try again.");
      else {
        setSavedPhone(phone.phone);
        setDone(true);
        // Meta ads — enquiry aayi
        trackPixel("Lead", { content_name: form.topic, content_category: form.business });
      }
    } catch {
      setError("Network problem — please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="contact-title">
      <div className="absolute inset-0 bg-[#0B2545]/50" onClick={close} />
      <div className="relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white text-[#0B2545] rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 sm:p-7">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 id="contact-title" className="text-xl font-bold">Contact Us</h2>
            <p className="text-sm text-[#5B6B82] mt-0.5">Chat with us directly, or send your details and we will call you back.</p>
          </div>
          <button onClick={close} aria-label="Close" className="w-11 h-11 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#5B6B82] hover:bg-[#E8F3FE] shrink-0">
            <X className="w-6 h-6" />
          </button>
        </div>

        {done ? (
          <div className="text-center py-6">
            <CheckCircle2 className="w-14 h-14 mx-auto text-emerald-500" aria-hidden="true" />
            <p className="mt-3 text-lg font-bold">Thank you, {form.name.trim().split(" ")[0]}!</p>
            <p className="text-[#5B6B82] mt-1">We have received your request and will contact you soon on {savedPhone}.</p>
            <button onClick={close} className="mt-6 w-full h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold">
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-3" noValidate>
            {links ? <SocialButtons links={links} /> : <div className="h-12 rounded-xl bg-[#F1F6FC] animate-pulse" />}
            <div className="flex items-center gap-3 my-1 text-xs text-[#8A9AB0]" aria-hidden="true">
              <span className="flex-1 border-t border-[#E3EDF7]" /> or send us your details <span className="flex-1 border-t border-[#E3EDF7]" />
            </div>
            <label className="grid gap-1 text-sm font-medium">
              Your name
              <input ref={firstField} value={form.name} onChange={set("name")} className={input} autoComplete="name" maxLength={80} required />
            </label>
            <div className="grid gap-1 text-sm font-medium">
              <label htmlFor="contact-phone">Mobile number</label>
              <PhoneInput
                id="contact-phone"
                country={country}
                onCountryChange={(iso) => {
                  setCountry(iso);
                  setError("");
                }}
                value={form.phone}
                onChange={set("phone")}
                required
                inputClassName={input}
                codeClassName="h-11 rounded-xl border border-[#D5E7FB] bg-white text-[15px] text-[#0B2545]"
              />
            </div>
            <label className="grid gap-1 text-sm font-medium">
              Your business
              <select value={form.business} onChange={set("business")} className={`${input} ${form.business ? "" : "text-[#8A9AB0]"}`} required>
                <option value="" disabled>
                  Choose your business
                </option>
                {CONTACT_BUSINESSES.map((b) => (
                  <option key={b} value={b} className="text-[#0B2545]">
                    {CONTACT_BUSINESS_LABEL[b]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Business name <span className="font-normal text-[#8A9AB0]">(optional)</span>
              <input value={form.restaurant} onChange={set("restaurant")} className={input} autoComplete="organization" maxLength={120} />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              How can we help?
              <select value={form.topic} onChange={set("topic")} className={input}>
                {CONTACT_TOPICS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Message
              <textarea value={form.message} onChange={set("message")} rows={4} maxLength={1000} className={`${input} h-auto py-2.5 resize-none`} required />
            </label>
            {/* Bots ke liye chhupa field */}
            <input value={form.website} onChange={set("website")} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            <button type="submit" disabled={sending} className="mt-1 h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
              {sending ? "Sending…" : "Send request"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
