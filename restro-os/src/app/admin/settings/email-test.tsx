"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Mail, XCircle } from "lucide-react";

interface Status {
  configured: boolean;
  hasKey: boolean;
  from: string | null;
  replyTo: string;
}

// Email chal raha hai? — setting ka haal + test email; fail ho toh Resend ki asli galti dikhe
export function EmailTest() {
  const [status, setStatus] = useState<Status | null>(null);
  const [to, setTo] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/email-test")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) {
          setStatus(j.data);
          setTo(j.data.replyTo);
        }
      })
      .catch(() => {});
  }, []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    setSending(true);
    try {
      const j = await (await fetch("/api/admin/email-test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to }) })).json();
      setResult(j.success ? { ok: true, text: `Sent to ${to}. Check the inbox (and spam) in a minute.` } : { ok: false, text: j.error || "Could not send" });
    } catch {
      setResult({ ok: false, text: "Network problem — please try again" });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="bg-white rounded-xl border p-5 sm:p-6 mt-6 grid gap-4">
      <div>
        <h2 className="font-semibold text-[#0B2545] flex items-center gap-2">
          <Mail className="w-5 h-5 text-[#1E6FD9]" aria-hidden="true" /> Email (password reset, Contact Us)
        </h2>
        <p className="text-sm text-gray-500 mt-1">Emails are sent through Resend. Replies go to {status?.replyTo ?? "your Gmail"}.</p>
      </div>

      {status && (
        <ul className="text-sm space-y-1">
          <li className="flex items-center gap-2">
            {status.hasKey ? <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" /> : <XCircle className="w-4 h-4 text-red-600" aria-hidden="true" />}
            RESEND_API_KEY {status.hasKey ? "is set" : "is missing on the server"}
          </li>
          <li className="flex items-center gap-2">
            {status.from ? <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" /> : <XCircle className="w-4 h-4 text-red-600" aria-hidden="true" />}
            EMAIL_FROM {status.from ? <code className="bg-gray-100 rounded px-1.5">{status.from}</code> : "is missing on the server"}
          </li>
        </ul>
      )}

      <form onSubmit={send} className="flex flex-col sm:flex-row gap-2">
        <input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Send a test email to…" className="flex-1 h-11 px-3 border rounded-lg text-[15px]" required />
        <button type="submit" disabled={sending} className="h-11 px-5 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
          {sending ? "Sending…" : "Send test email"}
        </button>
      </form>
      {result && (
        <p role="alert" className={`text-sm rounded-lg px-3 py-2 ${result.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
          {result.text}
        </p>
      )}
    </section>
  );
}
