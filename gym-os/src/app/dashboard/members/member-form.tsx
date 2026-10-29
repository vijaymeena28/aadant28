"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Camera } from "lucide-react";
import { compressPhoto, isAnyImage } from "@/lib/image-resize";
import { Field, inputCls } from "../gym-ui";

// Member ki details — naya member aur edit dono mein

export interface MemberValue {
  name: string;
  phone: string;
  email: string;
  gender: string;
  dob: string;
  anniversary: string;
  address: string;
  emergencyName: string;
  emergencyPhone: string;
  bloodGroup: string;
  medicalNotes: string;
  notes: string;
  photo: string | null;
  trainerId: string | null;
  joinedAt: string;
}

export function emptyMember(): MemberValue {
  return {
    name: "", phone: "", email: "", gender: "", dob: "", anniversary: "", address: "", emergencyName: "", emergencyPhone: "",
    bloodGroup: "", medicalNotes: "", notes: "", photo: null, trainerId: null, joinedAt: "",
  };
}

export function memberPayload(v: MemberValue) {
  const n = (s: string) => s.trim() || null;
  return {
    name: v.name.trim(),
    phone: v.phone.trim(),
    email: v.email.trim(),
    gender: n(v.gender),
    dob: n(v.dob),
    anniversary: n(v.anniversary),
    address: n(v.address),
    emergencyName: n(v.emergencyName),
    emergencyPhone: n(v.emergencyPhone),
    bloodGroup: n(v.bloodGroup),
    medicalNotes: n(v.medicalNotes),
    notes: n(v.notes),
    photo: v.photo,
    trainerId: v.trainerId,
    ...(v.joinedAt ? { joinedAt: v.joinedAt } : {}),
  };
}

export function MemberForm({ value, onChange, trainers, more = false }: { value: MemberValue; onChange: (v: MemberValue) => void; trainers: { id: string; name: string }[]; more?: boolean }) {
  const [showMore, setShowMore] = useState(more);
  const set = (patch: Partial<MemberValue>) => onChange({ ...value, ...patch });

  const onPhoto = async (file?: File) => {
    if (!file) return;
    if (!isAnyImage(file)) return toast.error("Please choose a photo");
    try {
      // Kitni bhi badi photo — yahin 100 KB se kam
      set({ photo: await compressPhoto(file) });
    } catch {
      toast.error("Could not read this photo");
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <label className="w-20 h-20 rounded-full bg-gray-100 border-2 border-dashed border-gray-300 flex items-center justify-center overflow-hidden cursor-pointer shrink-0">
          {value.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value.photo} alt="" className="w-full h-full object-cover" />
          ) : (
            <Camera className="w-6 h-6 text-gray-400" />
          )}
          <input type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
        </label>
        <div className="flex-1 grid gap-3">
          <Field label="Full name *"><input className={inputCls} value={value.name} onChange={(e) => set({ name: e.target.value })} autoFocus /></Field>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Mobile *"><input className={inputCls} inputMode="tel" maxLength={14} value={value.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
        <Field label="Gender">
          <select className={inputCls} value={value.gender} onChange={(e) => set({ gender: e.target.value })}>
            <option value="">—</option>
            <option>Male</option>
            <option>Female</option>
            <option>Other</option>
          </select>
        </Field>
        <Field label="Date of birth" hint="Member uses it to open their plan on the counter QR"><input type="date" className={inputCls} value={value.dob} onChange={(e) => set({ dob: e.target.value })} /></Field>
        <Field label="Trainer">
          <select className={inputCls} value={value.trainerId ?? ""} onChange={(e) => set({ trainerId: e.target.value || null })}>
            <option value="">—</option>
            {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
      </div>
      {!showMore ? (
        <button type="button" className="text-sm font-semibold text-[#1E6FD9]" onClick={() => setShowMore(true)}>+ More details (address, emergency, medical…)</button>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Email"><input type="email" className={inputCls} value={value.email} onChange={(e) => set({ email: e.target.value })} /></Field>
          <Field label="Anniversary"><input type="date" className={inputCls} value={value.anniversary} onChange={(e) => set({ anniversary: e.target.value })} /></Field>
          <div className="col-span-2"><Field label="Address"><input className={inputCls} value={value.address} onChange={(e) => set({ address: e.target.value })} /></Field></div>
          <Field label="Emergency contact name"><input className={inputCls} value={value.emergencyName} onChange={(e) => set({ emergencyName: e.target.value })} /></Field>
          <Field label="Emergency phone"><input className={inputCls} inputMode="tel" value={value.emergencyPhone} onChange={(e) => set({ emergencyPhone: e.target.value })} /></Field>
          <Field label="Blood group">
            <select className={inputCls} value={value.bloodGroup} onChange={(e) => set({ bloodGroup: e.target.value })}>
              <option value="">—</option>
              {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => <option key={b}>{b}</option>)}
            </select>
          </Field>
          <Field label="Joined on" hint="Leave empty for today"><input type="date" className={inputCls} value={value.joinedAt} onChange={(e) => set({ joinedAt: e.target.value })} /></Field>
          <div className="col-span-2"><Field label="Medical issues (BP, injury, sugar…)"><input className={inputCls} value={value.medicalNotes} onChange={(e) => set({ medicalNotes: e.target.value })} /></Field></div>
          <div className="col-span-2"><Field label="Notes"><textarea rows={2} className={inputCls} value={value.notes} onChange={(e) => set({ notes: e.target.value })} /></Field></div>
        </div>
      )}
    </div>
  );
}
