"use client";

// Mobile number + desh (🇮🇳 +91 ▾). Desh ka box asli <select> ke upar dikhta hai — click karte hi phone/computer ki apni list khulti hai.
// Register aur Contact form mein. Yeh file chaaron apps mein ek jaisi hai.
import { OTHER_COUNTRIES, TOP_COUNTRIES, findCountry, flagOf, type PhoneCountry } from "@/lib/phone-countries";

const option = (c: PhoneCountry) => (
  <option key={c.iso} value={c.iso}>
    {c.name} (+{c.dial})
  </option>
);

export function PhoneInput({
  id,
  country,
  onCountryChange,
  value,
  onChange,
  name = "phone",
  required,
  inputClassName,
  codeClassName = "border border-gray-300 rounded-lg bg-gray-50 text-sm text-gray-800",
}: {
  id?: string;
  country: string;
  onCountryChange: (iso: string) => void;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  name?: string;
  required?: boolean;
  inputClassName: string;
  // Desh wale box ka rang/kinara — form ke input jaisa dikhe
  codeClassName?: string;
}) {
  const c = findCountry(country) ?? TOP_COUNTRIES[0];
  return (
    <div className="flex gap-2">
      <div className={`relative shrink-0 flex items-center gap-1 px-3 focus-within:ring-2 focus-within:ring-[#1E6FD9] ${codeClassName}`}>
        <span aria-hidden="true">{flagOf(c.iso)}</span>
        <span aria-hidden="true">+{c.dial}</span>
        <span aria-hidden="true" className="text-gray-400 text-xs">▾</span>
        <select
          aria-label="Country"
          value={c.iso}
          onChange={(e) => onCountryChange(e.target.value)}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        >
          {TOP_COUNTRIES.map(option)}
          <option disabled value="">──────────</option>
          {OTHER_COUNTRIES.map(option)}
        </select>
      </div>
      <input
        id={id}
        type="tel"
        name={name}
        required={required}
        autoComplete="tel-national"
        inputMode="tel"
        value={value}
        onChange={onChange}
        placeholder={c.example || "Mobile number"}
        className={`flex-1 min-w-0 ${inputClassName}`}
      />
    </div>
  );
}
