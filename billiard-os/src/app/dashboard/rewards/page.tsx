"use client";

import { toast } from "sonner";
import { confirmDialog } from "@/components/dialogs";
import { useCallback, useEffect, useState } from "react";
import { peekCache, putCache } from "@/lib/page-cache";
import { TierEditor } from "./tiers";
import { Gift, Pause, Play, Trash2 } from "lucide-react";

interface Program {
  enabled: boolean;
  cardName: string;
  stampIcon: string;
  minBillAmount: number;
  maxStampsPerDay: number;
  expiryDays: number | null;
}

interface Reward {
  id: string;
  title: string;
  type: "FREE_ITEM" | "FLAT" | "PERCENT" | "CUSTOM";
  stampsRequired: number;
  value: number;
  maxDiscount: number | null;
  menuItemId: string | null;
  menuItemName: string | null;
  menuItemPrice: number | null;
  isActive: boolean;
}

interface Member {
  name: string | null;
  phone: string | null;
  stamps: number;
  totalStamps: number;
  rewardsUsed: number;
  lastStampAt: string | null;
}

interface CardState {
  cardName: string;
  stampIcon: string;
  stamps: number;
  totalStamps: number;
  size: number;
  rewards: { id: string; title: string; stampsRequired: number; unlocked: boolean; redeemed: boolean }[];
}

interface MenuOption {
  id: string;
  name: string;
  price: number;
}

const ICONS = ["☕", "🍕", "🍔", "🍩", "🍦", "🥤", "🍜", "⭐", "❤️"];

const input =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";

function rewardLabel(r: Reward) {
  if (r.type === "FREE_ITEM") return `Free ${r.menuItemName ?? "item"}${r.menuItemPrice != null ? ` (₹${r.menuItemPrice})` : ""}`;
  if (r.type === "FLAT") return `₹${r.value} off the bill`;
  if (r.type === "CUSTOM") return "Given by staff";
  return `${r.value}% off${r.maxDiscount ? ` (up to ₹${r.maxDiscount})` : ""}`;
}

function StampRow({ icon, stamps, size }: { icon: string; stamps: number; size: number }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {Array.from({ length: size }, (_, i) => (
        <span
          key={i}
          className={`w-9 h-9 rounded-full flex items-center justify-center text-lg border-2 ${
            i < stamps ? "bg-[#E8F3FE] border-[#1E6FD9]" : "border-dashed border-gray-300 grayscale opacity-30"
          }`}
        >
          {icon}
        </span>
      ))}
    </div>
  );
}

const emptyReward = { title: "", stampsRequired: "5", type: "FREE_ITEM", value: "", maxDiscount: "", menuItemId: "" };

export default function RewardsPage() {
  // Pichhli baar ka data (isi tab mein) — page turant dikhe, naya peeche se aa jaata hai
  const cached = peekCache<{ program: Program; rewards: Reward[]; members: Member[]; stats: { members: number; stampsGiven: number; redemptions: number }; canConfigure: boolean }>("loyalty");
  const [program, setProgram] = useState<Program | null>(cached?.program ?? null);
  const [rewards, setRewards] = useState<Reward[]>(cached?.rewards ?? []);
  const [members, setMembers] = useState<Member[]>(cached?.members ?? []);
  const [stats, setStats] = useState(cached?.stats ?? { members: 0, stampsGiven: 0, redemptions: 0 });
  const [canConfigure, setCanConfigure] = useState(cached?.canConfigure ?? false);
  const [menu, setMenu] = useState<MenuOption[]>([]);
  const [loading, setLoading] = useState(!cached);
  const [saving, setSaving] = useState("");

  const [form, setForm] = useState<Program | null>(cached?.program ?? null);
  const [newReward, setNewReward] = useState(emptyReward);

  // Counter lookup
  const [phone, setPhone] = useState("");
  const [lookupName, setLookupName] = useState("");
  const [lookup, setLookup] = useState<{ found: boolean; name: string | null; card: CardState | null } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/billiard/api/loyalty");
      const data = await res.json();
      if (data.success) {
        setProgram(data.data.program);
        setForm(data.data.program);
        setRewards(data.data.rewards);
        setMembers(data.data.members);
        setStats(data.data.stats);
        setCanConfigure(data.data.canConfigure);
        putCache("loyalty", data.data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Free item chunne ke liye menu (sirf owner/manager)
  useEffect(() => {
    if (!canConfigure) return;
    fetch("/billiard/api/menu/categories")
      .then((r) => r.json())
      .then((d) => {
        if (!d.success) return;
        const items: MenuOption[] = [];
        for (const c of d.data) for (const i of c.items) items.push({ id: i.id, name: i.name, price: Number(i.basePrice) });
        setMenu(items);
        // Menu khaali — free item ka option kaam ka nahi, ₹ off se shuru karo
        if (items.length === 0) setNewReward((r) => (r.type === "FREE_ITEM" ? { ...r, type: "FLAT" } : r));
      })
      .catch(() => {});
  }, [canConfigure]);

  const call = async (key: string, url: string, method: string, body?: object) => {
    setSaving(key);
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!data.success) toast.error(data.error);
      return data;
    } catch {
      toast.error("Something went wrong");
      return { success: false };
    } finally {
      setSaving("");
    }
  };

  const saveProgram = async (patch: Partial<Program>) => {
    const data = await call("program", "/billiard/api/loyalty", "PATCH", patch);
    if (data.success) load();
  };

  const addReward = async () => {
    const body = {
      title: newReward.title,
      stampsRequired: parseInt(newReward.stampsRequired) || 0,
      type: newReward.type,
      value: parseFloat(newReward.value) || 0,
      maxDiscount: newReward.maxDiscount ? parseFloat(newReward.maxDiscount) : null,
      menuItemId: newReward.menuItemId || null,
    };
    const data = await call("reward", "/billiard/api/loyalty/rewards", "POST", body);
    if (data.success) {
      setNewReward(emptyReward);
      load();
    }
  };

  const toggleReward = async (r: Reward) => {
    const data = await call(`r-${r.id}`, "/billiard/api/loyalty/rewards", "PATCH", { rewardId: r.id, isActive: !r.isActive });
    if (data.success) load();
  };

  const deleteReward = async (r: Reward) => {
    if (!(await confirmDialog(`Delete the reward "${r.title}"?`))) return;
    const data = await call(`r-${r.id}`, `/billiard/api/loyalty/rewards?rewardId=${r.id}`, "DELETE");
    if (data.success) load();
  };

  const findCard = async () => {
    setLookup(null);
    const data = await call("lookup", `/billiard/api/loyalty/card?phone=${encodeURIComponent(phone.trim())}`, "GET");
    if (data.success) {
      setLookup(
        data.data.customer
          ? { found: true, name: data.data.customer.name, card: data.data.card }
          : { found: false, name: null, card: null }
      );
    }
  };

  const giveStamp = async () => {
    const data = await call("stamp", "/billiard/api/loyalty/card", "POST", {
      action: "stamp",
      phone: phone.trim(),
      name: lookupName.trim() || undefined,
    });
    if (data.success) {
      setLookup({ found: true, name: lookup?.name || lookupName || null, card: data.data });
      load();
    }
  };

  const redeem = async (rewardId: string, title: string) => {
    if (!(await confirmDialog(`Give "${title}" to this customer now?`))) return;
    const data = await call("redeem", "/billiard/api/loyalty/card", "POST", { action: "redeem", phone: phone.trim(), rewardId });
    if (data.success) {
      setLookup((l) => (l ? { ...l, card: data.data } : l));
      load();
    }
  };

  if (loading || !program || !form) return <p className="text-gray-500 py-20 text-center">Loading rewards...</p>;

  const activeRewards = rewards.filter((r) => r.isActive);
  const size = activeRewards.reduce((m, r) => Math.max(m, r.stampsRequired), 0);

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Rewards</h1>
          <p className="text-gray-500 text-sm">A digital stamp card that brings guests back</p>
        </div>
        <span className={`text-xs font-semibold px-3 py-1 rounded-full ${program.enabled ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600"}`}>
          {program.enabled ? "● Stamp card is ON" : "○ Stamp card is OFF"}
        </span>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-6">
        {[
          { label: "Members", value: stats.members },
          { label: "Stamps given", value: stats.stampsGiven },
          { label: "Rewards used", value: stats.redemptions },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl border p-4">
            <p className="text-xs text-gray-500">{s.label}</p>
            <p className="text-2xl font-bold text-gray-900">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Counter: stamp / redeem */}
      <section className="bg-white rounded-xl border p-5 mb-6">
        <h2 className="font-semibold text-gray-900 mb-1">Counter</h2>
        <p className="text-sm text-gray-500 mb-4">
          Stamps are added automatically when a table&apos;s bill is settled. For walk-in guests, enter their mobile number here.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value.replace(/\D/g, "").slice(0, 10));
              setLookup(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && phone.length === 10 && findCard()}
            placeholder="Guest mobile number"
            inputMode="numeric"
            className={`${input} sm:max-w-xs`}
          />
          <button
            onClick={findCard}
            disabled={phone.length !== 10 || saving !== ""}
            className="px-5 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm"
          >
            {saving === "lookup" ? "Searching..." : "Find card"}
          </button>
        </div>

        {lookup && (
          <div className="mt-4 border rounded-xl p-4 bg-[#F6FAFF]">
            {!lookup.found && (
              <div className="mb-3">
                <p className="text-sm text-gray-600 mb-2">New guest — add their name (optional) and give the first stamp.</p>
                <input value={lookupName} onChange={(e) => setLookupName(e.target.value)} placeholder="Guest name" className={`${input} sm:max-w-xs`} />
              </div>
            )}
            {lookup.card && (
              <>
                <p className="font-semibold text-gray-900 mb-2">
                  {lookup.name || "Guest"} · {lookup.card.stamps}/{lookup.card.size} stamps
                  <span className="text-xs font-normal text-gray-500"> · {lookup.card.totalStamps} lifetime</span>
                </p>
                <StampRow icon={lookup.card.stampIcon} stamps={lookup.card.stamps} size={lookup.card.size} />
                <div className="mt-3 flex flex-wrap gap-2">
                  {lookup.card.rewards.map((r) => (
                    <span key={r.id} className={`text-xs rounded-full px-3 py-1 ${r.redeemed ? "bg-gray-100 text-gray-400 line-through" : r.unlocked ? "bg-emerald-100 text-emerald-700 font-semibold" : "bg-white border text-gray-600"}`}>
                      {r.stampsRequired} → {r.title}
                    </span>
                  ))}
                </div>
                {lookup.card.rewards.filter((r) => r.unlocked).map((r) => (
                  <button
                    key={r.id}
                    onClick={() => redeem(r.id, r.title)}
                    disabled={saving !== ""}
                    className="mt-3 mr-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm"
                  >
                    <Gift className="w-4 h-4" aria-hidden="true" /> Give &ldquo;{r.title}&rdquo;
                  </button>
                ))}
              </>
            )}
            <div className="mt-3">
              <button
                onClick={giveStamp}
                disabled={saving !== "" || !program.enabled}
                className="px-4 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg text-sm"
              >
                {saving === "stamp" ? "Adding..." : `+ Give 1 stamp ${program.stampIcon}`}
              </button>
              {!program.enabled && <p className="text-xs text-gray-500 mt-1">Turn on the stamp card below to give stamps.</p>}
              <p className="text-xs text-gray-500 mt-2">
                Rewards for app orders are applied in Billing. Use &ldquo;Give&rdquo; here only when the guest is not billed through AADANT28.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Settings */}
      {canConfigure && (
        <section className="bg-white rounded-xl border p-5 mb-6">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="font-semibold text-gray-900">Stamp card</h2>
              <p className="text-sm text-gray-500">Guests get 1 stamp per visit when their bill is settled.</p>
            </div>
            <button
              onClick={() => saveProgram({ enabled: !program.enabled })}
              disabled={saving !== ""}
              className={`relative w-12 h-7 rounded-full transition shrink-0 ${program.enabled ? "bg-green-500" : "bg-gray-300"}`}
              aria-pressed={program.enabled}
              aria-label="Turn stamp card on or off"
            >
              <span className={`absolute top-1 w-5 h-5 bg-white rounded-full shadow transition-all ${program.enabled ? "left-6" : "left-1"}`} />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Card name</label>
              <input value={form.cardName} onChange={(e) => setForm({ ...form, cardName: e.target.value })} className={input} />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Stamp icon</label>
              <div className="flex flex-wrap gap-1.5">
                {ICONS.map((ic) => (
                  <button
                    key={ic}
                    onClick={() => setForm({ ...form, stampIcon: ic })}
                    className={`w-9 h-9 rounded-lg border-2 text-lg ${form.stampIcon === ic ? "border-[#1E6FD9] bg-[#E8F3FE]" : "border-gray-200"}`}
                  >
                    {ic}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Minimum bill for a stamp (₹)</label>
              <input
                type="number"
                min={0}
                value={form.minBillAmount}
                onChange={(e) => setForm({ ...form, minBillAmount: parseFloat(e.target.value) || 0 })}
                className={input}
              />
              <p className="text-xs text-gray-500 mt-1">0 = every bill earns a stamp</p>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Reset card if guest doesn&apos;t visit for (days)</label>
              <input
                type="number"
                min={7}
                value={form.expiryDays ?? ""}
                placeholder="Never"
                onChange={(e) => setForm({ ...form, expiryDays: e.target.value ? parseInt(e.target.value) : null })}
                className={input}
              />
              <p className="text-xs text-gray-500 mt-1">Leave empty so stamps never expire</p>
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-3">Guests can earn at most {form.maxStampsPerDay} stamp per day.</p>
          <button
            onClick={() =>
              saveProgram({
                cardName: form.cardName,
                stampIcon: form.stampIcon,
                minBillAmount: form.minBillAmount,
                expiryDays: form.expiryDays,
              })
            }
            disabled={saving !== ""}
            className="mt-4 px-5 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm"
          >
            {saving === "program" ? "Saving..." : "Save card settings"}
          </button>
        </section>
      )}

      {/* Rewards */}
      <section className="bg-white rounded-xl border p-5 mb-6">
        <h2 className="font-semibold text-gray-900 mb-1">Rewards</h2>
        <p className="text-sm text-gray-500 mb-4">
          {size > 0
            ? `The card has ${size} stamps. Each reward can be used once per card; after the ${size}-stamp reward the card starts again.`
            : "Add your first reward to create the card."}
        </p>

        {rewards.length > 0 && (
          <div className="divide-y border rounded-lg mb-5">
            {rewards.map((r) => (
              <div key={r.id} className={`flex flex-wrap items-center justify-between gap-3 p-3 ${r.isActive ? "" : "opacity-50"}`}>
                <div className="flex items-center gap-3">
                  <span className="w-11 h-11 rounded-full bg-[#E8F3FE] text-[#1558B0] font-bold flex items-center justify-center shrink-0">
                    {r.stampsRequired}
                  </span>
                  <div>
                    <p className="font-semibold text-gray-900">{r.title}</p>
                    <p className="text-xs text-gray-500">
                      After {r.stampsRequired} stamps · {rewardLabel(r)}
                    </p>
                  </div>
                </div>
                {canConfigure && (
                  <div className="flex gap-3 text-xs">
                    <button onClick={() => toggleReward(r)} disabled={saving !== ""} className="text-gray-600 hover:text-gray-900">
                      {r.isActive ? <><Pause className="w-4 h-4" aria-hidden="true" /> Pause</> : <><Play className="w-4 h-4" aria-hidden="true" /> Activate</>}
                    </button>
                    <button onClick={() => deleteReward(r)} disabled={saving !== ""} className="text-red-500 hover:text-red-700">
                      <Trash2 className="w-4 h-4" aria-hidden="true" /> Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {canConfigure && (
          <div className="border rounded-lg p-4 bg-[#F6FAFF]">
            <p className="text-sm font-semibold text-gray-900 mb-3">Add a reward</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Reward name (guests see this)</label>
                <input value={newReward.title} onChange={(e) => setNewReward({ ...newReward, title: e.target.value })} placeholder="e.g. Free Cold Coffee" className={input} />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Stamps needed</label>
                <input type="number" min={1} max={50} value={newReward.stampsRequired} onChange={(e) => setNewReward({ ...newReward, stampsRequired: e.target.value })} className={input} />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Reward type</label>
                <select value={newReward.type} onChange={(e) => setNewReward({ ...newReward, type: e.target.value })} className={input}>
                  <option value="FREE_ITEM">Free item — choose from menu</option>
                  <option value="CUSTOM">Custom — write your own</option>
                  <option value="FLAT">₹ off the bill</option>
                  <option value="PERCENT">% off the bill</option>
                </select>
              </div>
              {newReward.type === "CUSTOM" ? (
                <div className="text-xs text-gray-600 bg-white border rounded-lg p-3 self-end">
                  Write the reward in <b>Reward name</b> (e.g. &ldquo;Free Dessert&rdquo; or &ldquo;Free Birthday Cake&rdquo;). Staff hand it over — no discount is added to the bill.
                </div>
              ) : newReward.type === "FREE_ITEM" ? (
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Free item</label>
                  <select value={newReward.menuItemId} onChange={(e) => setNewReward({ ...newReward, menuItemId: e.target.value })} className={input}>
                    <option value="">Choose an item</option>
                    {menu.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} — ₹{m.price}
                      </option>
                    ))}
                  </select>
                  {menu.length === 0 && (
                    <p className="text-xs text-amber-700 mt-1">
                      Your menu has no items yet. Add items in Menu first, or choose ₹ off / % off.
                    </p>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">{newReward.type === "FLAT" ? "Amount (₹)" : "Percent (%)"}</label>
                    <input type="number" min={1} value={newReward.value} onChange={(e) => setNewReward({ ...newReward, value: e.target.value })} className={input} />
                  </div>
                  {newReward.type === "PERCENT" && (
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Max ₹ (optional)</label>
                      <input type="number" min={1} value={newReward.maxDiscount} onChange={(e) => setNewReward({ ...newReward, maxDiscount: e.target.value })} className={input} />
                    </div>
                  )}
                </div>
              )}
            </div>
            <button
              onClick={addReward}
              disabled={saving !== ""}
              className="mt-4 px-5 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm"
            >
              {saving === "reward" ? "Adding..." : "+ Add reward"}
            </button>
          </div>
        )}
      </section>

      {/* Levels badalna sirf owner / manager — cashier ko dikhta hi nahi */}
      {canConfigure && <TierEditor />}

      {/* Members */}
      <section className="bg-white rounded-xl border overflow-x-auto">
        <div className="p-5 pb-3">
          <h2 className="font-semibold text-gray-900">Top members</h2>
          <p className="text-sm text-gray-500">Your most loyal guests</p>
        </div>
        {members.length === 0 ? (
          <p className="px-5 pb-6 text-sm text-gray-500">No stamps given yet.</p>
        ) : (
          <>
          {/* Phone pe cards — table side-scroll nahi */}
          <div className="md:hidden divide-y border-t">
            {members.map((m, i) => (
              <div key={i} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{m.name || "—"}</p>
                  <p className="text-xs text-gray-500">
                    {m.phone}
                    {m.lastStampAt ? ` · last ${new Date(m.lastStampAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}` : ""}
                  </p>
                </div>
                <div className="text-right text-xs text-gray-600 shrink-0">
                  <p className="text-sm font-semibold text-gray-900">{m.stamps}/{size || "—"}</p>
                  <p>{m.totalStamps} stamps · {m.rewardsUsed} used</p>
                </div>
              </div>
            ))}
          </div>
          <table className="hidden md:table w-full min-w-[560px]">
            <thead className="bg-gray-50 border-y">
              <tr>
                {["Guest", "Phone", "Current card", "Lifetime stamps", "Rewards used", "Last stamp"].map((h) => (
                  <th key={h} className="text-left px-5 py-2.5 text-xs font-semibold text-gray-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {members.map((m, i) => (
                <tr key={i}>
                  <td className="px-5 py-2.5 text-sm font-medium">{m.name || "—"}</td>
                  <td className="px-5 py-2.5 text-sm text-gray-600">{m.phone}</td>
                  <td className="px-5 py-2.5 text-sm">{m.stamps}/{size || "—"}</td>
                  <td className="px-5 py-2.5 text-sm">{m.totalStamps}</td>
                  <td className="px-5 py-2.5 text-sm">{m.rewardsUsed}</td>
                  <td className="px-5 py-2.5 text-sm text-gray-500">
                    {m.lastStampAt ? new Date(m.lastStampAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </>
        )}
      </section>
    </div>
  );
}
