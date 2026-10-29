"use client";

import Link from "next/link";
import { Cake, CalendarClock, Clock, HeartCrack, Hourglass, Wallet } from "lucide-react";
import { fmtDate, inr, WA } from "@/lib/gym-shared";
import { Card, portalUrl, StatusBadge, WaButton } from "./gym-ui";

// Dashboard ki jhatpat lists — har member ke saath ek click WhatsApp

interface Row {
  id: string;
  memberNo: number;
  name: string;
  phone: string;
  portalToken: string;
  status: string;
  daysLeft: number | null;
  dues: number;
  planName: string | null;
  sinceVisit: number | null;
  birthday: boolean;
  anniversary: boolean;
}

interface FollowUp {
  id: string;
  name: string;
  phone: string;
  status: string;
  followUpAt: string | null;
  interest: string | null;
}

function MemberRow({ r, right }: { r: Row; right: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 py-2 border-b last:border-0 border-gray-100">
      <Link href={`/dashboard/members/${r.id}`} className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-gray-900 truncate">
          {r.name} <span className="text-gray-400 font-normal">#{r.memberNo}</span>
        </span>
        <span className="block text-xs text-gray-500 truncate">{r.planName ?? "No plan"} · {r.phone}</span>
      </Link>
      {right}
    </div>
  );
}

const More = ({ href, n, shown }: { href: string; n: number; shown: number }) =>
  n > shown ? (
    <Link href={href} className="block text-center text-xs font-semibold text-[#1E6FD9] pt-2">
      View all {n} →
    </Link>
  ) : null;

const Empty = ({ text }: { text: string }) => <p className="text-sm text-gray-400 py-3">{text}</p>;

export function DashLists(p: {
  gymName: string;
  renewalOffer: string | null;
  reminderDays: number;
  riskDays: number;
  expiring: Row[];
  expired: Row[];
  dues: Row[];
  risk: Row[];
  celebrations: Row[];
  followUps: FollowUp[];
  counts: { expiring: number; expired: number; dues: number; risk: number };
}) {
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Card title={<span className="flex items-center gap-2"><Hourglass className="w-4 h-4 text-orange-500" />Upcoming renewals <span className="text-xs text-gray-400 font-normal">next {p.reminderDays} days</span></span>}>
        {p.expiring.length === 0 && <Empty text="No plan ending soon" />}
        {p.expiring.map((r) => (
          <MemberRow key={r.id} r={r} right={<>
            <StatusBadge status={r.status} daysLeft={r.daysLeft} />
            <WaButton small label="" phone={r.phone} text={() => WA.renewal(r.name, p.gymName, r.daysLeft ?? 0, portalUrl(r.portalToken), p.renewalOffer)} />
          </>} />
        ))}
        <More href="/dashboard/members?tab=expiring" n={p.counts.expiring} shown={p.expiring.length} />
      </Card>

      <Card title={<span className="flex items-center gap-2"><Wallet className="w-4 h-4 text-red-500" />Pending payments</span>}>
        {p.dues.length === 0 && <Empty text="No pending dues 🎉" />}
        {p.dues.map((r) => (
          <MemberRow key={r.id} r={r} right={<>
            <span className="text-sm font-bold text-red-600">{inr(r.dues)}</span>
            <WaButton small label="" phone={r.phone} text={() => WA.dues(r.name, p.gymName, r.dues, portalUrl(r.portalToken))} />
          </>} />
        ))}
        <More href="/dashboard/members?tab=dues" n={p.counts.dues} shown={p.dues.length} />
      </Card>

      <Card title={<span className="flex items-center gap-2"><CalendarClock className="w-4 h-4 text-blue-500" />Follow-ups today</span>}>
        {p.followUps.length === 0 && <Empty text="No follow-up due today" />}
        {p.followUps.map((f) => (
          <div key={f.id} className="flex items-center gap-2 py-2 border-b last:border-0 border-gray-100">
            <Link href="/dashboard/inquiries" className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-gray-900 truncate">{f.name}</span>
              <span className="block text-xs text-gray-500 truncate">
                {f.interest || "Inquiry"} · {f.followUpAt ? fmtDate(f.followUpAt) : ""}
              </span>
            </Link>
            <span className="text-[11px] font-bold rounded-full px-2 py-0.5 bg-orange-50 text-orange-700">{f.status}</span>
            <WaButton small label="" phone={f.phone} text={WA.followUp(f.name, p.gymName)} />
          </div>
        ))}
        <More href="/dashboard/inquiries?tab=today" n={p.followUps.length} shown={8} />
      </Card>

      <Card title={<span className="flex items-center gap-2"><HeartCrack className="w-4 h-4 text-pink-500" />At risk — may leave <span className="text-xs text-gray-400 font-normal">not seen {p.riskDays}+ days</span></span>}>
        {p.risk.length === 0 && <Empty text="Everyone regular is coming 💪" />}
        {p.risk.map((r) => (
          <MemberRow key={r.id} r={r} right={<>
            <span className="text-xs font-semibold text-pink-600 flex items-center gap-1"><Clock className="w-3 h-3" />{r.sinceVisit}d</span>
            <WaButton small label="" phone={r.phone} text={WA.absent(r.name)} />
          </>} />
        ))}
        <More href="/dashboard/members?tab=risk" n={p.counts.risk} shown={p.risk.length} />
      </Card>

      <Card title={<span className="flex items-center gap-2"><Hourglass className="w-4 h-4 text-red-500" />Expired — not renewed <span className="text-xs text-gray-400 font-normal">last 30 days</span></span>}>
        {p.expired.length === 0 && <Empty text="Nobody expired recently" />}
        {p.expired.map((r) => (
          <MemberRow key={r.id} r={r} right={<>
            <StatusBadge status={r.status} daysLeft={r.daysLeft} />
            <WaButton small label="" phone={r.phone} text={() => WA.renewal(r.name, p.gymName, r.daysLeft ?? 0, portalUrl(r.portalToken), p.renewalOffer)} />
          </>} />
        ))}
        <More href="/dashboard/members?tab=expired" n={p.counts.expired} shown={p.expired.length} />
      </Card>

      <Card title={<span className="flex items-center gap-2"><Cake className="w-4 h-4 text-amber-500" />Birthdays & anniversaries today</span>}>
        {p.celebrations.length === 0 && <Empty text="None today" />}
        {p.celebrations.map((r) => (
          <MemberRow key={r.id} r={r} right={
            <WaButton small label={r.birthday ? "🎂 Wish" : "💐 Wish"} phone={r.phone} text={r.birthday ? WA.birthday(r.name, p.gymName) : WA.anniversary(r.name, p.gymName)} />
          } />
        ))}
      </Card>
    </div>
  );
}
