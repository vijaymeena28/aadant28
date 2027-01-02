"use client";

// Hotel settings — logo, naam, address; GST aur check-in/out samay hotel-settings.tsx mein

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { confirmDialog } from "@/components/dialogs";
import { MAX_SOURCE_BYTES, isAllowedImage, resizeToDataUrl } from "@/lib/image-resize";

import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { HotelSettings, type HotelSettingsValue } from "./hotel-settings";
import { PhoneAlerts } from "./phone-alerts";
import { WhatsAppSettings } from "./whatsapp-settings";
import { DataExportCard } from "./data-export";
import { DeleteAccountCard } from "@/components/delete-account-card";

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Logo alag se turant save hota hai (form ke Save button ka wait nahi)
  const [logo, setLogo] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  // Last saved state — isse pata chalta hai kuch badla hai ya nahi
  const [savedSnapshot, setSavedSnapshot] = useState("");
  // "Download your data" sirf owner ko
  const [isOwner, setIsOwner] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    address: "",
    city: "",
    phone: "",
    email: "",
    gstNumber: "",
    checkInTime: "12:00",
    checkOutTime: "11:00",
    roomGstMode: "off" as HotelSettingsValue["roomGstMode"],
    roomGstRate: "",
    extrasGstPercent: "0",
    extrasGstIncluded: true,
    serviceChargePercent: "0",
    serviceOnExtras: false,
    weekendDays: [5, 6] as number[],
    reportHour: "23",
    advancedBilling: false,
    roomTariffCap: "",
    planGstPercent: "5",
  });

  useEffect(() => {
    const fetchRestaurant = async () => {
      try {
        const res = await fetch("/hotel/api/restaurant");
        const data = await res.json();
        if (data.success && data.data.length > 0) {
          const r = data.data[0];
          setIsOwner(r.role === "OWNER");
          const loaded = {
            name: r.name || "",
            description: r.description || "",
            address: r.address || "",
            city: r.city || "",
            phone: r.phone || "",
            email: r.email || "",
            gstNumber: r.gstNumber || "",
            checkInTime: r.checkInTime || "12:00",
            checkOutTime: r.checkOutTime || "11:00",
            roomGstMode: (!r.roomGstEnabled ? "off" : r.roomGstRate == null ? "slab" : "fixed") as HotelSettingsValue["roomGstMode"],
            roomGstRate: r.roomGstRate == null ? "" : String(Number(r.roomGstRate)),
            extrasGstPercent: String(Number(r.extrasGstPercent ?? 0)),
            extrasGstIncluded: r.extrasGstIncluded !== false,
            serviceChargePercent: String(Number(r.serviceChargePercent ?? 0)),
            serviceOnExtras: !!r.serviceOnExtras,
            weekendDays: Array.isArray(r.weekendDays) ? r.weekendDays : [5, 6],
            reportHour: r.reportHour == null ? "off" : String(r.reportHour),
            advancedBilling: !!r.advancedBilling,
            roomTariffCap: r.roomTariffCap == null ? "" : String(Number(r.roomTariffCap)),
            planGstPercent: String(Number(r.planGstPercent ?? 5)),
          };
          setLogo(r.logo || null);
          setForm(loaded);
          setSavedSnapshot(JSON.stringify(loaded));
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchRestaurant();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    if (type === "checkbox") {
      setForm({ ...form, [name]: (e.target as HTMLInputElement).checked });
    } else {
      setForm({ ...form, [name]: value });
    }
  };

  const dirty = !loading && savedSnapshot !== "" && JSON.stringify(form) !== savedSnapshot;

  // Bina save kiye tab band/refresh kare toh browser warning de
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const handleSave = async () => {
    if (form.roomGstMode === "fixed" && !(Number(form.roomGstRate) > 0)) {
      toast.error("Enter your room GST %");
      return;
    }
    setSaving(true);
    try {
      // GST dropdown → DB ke fields (off / slab = rate null / fixed = rate)
      const { roomGstMode, ...rest } = form;
      const res = await fetch("/hotel/api/restaurant", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...rest,
          roomGstEnabled: roomGstMode !== "off",
          roomGstRate: roomGstMode === "fixed" ? Number(form.roomGstRate) : null,
          extrasGstPercent: Number(form.extrasGstPercent) || 0,
          serviceChargePercent: Number(form.serviceChargePercent) || 0,
          ...(form.advancedBilling ? { roomTariffCap: form.roomTariffCap === "" ? null : Number(form.roomTariffCap), planGstPercent: Number(form.planGstPercent) || 0 } : { roomTariffCap: undefined, planGstPercent: undefined }),
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Settings saved");
        setSavedSnapshot(JSON.stringify(form));
      } else {
        toast.error(data.error || "Failed to save");
      }
    } catch {
      toast.error("Network problem — settings were not saved");
    } finally {
      setSaving(false);
    }
  };

  const saveLogo = async (value: string | null) => {
    setLogoBusy(true);
    try {
      const res = await fetch("/hotel/api/restaurant", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ logo: value }),
      });
      const data = await res.json();
      if (data.success) {
        setLogo(value);
        toast.success(value ? "Logo updated" : "Logo removed");
        window.dispatchEvent(new Event("restroos:logo-changed"));
      } else {
        toast.error(data.error || "Could not save the logo");
      }
    } catch {
      toast.error("Network problem — logo was not saved");
    } finally {
      setLogoBusy(false);
    }
  };

  const onLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!isAllowedImage(file)) {
      toast.error("Please choose a JPG, PNG or WebP image");
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      toast.error("Image is too large — please choose one under 5 MB");
      return;
    }
    try {
      await saveLogo(await resizeToDataUrl(file, 300));
    } catch {
      toast.error("Could not read this image. Please try another one.");
    }
  };

  const removeLogo = async () => {
    if (!(await confirmDialog("Remove the hotel logo?", { confirmLabel: "Remove", danger: true }))) return;
    saveLogo(null);
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Settings</h1>
      <p className="text-gray-500 mb-6">Manage your hotel details</p>

      {/* Sidebar ke restaurant card se seedha yahan (#logo) */}
      <div id="logo" className="bg-white rounded-xl border p-6 mb-6 scroll-mt-24">
        <h2 className="font-semibold text-gray-900 mb-1">Hotel Logo</h2>
        <p className="text-xs text-gray-500 mb-4">
          Printed on guest bills. A square image works best.
        </p>
        <div className="flex items-center gap-4">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="Hotel logo" className="w-20 h-20 rounded-full object-cover border" />
          ) : (
            <div className="w-20 h-20 rounded-full bg-[#1E6FD9] flex items-center justify-center text-white text-3xl font-bold">
              {(form.name || "H").charAt(0)}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <label className={`px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-[#1E6FD9] hover:bg-[#1558B0] cursor-pointer ${logoBusy ? "opacity-60 pointer-events-none" : ""}`}>
              {logoBusy ? "Saving…" : logo ? "Change logo" : "Upload logo"}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onLogoFile} className="hidden" />
            </label>
            {logo && (
              <button onClick={removeLogo} disabled={logoBusy} className="px-4 py-2.5 rounded-lg text-sm font-medium bg-red-50 text-red-600 disabled:opacity-60">
                Remove
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border p-6 space-y-4 mb-6">
        <h2 className="font-semibold text-gray-900">Basic Info</h2>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Hotel Name</label>
          <input type="text" name="name" value={form.name} onChange={handleChange}
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <textarea name="description" value={form.description} onChange={handleChange} rows={3}
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] resize-none" />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input type="email" name="email" value={form.email} onChange={handleChange}
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
        </div>
      </div>

      <div className="bg-white rounded-xl border p-6 space-y-4 mb-6">
        <h2 className="font-semibold text-gray-900">Location & Contact</h2>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
          <input type="text" name="address" value={form.address} onChange={handleChange}
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
            <input type="text" name="city" value={form.city} onChange={handleChange}
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
            <input type="tel" name="phone" value={form.phone} onChange={handleChange}
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
          </div>
        </div>
      </div>

      <PhoneAlerts />

      <WhatsAppSettings />

      <HotelSettings
          value={form}
          onChange={(patch) => setForm({ ...form, ...patch })}
          isOwner={isOwner}
        />


      {isOwner && <DataExportCard api="/hotel/api/export" future what="bookings, payments, room service charges, guests, rooms and stock" />}

      {/* DPDP — owner ka account delete (box khud owner hone pe hi dikhta hai) */}

      <DeleteAccountCard base="/hotel" />


      {/* Sticky save bar — lamba form scroll karke neeche nahi jaana padta */}
      <div className="sticky bottom-0 -mx-4 px-4 py-3 bg-gray-50/95 backdrop-blur border-t flex items-center gap-3">
        {/* Button left mein — right corner mein Sound/Phone alert ke fixed buttons hote hain */}
        <button onClick={handleSave} disabled={saving || !dirty}
          className="px-6 py-3 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-xl transition">
          {saving ? "Saving..." : "Save Settings"}
        </button>
        <span className={`text-sm flex-1 ${dirty ? "text-amber-700 font-medium" : "text-gray-400"}`}>
          {dirty ? "Unsaved changes" : "All changes saved"}
        </span>
      </div>
    </div>
  );
}