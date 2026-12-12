"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2, UserPlus } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { api, peekApi, btnPrimary, btnSoft, Card, inputCls, Modal } from "../gym-ui";
import { peekCache, putCache } from "@/lib/page-cache";
import { ChartEditor, ChartView, type ChartLike } from "./chart-editor";
import { FITNESS_PACK } from "@/lib/fitness-pack";

// Workout / diet templates — ek baar banao, kai members ko do

// Shuruaat ke liye taiyaar templates
const STARTERS: Omit<ChartLike, "id">[] = [
  {
    kind: "WORKOUT", name: "Beginner — 3 day full body",
    days: [
      { title: "Day 1 — Full body", items: ["Squats 3 x 12", "Push-ups 3 x 10", "Lat pulldown 3 x 12", "Plank 3 x 30 sec", "Treadmill 15 min"] },
      { title: "Day 2 — Full body", items: ["Leg press 3 x 12", "Dumbbell bench press 3 x 10", "Seated row 3 x 12", "Crunches 3 x 15", "Cycling 15 min"] },
      { title: "Day 3 — Full body", items: ["Lunges 3 x 10 each", "Shoulder press 3 x 10", "Dumbbell row 3 x 12", "Leg raises 3 x 12", "Cross trainer 15 min"] },
    ],
  },
  {
    kind: "WORKOUT", name: "Muscle gain — 6 day split",
    days: [
      { title: "Mon — Chest", items: ["Bench press 4 x 8", "Incline dumbbell 4 x 10", "Cable fly 3 x 12", "Dips 3 x max"] },
      { title: "Tue — Back", items: ["Deadlift 4 x 6", "Pull-ups 4 x max", "Barbell row 4 x 8", "Face pull 3 x 15"] },
      { title: "Wed — Legs", items: ["Squats 4 x 8", "Leg press 4 x 12", "Leg curl 3 x 12", "Calf raise 4 x 15"] },
      { title: "Thu — Shoulders", items: ["Overhead press 4 x 8", "Lateral raise 4 x 12", "Rear delt fly 3 x 15", "Shrugs 3 x 12"] },
      { title: "Fri — Arms", items: ["Barbell curl 4 x 10", "Skull crusher 4 x 10", "Hammer curl 3 x 12", "Rope pushdown 3 x 12"] },
      { title: "Sat — Legs + Core", items: ["Front squat 4 x 8", "Romanian deadlift 4 x 10", "Hanging leg raise 3 x 12", "Plank 3 x 45 sec"] },
    ],
  },
  {
    kind: "DIET", name: "Weight loss — veg",
    days: [
      { title: "Morning", items: ["Warm water + lemon", "5 soaked almonds"] },
      { title: "Breakfast", items: ["1 bowl oats / poha", "1 glass toned milk"] },
      { title: "Lunch", items: ["2 roti (no ghee)", "1 bowl dal", "Salad", "1 bowl sabzi"] },
      { title: "Evening", items: ["Green tea", "1 fruit / roasted chana"] },
      { title: "Dinner (before 8 PM)", items: ["Paneer / soya 100 g", "Vegetables", "1 roti"] },
    ],
  },
  {
    kind: "DIET", name: "Muscle gain — high protein",
    days: [
      { title: "Breakfast", items: ["4 egg whites + 1 whole egg", "2 bread / 1 bowl oats", "1 banana"] },
      { title: "Lunch", items: ["Rice / 3 roti", "Chicken / paneer 150 g", "Dal + curd"] },
      { title: "Pre-workout", items: ["Banana + peanut butter", "Black coffee"] },
      { title: "Post-workout", items: ["Whey protein 1 scoop", "Fruit"] },
      { title: "Dinner", items: ["3 roti", "Chicken / paneer / soya 150 g", "Salad"] },
    ],
  },
];

interface Member {
  id: string;
  name: string;
  memberNo: number;
}

// API se — kisne banaya, ye login badal sakta hai ya nahi, Fitness Corner mein hai ya nahi
type Template = ChartLike & { madeBy?: string | null; mine?: boolean; isPublic?: boolean; canPublish?: boolean };

const KIND_ICON: Record<string, string> = { WORKOUT: "🏋️", DIET: "🥗", TIPS: "💡" };

export default function TrainingPage() {
  const [rows, setRows] = useState<Template[] | null>(() => peekApi<Template[]>("charts"));
  const [onlyMine, setOnlyMine] = useState(false);
  // Owner / manager — Fitness Corner (QR / join page pe sabko) chalu / band kar sake
  const [canPublish, setCanPublish] = useState(() => peekCache<boolean>("gym:canPublish") ?? false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<ChartLike | null>(null);
  const [assigning, setAssigning] = useState<ChartLike | null>(null);

  const load = useCallback(() => {
    api<Template[]>("charts").then(setRows).catch((e) => toast.error(e.message));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    fetch("/gym/api/gym/settings")
      .then((r) => {
        setCanPublish(r.ok);
        putCache("gym:canPublish", r.ok);
      })
      .catch(() => {});
  }, []);

  const setPublic = async (c: Template, isPublic: boolean) => {
    try {
      await api("charts", { method: "PATCH", json: { id: c.id, isPublic } });
      toast.success(isPublic ? "Now in the Fitness Corner — everyone scanning the QR can see it" : "Removed from the Fitness Corner");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  // Taiyaar content — jo naam pehle se hai wo dobara nahi
  const addPack = async () => {
    setAdding(true);
    try {
      const have = new Set((rows ?? []).map((r) => r.name));
      let n = 0;
      for (const p of FITNESS_PACK) {
        if (have.has(p.name)) continue;
        await api("charts", { method: "POST", json: { ...p, isPublic: true } });
        n++;
      }
      toast.success(n ? `${n} ready plans & tips added to the Fitness Corner` : "Already added");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Workout & diet templates</h1>
        <div className="flex gap-2">
          <button className={btnSoft} onClick={() => setEditing({ id: "", kind: "TIPS", name: "", days: [{ title: "Tip", items: [] }] })}>+ Health tips</button>
          <button className={btnSoft} onClick={() => setEditing({ id: "", kind: "DIET", name: "", days: [{ title: "Breakfast", items: [] }] })}>+ Diet</button>
          <button className={btnPrimary} onClick={() => setEditing({ id: "", kind: "WORKOUT", name: "", days: [{ title: "Day 1", items: [] }] })}>+ Workout</button>
        </div>
      </div>

      {canPublish && (
        <Card className="mb-3">
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex-1 min-w-[220px] text-sm text-gray-600">
              <b>🌐 Fitness Corner</b> — templates marked &quot;In Fitness Corner&quot; show to <b>everyone</b> who scans your gym QR or opens the join page: free workouts, Indian diet plans and health tips. Good for new people and your brand.
            </p>
            <button disabled={adding} className={btnPrimary} onClick={addPack}>{adding ? "Adding…" : "Add ready plans & tips"}</button>
          </div>
        </Card>
      )}

      {rows && rows.some((r) => r.mine) && rows.some((r) => !r.mine) && (
        <div className="flex gap-1.5 mb-2">
          {[["All templates", false], ["Made by me", true]].map(([label, v]) => (
            <button key={String(v)} onClick={() => setOnlyMine(v as boolean)} className={`px-3 py-1.5 rounded-full text-sm border ${onlyMine === v ? "bg-[#0F2E57] text-white border-[#0F2E57]" : "bg-white text-gray-700"}`}>{label as string}</button>
          ))}
        </div>
      )}

      {rows && rows.length === 0 && (
        <Card title="Start with a ready template">
          <div className="flex flex-wrap gap-2">
            {STARTERS.map((s) => (
              <button key={s.name} className={btnSoft} onClick={() => setEditing({ ...s, id: "" })}>{s.kind === "DIET" ? "🥗" : "🏋️"} {s.name}</button>
            ))}
          </div>
        </Card>
      )}

      <div className="space-y-3 mt-3">
        {rows?.filter((c) => !onlyMine || c.mine).map((c) => (
          <Card key={c.id} title={<>{KIND_ICON[c.kind] ?? "🏋️"} {c.name}{c.madeBy && <span className="block text-xs font-normal text-gray-400">by {c.madeBy}</span>}</>} action={
            <div className="flex flex-wrap gap-2 items-center justify-end">
              {canPublish ? (
                <button onClick={() => setPublic(c, !c.isPublic)} className={`text-xs font-semibold rounded-lg px-2 py-1 ${c.isPublic ? "bg-sky-600 text-white" : "bg-sky-50 text-sky-700"}`}>
                  {c.isPublic ? "🌐 In Fitness Corner" : "Show in Fitness Corner"}
                </button>
              ) : c.isPublic ? (
                <span className="text-xs font-semibold text-sky-700">🌐 Fitness Corner</span>
              ) : null}
              {c.kind !== "TIPS" && <button className="text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-lg px-2 py-1" onClick={() => setAssigning(c)}><UserPlus className="w-3.5 h-3.5 inline mr-1" />Give to members</button>}
              {/* Sirf banane wala (owner / manager sab) badal sake; baaki copy bana ke apna bana lein */}
              {c.mine ? (
                <>
                  <button className="text-xs font-semibold text-[#1E6FD9]" onClick={() => setEditing(c)}>Edit</button>
                  <button className="p-1 text-red-500" onClick={async () => {
                    if (!(await confirmDialog("Delete this template? Members who already have it keep their copy."))) return;
                    await api(`charts?id=${c.id}`, { method: "DELETE" }).catch(() => {});
                    load();
                  }}><Trash2 className="w-4 h-4" /></button>
                </>
              ) : (
                <button className="text-xs font-semibold text-[#1E6FD9]" onClick={() => setEditing({ ...c, id: "", name: `${c.name} (my copy)` })}>Copy & edit</button>
              )}
            </div>
          }>
            <ChartView days={c.days} />
          </Card>
        ))}
      </div>

      <ChartEditor chart={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
      <AssignModal chart={assigning} onClose={() => setAssigning(null)} />
    </div>
  );
}

function AssignModal({ chart, onClose }: { chart: ChartLike | null; onClose: () => void }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!chart) return;
    setPicked(new Set());
    api<{ rows: Member[] }>("members?tab=active")
      .then((r) => setMembers(r.rows))
      .catch(() => api<{ rows: Member[] }>("clients").then((r) => setMembers(r.rows)).catch(() => {}));
  }, [chart]);
  const shown = members.filter((m) => !q || m.name.toLowerCase().includes(q.toLowerCase()) || String(m.memberNo) === q);
  return (
    <Modal open={!!chart} onClose={onClose} title={`Give "${chart?.name}"`}>
      <input className={`${inputCls} mb-2`} placeholder="Search member" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="max-h-72 overflow-y-auto divide-y border rounded-lg">
        {shown.map((m) => (
          <label key={m.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer">
            <input type="checkbox" checked={picked.has(m.id)} onChange={(e) => {
              const n = new Set(picked);
              if (e.target.checked) n.add(m.id);
              else n.delete(m.id);
              setPicked(n);
            }} />
            {m.name} <span className="text-gray-400">#{m.memberNo}</span>
          </label>
        ))}
        {shown.length === 0 && <p className="p-3 text-sm text-gray-400">No active members</p>}
      </div>
      <button disabled={!picked.size} className={`${btnPrimary} w-full mt-3`} onClick={async () => {
        try {
          const r = await api<{ count: number }>("charts", { method: "POST", json: { assign: { templateId: chart!.id, memberIds: [...picked] } } });
          toast.success(`Given to ${r.count} member${r.count === 1 ? "" : "s"}`);
          onClose();
        } catch (e) {
          toast.error((e as Error).message);
        }
      }}>Give to {picked.size} member{picked.size === 1 ? "" : "s"}</button>
    </Modal>
  );
}
