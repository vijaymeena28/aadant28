"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";

// Kisi page pe error aaye toh khaali safed screen nahi — saaf message + dobara try / login
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Page error:", error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6FAFF] p-4">
      <div className="bg-white rounded-2xl border border-[#D5E7FB] p-8 max-w-sm w-full text-center">
        <TriangleAlert className="w-10 h-10 mx-auto text-amber-500 mb-3" strokeWidth={1.5} aria-hidden="true" />
        <h1 className="text-xl font-bold text-gray-900 mb-2">Something went wrong</h1>
        <p className="text-gray-500 text-sm mb-6">
          This page could not load. Please try again. If it keeps happening, log in again.
        </p>
        <div className="flex flex-col gap-2">
          <button
            onClick={reset}
            className="w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold rounded-lg text-sm"
          >
            Try again
          </button>
          <Link href="/login" className="w-full py-2.5 border border-gray-300 text-gray-700 font-semibold rounded-lg text-sm hover:bg-gray-50">
            Go to login
          </Link>
        </div>
      </div>
    </div>
  );
}
