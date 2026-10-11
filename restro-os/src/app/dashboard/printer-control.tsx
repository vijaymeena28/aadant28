"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Printer, X } from "lucide-react";
import {
  PRINTER_EVENT, connectPrinter, disconnectPrinter, getPrinterSettings, printKot, printTestBt, printerName, printerSupported, savePrinterSettings,
  type PrinterSettings,
} from "@/lib/bt-printer";

// Neeche ke buttons ke saath — Bluetooth printer jodo; naya order aate hi KOT apne aap (sirf isi device pe)
export function PrinterControl({ newOrderIds, loaded }: { newOrderIds: string[]; loaded: boolean }) {
  const [supported, setSupported] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const [settings, setSettings] = useState<PrinterSettings>({ width: 58, autoKot: false, autoBill: true });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // Jo order dekh liye — sirf naye ka KOT (reload pe purane dobara na chhapein)
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    setSupported(printerSupported());
    const sync = () => {
      setName(printerName());
      setSettings(getPrinterSettings());
    };
    sync();
    window.addEventListener(PRINTER_EVENT, sync);
    return () => window.removeEventListener(PRINTER_EVENT, sync);
  }, []);

  // Naya order → KOT (pehli load pe jo pehle se the, unhe chhod do)
  useEffect(() => {
    if (!loaded) return;
    if (!seen.current) {
      seen.current = new Set(newOrderIds);
      return;
    }
    const fresh = newOrderIds.filter((id) => !seen.current!.has(id));
    fresh.forEach((id) => seen.current!.add(id));
    if (!fresh.length || !name || !settings.autoKot) return;
    (async () => {
      for (const id of fresh) await printKot(id, false);
    })();
  }, [newOrderIds, loaded, name, settings.autoKot]);

  if (!supported) return null;

  const update = (patch: Partial<PrinterSettings>) => savePrinterSettings({ ...settings, ...patch });

  const connect = async () => {
    setBusy(true);
    try {
      const n = await connectPrinter();
      toast.success(`Printer connected: ${n}`);
    } catch (e) {
      // User ne list band ki — chup
      const msg = e instanceof Error ? e.message : "";
      if (!/cancel|chooser|No device selected/i.test(msg)) toast.error(msg || "Could not connect the printer");
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    try {
      await printTestBt();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Print failed");
    }
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={name ? `Printer connected: ${name}` : "Bluetooth printer"}
        title={name ? `Printer: ${name}` : "Connect a Bluetooth printer"}
        className={`w-11 h-11 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-full sm:rounded-lg text-base sm:text-xs font-medium shadow border transition ${
          name ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-gray-600"
        }`}
      >
        <Printer className="w-4 h-4 inline" aria-hidden="true" />
        <span className="hidden sm:inline"> {name ? "Printer ON" : "Printer"}</span>
      </button>
      {open && (
        <div className="fixed right-4 bottom-20 z-40 w-72 max-w-[calc(100vw-2rem)] rounded-xl border bg-white shadow-xl p-4 text-sm text-gray-700">
          <div className="flex items-center justify-between mb-3">
            <p className="font-semibold text-gray-900">Bluetooth printer</p>
            <button onClick={() => setOpen(false)} aria-label="Close" className="w-8 h-8 -mr-2 rounded-lg text-gray-400 hover:bg-gray-100 flex items-center justify-center">
              <X className="w-4 h-4" />
            </button>
          </div>
          {name ? (
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="truncate">✓ {name}</span>
              <button onClick={disconnectPrinter} className="text-xs text-red-600 underline shrink-0">Disconnect</button>
            </div>
          ) : (
            <>
              <button onClick={connect} disabled={busy} className="w-full h-10 rounded-lg bg-[#1E6FD9] text-white font-semibold disabled:opacity-60 mb-2">
                {busy ? "Connecting…" : "Connect printer"}
              </button>
              <p className="text-xs text-gray-500 mb-3">Turn the printer on and keep it near. Works in Chrome / Edge (not iPhone). After a page reload, tap Connect again.</p>
            </>
          )}
          <p className="text-xs text-gray-500 mb-1">Paper width</p>
          <div className="flex gap-2 mb-3">
            {([58, 80] as const).map((w) => (
              <button key={w} onClick={() => update({ width: w })} className={`flex-1 h-9 rounded-lg border text-sm font-medium ${settings.width === w ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : "bg-white"}`}>
                {w} mm
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between gap-2 py-1.5">
            <span>Print KOT for every new order</span>
            <input type="checkbox" checked={settings.autoKot} onChange={(e) => update({ autoKot: e.target.checked })} className="w-5 h-5" />
          </label>
          <label className="flex items-center justify-between gap-2 py-1.5">
            <span>Print bill when a table is settled</span>
            <input type="checkbox" checked={settings.autoBill} onChange={(e) => update({ autoBill: e.target.checked })} className="w-5 h-5" />
          </label>
          {name && (
            <button onClick={test} className="w-full h-9 mt-2 rounded-lg border text-sm font-medium hover:bg-gray-50">Print a test slip</button>
          )}
        </div>
      )}
    </div>
  );
}
