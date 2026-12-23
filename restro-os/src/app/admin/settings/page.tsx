"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Instagram } from "lucide-react";
import { WhatsAppIcon } from "@/components/landing/SocialButtons";
import { EmailTest } from "./email-test";
import { SeasonEmail } from "./season-email";
import { TutorialSettings } from "./tutorial-settings";
import { ClosedAccounts } from "./closed-accounts";

const input = "w-full h-11 px-3 border rounded-lg text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";

// Website ke Contact Us / footer pe dikhne wale WhatsApp number aur Instagram username
export default function AdminSettings() {
  const [form, setForm] = useState({ whatsapp: "", instagram: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((j) => (j.success ? setForm(j.data) : toast.error(j.error)))
      .catch(() => toast.error("Could not load settings"))
      .finally(() => setLoading(false));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const j = await (await fetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) })).json();
      if (!j.success) setError(j.error || "Could not save");
      else {
        setForm(j.data);
        toast.success("Saved — the website now shows the new links");
      }
    } catch {
      setError("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-bold text-[#0B2545] mb-1">Settings</h1>
      <p className="text-gray-500 mb-5">These appear on the website’s Contact Us popup, Contact page and footer.</p>

      <form onSubmit={save} className="bg-white rounded-xl border p-5 sm:p-6 grid gap-5">
        <label className="grid gap-1.5">
          <span className="flex items-center gap-2 text-sm font-semibold text-[#0B2545]">
            <span className="w-7 h-7 rounded-lg bg-[#25D366] text-white flex items-center justify-center"><WhatsAppIcon className="w-4 h-4" /></span>
            WhatsApp number
          </span>
          <div className="flex">
            <span className="h-11 px-3 flex items-center border border-r-0 rounded-l-lg bg-gray-50 text-gray-500 text-[15px]">+91</span>
            <input
              value={form.whatsapp}
              onChange={(e) => setForm({ ...form, whatsapp: e.target.value.replace(/\D/g, "").slice(0, 10) })}
              inputMode="numeric"
              placeholder="10-digit number"
              disabled={loading}
              className={`${input} rounded-l-none`}
            />
          </div>
        </label>

        <label className="grid gap-1.5">
          <span className="flex items-center gap-2 text-sm font-semibold text-[#0B2545]">
            <span className="w-7 h-7 rounded-lg text-white flex items-center justify-center bg-[linear-gradient(45deg,#F58529,#DD2A7B_50%,#8134AF)]"><Instagram className="w-4 h-4" aria-hidden="true" /></span>
            Instagram username
          </span>
          <div className="flex">
            <span className="h-11 px-3 flex items-center border border-r-0 rounded-l-lg bg-gray-50 text-gray-500 text-[15px]">@</span>
            <input
              value={form.instagram}
              onChange={(e) => setForm({ ...form, instagram: e.target.value })}
              placeholder="aadant28"
              autoCapitalize="none"
              disabled={loading}
              className={`${input} rounded-l-none`}
            />
          </div>
          <span className="text-xs text-gray-500">Leave empty to hide the Instagram button.</span>
        </label>

        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <button type="submit" disabled={saving || loading} className="h-11 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
          {saving ? "Saving…" : "Save"}
        </button>
      </form>

      <TutorialSettings />

      <EmailTest />
      <SeasonEmail />

      <ClosedAccounts />
    </div>
  );
}
