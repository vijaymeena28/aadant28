import type { Metadata } from "next";
import Image from "next/image";
import { BUSINESS } from "@/lib/business";

// AADANT28 app (PWA) — sirf owner/staff wale pages pe install ho sake
export const metadata: Metadata = {
  manifest: "/billiard/manifest.json",
  appleWebApp: { capable: true, title: "AADANT28", statusBarStyle: "default" },
};


export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#E8F3FE] via-white to-[#F6FAFF] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          {/* Poori logo (naam + tagline) — safed background pe saaf dikhti hai */}
          {/* Home page restro-os (aadant28.in) pe hai — <Link> /billiard jod deta, isliye seedha <a> */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className="inline-block">
            <Image
              src="/billiard/logo-full.png"
              alt={`${BUSINESS.brand} — smart service`}
              width={1000}
              height={423}
              className="w-72 sm:w-80 h-auto"
              priority
            />
          </a>
        </div>
        {children}
      </div>
    </div>
  );
}
