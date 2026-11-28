import Image from "next/image";
import { BUSINESS } from "@/lib/business";

interface LogoProps {
  size?: number;
  showName?: boolean;
  light?: boolean;
}

// Poori logo (icon + AADANT28) — dark (navy) background ke liye, naam safed
// iconClassName se icon ka size, textClassName se naam ka size
export function FullLogo({
  iconClassName = "h-10 w-10",
  textClassName = "text-2xl",
}: {
  iconClassName?: string;
  textClassName?: string;
}) {
  return (
    <span className="flex items-center gap-2.5">
      <Image
        src="/logo-icon.png"
        alt={`${BUSINESS.brand} logo`}
        width={512}
        height={512}
        // Icon 72px se bada kahin nahi dikhta — iske bina 1080px wali image aati thi
        sizes="72px"
        className={`${iconClassName} shrink-0`}
        priority
      />
      <span className={`font-extrabold tracking-tight leading-none text-white ${textClassName}`}>
        AADANT<span className="text-[#7DB8F5]">28</span>
      </span>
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
          src="/logo-icon.png"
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
