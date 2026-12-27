"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Send, Phone } from "lucide-react";

interface Chat {
  waId: string;
  name: string | null;
  lastBody: string;
  lastAt: string;
  lastDirection: "IN" | "OUT";
  unread: number;
  lastInAt: string | null;
}
interface Msg {
  id: string;
  direction: "IN" | "OUT";
  body: string;
  status: string | null;
  auto: boolean;
  createdAt: string;
}

const DAY = 24 * 60 * 60 * 1000;
const fmt = (d: string) =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const pretty = (waId: string) => (waId.startsWith("91") && waId.length === 12 ? `+91 ${waId.slice(2, 7)} ${waId.slice(7)}` : `+${waId}`);
const tick: Record<string, string> = { sent: "✓", delivered: "✓✓", read: "✓✓ read", failed: "failed" };

// AADANT28 ke WhatsApp API number (+91 72401 90458) pe aaye message — dekho aur 24 ghante ke andar jawab do
export default function AdminWhatsApp() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const loadChats = useCallback(async () => {
    try {
      const j = await (await fetch("/api/admin/whatsapp")).json();
      if (j.success) setChats(j.data);
      else toast.error(j.error);
    } catch {
      toast.error("Could not load WhatsApp chats");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadChat = useCallback(async (waId: string) => {
    try {
      const j = await (await fetch(`/api/admin/whatsapp?waId=${waId}`)).json();
      if (j.success) {
        setMsgs(j.data);
        window.dispatchEvent(new Event("whatsapp-changed"));
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadChats();
    const t = setInterval(loadChats, 20000);
    return () => clearInterval(t);
  }, [loadChats]);

  useEffect(() => {
    if (!open) return;
    loadChat(open);
    const t = setInterval(() => loadChat(open), 10000);
    return () => clearInterval(t);
  }, [open, loadChat]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs.length, open]);

  const chat = chats.find((c) => c.waId === open) || null;
  const lastIn = [...msgs].reverse().find((m) => m.direction === "IN");
  const lastInAt = lastIn ? new Date(lastIn.createdAt).getTime() : chat?.lastInAt ? new Date(chat.lastInAt).getTime() : 0;
  const leftMs = lastInAt ? lastInAt + DAY - Date.now() : 0;
  const canReply = leftMs > 0;

  const send = async () => {
    if (!open || !text.trim() || sending) return;
    setSending(true);
    try {
      const j = await (
        await fetch("/api/admin/whatsapp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ waId: open, text }) })
      ).json();
      if (!j.success) throw new Error(j.error);
      setText("");
      setMsgs((m) => [...m, j.data]);
      loadChats();
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : "Could not send");
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-[#0B2545] mb-1">WhatsApp</h1>
      <p className="text-gray-500 mb-5">Messages sent to the AADANT28 WhatsApp number +91 72401 90458. You can reply within 24 hours of a customer&apos;s last message.</p>

      <div className="bg-white rounded-xl border overflow-hidden grid md:grid-cols-[320px_1fr] min-h-[560px]">
        {/* Chats */}
        <div className={`border-r ${open ? "hidden md:block" : ""}`}>
          {loading ? (
            <p className="p-5 text-gray-500">Loading…</p>
          ) : chats.length === 0 ? (
            <p className="p-8 text-center text-gray-500">No messages yet.</p>
          ) : (
            <ul className="divide-y max-h-[70vh] overflow-y-auto">
              {chats.map((c) => (
                <li key={c.waId}>
                  <button
                    onClick={() => setOpen(c.waId)}
                    className={`w-full text-left px-4 py-3 hover:bg-gray-50 ${open === c.waId ? "bg-blue-50" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className={`truncate ${c.unread ? "font-bold text-[#0B2545]" : "font-medium text-gray-800"}`}>{c.name || pretty(c.waId)}</p>
                      <span className="text-[11px] text-gray-400 shrink-0">{fmt(c.lastAt)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-sm text-gray-500 truncate">
                        {c.lastDirection === "OUT" && <span className="text-gray-400">You: </span>}
                        {c.lastBody}
                      </p>
                      {c.unread > 0 && (
                        <span className="inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-emerald-600 text-white text-[11px] font-bold shrink-0">
                          {c.unread}
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Ek chat */}
        <div className={`flex flex-col ${open ? "" : "hidden md:flex"}`}>
          {!open ? (
            <p className="m-auto text-gray-400 p-8">Choose a chat on the left.</p>
          ) : (
            <>
              <div className="flex items-center gap-3 px-4 py-3 border-b">
                <button onClick={() => setOpen(null)} className="md:hidden p-1" aria-label="Back to chats">
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <p className="font-semibold text-[#0B2545] truncate">{chat?.name || pretty(open)}</p>
                  <p className="text-xs text-gray-500">{pretty(open)}</p>
                </div>
                <a href={`tel:+${open}`} className="ml-auto inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-sm font-medium text-gray-700">
                  <Phone className="w-4 h-4" aria-hidden="true" /> Call
                </a>
              </div>

              <div className="flex-1 overflow-y-auto bg-[#f0f2f5] p-4 space-y-2 max-h-[60vh]">
                {msgs.map((m) => (
                  <div key={m.id} className={`flex ${m.direction === "OUT" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[80%] rounded-xl px-3 py-2 text-sm shadow-sm ${m.direction === "OUT" ? "bg-[#d9fdd3]" : "bg-white"}`}>
                      {m.auto && <p className="text-[10px] font-semibold text-emerald-700 mb-0.5">Auto-reply</p>}
                      <p className="whitespace-pre-wrap break-words text-gray-900">{m.body}</p>
                      <p className="text-[10px] text-gray-500 text-right mt-1">
                        {fmt(m.createdAt)}
                        {m.direction === "OUT" && m.status && <span className={m.status === "failed" ? "text-red-600" : ""}> · {tick[m.status] ?? m.status}</span>}
                      </p>
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>

              <div className="border-t p-3">
                {canReply ? (
                  <>
                    <p className="text-[11px] text-gray-500 mb-1.5">Reply window: {Math.floor(leftMs / 3600000)} h {Math.floor((leftMs % 3600000) / 60000)} min left</p>
                    <div className="flex gap-2">
                      <textarea
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            send();
                          }
                        }}
                        rows={2}
                        maxLength={4000}
                        placeholder="Type a reply… (Enter = send, Shift+Enter = new line)"
                        className="flex-1 resize-none rounded-lg border px-3 py-2 text-sm"
                      />
                      <button
                        onClick={send}
                        disabled={sending || !text.trim()}
                        className="inline-flex items-center gap-1.5 h-11 self-end px-4 rounded-lg bg-emerald-600 text-white text-sm font-semibold disabled:opacity-50"
                      >
                        <Send className="w-4 h-4" aria-hidden="true" /> {sending ? "Sending…" : "Send"}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-amber-800 bg-amber-50 rounded-lg p-3">
                    24 hours have passed since this customer&apos;s last message, so WhatsApp does not allow a normal reply now. Call them, or reply when they message again.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
