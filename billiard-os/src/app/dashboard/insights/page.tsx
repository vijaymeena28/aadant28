"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, Lightbulb, Sparkles, TrendingDown, TrendingUp, Trophy, type LucideIcon } from "lucide-react";
import { PageSkeleton } from "../page-skeleton";
import { RoiCard } from "@/components/roi-card";
import { ComboIdeas } from "@/components/combo-ideas";
import type { Insights, RoiStats } from "@/lib/insights";
import { peekCache, putCache } from "@/lib/page-cache";

// Sales Insights — pichhle 60 din ke orders se seedhi baatein + chhote charts

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

interface Tip {
  icon: LucideIcon;
  tone: string;
  title: string;
  text: string;
  action?: { href: string; label: string };
}

function buildTips(ins: Insights): Tip[] {
  const tips: Tip[] = [];
  for (const h of ins.dayHighlights.slice(0, 3)) {
    tips.push({
      icon: TrendingUp,
      tone: "bg-emerald-50 text-emerald-700",
      title: `${h.item} sells ${h.liftPct}% more on ${h.day}s`,
      text: `Keep enough stock ready on ${h.day}s, and feature it at the top of your menu that day.`,
    });
  }
  if (ins.busiest.day && ins.busiest.hour) {
    tips.push({
      icon: Clock,
      tone: "bg-blue-50 text-blue-700",
      title: `Your busiest time: ${ins.busiest.day}, ${ins.busiest.hour}`,
      text: "Plan extra staff and kitchen prep for this window.",
    });
  }
  // Category gap — sabse zyada vs sabse kam mangayi jaane wali category
  if (ins.categories.length >= 2) {
    const top = ins.categories[0];
    const low = ins.categories[ins.categories.length - 1];
    if (top.sharePct - low.sharePct >= 25) {
      tips.push({
        icon: Lightbulb,
        tone: "bg-amber-50 text-amber-700",
        title: `${top.sharePct}% of tables order ${top.name}, but only ${low.sharePct}% order ${low.name}`,
        text: `Suggest a ${low.name} item with your ${top.name} dishes — guests will see it as “Goes well with”.`,
        action: { href: "/dashboard/menu", label: "Set up an upsell" },
      });
    }
  }
  if (ins.slowItems.length > 0) {
    tips.push({
      icon: TrendingDown,
      tone: "bg-rose-50 text-rose-700",
      title: `${ins.slowItems.length} dish${ins.slowItems.length === 1 ? "" : "es"} sold fewer than 2 times in 30 days`,
      text: ins.slowItems.slice(0, 4).map((s) => s.name).join(", ") + (ins.slowItems.length > 4 ? "…" : "") + " — consider a new price, a photo, or removing them.",
      action: { href: "/dashboard/menu", label: "Open menu" },
    });
  }
  return tips;
}

// Ek series ka bar chart — patle bar, gol sire, hover pe value, sabse unche bar pe number
function Bars({ data, label }: { data: { key: string; short: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const top = data.reduce((a, b) => (b.value > a.value ? b : a), data[0]);
  return (
    <figure>
      <div role="img" aria-label={`${label}: ` + data.map((d) => `${d.key} ${d.value}`).join(", ")} className="flex items-end gap-[2px] h-36 mt-5 border-b border-gray-200">
        {data.map((d) => (
          <div key={d.key} className="group relative flex-1 h-full flex flex-col justify-end items-center">
            <div
              className="relative w-full max-w-[28px] rounded-t-[4px] bg-[#1E6FD9] group-hover:bg-[#1558B0] transition-colors"
              style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 3 : 0 }}
            >
              {d === top && d.value > 0 && (
                <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[11px] font-semibold text-gray-700">{d.value}</span>
              )}
            </div>
            <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-gray-900 text-white text-[11px] px-2 py-1 opacity-0 group-hover:opacity-100 transition z-10">
              {d.key}: {d.value} orders
            </span>
          </div>
        ))}
      </div>
      <div className="flex gap-[2px] mt-1">
        {data.map((d) => (
          <span key={d.key} className="flex-1 text-center text-[10px] text-gray-500 whitespace-nowrap">{d.short}</span>
        ))}
      </div>
    </figure>
  );
}

export default function InsightsPage() {
  // Pichhli baar ka data turant (isi tab mein), naya peeche se
  const [data, setData] = useState<{ insights: Insights; roi: RoiStats } | null>(() => peekCache("insights") ?? null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/billiard/api/insights")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) {
          setData(j.data);
          putCache("insights", j.data);
        } else setError(j.error || "Could not load insights");
      })
      .catch(() => setError("Network problem — please refresh"));
  }, []);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!data) return <PageSkeleton />;
  const { insights: ins, roi } = data;
  const tips = buildTips(ins);
  const hours = ins.byHour.filter((h) => h.hour >= 8 || h.hour <= 1).sort((a, b) => ((a.hour + 16) % 24) - ((b.hour + 16) % 24));

  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1 flex items-center gap-2">
        <Sparkles className="w-6 h-6 text-fuchsia-600" aria-hidden="true" /> Sales Insights
      </h1>
      <p className="text-gray-500 mb-6">What your orders from the last 60 days say — and what to do about it.</p>

      <RoiCard roi={roi} />

      {!ins.enoughData && (
        <p className="mb-6 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-4">
          Collecting data — {ins.orders} order{ins.orders === 1 ? "" : "s"} so far. Insights get sharper after about 20 orders; keep taking orders through AADANT28.
        </p>
      )}

      {/* Seedhe sujhav */}
      <section className="mb-6">
        <h2 className="font-semibold text-gray-900 mb-3">Suggestions for you</h2>
        {tips.length === 0 ? (
          <p className="text-sm text-gray-500 bg-white rounded-xl border p-5">No clear patterns yet. Suggestions appear as more orders come in.</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {tips.map((t) => (
              <div key={t.title} className="bg-white rounded-xl border border-gray-200 p-4 flex gap-3">
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${t.tone}`}>
                  <t.icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900">{t.title}</p>
                  <p className="text-sm text-gray-600 mt-0.5">{t.text}</p>
                  {t.action && (
                    <Link href={t.action.href} className="inline-block mt-2 text-sm font-semibold text-[#1E6FD9]">
                      {t.action.label} →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ComboIdeas />

      {/* Charts */}
      <section className="grid md:grid-cols-2 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900">Orders by day</h3>
          <p className="text-xs text-gray-500 mb-4">Last 60 days</p>
          <Bars label="Orders by day" data={ins.byDay.map((d) => ({ key: d.day, short: d.day.slice(0, 3), value: d.orders }))} />
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900">Orders by hour</h3>
          <p className="text-xs text-gray-500 mb-4">8 AM to 2 AM, last 60 days</p>
          <Bars
            label="Orders by hour"
            data={hours.map((h) => {
              const lbl = `${((h.hour + 11) % 12) + 1}${h.hour < 12 ? "a" : "p"}`;
              return { key: `${((h.hour + 11) % 12) + 1} ${h.hour < 12 ? "AM" : "PM"}`, short: h.hour % 4 === 0 ? lbl : "", value: h.orders };
            })}
          />
        </div>
      </section>

      <section className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2 mb-3">
            <Trophy className="w-4 h-4 text-amber-500" aria-hidden="true" /> Top dishes (30 days)
          </h3>
          {ins.topItems.length === 0 ? (
            <p className="text-sm text-gray-500">No sales yet.</p>
          ) : (
            <ol className="divide-y">
              {ins.topItems.map((t, i) => (
                <li key={t.name} className="flex items-center gap-3 py-2 text-sm">
                  <span className="w-6 text-gray-400 font-semibold">{i + 1}</span>
                  <span className="flex-1 truncate text-gray-900">{t.name}</span>
                  <span className="text-gray-500">{t.qty} sold</span>
                  <span className="w-20 text-right font-semibold text-gray-900">{inr(t.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 mb-3">How often tables order each category</h3>
          {ins.categories.length === 0 ? (
            <p className="text-sm text-gray-500">Appears once orders come in.</p>
          ) : (
            <ul className="space-y-2.5">
              {ins.categories.slice(0, 8).map((c) => (
                <li key={c.name} className="text-sm">
                  <div className="flex justify-between text-gray-700 mb-1">
                    <span className="truncate">{c.name}</span>
                    <span className="font-semibold text-gray-900">{c.sharePct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-[#1E6FD9]" style={{ width: `${c.sharePct}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
