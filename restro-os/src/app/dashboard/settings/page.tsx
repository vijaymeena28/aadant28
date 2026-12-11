"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { confirmDialog } from "@/components/dialogs";
import { MAX_SOURCE_BYTES, isAllowedImage, resizeToDataUrl } from "@/lib/image-resize";

import { PREP_HOURS, REPORT_HOURS, prepHourLabel, reportHourLabel } from "@/lib/prep-hours";
import { PageSkeleton } from "../page-skeleton";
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
  // GST lena hai ya nahi — owner ka faisla. OFF = 0%
  const [gstOn, setGstOn] = useState(false);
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
    googleReviewUrl: "",
    instagramUrl: "",
    facebookUrl: "",
    whatsappNumber: "",
    tipUpiId: "",
    taxPercent: "",
    serviceChargePercent: "",
    kitchenAlertMinutes: "15",
    prepNotifyHour: "22",
    reportHour: "23",
    quickNotes: [] as string[],
    showPopular: true,
    collectCustomerName: true,
    collectCustomerPhone: true,
  });

  useEffect(() => {
    const fetchRestaurant = async () => {
      try {
        const res = await fetch("/api/restaurant");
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
            googleReviewUrl: r.googleReviewUrl || "",
            instagramUrl: r.instagramUrl || "",
            facebookUrl: r.facebookUrl || "",
            whatsappNumber: r.whatsappNumber || "",
            tipUpiId: r.tipUpiId || "",
            taxPercent: Number(r.taxPercent) > 0 ? String(Number(r.taxPercent)) : "5",
            serviceChargePercent: r.serviceChargePercent || "0",
            kitchenAlertMinutes: String(r.kitchenAlertMinutes ?? 15),
            prepNotifyHour: r.prepNotifyHour == null ? "off" : String(r.prepNotifyHour),
            reportHour: r.reportHour == null ? "off" : String(r.reportHour),
            quickNotes: Array.isArray(r.quickNotes) ? r.quickNotes : [],
            showPopular: r.showPopular ?? true,
            collectCustomerName: r.collectCustomerName ?? true,
            collectCustomerPhone: r.collectCustomerPhone ?? true,
          };
          setLogo(r.logo || null);
          const gst = Number(r.taxPercent) > 0;
          setGstOn(gst);
          setForm(loaded);
          setSavedSnapshot(JSON.stringify({ form: loaded, gstOn: gst }));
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

  const dirty = !loading && savedSnapshot !== "" && JSON.stringify({ form, gstOn }) !== savedSnapshot;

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
    setSaving(true);
    try {
      const res = await fetch("/api/restaurant", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, taxPercent: gstOn ? form.taxPercent : "0" }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Settings saved");
        setSavedSnapshot(JSON.stringify({ form, gstOn }));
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
      const res = await fetch("/api/restaurant", {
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
    if (!(await confirmDialog("Remove the restaurant logo?", { confirmLabel: "Remove", danger: true }))) return;
    saveLogo(null);
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Settings</h1>
      <p className="text-gray-500 mb-6">Manage your restaurant details</p>

      {/* Sidebar ke restaurant card se seedha yahan (#logo) */}
      <div id="logo" className="bg-white rounded-xl border p-6 mb-6 scroll-mt-24">
        <h2 className="font-semibold text-gray-900 mb-1">Restaurant Logo</h2>
        <p className="text-xs text-gray-500 mb-4">
          Guests see it when they scan the table QR, and it is printed on bills. A square image works best.
        </p>
        <div className="flex items-center gap-4">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="Restaurant logo" className="w-20 h-20 rounded-full object-cover border" />
          ) : (
            <div className="w-20 h-20 rounded-full bg-[#1E6FD9] flex items-center justify-center text-white text-3xl font-bold">
              {(form.name || "R").charAt(0)}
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
          <label className="block text-sm font-medium text-gray-700 mb-1">Restaurant Name</label>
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

      <div className="bg-white rounded-xl border p-6 space-y-4 mb-6">
        <h2 className="font-semibold text-gray-900">Tax & Billing</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">GST Number</label>
            <input type="text" name="gstNumber" value={form.gstNumber} onChange={handleChange}
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
          </div>
          <div>
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1 cursor-pointer">
              <input type="checkbox" checked={gstOn} onChange={(e) => setGstOn(e.target.checked)} className="w-4 h-4 accent-[#1E6FD9]" />
              Charge GST to customers
            </label>
            {gstOn ? (
              <div className="flex items-center gap-2">
                <input type="number" name="taxPercent" value={form.taxPercent} onChange={handleChange} min={0} max={28} step="0.5"
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
                <span className="text-sm text-gray-500">%</span>
              </div>
            ) : (
              <p className="text-xs text-gray-500 mt-1">GST is off — menu prices are the final prices.</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Service Charge %</label>
            <input type="number" name="serviceChargePercent" value={form.serviceChargePercent} onChange={handleChange}
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
            <p className="text-xs text-gray-500 mt-1">Applied to the final bill (0 = off)</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border p-6 space-y-3 mb-6">
        <h2 className="font-semibold text-gray-900">Kitchen delay alert</h2>
        <p className="text-xs text-gray-500 -mt-1">
          If an order is not ready after this many minutes, its card turns red on Live Orders and KOT, and owners/managers get one phone alert.
        </p>
        <div className="flex items-center gap-2 max-w-xs">
          <input type="number" name="kitchenAlertMinutes" value={form.kitchenAlertMinutes} onChange={handleChange} min={0} max={90} step={1}
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
          <span className="text-sm text-gray-500 shrink-0">minutes</span>
        </div>
        <p className="text-xs text-gray-500">0 = off. Usually 15–20 minutes.</p>
      </div>

      <div className="bg-white rounded-xl border p-6 space-y-3 mb-6">
        <label className="flex items-start gap-3 pb-3 mb-1 border-b">
          <input type="checkbox" name="showPopular" checked={form.showPopular} onChange={handleChange} className="w-5 h-5 mt-0.5" />
          <span>
            <span className="font-semibold text-gray-900">Show &quot;Popular&quot; dishes on the QR menu</span>
            <span className="block text-xs text-gray-500">Your 6 best-selling dishes of the last 30 days, shown at the top of the menu.</span>
          </span>
        </label>
        <h2 className="font-semibold text-gray-900">Quick instruction buttons</h2>
        <p className="text-xs text-gray-500 -mt-1">Guests tap these when adding a dish (e.g. &quot;No onion&quot;). They show on the KOT. Up to 12.</p>
        <div className="flex flex-wrap gap-2">
          {form.quickNotes.map((n) => (
            <span key={n} className="inline-flex items-center gap-1 h-9 pl-3 pr-1 rounded-full bg-gray-100 text-sm">
              {n}
              <button type="button" onClick={() => setForm({ ...form, quickNotes: form.quickNotes.filter((x) => x !== n) })} aria-label={`Remove ${n}`} className="w-7 h-7 rounded-full hover:bg-gray-200 text-gray-500">×</button>
            </span>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const input = (e.currentTarget.elements.namedItem("newNote") as HTMLInputElement);
            const v = input.value.trim().slice(0, 30);
            if (v && !form.quickNotes.includes(v) && form.quickNotes.length < 12) setForm({ ...form, quickNotes: [...form.quickNotes, v] });
            input.value = "";
          }}
          className="flex gap-2 max-w-sm"
        >
          <input name="newNote" maxLength={30} placeholder="Add a button, e.g. Extra cheese" className="flex-1 min-w-0 px-4 py-2.5 border border-gray-300 rounded-lg text-sm" />
          <button type="submit" className="px-4 rounded-lg bg-gray-900 text-white text-sm font-semibold">Add</button>
        </form>
      </div>

      <div className="bg-white rounded-xl border p-6 space-y-3 mb-6">
        <h2 className="font-semibold text-gray-900">Daily prep notification</h2>
        <p className="text-xs text-gray-500 -mt-1">
          A phone alert with the expected orders, dishes to keep ready and stock that may run short. Goes to staff who turned on &quot;Phone alert&quot;.
        </p>
        <select
          name="prepNotifyHour"
          value={form.prepNotifyHour}
          onChange={(e) => setForm({ ...form, prepNotifyHour: e.target.value })}
          className="w-full max-w-xs px-4 py-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
        >
          {PREP_HOURS.map((h) => (
            <option key={h} value={String(h)}>{prepHourLabel(h)}</option>
          ))}
          <option value="off">Off — don&apos;t send</option>
        </select>

        <h3 className="font-semibold text-gray-900 pt-3">Daily sales report</h3>
        <p className="text-xs text-gray-500 -mt-2">
          Today&apos;s sales, cash / UPI split and top dishes — sent only to owners and managers who turned on &quot;Phone alert&quot;.
        </p>
        <select
          name="reportHour"
          value={form.reportHour}
          onChange={(e) => setForm({ ...form, reportHour: e.target.value })}
          className="w-full max-w-xs px-4 py-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
        >
          {REPORT_HOURS.map((h) => (
            <option key={h} value={String(h)}>{reportHourLabel(h)}</option>
          ))}
          <option value="off">Off — don&apos;t send</option>
        </select>
      </div>

      <div className="bg-white rounded-xl border p-6 space-y-4 mb-6">
        <h2 className="font-semibold text-gray-900">Social &amp; Reviews</h2>
        <p className="text-xs text-gray-500 -mt-2">
          Guests see these buttons as soon as they scan the table QR, and again after ordering. Leave a field empty to hide
          that button.
        </p>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Google Review URL</label>
          <input type="url" name="googleReviewUrl" value={form.googleReviewUrl} onChange={handleChange}
            placeholder="https://g.page/your-restaurant/review"
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Instagram Page URL</label>
          <input type="url" name="instagramUrl" value={form.instagramUrl} onChange={handleChange}
            placeholder="https://instagram.com/your-restaurant"
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Facebook Page URL</label>
          <input type="url" name="facebookUrl" value={form.facebookUrl} onChange={handleChange}
            placeholder="https://facebook.com/your-restaurant"
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">WhatsApp Number</label>
          <input type="tel" name="whatsappNumber" value={form.whatsappNumber} onChange={handleChange}
            placeholder="9876543210" inputMode="tel" maxLength={14}
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
          <p className="text-xs text-gray-500 mt-1">Guests can tap to chat with you on WhatsApp.</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Tips UPI ID (for the whole team)</label>
          <input type="text" name="tipUpiId" value={form.tipUpiId} onChange={handleChange}
            placeholder="team@okaxis"
            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
          <p className="text-xs text-gray-500 mt-1">
            Guests see &ldquo;Tip your server&rdquo; on the bill link. Tips go to the waiter&apos;s own UPI (add it in Attendance &amp; Salary → Staff); if the waiter has none, they go here. Leave empty to hide tips.
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl border p-6 space-y-4 mb-6">
        <h2 className="font-semibold text-gray-900">Customer Data Collection</h2>
        <label className="flex items-center gap-3 cursor-pointer">
          <input type="checkbox" name="collectCustomerName" checked={form.collectCustomerName} onChange={handleChange} className="accent-[#1E6FD9] w-4 h-4" />
          <span className="text-sm">Ask customer for name</span>
        </label>
        <label className="flex items-center gap-3 cursor-pointer">
          <input type="checkbox" name="collectCustomerPhone" checked={form.collectCustomerPhone} onChange={handleChange} className="accent-[#1E6FD9] w-4 h-4" />
          <span className="text-sm">Ask customer for phone number</span>
        </label>
      </div>

      {isOwner && <DataExportCard what="bills, dish-wise sales, customers, menu, staff, stock and reservations" />}

      {/* DPDP — owner ka account delete (box khud owner hone pe hi dikhta hai) */}

      <DeleteAccountCard />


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