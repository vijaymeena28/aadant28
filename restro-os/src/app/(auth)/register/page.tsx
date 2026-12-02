"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { trackPixel } from "@/lib/meta-pixel";
import { PRODUCT } from "@/lib/product";
import { JUST_REGISTERED_KEY } from "@/lib/just-registered";
import { BusinessChoice } from "@/components/business-choice";

export default function RegisterPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // /register bina chune khule (footer, trial code ka link) toh pehle business chunna padta hai —
  // warna hotel wala galti se restaurant ka account bana leta. Restaurant = link mein ?b=restaurant.
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("b") === "restaurant") setChosen(true);
  }, []);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
  });
  // Admin ka diya trial code — link (?code=...) se aaye toh pehle se bhara
  const [trialCode, setTrialCode] = useState("");
  const [showTrial, setShowTrial] = useState(false);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, trialCode: trialCode.trim() || undefined }),
      });

      const data = await res.json();

      if (!data.success) {
        setError(data.error || "Registration failed");
        setLoading(false);
        return;
      }

      // Meta ads ko batao — naya signup (isi tarah ke aur log laata hai)
      trackPixel("CompleteRegistration", { content_name: PRODUCT });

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
      router.push("/login?registered=1");
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Create your account</h1>
      <p className="text-gray-500 text-sm mb-6">{chosen ? "Start managing your restaurant today" : "Start managing your business today"}</p>

      <BusinessChoice current={chosen ? "restaurant" : null} page="register" />

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {error}
        </div>
      )}

      {chosen && (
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
            placeholder="rahul@restaurant.com"
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] focus:border-transparent text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
          <input
            type="password"
            name="password"
            value={form.password}
            onChange={handleChange}
            required
            minLength={8}
            placeholder="Minimum 8 characters"
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] focus:border-transparent text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Phone (optional)</label>
          <input
            type="tel"
            name="phone"
            value={form.phone}
            onChange={handleChange}
            placeholder="9876543210"
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] focus:border-transparent text-sm"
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

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg transition text-sm"
        >
          {loading ? "Creating account..." : "Create Account"}
        </button>
      </form>
      )}

      <p className="mt-6 text-center text-sm text-gray-500">
        Already have an account?{" "}
        <Link href={chosen ? "/login?b=restaurant" : "/login"}className="text-[#1E6FD9] hover:text-[#1558B0] font-medium">
          Login
        </Link>
      </p>
    </div>
  );
}