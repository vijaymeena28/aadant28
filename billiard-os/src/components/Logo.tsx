import Image from "next/image";
import { BUSINESS } from "@/lib/business";

interface LogoProps {
  size?: number;
  showName?: boolean;
  light?: boolean;
}

// Poori logo (icon + AADANT28 + smart service) — safed patti pe, taaki dark background pe bhi saaf dikhe
// imgClassName se size: jaise "h-12 w-auto" ya "w-full h-auto"
export function FullLogo({ imgClassName = "h-12 w-auto", padded = true }: { imgClassName?: string; padded?: boolean }) {
  return (
    <span className={`inline-flex items-center justify-center bg-white rounded-2xl shadow-md ${padded ? "px-3 py-1.5" : ""}`}>
      <Image
        src="/billiard/logo-full.png"
        alt={`${BUSINESS.brand} — smart service`}
        width={1000}
        height={423}
        className={imgClassName}
        priority
      />
    </span>
  );
}

// Icon (haath + phone) + brand naam. Nayi logo aaye toh sirf public/logo-icon.png badlo
export function Logo({ size = 44, showName = true, light = false }: LogoProps) {
  return (
    <div className="flex items-center gap-2.5">
      {/* Dark background (light=true) pe safed tile — icon saaf dikhe */}
      <span
        className={`flex items-center justify-center shrink-0 ${light ? "bg-white rounded-xl shadow-md" : ""}`}
        style={{ width: size, height: size }}
      >
        <Image
          src="/billiard/logo-icon.png"
          alt={`${BUSINESS.brand} logo`}
          width={size}
          height={size}
          className="object-contain"
          style={{ width: light ? size * 0.86 : size, height: light ? size * 0.86 : size }}
          priority
        />
      </span>
      {showName && (
        <span className={`font-extrabold text-xl tracking-wide ${light ? "text-white" : "text-gray-900"}`}>
          {BUSINESS.brand}
        </span>
      )}
    </div>
  );
}
