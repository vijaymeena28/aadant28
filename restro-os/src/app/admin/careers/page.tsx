"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalLink, Mail, MessageCircle, Phone } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { APPLICATION_STATUSES, APPLICATION_STATUS_LABEL, JOB_TYPES, JOB_TYPE_LABEL, WORK_MODES, WORK_MODE_LABEL, jobPlace, jobTypeLabel, type ApplicationStatus, type JobType, type WorkMode } from "@/lib/careers";
import { intlDigits } from "@/lib/phone-countries";

interface Job {
  id: string;
  title: string;
  jobType: JobType;
  workMode: WorkMode;
  city: string | null;
  salary: string | null;
  description: string;
  isOpen: boolean;
  applications: number;
  createdAt: string;
}
interface Application {
  id: string;
  jobId: string | null;
  jobTitle: string;
  name: string;
  phone: string;
  email: string;
  city: string | null;
  link: string | null;
  message: string | null;
  status: ApplicationStatus;
  createdAt: string;
}

const emptyJob = { title: "", jobType: "FULL_TIME" as JobType, workMode: "ONSITE" as WorkMode, city: "", salary: "", description: "" };
const statusStyle: Record<ApplicationStatus, string> = {
  NEW: "bg-blue-100 text-blue-700",
  CONTACTED: "bg-amber-100 text-amber-800",
  SELECTED: "bg-emerald-100 text-emerald-800",
  REJECTED: "bg-gray-100 text-gray-600",
};
const field = "w-full h-11 px-3 rounded-lg border bg-white text-sm";
const fmt = (d: string) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
// Purani application mein link bina https ke ho toh bhi sirf web link khule
const safeLink = (l: string) => (/^https?:\/\//i.test(l) ? l : null);

// Careers — website ke Careers page ki vacancies + aayi hui applications
export default function AdminCareers() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [apps, setApps] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"applications" | "jobs">("applications");
  const [filter, setFilter] = useState<"ALL" | ApplicationStatus>("NEW");
  const [jobFilter, setJobFilter] = useState("ALL");
  // null = form band; id "" = nayi vacancy
  const [editing, setEditing] = useState<(typeof emptyJob & { id: string }) | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const j = await (await fetch("/api/admin/careers")).json();
      if (j.success) {
        setJobs(j.data.jobs);
        setApps(j.data.applications);
      } else toast.error(j.error);
    } catch {
      toast.error("Could not load careers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const call = async (body: Record<string, unknown>, method = "PATCH") => {
    try {
      const j = await (await fetch("/api/admin/careers", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      if (!j.success) {
        toast.error(j.error || "Could not save");
        return false;
      }
      if (j.data?.message) toast.success(j.data.message);
      await load();
      window.dispatchEvent(new Event("careers-changed"));
      return true;
    } catch {
      toast.error("Could not save. Please check your internet.");
      return false;
    }
  };

  const saveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    const { id, ...data } = editing;
    const done = id ? await call({ action: "updateJob", id, ...data }) : await call(data, "POST");
    setSaving(false);
    if (done) {
      if (!id) toast.success("Vacancy added. It now shows on the Careers page.");
      setEditing(null);
    }
  };

  const shown = apps.filter((a) => (filter === "ALL" || a.status === filter) && (jobFilter === "ALL" || (jobFilter === "NONE" ? !a.jobId : a.jobId === jobFilter)));
  const newCount = apps.filter((a) => a.status === "NEW").length;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2545] mb-1">Careers</h1>
          <p className="text-gray-500">
            Vacancies shown on{" "}
            <a href="/careers" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1E6FD9]">
              aadant28.in/careers
            </a>{" "}
            and the applications sent from there.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setTab("jobs");
            setEditing({ id: "", ...emptyJob });
          }}
          className="h-10 px-4 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold"
        >
          + Add vacancy
        </button>
      </div>

      <div role="tablist" aria-label="Careers" className="flex gap-2 mb-5">
        {(["applications", "jobs"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`px-4 h-10 rounded-full text-sm font-semibold border ${tab === t ? "bg-[#0F2E57] text-white border-[#0F2E57]" : "bg-white text-gray-700 hover:bg-gray-50"}`}
          >
            {t === "applications" ? `Applications${newCount ? ` (${newCount} new)` : ""}` : `Vacancies (${jobs.filter((j) => j.isOpen).length} open)`}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-gray-500">Loading…</p>
      ) : tab === "jobs" ? (
        <div className="grid gap-4">
          {editing && (
            <form onSubmit={saveJob} className="bg-white rounded-xl border p-4 sm:p-5 grid gap-4 sm:grid-cols-2">
              <h2 className="sm:col-span-2 text-lg font-bold text-[#0B2545]">{editing.id ? "Edit vacancy" : "New vacancy"}</h2>
              <label className="grid gap-1 text-sm font-medium sm:col-span-2">
                Job title
                <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} required minLength={3} maxLength={120} placeholder="Video Editor" className={field} />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Job type
                <select value={editing.jobType} onChange={(e) => setEditing({ ...editing, jobType: e.target.value as JobType })} className={field}>
                  {JOB_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {JOB_TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Work from
                <select value={editing.workMode} onChange={(e) => setEditing({ ...editing, workMode: e.target.value as WorkMode })} className={field}>
                  {WORK_MODES.map((t) => (
                    <option key={t} value={t}>
                      {WORK_MODE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium">
                <span>
                  City <span className="font-normal text-gray-500">(optional)</span>
                </span>
                <input value={editing.city} onChange={(e) => setEditing({ ...editing, city: e.target.value })} maxLength={80} placeholder="Jaipur" className={field} />
              </label>
              <label className="grid gap-1 text-sm font-medium">
                <span>
                  Salary <span className="font-normal text-gray-500">(optional, shown as written)</span>
                </span>
                <input value={editing.salary} onChange={(e) => setEditing({ ...editing, salary: e.target.value })} maxLength={120} placeholder="₹15,000 – ₹25,000 a month" className={field} />
              </label>
              <label className="grid gap-1 text-sm font-medium sm:col-span-2">
                Details (work, skills needed, timing)
                <textarea value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} required minLength={20} maxLength={6000} rows={7} className={`${field} h-auto py-2.5`} />
              </label>
              <div className="sm:col-span-2 flex gap-2">
                <button type="submit" disabled={saving} className="h-11 px-5 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold disabled:opacity-60">
                  {saving ? "Saving…" : editing.id ? "Save changes" : "Add vacancy"}
                </button>
                <button type="button" onClick={() => setEditing(null)} className="h-11 px-5 rounded-lg border bg-white text-sm font-semibold">
                  Cancel
                </button>
              </div>
            </form>
          )}
          {jobs.length === 0 && !editing ? (
            <p className="bg-white rounded-xl border p-8 text-center text-gray-500">No vacancy yet. Click “Add vacancy” to post the first one.</p>
          ) : (
            jobs.map((j) => (
              <div key={j.id} className="bg-white rounded-xl border p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#0B2545]">{j.title}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {[jobPlace(j), jobTypeLabel(j.jobType)].filter(Boolean).join(" · ")}
                      {j.salary ? ` · ${j.salary}` : ""} · added {fmt(j.createdAt)}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${j.isOpen ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>{j.isOpen ? "Open" : "Closed"}</span>
                </div>
                <p className="mt-3 text-sm text-gray-800 whitespace-pre-wrap break-words line-clamp-4">{j.description}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setJobFilter(j.id);
                      setFilter("ALL");
                      setTab("applications");
                    }}
                    className="h-10 px-3 rounded-lg border bg-white text-sm font-semibold"
                  >
                    {j.applications} application{j.applications === 1 ? "" : "s"}
                  </button>
                  <button type="button" onClick={() => setEditing({ id: j.id, title: j.title, jobType: j.jobType, workMode: j.workMode, city: j.city ?? "", salary: j.salary ?? "", description: j.description })} className="h-10 px-3 rounded-lg border bg-white text-sm font-semibold">
                    Edit
                  </button>
                  <button type="button" onClick={() => call({ action: "setOpen", id: j.id, isOpen: !j.isOpen })} className="h-10 px-3 rounded-lg border bg-white text-sm font-semibold">
                    {j.isOpen ? "Close vacancy" : "Open again"}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (await confirmDialog(`Delete the vacancy “${j.title}”? Its applications are kept.`, { confirmLabel: "Delete", danger: true })) call({ action: "deleteJob", id: j.id });
                    }}
                    className="h-10 px-3 rounded-lg border border-red-200 bg-white text-sm font-semibold text-red-700 ml-auto"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-4">
            {(["NEW", "CONTACTED", "SELECTED", "REJECTED", "ALL"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={filter === s}
                onClick={() => setFilter(s)}
                className={`px-4 h-9 rounded-full text-sm font-medium border transition ${filter === s ? "bg-[#0F2E57] text-white border-[#0F2E57]" : "bg-white text-gray-700 hover:bg-gray-50"}`}
              >
                {s === "ALL" ? "All" : APPLICATION_STATUS_LABEL[s]} ({s === "ALL" ? apps.length : apps.filter((a) => a.status === s).length})
              </button>
            ))}
            <select value={jobFilter} onChange={(e) => setJobFilter(e.target.value)} aria-label="Vacancy" className="h-9 px-3 rounded-full border text-sm bg-white max-w-full">
              <option value="ALL">All vacancies</option>
              <option value="NONE">General applications</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
          </div>
          {shown.length === 0 ? (
            <p className="bg-white rounded-xl border p-8 text-center text-gray-500">No applications here.</p>
          ) : (
            <div className="grid gap-3">
              {shown.map((a) => {
                const link = a.link ? safeLink(a.link) : null;
                return (
                  <div key={a.id} className="bg-white rounded-xl border p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#0B2545]">
                          {a.name}
                          {a.city && <span className="font-normal text-gray-500"> · {a.city}</span>}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          <span className="font-semibold text-[#1E6FD9]">{a.jobTitle}</span> · {fmt(a.createdAt)}
                        </p>
                      </div>
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${statusStyle[a.status]}`}>{APPLICATION_STATUS_LABEL[a.status]}</span>
                    </div>
                    {a.message && <p className="mt-3 text-sm text-gray-800 whitespace-pre-wrap break-words">{a.message}</p>}
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <a href={`tel:+${intlDigits(a.phone)}`} className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold">
                        <Phone className="w-4 h-4" aria-hidden="true" /> {a.phone}
                      </a>
                      <a href={`https://wa.me/${intlDigits(a.phone)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg bg-emerald-600 text-white text-sm font-semibold">
                        <MessageCircle className="w-4 h-4" aria-hidden="true" /> WhatsApp
                      </a>
                      <a href={`mailto:${a.email}`} className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border bg-white text-sm font-semibold break-all">
                        <Mail className="w-4 h-4 shrink-0" aria-hidden="true" /> {a.email}
                      </a>
                      {link && (
                        <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border bg-white text-sm font-semibold">
                          <ExternalLink className="w-4 h-4" aria-hidden="true" /> Resume / work
                        </a>
                      )}
                      <select
                        value={a.status}
                        onChange={(e) => call({ action: "setStatus", id: a.id, status: e.target.value })}
                        aria-label={`Status of ${a.name}`}
                        className="h-10 px-3 rounded-lg border text-sm bg-white ml-auto"
                      >
                        {APPLICATION_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {APPLICATION_STATUS_LABEL[s]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          if (await confirmDialog(`Delete the application of ${a.name}?`, { confirmLabel: "Delete", danger: true })) call({ action: "deleteApplication", id: a.id });
                        }}
                        className="h-10 px-3 rounded-lg border border-red-200 bg-white text-sm font-semibold text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
