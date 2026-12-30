"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { PhoneInput } from "@/components/phone-input";
import { cleanLink } from "@/lib/careers";
import { DEFAULT_COUNTRY, cleanPhone } from "@/lib/phone-countries";

const input =
  "w-full h-11 px-3 rounded-xl border border-[#D5E7FB] bg-white text-[15px] text-[#0B2545] placeholder:text-[#8A9AB0] focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const empty = { jobId: "", name: "", phone: "", email: "", city: "", link: "", message: "", website: "" };

// Careers page ka apply form — vacancy ke "Apply for this job" button se wahi vacancy pehle se chuni hoti hai (?job=)
export function ApplyForm({ jobs }: { jobs: { id: string; title: string }[] }) {
  const [form, setForm] = useState(empty);
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    const pick = () => {
      const id = new URLSearchParams(window.location.search).get("job") ?? "";
      if (jobs.some((j) => j.id === id)) setForm((f) => ({ ...f, jobId: id }));
    };
    pick();
    // Doosri vacancy ka button dabane pe sirf pata badalta hai (page dobara nahi khulta)
    window.addEventListener("hashchange", pick);
    window.addEventListener("popstate", pick);
    return () => {
      window.removeEventListener("hashchange", pick);
      window.removeEventListener("popstate", pick);
    };
  }, [jobs]);

  const set = (key: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setError("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    const checked = cleanPhone(country, form.phone);
    if ("error" in checked) return setError(checked.error);
    if (cleanLink(form.link) === null) return setError("Please paste a full link to your resume or work (for example a Google Drive link)");
    setSending(true);
    setError("");
    try {
      const res = await fetch("/api/public/careers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, country }) });
      const j = await res.json().catch(() => null);
      if (!j?.success) return setError(j?.error || "Could not send. Please try again.");
      setDone(true);
    } catch {
      setError("Could not send. Please check your internet and try again.");
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
        <p className="flex items-center gap-2 font-bold">
          <CheckCircle2 size={20} aria-hidden="true" /> Thank you, {form.name.split(" ")[0]}!
        </p>
        <p className="mt-1 text-sm">We have your details. If your profile fits, we will call or email you.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <div className="grid gap-1 text-sm font-medium sm:col-span-2">
        <label htmlFor="apply-job">Applying for</label>
        <select id="apply-job" value={form.jobId} onChange={set("jobId")} className={input}>
          <option value="">General application (no specific vacancy)</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.title}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1 text-sm font-medium">
        <label htmlFor="apply-name">Your name</label>
        <input id="apply-name" value={form.name} onChange={set("name")} required minLength={2} maxLength={80} autoComplete="name" className={input} />
      </div>
      <div className="grid gap-1 text-sm font-medium">
        <label htmlFor="apply-phone">Mobile number</label>
        <PhoneInput
          id="apply-phone"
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
      <div className="grid gap-1 text-sm font-medium">
        <label htmlFor="apply-email">Email</label>
        <input id="apply-email" type="email" value={form.email} onChange={set("email")} required maxLength={200} autoComplete="email" className={input} />
      </div>
      <div className="grid gap-1 text-sm font-medium">
        <label htmlFor="apply-city">
          City <span className="font-normal text-[#5B6B82]">(optional)</span>
        </label>
        <input id="apply-city" value={form.city} onChange={set("city")} maxLength={80} autoComplete="address-level2" className={input} />
      </div>
      <div className="grid gap-1 text-sm font-medium sm:col-span-2">
        <label htmlFor="apply-link">
          Link to your resume or work <span className="font-normal text-[#5B6B82]">(optional)</span>
        </label>
        <input id="apply-link" value={form.link} onChange={set("link")} maxLength={500} inputMode="url" placeholder="Google Drive, LinkedIn or portfolio link" aria-describedby="apply-link-help" className={input} />
        <p id="apply-link-help" className="text-xs font-normal text-[#5B6B82]">
          Upload your resume to Google Drive, set it to “Anyone with the link”, and paste the link here.
        </p>
      </div>
      <div className="grid gap-1 text-sm font-medium sm:col-span-2">
        <label htmlFor="apply-message">
          About you <span className="font-normal text-[#5B6B82]">(optional)</span>
        </label>
        <textarea id="apply-message" value={form.message} onChange={set("message")} maxLength={2000} rows={4} placeholder="Your experience, and why you want this job" className={`${input} h-auto py-2.5`} />
      </div>
      {/* Bot ke liye chhupa field — insaan ko nahi dikhta */}
      <input type="text" name="website" value={form.website} onChange={set("website")} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      {error && (
        <p role="alert" className="text-sm font-medium text-red-600 sm:col-span-2">
          {error}
        </p>
      )}
      <div className="sm:col-span-2">
        <button type="submit" disabled={sending} className="h-12 w-full rounded-xl bg-[#1E6FD9] px-6 text-[15px] font-semibold text-white hover:bg-[#1558B0] disabled:opacity-60 sm:w-auto">
          {sending ? "Sending…" : "Send application"}
        </button>
      </div>
    </form>
  );
}
