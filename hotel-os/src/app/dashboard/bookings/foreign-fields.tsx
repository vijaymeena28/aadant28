"use client";

import { input } from "@/lib/hotel/ui";

// Videshi guest — Form C ki details (passport, visa, kahan se aaye). Checkbox off = Indian guest (null)
export type ForeignInfo = {
  nationality: string;
  passportNo: string;
  passportIssue: string;
  passportExpiry: string;
  visaNo: string;
  visaType: string;
  visaExpiry: string;
  arrivedInIndia: string;
  arrivedFrom: string;
  nextDestination: string;
  purpose: string;
};

export const EMPTY_FOREIGN: ForeignInfo = {
  nationality: "",
  passportNo: "",
  passportIssue: "",
  passportExpiry: "",
  visaNo: "",
  visaType: "",
  visaExpiry: "",
  arrivedInIndia: "",
  arrivedFrom: "",
  nextDestination: "",
  purpose: "Tourism",
};

const label = "text-sm font-medium text-gray-700";

export function ForeignFields({ value, onChange }: { value: ForeignInfo | null; onChange: (v: ForeignInfo | null) => void }) {
  const f = value;
  const set = (k: keyof ForeignInfo, v: string) => f && onChange({ ...f, [k]: v });
  const text = (k: keyof ForeignInfo, title: string, req = false, type = "text") => (
    <label className={label}>
      {title}{req && " *"}
      <input type={type} className={`${input} mt-1`} value={f?.[k] ?? ""} onChange={(e) => set(k, e.target.value)} required={req} maxLength={60} />
    </label>
  );
  return (
    <div className="rounded-xl border border-dashed p-3">
      <label className="flex items-center gap-2 text-sm font-medium text-gray-800 cursor-pointer">
        <input type="checkbox" checked={!!f} onChange={(e) => onChange(e.target.checked ? { ...EMPTY_FOREIGN } : null)} className="w-4 h-4 accent-[#1E6FD9]" />
        Foreign national (Form C)
      </label>
      {f && (
        <div className="grid sm:grid-cols-2 gap-3 mt-3">
          {text("nationality", "Nationality", true)}
          {text("passportNo", "Passport number", true)}
          {text("passportIssue", "Passport issue date", false, "date")}
          {text("passportExpiry", "Passport expiry", false, "date")}
          {text("visaNo", "Visa number", true)}
          {text("visaType", "Visa type")}
          {text("visaExpiry", "Visa expiry", false, "date")}
          {text("arrivedInIndia", "Arrived in India on", false, "date")}
          {text("arrivedFrom", "Arrived from (city, country)")}
          {text("nextDestination", "Next destination")}
          {text("purpose", "Purpose of visit")}
        </div>
      )}
    </div>
  );
}
