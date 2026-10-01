"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { PageSkeleton } from "../page-skeleton";

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Last saved state — isse pata chalta hai kuch badla hai ya nahi
  const [savedSnapshot, setSavedSnapshot] = useState("");
  // GST lena hai ya nahi — owner ka faisla. OFF = 0%
  const [gstOn, setGstOn] = useState(false);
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
    taxPercent: "",
    serviceChargePercent: "",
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
            taxPercent: Number(r.taxPercent) > 0 ? String(Number(r.taxPercent)) : "5",
            serviceChargePercent: r.serviceChargePercent || "0",
            collectCustomerName: r.collectCustomerName ?? true,
            collectCustomerPhone: r.collectCustomerPhone ?? true,
          };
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

  if (loading) return <PageSkeleton />;

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Settings</h1>
      <p className="text-gray-500 mb-6">Manage your restaurant details</p>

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

        <div className="grid grid-cols-2 gap-4">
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

        <div className="grid grid-cols-2 gap-4">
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

      <div className="bg-white rounded-xl border p-6 space-y-4 mb-6">
        <h2 className="font-semibold text-gray-900">Google Review &amp; Instagram</h2>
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
          <p className="text-xs text-gray-500 mt-1">Guests see a Follow button after ordering.</p>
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