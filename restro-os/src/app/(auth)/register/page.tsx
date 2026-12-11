"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { trackPixel } from "@/lib/meta-pixel";
import { PRODUCT } from "@/lib/product";
import { JUST_REGISTERED_KEY } from "@/lib/just-registered";
import { BusinessChoice, BusinessPopup, businessPath, type Business } from "@/components/business-choice";
import { PasswordInput } from "@/components/password-input";
import { PhoneInput } from "@/components/phone-input";
import { SignupCodeBox } from "@/components/signup-code-box";
import { DEFAULT_COUNTRY } from "@/lib/phone-countries";

const BUSINESSES: Business[] = ["restaurant", "hotel", "billiard", "gym"];
// Meta ads ko kis product ka signup bataya jaaye (har app ke lib/product.ts jaisa)
const PRODUCT_OF: Record<Business, string> = { restaurant: PRODUCT, hotel: "HOTEL", billiard: "BILLIARD", gym: "GYM" };

export default function RegisterPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  // DPDP — Terms / Privacy Policy pe marzi (tick ke bina account nahi banta; server bhi jaanchta hai)
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");

  // /register bina chune bhi khulta hai (footer, trial code ka link). Form hamesha khula rehta hai;
  // bina business chune Create Account dabaye toh "Select your business" popup aata hai aur chunte hi usi business ka account banta hai —
  // warna hotel wala galti se restaurant ka account bana leta. Pehle se chuna hua = link mein ?b=...
  const [business, setBusiness] = useState<Business | null>(null);
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    const b = new URLSearchParams(window.location.search).get("b") as Business | null;
    if (b && BUSINESSES.includes(b)) setBusiness(b);
  }, []);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
  });
  // Mobile kis desh ka — India pehle se chuna (Nepal, Bangladesh... wale badal lete hain)
  const [country, setCountry] = useState(DEFAULT_COUNTRY);
  // Admin ka diya trial code — link (?code=...) se aaye toh pehle se bhara
  const [trialCode, setTrialCode] = useState("");
  const [showTrial, setShowTrial] = useState(false);

  // Doosra kadam — email pe bheja 6 ank ka code (null = abhi form wala kadam)
  const [codeStep, setCodeStep] = useState<{ b: Business; token: string; email: string } | null>(null);
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("code");
    if (code) {
      setTrialCode(code.toUpperCase());
      setShowTrial(true);
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return setAsk(true);
    sendCode(business);
  };

  // Pehla kadam: details ki jaanch + email pe 6 ank ka code (chune hue business ke app se)
  const sendCode = async (b: Business) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(businessPath(b, "/api/auth/register/send-code"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, consent: agreed, country, trialCode: trialCode.trim() || undefined }),
      });
      const data = await res.json();
      if (!data.success) {
        setError(data.error || "Could not send the code");
        setLoading(false);
        return;
      }
      // Server pe email ki setting nahi — pehle jaisa seedha account
      if (data.data?.skip) return register(b);
      setCodeStep({ b, token: data.data.token, email: data.data.email });
      setCode("");
      setResendIn(60);
      setLoading(false);
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  // Chune hue business ke app mein account (hotel / billiard / gym alag app hain — /hotel/api/..., /billiard/api/..., /gym/api/...)
  const register = async (b: Business, verify?: { code: string; token: string }) => {
    setLoading(true);
    setError("");

    try {
      const res = await fetch(businessPath(b, "/api/auth/register"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          consent: agreed,
          country,
          trialCode: trialCode.trim() || undefined,
          code: verify?.code,
          verifyToken: verify?.token,
        }),
      });

      const data = await res.json();

      if (!data.success) {
        setError(data.error || "Registration failed");
        setLoading(false);
        return;
      }

      // Meta ads ko batao — naya signup (isi tarah ke aur log laata hai)
      trackPixel("CompleteRegistration", { content_name: PRODUCT_OF[b] });

      // Account ban gaya — ab login page pe "account ban gaya, ab login karo" message (email pehle se bhara).
      // Trial code na chala ho toh login ke baad Subscription page pe kaaran dikhta hai.
      const trial = data.data?.trial;
      try {
        sessionStorage.setItem(
          JUST_REGISTERED_KEY,
          JSON.stringify({
            email: form.email.trim(),
            trialDays: trial?.ok ? trial.days : undefined,
            trialError: trial && !trial.ok ? trial.error || "Trial code did not work" : undefined,
            trialCode: trial && !trial.ok ? trialCode.trim() : undefined,
          })
        );
      } catch {
        // Storage band ho (private mode) — message phir bhi dikhega, bas email khud bharna hoga
      }
      router.push(`/login?registered=1&b=${b}`);
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Create your account</h1>
      <p className="text-gray-500 text-sm mb-6">{business ? `Start managing your ${business === "billiard" ? "billiard club" : business} today` : "Start managing your business today"}</p>

      {!codeStep && <BusinessChoice current={business} page="register" onChoose={setBusiness} />}

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {error}
        </div>
      )}

      {codeStep ? (
        <SignupCodeBox
          email={codeStep.email}
          code={code}
          onCode={(c) => {
            setCode(c);
            setError("");
          }}
          onVerify={() => register(codeStep.b, { code, token: codeStep.token })}
          onResend={() => sendCode(codeStep.b)}
          onChangeEmail={() => {
            setCodeStep(null);
            setCode("");
            setError("");
          }}
          loading={loading}
          resendIn={resendIn}
        />
      ) : (
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
          <input
            type="text"
            name="name"
            value={form.name}
            onChange={handleChange}
            required
            placeholder="Rahul Sharma"
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] focus:border-transparent text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input
            type="email"
            name="email"
            value={form.email}
            onChange={handleChange}
            required
            placeholder={`rahul@${business || "example"}.com`}
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] focus:border-transparent text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
          <PasswordInput value={form.password} onChange={handleChange} minLength={8} placeholder="Minimum 8 characters" autoComplete="new-password" />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
          <PhoneInput
            country={country}
            onCountryChange={(iso) => {
              setCountry(iso);
              setError("");
            }}
            value={form.phone}
            onChange={handleChange}
            required
            inputClassName="px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] focus:border-transparent text-sm"
          />
        </div>

        {showTrial ? (
          <div>
            <label htmlFor="trialCode" className="block text-sm font-medium text-gray-700 mb-1">Trial code (optional)</label>
            <input
              id="trialCode"
              type="text"
              value={trialCode}
              onChange={(e) => setTrialCode(e.target.value.toUpperCase())}
              placeholder="TRIAL-XXXX-XXXX"
              autoComplete="off"
              maxLength={40}
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] focus:border-transparent text-sm font-mono tracking-wider"
            />
            <p className="text-xs text-gray-500 mt-1">Got a code from the AADANT28 team? Your free trial starts right after sign-up.</p>
          </div>
        ) : (
          <button type="button" onClick={() => setShowTrial(true)} className="text-sm text-[#1E6FD9] hover:text-[#1558B0] font-medium">
            Have a trial code?
          </button>
        )}

        <label className="flex items-start gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => {
              setAgreed(e.target.checked);
              setError("");
            }}
            required
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-[#1E6FD9] focus:ring-[#1E6FD9]"
          />
          {/* DPDP — marzi: Terms + Privacy Policy (root domain pe; isliye saada <a>, basePath nahi) */}
          <span>
            I agree to the{" "}
            <a href="/terms" target="_blank" rel="noopener" className="text-[#1E6FD9] underline">
              Terms
            </a>{" "}
            and the{" "}
            <a href="/privacy" target="_blank" rel="noopener" className="text-[#1E6FD9] underline">
              Privacy Policy
            </a>
            , and I allow AADANT28 to use my details to run my account.
          </span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg transition text-sm"
        >
          {loading ? "Please wait..." : "Create Account"}
        </button>
      </form>
      )}

      <p className="mt-6 text-center text-sm text-gray-500">
        Already have an account?{" "}
        <Link href={business ? `/login?b=${business}` : "/login"} className="text-[#1E6FD9] hover:text-[#1558B0] font-medium">
          Login
        </Link>
      </p>

      {ask && (
        <BusinessPopup
          action="create your account"
          onClose={() => setAsk(false)}
          onChoose={(b) => {
            setBusiness(b);
            setAsk(false);
            sendCode(b);
          }}
        />
      )}
    </div>
  );
}