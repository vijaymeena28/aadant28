"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// Browser ke confirm()/prompt() ki jagah — screen block nahi karta, tablet pe achha dikhta hai.
// Use: if (!(await confirmDialog("Delete?"))) return;   const name = await promptDialog("Name", "old");

type DialogRequest =
  | {
      kind: "confirm";
      message: string;
      confirmLabel: string;
      danger: boolean;
      resolve: (ok: boolean) => void;
    }
  | {
      kind: "prompt";
      message: string;
      defaultValue: string;
      confirmLabel: string;
      inputType: string;
      resolve: (value: string | null) => void;
    };

let current: DialogRequest | null = null;
const listeners = new Set<() => void>();

function show(req: DialogRequest | null) {
  current = req;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function confirmDialog(
  message: string,
  opts: { confirmLabel?: string; danger?: boolean } = {}
): Promise<boolean> {
  return new Promise((resolve) => {
    // Pehle wala khula ho toh use cancel maano
    if (current) current.kind === "confirm" ? current.resolve(false) : current.resolve(null);
    show({
      kind: "confirm",
      message,
      confirmLabel: opts.confirmLabel ?? "OK",
      danger: opts.danger ?? /delete|remove|cancel|end /i.test(message),
      resolve,
    });
  });
}

export function promptDialog(
  message: string,
  defaultValue = "",
  opts: { confirmLabel?: string; inputType?: string } = {}
): Promise<string | null> {
  return new Promise((resolve) => {
    if (current) current.kind === "confirm" ? current.resolve(false) : current.resolve(null);
    show({
      kind: "prompt",
      message,
      defaultValue,
      confirmLabel: opts.confirmLabel ?? "Save",
      inputType: opts.inputType ?? "text",
      resolve,
    });
  });
}

// Root layout mein ek baar
export function DialogHost() {
  const req = useSyncExternalStore(subscribe, () => current, () => null);
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!req) return;
    if (req.kind === "prompt") {
      setValue(req.defaultValue);
      setTimeout(() => inputRef.current?.select(), 0);
    } else {
      setTimeout(() => okRef.current?.focus(), 0);
    }
  }, [req]);

  if (!req) return null;

  const close = (ok: boolean) => {
    if (req.kind === "confirm") req.resolve(ok);
    else req.resolve(ok ? value : null);
    show(null);
  };

  const danger = req.kind === "confirm" && req.danger;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4"
      onClick={() => close(false)}
      onKeyDown={(e) => e.key === "Escape" && close(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="bg-white rounded-2xl p-5 w-full max-w-sm shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            close(true);
          }}
        >
          <p className="text-gray-900 mb-4 whitespace-pre-line">{req.message}</p>
          {req.kind === "prompt" && (
            <input
              ref={inputRef}
              type={req.inputType}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 h-11 mb-4 focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
            />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => close(false)} className="flex-1 h-11 rounded-lg bg-gray-100 font-medium">
              Cancel
            </button>
            <button
              ref={okRef}
              type="submit"
              className={`flex-1 h-11 rounded-lg text-white font-semibold ${
                danger ? "bg-red-600 hover:bg-red-700" : "bg-[#1E6FD9] hover:bg-[#1558B0]"
              }`}
            >
              {req.confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
