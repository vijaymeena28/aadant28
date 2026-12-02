"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

// Password ka dabba + aankh wala button — bharne ke baad dekh sakein ki kya likha hai.
// Yahi file chaaron apps mein same hai (restro-os, hotel-os, billiard-os, gym-os).
export function PasswordInput({
  value,
  onChange,
  placeholder,
  minLength,
  autoComplete,
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  minLength?: number;
  autoComplete?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? "text" : "password"}
        name="password"
        value={value}
        onChange={onChange}
        required
        minLength={minLength}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full pl-4 pr-12 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] focus:border-transparent text-sm"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        title={show ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-gray-500 hover:text-gray-800 rounded-r-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1E6FD9]"
      >
        {show ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
      </button>
    </div>
  );
}
