"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, RefreshCw } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { TEAM_ROLES, TEAM_ROLE_LABEL, type TeamRole } from "@/lib/team-roles";

interface Member {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
  isActive: boolean;
  mustChangePassword: boolean;
  shared: boolean;
  createdAt: string;
}
interface Demo {
  product: string;
  label: string;
  refreshedAt: string | null;
}
interface Data {
  members: Member[];
  demos: Demo[];
  salesPartners: number;
  admins: number;
}

const field = "w-full h-11 px-3 rounded-lg border bg-white text-sm";
const empty = { name: "", email: "", role: "DEVELOPER" as TeamRole };
const fmt = (d: string) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

// Team — jinhe aadant28.in/team ka login milta hai (developer, editor...) + charon demo account
export default function AdminTeam() {
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  // Abhi bana password — sirf ek baar dikhta hai
  const [secret, setSecret] = useState<{ name: string; email: string; password?: string } | null>(null);
  // Kaun sa demo abhi ban raha hai ("ALL" = charon)
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const j = await (await fetch("/api/admin/team")).json();
      if (j.success) setData(j.data);
      else toast.error(j.error);
    } catch {
      toast.error("Could not load the team");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const send = async (url: string, method: string, body: Record<string, unknown>) => {
    try {
      const j = await (await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      if (!j.success) {
        toast.error(j.error || "Could not save");
        return null;
      }
      return (j.data ?? {}) as Record<string, string | undefined>;
    } catch {
      toast.error("Could not save. Please check your internet.");
      return null;
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    const r = await send("/api/admin/team", "POST", form);
    setSaving(false);
    if (!r) return;
    setSecret({ name: form.name, email: form.email, password: r.password });
    setForm(empty);
    load();
  };

  const act = async (m: Member, body: Record<string, unknown>) => {
    const r = await send("/api/admin/team", "PATCH", { id: m.id, ...body });
    if (!r) return;
    if (r.password) setSecret({ name: m.name, email: m.email, password: r.password });
    else if (r.message) toast.success(r.message);
    load();
  };

  const refresh = async (products: string[], key: string) => {
    if (busy) return;
    setBusy(key);
    let done = 0;
    for (const product of products) {
      // Ek-ek karke — har ek mein kuch second lagte hain
      if (await send("/api/admin/team/demo", "POST", { product })) done++;
      else break;
    }
    setBusy(null);
    if (done === products.length) toast.success(products.length > 1 ? "All 4 demo accounts are ready with fresh data" : "Demo is ready with fresh data");
    load();
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Could not copy. Please select and copy it.");
    }
  };

  if (!data) return <p className="text-gray-500">Loading…</p>;
  const ready = data.demos.filter((d) => d.refreshedAt).length;

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-2xl font-bold text-[#0B2545] mb-1">Team</h1>
        <p className="text-gray-500 max-w-3xl">
          People who work with AADANT28 log in at{" "}
          <a href="/team/login" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1E6FD9]">
            aadant28.in/team
          </a>{" "}
          and open the 4 demo accounts from there. They do not see the admin panel or any customer data. Admins ({data.admins}) and active sales partners ({data.salesPartners}) already have Team Login, so add only the others here.
        </p>
      </div>

      <section aria-labelledby="demo-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 id="demo-heading" className="text-lg font-bold text-[#0B2545]">
              Demo accounts
            </h2>
            <p className="text-sm text-gray-500 max-w-2xl">
              One shared demo business for each app, with sample data. “Refresh” deletes everything inside that demo and fills it again with fresh data for today. No customer account is touched.
            </p>
          </div>
          <button
            type="button"
            disabled={!!busy}
            onClick={async () => {
              if (ready && !(await confirmDialog("Refresh all 4 demo accounts? Everything the team added inside the demos will be replaced with fresh sample data.", { confirmLabel: "Refresh all" }))) return;
              refresh(data.demos.map((d) => d.product), "ALL");
            }}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${busy === "ALL" ? "animate-spin" : ""}`} aria-hidden="true" />
            {busy === "ALL" ? "Working…" : ready ? "Refresh all demo data" : "Create the 4 demo accounts"}
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {data.demos.map((d) => (
            <div key={d.product} className="bg-white rounded-xl border p-4">
              <p className="font-semibold text-[#0B2545]">{d.label}</p>
              <p className={`text-xs mt-0.5 ${d.refreshedAt ? "text-gray-500" : "text-amber-700 font-semibold"}`}>{d.refreshedAt ? `Fresh data: ${fmt(d.refreshedAt)}` : "Not created yet"}</p>
              <button
                type="button"
                disabled={!!busy}
                onClick={async () => {
                  if (d.refreshedAt && !(await confirmDialog(`Refresh the ${d.label} demo? Everything the team added inside it will be replaced with fresh sample data.`, { confirmLabel: "Refresh" }))) return;
                  refresh([d.product], d.product);
                }}
                className="mt-3 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border bg-white text-sm font-semibold disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${busy === d.product ? "animate-spin" : ""}`} aria-hidden="true" />
                {busy === d.product ? "Working…" : d.refreshedAt ? "Refresh" : "Create"}
              </button>
            </div>
          ))}
        </div>
        <p role="status" className="text-sm text-gray-500 mt-2 min-h-5">
          {busy ? "Making the sample data. This takes up to a minute. Please keep this page open." : ""}
        </p>
      </section>

      <section aria-labelledby="add-heading" className="bg-white rounded-xl border p-4 sm:p-5">
        <h2 id="add-heading" className="text-lg font-bold text-[#0B2545] mb-3">
          Add a team member
        </h2>
        <form onSubmit={add} className="grid gap-4 sm:grid-cols-[1fr_1fr_180px_auto] sm:items-end">
          <label className="grid gap-1 text-sm font-medium">
            Name
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} maxLength={80} autoComplete="off" className={field} />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Email (used to log in)
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required maxLength={200} autoComplete="off" className={field} />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Role
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as TeamRole })} className={field}>
              {TEAM_ROLES.map((r) => (
                <option key={r} value={r}>
                  {TEAM_ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={saving} className="h-11 px-5 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold disabled:opacity-60">
            {saving ? "Adding…" : "Add"}
          </button>
        </form>
        {secret && (
          <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            {secret.password ? (
              <>
                <p className="font-bold">Login for {secret.name}. Copy it now, the password is shown only once.</p>
                <p className="mt-2">
                  Page: <b>aadant28.in/team</b>
                  <br />
                  Email: <b className="break-all">{secret.email}</b>
                  <br />
                  Temporary password: <b className="font-mono text-base">{secret.password}</b>
                </p>
                <p className="mt-1 text-emerald-900">They must set their own password on the first login.</p>
                <button
                  type="button"
                  onClick={() => copy(`AADANT28 Team Login\nPage: https://aadant28.in/team\nEmail: ${secret.email}\nTemporary password: ${secret.password}\nPlease set your own password on the first login.`)}
                  className="mt-3 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-emerald-700 text-white font-semibold"
                >
                  <Copy className="w-4 h-4" aria-hidden="true" /> Copy login details
                </button>
              </>
            ) : (
              <p>
                <b>{secret.name}</b> is added. This email already has an AADANT28 account, so they log in at <b>aadant28.in/team</b> with the same email and password.
              </p>
            )}
            <button type="button" onClick={() => setSecret(null)} className="mt-3 ml-2 h-9 px-3 rounded-lg border border-emerald-300 bg-white font-semibold">
              Done
            </button>
          </div>
        )}
      </section>

      <section aria-labelledby="list-heading">
        <h2 id="list-heading" className="text-lg font-bold text-[#0B2545] mb-3">
          Team members ({data.members.length})
        </h2>
        {data.members.length === 0 ? (
          <p className="bg-white rounded-xl border p-8 text-center text-gray-500">No team member yet.</p>
        ) : (
          <div className="grid gap-3">
            {data.members.map((m) => (
              <div key={m.id} className="bg-white rounded-xl border p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0B2545]">{m.name}</p>
                    <p className="text-xs text-gray-500 mt-0.5 break-all">
                      {m.email} · added {fmt(m.createdAt)}
                      {m.shared ? " · also has another AADANT28 login" : m.mustChangePassword ? " · has not set own password yet" : ""}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${m.isActive ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>{m.isActive ? "Active" : "Turned off"}</span>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <select value={m.role} onChange={(e) => act(m, { action: "setRole", role: e.target.value })} aria-label={`Role of ${m.name}`} className="h-10 px-3 rounded-lg border text-sm bg-white">
                    {TEAM_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {TEAM_ROLE_LABEL[r]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      if (m.isActive && !(await confirmDialog(`Turn off ${m.name}? They will not be able to log in, and any demo they have open will stop.`, { confirmLabel: "Turn off", danger: true }))) return;
                      act(m, { action: "setActive", isActive: !m.isActive });
                    }}
                    className="h-10 px-3 rounded-lg border bg-white text-sm font-semibold"
                  >
                    {m.isActive ? "Turn off" : "Turn on"}
                  </button>
                  {!m.shared && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (await confirmDialog(`Make a new temporary password for ${m.name}? The old password will stop working.`, { confirmLabel: "New password" })) act(m, { action: "resetPassword" });
                      }}
                      className="h-10 px-3 rounded-lg border bg-white text-sm font-semibold"
                    >
                      New password
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      if (await confirmDialog(`Delete ${m.name} from the team?${m.shared ? " Their other AADANT28 login will keep working." : " Their login will be deleted."}`, { confirmLabel: "Delete", danger: true })) act(m, { action: "delete" });
                    }}
                    className="h-10 px-3 rounded-lg border border-red-200 bg-white text-sm font-semibold text-red-700 ml-auto"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
