"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Clock, Printer } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { BOOKING_STATUS, addDaysKey, api, btnPrimary, btnSoft, inr, peekApi, shortDate } from "@/lib/hotel/ui";
import { dayName, durLabel, hoursLabel, istDayKey, istTime } from "@/lib/hotel/hourly-calc";
import { Timeline } from "./timeline";
import { HourlyForm } from "./hourly-form";
import { RatesTab } from "./rates-tab";
import { CheckinModal, CheckoutModal, ExtendModal, PayModal } from "./stay-modals";
import type { HourlyData, HourlyStay } from "./types";

// Ghante wale stays (hourly / short stay) — purani bookings se alag. Ek room din mein kai baar.
export default function HourlyPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Hourly />
    </Suspense>
  );
}

type ModalKind = "checkin" | "checkout" | "extend" | "pay";

function Hourly() {
  const router = useRouter();
  const params = useSearchParams();
  const [date, setDate] = useState<string | null>(null);
  const url = `/hotel/api/hourly${date ? `?date=${date}` : ""}`;
  const [data, setData] = useState<HourlyData | null>(() => peekApi<HourlyData>("/hotel/api/hourly"));
  const [tab, setTab] = useState<"stays" | "rates">("stays");
  const [modal, setModal] = useState<{ kind: ModalKind; stay: HourlyStay } | null>(null);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  // ?new=1 (Bookings page / sidebar se) — form khula
  const showForm = params.get("new") === "1";
  const closeForm = () => router.replace("/dashboard/hourly");

  const load = async () => {
    const r = await api<HourlyData>(url);
    if (r.ok) setData(r.data);
    else toast.error(r.error);
  };
  usePolling(load, 30_000, { key: url });

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  if (!data) return <PageSkeleton />;

  const act = async (stay: HourlyStay, body: Record<string, unknown>) => {
    setBusy(true);
    const r = await api<{ message: string }>(`/hotel/api/hourly/${stay.id}`, "PATCH", body);
    setBusy(false);
    if (!r.ok) {
      toast.error(r.error);
      return false;
    }
    toast.success(r.data.message);
    load();
    return true;
  };
  const cancel = async (s: HourlyStay) => {
    if (!(await confirmDialog(`Cancel the hourly booking of ${s.guestName} (room ${s.roomNumber}, ${istTime(s.start)})?`, { confirmLabel: "Cancel booking" }))) return;
    act(s, { action: "cancel" });
  };

  const isToday = data.date === data.today;
  const live = data.stays.filter((s) => s.status !== "CANCELLED" && s.status !== "NO_SHOW");
  const onDay = live.filter((s) => istDayKey(s.start) === data.date);
  const inHouse = live.filter((s) => s.status === "CHECKED_IN").length;
  const upcoming = onDay.filter((s) => s.status === "RESERVED").length;
  const out = onDay.filter((s) => s.status === "CHECKED_OUT");
  const billed = out.reduce((sum, s) => sum + (s.total ?? 0), 0);
  const cancelled = data.stays.filter((s) => s.status === "CANCELLED" || s.status === "NO_SHOW");

  const card = (label: string, value: string, tone = "text-gray-900") => (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-2xl font-bold ${tone}`}>{value}</p>
    </div>
  );

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Hourly stays</h1>
          <p className="text-gray-500 text-sm">Rooms given by the hour · {dayName(data.date, data.today)}, {shortDate(data.date)}</p>
        </div>
        {data.enabled && tab === "stays" && (
          <button onClick={() => router.replace("/dashboard/hourly?new=1")} className={btnPrimary}>+ Hourly booking</button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div role="tablist" aria-label="Hourly stays" className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit">
          {[
            { key: "stays" as const, label: "Stays" },
            ...(data.canEditRates ? [{ key: "rates" as const, label: "Hourly rates" }] : []),
          ].map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap ${tab === t.key ? "bg-white shadow-sm text-gray-900" : "text-gray-600"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === "stays" && (
          <div className="flex items-center gap-2">
            <button onClick={() => setDate(addDaysKey(data.date, -1))} className="w-10 h-10 rounded-lg border bg-white flex items-center justify-center hover:bg-gray-50" aria-label="Previous day">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input type="date" value={data.date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-10 px-3 border border-gray-300 rounded-lg text-sm bg-white" aria-label="Day" />
            <button onClick={() => setDate(addDaysKey(data.date, 1))} className="w-10 h-10 rounded-lg border bg-white flex items-center justify-center hover:bg-gray-50" aria-label="Next day">
              <ChevronRight className="w-4 h-4" />
            </button>
            {!isToday && <button onClick={() => setDate(null)} className={btnSoft}>Today</button>}
          </div>
        )}
      </div>

      {tab === "rates" ? (
        <RatesTab
          key={`${data.enabled}-${JSON.stringify(data.rates)}-${data.graceMinutes}`}
          data={data}
          onSaved={() => {
            load();
          }}
        />
      ) : !data.enabled && live.length === 0 && data.upcoming.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
          <Clock className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          <p className="font-semibold text-gray-900">Hourly stays are off</p>
          <p className="text-sm text-gray-500 mt-1 mb-4">Give a room for 3, 4, 6 or 12 hours at a lower rate, with check-out the same day. Your room bookings stay as they are.</p>
          {data.canEditRates ? (
            <button onClick={() => setTab("rates")} className={btnPrimary}>Set hourly rates</button>
          ) : (
            <p className="text-sm text-gray-600">Ask the owner or manager to turn them on.</p>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            {card("In house now", String(inHouse), "text-blue-800")}
            {card(isToday ? "Still to come today" : "Booked this day", String(upcoming), "text-indigo-700")}
            {card("Checked out", String(out.length), "text-green-700")}
            {card("Hourly bills", inr(billed))}
          </div>

          <section className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
            <h2 className="font-semibold text-gray-900 mb-3">{isToday ? "Today" : shortDate(data.date)} by time</h2>
            {data.rooms.length === 0 ? <p className="text-sm text-gray-500">No rooms set up yet.</p> : <Timeline data={data} nowMs={nowMs} />}
          </section>

          <section className="bg-white rounded-xl border border-gray-200 mb-4">
            <h2 className="font-semibold text-gray-900 px-4 pt-4 pb-2">{isToday ? "Today's hourly stays" : `Hourly stays · ${shortDate(data.date)}`}</h2>
            {live.length === 0 ? (
              <p className="text-sm text-gray-500 px-4 pb-4">No hourly stays on this day.</p>
            ) : (
              <div className="divide-y">
                {live.map((s) => (
                  <StayRow key={s.id} s={s} nowMs={nowMs} today={data.today} onModal={(kind) => setModal({ kind, stay: s })} onCancel={() => cancel(s)} />
                ))}
              </div>
            )}
          </section>

          {data.upcoming.length > 0 && (
            <section className="bg-white rounded-xl border border-gray-200 mb-4">
              <h2 className="font-semibold text-gray-900 px-4 pt-4 pb-2">Later bookings</h2>
              <div className="divide-y">
                {data.upcoming.map((s) => (
                  <StayRow key={s.id} s={s} nowMs={nowMs} today={data.today} onModal={(kind) => setModal({ kind, stay: s })} onCancel={() => cancel(s)} />
                ))}
              </div>
            </section>
          )}

          {cancelled.length > 0 && (
            <p className="text-xs text-gray-500 mb-4">
              Cancelled this day: {cancelled.map((s) => `${s.guestName} (room ${s.roomNumber}, ${istTime(s.start)})`).join(" · ")}
            </p>
          )}
        </>
      )}

      {showForm && data.enabled && (
        <HourlyForm
          data={data}
          onClose={closeForm}
          onSaved={(msg) => {
            toast.success(msg);
            closeForm();
            setDate(null);
            load();
          }}
        />
      )}
      {modal?.kind === "checkin" && <CheckinModal s={modal.stay} busy={busy} onClose={() => setModal(null)} act={(b) => act(modal.stay, b)} />}
      {modal?.kind === "checkout" && <CheckoutModal s={modal.stay} data={data} nowMs={Date.now()} busy={busy} onClose={() => setModal(null)} act={(b) => act(modal.stay, b)} />}
      {modal?.kind === "extend" && <ExtendModal s={modal.stay} data={data} busy={busy} onClose={() => setModal(null)} act={(b) => act(modal.stay, b)} />}
      {modal?.kind === "pay" && <PayModal s={modal.stay} busy={busy} onClose={() => setModal(null)} act={(b) => act(modal.stay, b)} />}
    </div>
  );
}

function StayRow({ s, nowMs, today, onModal, onCancel }: { s: HourlyStay; nowMs: number; today: string; onModal: (k: ModalKind) => void; onCancel: () => void }) {
  const start = Date.parse(s.start);
  const end = Date.parse(s.end);
  const day = istDayKey(start);
  const over = s.status === "CHECKED_IN" && nowMs > end;
  let timeText = "";
  if (s.status === "CHECKED_OUT" && s.checkedOutAt) timeText = `Checked out at ${istTime(s.checkedOutAt)} · stayed ${durLabel((Date.parse(s.checkedOutAt) - Date.parse(s.checkedInAt ?? s.start)) / 60_000)}`;
  else if (s.status === "CHECKED_IN") timeText = over ? `${durLabel((nowMs - end) / 60_000)} over the booked time` : `${durLabel((end - nowMs) / 60_000)} left · out by ${istTime(end)}`;
  else if (s.status === "RESERVED") timeText = nowMs > start ? `Was due at ${istTime(start)}` : `Arrives ${day === today ? "" : `${dayName(day, today)}, `}${istTime(start)}`;
  const badge = over ? { label: "Time over", badge: "bg-red-100 text-red-700" } : BOOKING_STATUS[s.status];

  return (
    <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 p-4">
      <div className="w-14 h-14 rounded-xl bg-[#E8F3FE] text-[#1558B0] flex flex-col items-center justify-center shrink-0">
        <span className="text-[10px] uppercase">Room</span>
        <span className="font-bold leading-tight">{s.roomNumber}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-gray-900 truncate">
          {s.guestName} <span className="text-xs font-normal text-gray-500">· {s.stayNumber}</span>
        </p>
        <p className="text-sm text-gray-600">
          {day !== today && `${dayName(day, today)} · `}{istTime(start)} → {istTime(end)} · {hoursLabel(s.hours)} · {s.roomType}
        </p>
        <p className={`text-xs ${over ? "text-red-700 font-semibold" : "text-gray-500"}`}>{s.guestPhone} · {timeText}</p>
      </div>
      <div className="text-right ml-auto">
        <span className={`inline-block text-[11px] font-semibold rounded-full px-2 py-0.5 ${badge.badge}`}>{badge.label}</span>
        <p className="text-sm font-semibold text-gray-900 mt-1">{inr(s.total ?? s.rate)}</p>
        {s.status === "CHECKED_OUT" && s.due != null && s.due > 0.5 ? (
          <p className="text-xs text-red-600">Due {inr(s.due)}</p>
        ) : s.paid > 0 ? (
          <p className="text-xs text-green-700">Paid {inr(s.paid)}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2 w-full sm:w-auto sm:justify-end">
        {s.status === "RESERVED" && (
          <>
            <button onClick={() => onModal("checkin")} className={btnPrimary}>Check in</button>
            <button onClick={() => onModal("extend")} className={btnSoft}>Hours</button>
            <button onClick={onCancel} className={`${btnSoft} text-red-700`}>Cancel</button>
          </>
        )}
        {s.status === "CHECKED_IN" && (
          <>
            <button onClick={() => onModal("checkout")} className={btnPrimary}>Check out</button>
            <button onClick={() => onModal("extend")} className={btnSoft}>Hours</button>
          </>
        )}
        {s.status === "CHECKED_OUT" && (
          <>
            <a href={`/hotel/print/hourly-bill/${s.id}`} target="_blank" rel="noopener" className={`${btnSoft} inline-flex items-center gap-1.5`}>
              <Printer className="w-4 h-4" aria-hidden="true" /> Bill
            </a>
            {s.due != null && s.due > 0.5 && <button onClick={() => onModal("pay")} className={btnPrimary}>Collect balance</button>}
          </>
        )}
      </div>
    </div>
  );
}
