import Image from "next/image";
import Link from "next/link";
import { BUSINESS } from "@/lib/business";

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
          <Link href="/" className="inline-block">
            <Image
              src="/logo-full.png"
              alt={`${BUSINESS.brand} — smart service`}
              width={1000}
              height={423}
              className="w-72 sm:w-80 h-auto"
              priority
            />
          </Link>
        </div>
        {children}
      </div>
    </div>
  );
}
