"use client";

import { use, useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { boxCls, GymHeader, pageCls, Social, type PublicGym } from "../../g/public-ui";

// Fitness Corner — sabke liye (member ho ya na ho): gym ke workout plans, Indian diet, health tips.
// QR / join page / member page se khulta hai. Neeche "Join" ka button.

interface Row {
  id: string;
  kind: "WORKOUT" | "DIET" | "TIPS";
  name: string;
  days: { title: string; items: string[] }[];
}

const TABS = [
  { key: "ALL", label: "All" },
  { key: "WORKOUT", label: "🏋️ Workout" },
  { key: "DIET", label: "🥗 Diet" },
  { key: "TIPS", label: "💡 Health tips" },
] as const;
const ICON = { WORKOUT: "🏋️", DIET: "🥗", TIPS: "💡" };

export default function FitnessCorner({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [d, setD] = useState<{ gym: PublicGym; rows: Row[] } | null>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("ALL");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/gym/api/public/gym/fitness?slug=${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((j) => (j.success ? setD(j.data) : setErr(j.error)))
      .catch(() => setErr("Could not open. Check your internet."));
  }, [slug]);

  if (err) return <div className={`${pageCls} flex items-center justify-center p-6 text-gray-600`}>{err}</div>;
  if (!d) return <div className={pageCls}><div className="h-32 bg-[#0F2E57]" /></div>;
  const rows = d.rows.filter((r) => tab === "ALL" || r.kind === tab);
  const has = (k: string) => d.rows.some((r) => r.kind === k);

  return (
    <div className={pageCls}>
      <GymHeader gym={d.gym} />
      <div className="max-w-md mx-auto px-4 -mt-4 space-y-3">
        <div className={boxCls}>
          <p className="font-extrabold text-lg text-gray-900">💪 Fitness Corner</p>
          <p className="text-sm text-gray-500">Free workout plans, Indian diet and health tips from {d.gym.name}. For everyone.</p>
        </div>

        {d.rows.length === 0 ? (
          <div className={`${boxCls} text-center text-gray-500`}>The gym will add plans and tips here soon.</div>
        ) : (
          <>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {TABS.filter((t) => t.key === "ALL" || has(t.key)).map((t) => (
                <button key={t.key} onClick={() => setTab(t.key)} className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-medium border ${tab === t.key ? "bg-[#0F2E57] text-white border-[#0F2E57]" : "bg-white text-gray-700"}`}>
                  {t.label}
                </button>
              ))}
            </div>
            {rows.map((r) => {
              const isOpen = open === r.id;
              return (
                <div key={r.id} className="bg-white rounded-2xl border overflow-hidden">
                  <button className="w-full flex items-center gap-3 p-4 text-left" onClick={() => setOpen(isOpen ? null : r.id)}>
                    <span className="text-2xl">{ICON[r.kind] ?? "🏋️"}</span>
                    <span className="flex-1 font-bold text-gray-900">{r.name}</span>
                    <ChevronDown className={`w-5 h-5 text-gray-400 transition ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 space-y-3">
                      {r.days.map((day, i) => (
                        <div key={i}>
                          <p className="text-sm font-semibold text-[#0F2E57]">{day.title}</p>
                          <ul className="mt-1 space-y-0.5">
                            {day.items.map((it, j) => <li key={j} className="text-sm text-gray-700 flex gap-2"><span className="text-gray-300">•</span>{it}</li>)}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            <p className="text-xs text-gray-400 px-1">General guidance only. If you have a health problem, injury or are pregnant, ask your doctor and our trainer first.</p>
          </>
        )}

        <a href={`/gym/join/${slug}`} className="block text-center w-full py-3 rounded-xl bg-[#1E6FD9] text-white font-bold">Join {d.gym.name} / book a free trial →</a>
        <Social gym={d.gym} />
        <p className="text-center text-xs text-gray-400">Powered by AADANT28</p>
      </div>
    </div>
  );
}
