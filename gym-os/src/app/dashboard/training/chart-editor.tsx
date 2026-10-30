"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { api, btnPrimary, btnSoft, Field, inputCls, Modal } from "../gym-ui";

// Workout / diet chart — din (ya meal) ke hisaab se list. Ek line = ek exercise / khana

export interface ChartDay {
  title: string;
  items: string[];
}

export interface ChartLike {
  id: string;
  kind: string;
  name: string;
  days: ChartDay[];
}

export function ChartView({ days }: { days: ChartDay[] }) {
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {days.map((d, i) => (
        <div key={i} className="bg-gray-50 rounded-lg p-3">
          <p className="font-semibold text-sm text-gray-900 mb-1">{d.title}</p>
          <ul className="text-sm text-gray-700 list-disc pl-4 space-y-0.5">
            {d.items.map((it, j) => <li key={j}>{it}</li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function ChartEditor({ chart, memberId, onClose, onSaved }: { chart: ChartLike | null; memberId?: string; onClose: () => void; onSaved: () => void }) {
  const [c, setC] = useState<ChartLike | null>(chart);
  const [saving, setSaving] = useState(false);
  useEffect(() => setC(chart), [chart]);
  if (!c) return null;

  const setDay = (i: number, patch: Partial<ChartDay>) => setC({ ...c, days: c.days.map((d, j) => (j === i ? { ...d, ...patch } : d)) });

  const save = async () => {
    const days = c.days.map((d) => ({ title: d.title.trim() || "Day", items: d.items.map((x) => x.trim()).filter(Boolean) })).filter((d) => d.items.length);
    if (!c.name.trim() || days.length === 0) return toast.error("Add a name and at least one line");
    setSaving(true);
    try {
      if (c.id) await api("charts", { method: "PATCH", json: { id: c.id, name: c.name, kind: c.kind, days } });
      else await api("charts", { method: "POST", json: { name: c.name, kind: c.kind, days, memberId: memberId ?? null } });
      toast.success("Chart saved");
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={c.id ? "Edit chart" : c.kind === "DIET" ? "New diet chart" : c.kind === "TIPS" ? "New health tips" : "New workout chart"} wide>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name"><input className={inputCls} value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></Field>
          <Field label="Type">
            <select className={inputCls} value={c.kind} onChange={(e) => setC({ ...c, kind: e.target.value })}>
              <option value="WORKOUT">Workout</option>
              <option value="DIET">Diet</option>
              {/* Health tips sirf template (Fitness Corner) — member ke chart mein nahi */}
              {!memberId && <option value="TIPS">Health tips</option>}
            </select>
          </Field>
        </div>
        {c.days.map((d, i) => (
          <div key={i} className="border rounded-lg p-3">
            <div className="flex gap-2 mb-2">
              <input className={`${inputCls} font-semibold`} value={d.title} onChange={(e) => setDay(i, { title: e.target.value })} placeholder={c.kind === "DIET" ? "Breakfast" : c.kind === "TIPS" ? "Drink enough water" : "Monday — Chest"} />
              <button className="p-2 text-red-500" onClick={() => setC({ ...c, days: c.days.filter((_, j) => j !== i) })} aria-label="Remove day"><Trash2 className="w-4 h-4" /></button>
            </div>
            <textarea
              rows={Math.max(3, d.items.length + 1)}
              className={inputCls}
              value={d.items.join("\n")}
              onChange={(e) => setDay(i, { items: e.target.value.split("\n") })}
              placeholder={c.kind === "DIET" ? "4 egg whites\n1 bowl oats\nBlack coffee" : c.kind === "TIPS" ? "3-4 litres a day\nMore on workout days" : "Bench press 4 x 10\nIncline dumbbell 3 x 12\nPush-ups 3 x 15"}
            />
            <p className="text-[11px] text-gray-400">One line = one item</p>
          </div>
        ))}
        <button className={btnSoft} onClick={() => setC({ ...c, days: [...c.days, { title: c.kind === "DIET" ? "Meal" : c.kind === "TIPS" ? "Tip" : `Day ${c.days.length + 1}`, items: [] }] })}>
          <Plus className="w-4 h-4" /> Add {c.kind === "DIET" ? "meal" : c.kind === "TIPS" ? "tip" : "day"}
        </button>
        <button disabled={saving} onClick={save} className={`${btnPrimary} w-full`}>{saving ? "Saving…" : "Save chart"}</button>
      </div>
    </Modal>
  );
}
