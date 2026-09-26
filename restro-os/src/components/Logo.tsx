import Image from "next/image";

interface LogoProps {
  size?: number;
  showName?: boolean;
  light?: boolean;
}

export function Logo({ size = 36, showName = true, light = false }: LogoProps) {
  return (
    <div className="flex items-center gap-2">
      <Image
        src="/logo.png"
        alt="cafora28"
        width={size}
        height={size}
        className="rounded-lg object-contain"
      />
      {showName && (
        <span className={`font-bold text-xl ${light ? "text-white" : "text-gray-900"}`}>
          cafora28
        </span>
      )}
    </div>
  );
}