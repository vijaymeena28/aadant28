"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { JUST_REGISTERED_KEY, type JustRegistered } from "@/lib/just-registered";
import { clearPageCache } from "@/lib/page-cache";
import { InstallAppButton } from "@/components/install-app-button";
import { BusinessChoice, BusinessPopup, businessPath, rememberBusiness, rememberedBusiness, type Business } from "@/components/business-choice";
import { PasswordInput } from "@/components/password-input";

const BUSINESSES: Business[] = ["restaurant", "hotel", "billiard", "gym"];

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // /login bina chune bhi khulta hai (footer, purana bookmark). Form hamesha khula rehta hai;
  // bina business chune Login dabaye toh "Select your business" popup aata hai aur chunte hi usi business mein login.
  // Pehle se chuna hua: link mein ?b=..., abhi register kiya, ya pichhli baar jis business mein login kiya tha.
  const [business, setBusiness] = useState<Business | null>(null);
  const [ask, setAsk] = useState(false);

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  // Abhi-abhi register karke aaya — "account ban gaya, ab login karo" message + email pehle se bhara
  const [justRegistered, setJustRegistered] = useState<JustRegistered | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const b = q.get("b") as Business | null;
    const registered = q.get("registered") === "1";
    setBusiness(b && BUSINESSES.includes(b) ? b : registered ? "restaurant" : rememberedBusiness());

    if (!registered) return;
    let saved: JustRegistered = {};
    try {
      saved = JSON.parse(sessionStorage.getItem(JUST_REGISTERED_KEY) || "{}") || {};
    } catch {
      saved = {};
    }
    setJustRegistered(saved);
    const email = saved.email;
    if (email) setForm((f) => (f.email ? f : { ...f, email }));
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError("");
  };

  // Chune hue business ke app mein login (hotel / billiard / gym alag app hain — /hotel/api/..., /billiard/api/..., /gym/api/...)
  const login = async (b: Business) => {
    setLoading(true);
    setError("");

    try {
      const res = await fetch(businessPath(b, "/api/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json();

      if (!data.success) {
        setError(data.error || "Login failed");
        setLoading(false);
        return;
      }

      clearPageCache();
      rememberBusiness(b);
      // AADANT28 admin (bina restaurant ke) seedha admin panel pe — sirf restaurant login se; baaki apps apna dashboard hi kholte hain
      let dest: string = b === "restaurant" && data.data.isAdmin && !data.data.hasRestaurant ? "/admin" : "/dashboard";
      // Sales team — apna Sales page (sirf restaurant login batata hai)
      if (b === "restaurant" && (data.data.isSales || data.data.isTeam)) {
        window.location.assign(data.data.isTeam ? "/team" : "/sales");
        return;
      }
      // Register pe trial code nahi chala tha — Subscription page pe kaaran dikhao, wahan dobara try
      if (justRegistered?.trialError) {
        const q = new URLSearchParams({ trialError: justRegistered.trialError, code: justRegistered.trialCode || "" });
        dest = `/dashboard/subscribe?${q}`;
      }
      try {
        sessionStorage.removeItem(JUST_REGISTERED_KEY);
      } catch {
        // koi baat nahi
      }
      // Poora page load (router.push nahi) — bina plan wale account ko dashboard se Subscription page pe
      // bhejte waqt router.push pe page loop mein atak ke khaali safed reh jaata tha.
      window.location.assign(businessPath(b, dest));
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return setAsk(true);
    login(business);
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Welcome back</h1>
      <p className="text-gray-500 text-sm mb-6">{business ? `Login to your ${business} dashboard` : "Login to your dashboard"}</p>

      <BusinessChoice current={business} page="login" onChoose={setBusiness} />

      {justRegistered && (
        <div role="status" className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-lg flex gap-2">
          <CircleCheck className="w-5 h-5 shrink-0 text-emerald-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Your account is created!</p>
            <p>
              Now log in with your email and password to continue.
              {justRegistered.trialDays ? ` Your ${justRegistered.trialDays}-day free trial is ready.` : ""}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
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
          <div className="flex items-center justify-between mb-1">
            <label className="block text-sm font-medium text-gray-700">Password</label>
            <Link href="/forgot-password" className="text-xs text-[#1E6FD9] hover:text-[#1558B0] font-medium">
              Forgot password?
            </Link>
          </div>
          <PasswordInput value={form.password} onChange={handleChange} placeholder="Enter your password" autoComplete="current-password" />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg transition text-sm"
        >
          {loading ? "Logging in..." : "Login"}
        </button>
      </form>

      {/* Naye phone pe login karte hi app install kar sakein */}
      <div className="mt-4">
        <InstallAppButton />
      </div>

      <p className="mt-6 text-center text-sm text-gray-500">
        Don&apos;t have an account?{" "}
        <Link href={business ? `/register?b=${business}` : "/register"} className="text-[#1E6FD9] hover:text-[#1558B0] font-medium">
          Register
        </Link>
      </p>

      {ask && (
        <BusinessPopup
          action="log in"
          onClose={() => setAsk(false)}
          onChoose={(b) => {
            setBusiness(b);
            setAsk(false);
            login(b);
          }}
        />
      )}
    </div>
  );
}
