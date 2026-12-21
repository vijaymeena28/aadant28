"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, Lock } from "lucide-react";
import { TermsPlan, TermsText } from "@/components/sales/report-view";
import type { PartnerTerms } from "@/lib/sales-types";

interface Invite {
  name: string;
  phone: string;
  type: string;
  typeLabel: string;
  expiresAt: string;
  terms: PartnerTerms;
}

const input = "w-full h-11 px-3 border border-gray-300 rounded-lg text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const label = "grid gap-1 text-sm font-medium text-gray-700";
const btn = "h-11 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold";
const fmtTime = (d: string) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

// Join link — AADANT28 team ne jise bheja wahi bharta hai (naam + mobile tay hain). Bharne ke baad request team ke paas
// jaati hai; team Accept kare tabhi account banta hai.
export default function SalesJoinPage() {
  const { token } = useParams<{ token: string }>();
  const api = `/api/public/sales-join/${encodeURIComponent(token)}`;
  const [invite, setInvite] = useState<Invite | null>(null);
  const [blocked, setBlocked] = useState("");
  const [f, setF] = useState({ email: "", password: "", confirm: "", city: "", address: "", pan: "", upiId: "", bankName: "", bankAccount: "", bankIfsc: "" });
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Doosra kadam — email pe bheja 6 ank ka code (null = abhi form wala kadam)
  const [verify, setVerify] = useState<{ token: string; email: string } | null>(null);
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [done, setDone] = useState<{ name: string; email: string; existing?: boolean } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const j = await (await fetch(api, { cache: "no-store" })).json();
        if (j.success) setInvite(j.data);
        else setBlocked(j.error || "This link is not valid.");
      } catch {
        setBlocked("Network problem. Please check your internet and open the link again.");
      }
    })();
  }, [api]);
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const body = (extra: Record<string, unknown> = {}) => {
    const { confirm: _confirm, ...rest } = f;
    void _confirm;
    return JSON.stringify({ ...rest, agree, ...extra });
  };

  // Aakhri kadam: form bhejo (code ke saath, agar server ne code bheja tha)
  const submit = async (v?: { code: string; token: string }) => {
    setBusy(true);
    setError("");
    try {
      const j = await (await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: body(v ? { code: v.code, verifyToken: v.token } : {}) })).json();
      if (!j.success) setError(j.error || "Could not send the form");
      else setDone(j.data);
    } catch {
      setError("Network problem. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  // Pehla kadam: details ki jaanch + email pe 6 ank ka code
  const sendCode = async () => {
    setError("");
    if (f.password !== f.confirm) return setError("The two passwords do not match");
    if (!agree) return setError("Please tick the box to agree to the terms");
    setBusy(true);
    try {
      const j = await (await fetch(`${api}/send-code`, { method: "POST", headers: { "Content-Type": "application/json" }, body: body() })).json();
      if (!j.success) {
        setError(j.error || "Could not send the code");
        setBusy(false);
        return;
      }
      // Server pe email ki setting nahi — seedha form
      if (j.data?.skip) return submit();
      setVerify({ token: j.data.token, email: j.data.email });
      setCode("");
      setResendIn(60);
      setBusy(false);
    } catch {
      setError("Network problem. Please try again.");
      setBusy(false);
    }
  };

  const shell = (children: React.ReactNode, wide = false) => (
    <div className="min-h-screen bg-gradient-to-br from-[#E8F3FE] via-white to-[#F6FAFF] flex items-start sm:items-center justify-center p-4 py-8">
      <div className={`w-full ${wide ? "max-w-2xl" : "max-w-md"}`}>
        <div className="text-center mb-6">
          <Link href="/" className="inline-flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-icon.png" alt="AADANT28 logo" className="h-14 w-14" />
            <span className="font-extrabold text-3xl tracking-tight text-[#0B2545]">
              AADANT<span className="text-[#1E6FD9]">28</span>
            </span>
          </Link>
          <p className="mt-2 text-sm font-semibold tracking-widest text-[#1558B0]">SALES TEAM</p>
        </div>
        {children}
      </div>
    </div>
  );
  const box = "bg-white rounded-2xl shadow-sm border border-gray-200 p-6 sm:p-8";

  if (blocked) {
    return shell(
      <div className={`${box} text-center`}>
        <Lock className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
        <h1 className="text-xl font-bold text-gray-900 mb-2">This link cannot be used</h1>
        <p className="text-gray-600 text-sm">{blocked}</p>
      </div>
    );
  }
  if (!invite) return shell(<div className="h-64 rounded-2xl bg-white border animate-pulse" />);

  if (done) {
    return shell(
      <div className={`${box} text-center`}>
        <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-500 mb-3" aria-hidden="true" />
        <h1 className="text-xl font-bold text-gray-900 mb-2">Thank you, {done.name}. Your request is sent.</h1>
        <p className="text-gray-600 text-sm">
          The AADANT28 team will check your details. When your request is accepted, you can log in on the sales login page with <b className="break-all">{done.email}</b> and{" "}
          {done.existing ? "the same password as your AADANT28 account" : "the password you just made"}. Your partner code will be in your panel.
        </p>
        <Link href="/sales/login" className="inline-block mt-5 text-sm font-semibold text-[#1558B0] underline">
          Sales login page
        </Link>
      </div>
    );
  }

  if (verify) {
    return shell(
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit({ code, token: verify.token });
        }}
        className={`${box} grid gap-4`}
      >
        <h1 className="text-2xl font-bold text-gray-900">Enter the code</h1>
        <p className="text-sm text-gray-600">
          We sent a 6-digit code to <b className="break-all">{verify.email}</b>. Please check the inbox and the spam folder.
        </p>
        <input
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="6-digit code"
          aria-label="6-digit code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          className={`${input} text-center text-2xl tracking-[0.4em] font-semibold`}
        />
        {error && (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy || code.length !== 6} className={btn}>
          {busy ? "Sending…" : "Send my request"}
        </button>
        <div className="flex items-center justify-between text-sm">
          <button type="button" onClick={() => { setVerify(null); setError(""); }} className="text-gray-600 underline">
            Change details
          </button>
          <button type="button" disabled={busy || resendIn > 0} onClick={sendCode} className="text-[#1558B0] font-semibold disabled:text-gray-400">
            {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
          </button>
        </div>
      </form>
    );
  }

  const isCity = invite.type === "CITY_PARTNER";
  return shell(
    <form
      onSubmit={(e) => {
        e.preventDefault();
        sendCode();
      }}
      className={`${box} grid gap-5`}
    >
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Join as a {invite.typeLabel}</h1>
        <p className="text-sm text-gray-600 mt-1">
          This form is only for {invite.name}. The link works once, until {fmtTime(invite.expiresAt)}. After you send it, the AADANT28 team checks it and accepts your request.
        </p>
      </div>

      <fieldset className="grid sm:grid-cols-2 gap-3">
        <legend className="text-sm font-bold text-[#0B2545] mb-2">You</legend>
        <label className={label}>
          Name
          <input readOnly value={invite.name} className={`${input} bg-gray-50 text-gray-600`} />
        </label>
        <label className={label}>
          Mobile
          <input readOnly value={invite.phone} className={`${input} bg-gray-50 text-gray-600`} />
        </label>
        <p className="sm:col-span-2 text-xs text-gray-500">Name or mobile not right? Please ask the AADANT28 team for a new link.</p>
        <label className={`${label} sm:col-span-2`}>
          City {isCity ? "*" : <span className="font-normal text-xs text-gray-500">(optional)</span>}
          <input required={isCity} maxLength={80} autoComplete="address-level2" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} className={input} />
          {isCity && <span className="font-normal text-xs text-gray-500">The city you will work in. Only one City Sales Partner is appointed in a city.</span>}
        </label>
      </fieldset>

      <fieldset className="grid sm:grid-cols-2 gap-3">
        <legend className="text-sm font-bold text-[#0B2545] mb-2">Login</legend>
        <label className={`${label} sm:col-span-2`}>
          Email * <span className="font-normal text-xs text-gray-500">(this is your login ID, we send a code to it)</span>
          <input required type="email" autoCapitalize="none" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={input} />
        </label>
        <p className="sm:col-span-2 text-xs text-gray-500 -mt-1">
          Already use AADANT28 for your own business? You can give the same email. Then enter the password of that account below, and you keep one login for both.
        </p>
        <label className={label}>
          Password * <span className="font-normal text-xs text-gray-500">(at least 8 letters)</span>
          <input required type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className={input} />
        </label>
        <label className={label}>
          Password again *
          <input required type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} className={input} />
        </label>
      </fieldset>

      <fieldset className="grid sm:grid-cols-2 gap-3">
        <legend className="text-sm font-bold text-[#0B2545] mb-2">
          For your commission payment <span className="font-normal text-xs text-gray-500">(optional, you can give these later)</span>
        </legend>
        <label className={label}>
          UPI ID
          <input autoCapitalize="none" placeholder="name@bank" value={f.upiId} onChange={(e) => setF({ ...f, upiId: e.target.value })} className={input} />
        </label>
        <label className={label}>
          PAN
          <input maxLength={10} autoCapitalize="characters" value={f.pan} onChange={(e) => setF({ ...f, pan: e.target.value.toUpperCase() })} className={input} />
        </label>
        <label className={label}>
          Account holder name
          <input maxLength={100} value={f.bankName} onChange={(e) => setF({ ...f, bankName: e.target.value })} className={input} />
        </label>
        <label className={label}>
          Bank account number
          <input inputMode="numeric" value={f.bankAccount} onChange={(e) => setF({ ...f, bankAccount: e.target.value.replace(/\s/g, "") })} className={input} />
        </label>
        <label className={label}>
          IFSC
          <input autoCapitalize="characters" value={f.bankIfsc} onChange={(e) => setF({ ...f, bankIfsc: e.target.value.toUpperCase() })} className={input} />
        </label>
        <label className={label}>
          Address
          <input maxLength={300} autoComplete="street-address" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} className={input} />
        </label>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="text-sm font-bold text-[#0B2545] mb-2">{invite.typeLabel} terms</legend>
        <div className="rounded-xl border bg-[#F6FAFF] p-4 grid gap-4 max-h-80 overflow-y-auto" tabIndex={0} aria-label={`${invite.typeLabel} terms`}>
          <div>
            <p className="font-semibold text-gray-900 mb-1 text-sm">Commission plan</p>
            <TermsPlan t={invite.terms} />
          </div>
          <TermsText text={invite.terms.text} />
        </div>
        <label className="flex items-start gap-2.5 text-sm text-gray-700">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 rounded border-gray-300" />
          <span>
            I have read these terms and I agree to them.
          </span>
        </label>
      </fieldset>

      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={btn}>
        {busy ? "Please wait…" : "Continue"}
      </button>
    </form>,
    true
  );
}
