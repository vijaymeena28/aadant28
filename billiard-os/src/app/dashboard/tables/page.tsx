"use client";

import { toast } from "sonner";
import { confirmDialog, promptDialog } from "@/components/dialogs";
import { useState } from "react";
import Link from "next/link";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "../page-skeleton";
import { makeQrCard, qrFileName } from "@/lib/qr-card";
import { BUSINESS } from "@/lib/business";
import { peekCache, putCache } from "@/lib/page-cache";
import { Armchair, Download, MapPin, Pause, Pencil, Play, Printer, RefreshCw, Smartphone, Trash2 } from "lucide-react";

interface Table {
  id: string;
  label: string;
  qrCodeId: string;
  qrActive: boolean;
  live: { occupiedSince: string; runningTotal: number; orderCount: number } | null;
}

interface DiningArea {
  id: string;
  name: string;
  tables: Table[];
}

export default function TablesPage() {
  const [diningAreas, setDiningAreas] = useState<DiningArea[]>(() => peekCache<DiningArea[]>("tables") ?? []);
  const [loading, setLoading] = useState(() => !peekCache("tables"));
  const [newAreaName, setNewAreaName] = useState("");
  const [newTableLabel, setNewTableLabel] = useState("");
  const [selectedAreaId, setSelectedAreaId] = useState("");
  const [qrModal, setQrModal] = useState<{
    show: boolean;
    tableId: string;
    label: string;
    qrImage: string;
    qrUrl: string;
    cardImage?: string;
    fileName?: string;
  }>({ show: false, tableId: "", label: "", qrImage: "", qrUrl: "" });

  // Data load karo
  const fetchData = async () => {
    try {
      const res = await fetch("/billiard/api/tables");
      const data = await res.json();
      if (data.success) {
        setDiningAreas(data.data.diningAreas);
        putCache("tables", data.data.diningAreas);
        if (data.data.diningAreas.length > 0 && !selectedAreaId) {
          setSelectedAreaId(data.data.diningAreas[0].id);
        }
      }
    } catch (err) {
      console.error("Fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  // Floor view live rahe — har 20 sec (tab chhupa ho toh band)
  usePolling(fetchData, 20000);

  const sinceText = (iso: string) => {
    const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`;
  };

  // Naya dining area banao
  const handleAddArea = async () => {
    if (!newAreaName.trim()) return;
    try {
      const res = await fetch("/billiard/api/dining-areas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newAreaName }),
      });
      const data = await res.json();
      if (data.success) {
        setNewAreaName("");
        fetchData();
      } else {
        toast.error(data.error);
      }
    } catch {
      toast.error("Something went wrong");
    }
  };

  // Naya table banao
  const handleAddTable = async () => {
    if (!newTableLabel.trim() || !selectedAreaId) return;
    try {
      const res = await fetch("/billiard/api/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diningAreaId: selectedAreaId,
          label: newTableLabel,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setNewTableLabel("");
        fetchData();
      } else {
        toast.error(data.error);
      }
    } catch {
      toast.error("Something went wrong");
    }
  };

  // QR code dikhao
  const handleShowQR = async (tableId: string, label: string) => {
    try {
      const res = await fetch(`/billiard/api/tables/qr?tableId=${tableId}`);
      const data = await res.json();
      if (data.success) {
        // QR ke upar restaurant + area + table ka naam — print karke pehchaan rahe
        let cardImage: string | undefined;
        try {
          cardImage = await makeQrCard({
            qrImage: data.data.qrImage,
            restaurantName: data.data.restaurantName,
            areaName: data.data.areaName,
            tableLabel: data.data.label,
            brand: BUSINESS.brand,
          });
        } catch {
          cardImage = undefined;
        }
        setQrModal({
          show: true,
          tableId,
          label,
          qrImage: data.data.qrImage,
          qrUrl: data.data.qrUrl,
          cardImage,
          fileName: qrFileName(data.data.restaurantName, data.data.areaName, data.data.label),
        });
      } else {
        toast.error(data.error);
      }
    } catch {
      toast.error("QR generation failed");
    }
  };

  // Common helper — API call + refresh
  const callApi = async (url: string, method: "PATCH" | "DELETE", body?: object) => {
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error);
        return false;
      }
      fetchData();
      return true;
    } catch {
      toast.error("Something went wrong");
      return false;
    }
  };

  const handleRenameArea = async (area: DiningArea) => {
    const name = await promptDialog("New dining area name", area.name);
    if (name && name.trim() && name.trim() !== area.name) {
      callApi("/billiard/api/dining-areas", "PATCH", { diningAreaId: area.id, name });
    }
  };

  const handleDeleteArea = async (area: DiningArea) => {
    if (!(await confirmDialog(`Delete "${area.name}"?`))) return;
    callApi(`/billiard/api/dining-areas?diningAreaId=${area.id}`, "DELETE");
  };

  const handleRenameTable = async (table: Table) => {
    const label = await promptDialog("New table label", table.label);
    if (label && label.trim() && label.trim() !== table.label) {
      callApi("/billiard/api/tables", "PATCH", { tableId: table.id, label });
    }
  };

  const handleDeleteTable = async (table: Table) => {
    if (!(await confirmDialog(`Delete table "${table.label}"? Its QR code will stop working.`))) return;
    callApi(`/billiard/api/tables?tableId=${table.id}`, "DELETE");
  };

  const handleToggleQR = (table: Table) => {
    callApi("/billiard/api/tables", "PATCH", { tableId: table.id, qrActive: !table.qrActive });
  };

  const handleRegenerateQR = async () => {
    if (!(await confirmDialog("Generate a new QR code? The old printed QR will stop working immediately."))) return;
    const ok = await callApi("/billiard/api/tables", "PATCH", { tableId: qrModal.tableId, regenerateQr: true });
    if (ok) handleShowQR(qrModal.tableId, qrModal.label);
  };

  // QR download karo
  const handleDownloadQR = () => {
    const link = document.createElement("a");
    link.download = qrModal.fileName || `QR-${qrModal.label}.png`;
    link.href = qrModal.cardImage || qrModal.qrImage;
    link.click();
  };

  // Seedha print — sirf card, poora page nahi
  const handlePrintQR = () => {
    const src = qrModal.cardImage || qrModal.qrImage;
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(
      `<html><head><title>${qrModal.fileName || "QR"}</title><style>@page{margin:10mm}body{margin:0;display:flex;justify-content:center}img{width:90mm;height:auto}</style></head><body><img src="${src}" onload="setTimeout(()=>{window.print()},200)"></body></html>`
    );
    w.document.close();
  };

  if (loading) return <PageSkeleton />;

  const allTables = diningAreas.flatMap((a) => a.tables);
  const busyCount = allTables.filter((t) => t.live).length;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Tables & QR Codes</h1>
      <p className="text-gray-500 mb-4">Manage dining areas, tables and QR codes</p>
      {allTables.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6 text-sm">
          <span className="px-3 py-1.5 rounded-full bg-amber-100 text-amber-900 font-medium">{busyCount} busy</span>
          <span className="px-3 py-1.5 rounded-full bg-green-100 text-green-800 font-medium">{allTables.length - busyCount} free</span>
        </div>
      )}

      {/* Add Dining Area */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
        <h2 className="font-semibold text-gray-900 mb-3">Add Dining Area</h2>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={newAreaName}
            onChange={(e) => setNewAreaName(e.target.value)}
            placeholder="e.g. Ground Floor, Terrace, Garden"
            className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] text-sm"
            onKeyDown={(e) => e.key === "Enter" && handleAddArea()}
          />
          <button
            onClick={handleAddArea}
            className="px-5 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-medium rounded-lg text-sm transition"
          >
            + Add Area
          </button>
        </div>
      </div>

      {/* Add Table */}
      {diningAreas.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
          <h2 className="font-semibold text-gray-900 mb-3">Add Table</h2>
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={selectedAreaId}
              onChange={(e) => setSelectedAreaId(e.target.value)}
              className="px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] text-sm"
            >
              {diningAreas.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newTableLabel}
              onChange={(e) => setNewTableLabel(e.target.value)}
              placeholder="e.g. T1, T2, Table 10"
              className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] text-sm"
              onKeyDown={(e) => e.key === "Enter" && handleAddTable()}
            />
            <button
              onClick={handleAddTable}
              className="px-5 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-medium rounded-lg text-sm transition"
            >
              + Add Table
            </button>
          </div>
        </div>
      )}

      {/* Dining Areas + Tables List */}
      {diningAreas.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <p className="text-3xl mb-3"><Armchair className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </p>
          <p className="text-gray-500">No dining areas yet. Add one above to get started!</p>
        </div>
      ) : (
        diningAreas.map((area) => (
          <div key={area.id} className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
            <div className="flex flex-wrap items-center justify-between mb-3 gap-2">
              <h3 className="font-semibold text-gray-900">
                <MapPin className="w-4 h-4" aria-hidden="true" /> {area.name}
                <span className="text-sm font-normal text-gray-500 ml-2">
                  ({area.tables.length} tables)
                </span>
              </h3>
              <div className="flex gap-1 text-sm">
                <button onClick={() => handleRenameArea(area)} className="px-3 py-2 rounded-lg text-gray-600 hover:bg-gray-100"><Pencil className="w-4 h-4" aria-hidden="true" /> Rename</button>
                <button onClick={() => handleDeleteArea(area)} className="px-3 py-2 rounded-lg text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" aria-hidden="true" /> Delete</button>
              </div>
            </div>

            {area.tables.length === 0 ? (
              <p className="text-sm text-gray-400">No tables in this area yet</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {area.tables.map((table) => (
                  <div
                    key={table.id}
                    className={`border-2 rounded-xl p-3 text-center transition ${
                      table.live ? "border-amber-300 bg-amber-50" : "border-green-200 bg-green-50/40"
                    }`}
                  >
                    <p className="font-bold text-gray-900 text-lg">{table.label}</p>
                    {table.live ? (
                      <div className="text-xs text-amber-900 mb-2">
                        <p className="font-semibold">Busy · {sinceText(table.live.occupiedSince)}</p>
                        <p>
                          ₹{table.live.runningTotal.toFixed(0)} · {table.live.orderCount} order{table.live.orderCount === 1 ? "" : "s"}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-green-700 font-medium mb-2">Free</p>
                    )}
                    {!table.qrActive && (
                      <p className="text-[10px] text-red-600 bg-red-50 rounded px-1 mb-1">QR OFF</p>
                    )}
                    <div className="grid grid-cols-2 gap-1 mb-1">
                      <Link
                        href={`/dashboard/orders/new?table=${table.id}`}
                        className="text-xs py-2 rounded-lg bg-[#1E6FD9] text-white font-medium"
                      >
                        + Order
                      </Link>
                      {table.live ? (
                        <Link href="/dashboard/billing" className="text-xs py-2 rounded-lg bg-white border font-medium">
                          Bill
                        </Link>
                      ) : (
                        <button
                          onClick={() => handleShowQR(table.id, table.label)}
                          className="text-xs py-2 rounded-lg bg-white border font-medium text-[#1558B0]"
                        >
                          QR
                        </button>
                      )}
                    </div>
                    <div className="flex justify-center text-sm">
                      {table.live && (
                        <button onClick={() => handleShowQR(table.id, table.label)} aria-label="View QR" title="View QR" className="w-10 h-10 rounded-lg hover:bg-white">
                          <Smartphone className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                      <button onClick={() => handleToggleQR(table)} aria-label={table.qrActive ? "Disable QR" : "Enable QR"} title={table.qrActive ? "Disable QR" : "Enable QR"} className="w-10 h-10 rounded-lg hover:bg-white">
                        {table.qrActive ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
                      </button>
                      <button onClick={() => handleRenameTable(table)} aria-label="Rename table" title="Rename" className="w-10 h-10 rounded-lg hover:bg-white"><Pencil className="w-4 h-4" aria-hidden="true" /> </button>
                      <button onClick={() => handleDeleteTable(table)} aria-label="Delete table" title="Delete" className="w-10 h-10 rounded-lg hover:bg-white"><Trash2 className="w-4 h-4" aria-hidden="true" /> </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))
      )}

      {/* QR Modal */}
      {qrModal.show && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-w-sm w-full max-h-[90vh] overflow-y-auto text-center">
            <h3 className="text-lg font-bold text-gray-900 mb-1">
              QR Code — {qrModal.label}
            </h3>
            <p className="text-xs text-gray-500 mb-4 break-all">{qrModal.qrUrl}</p>

            <img
              src={qrModal.cardImage || qrModal.qrImage}
              alt={`QR for ${qrModal.label}`}
              className="mx-auto mb-4 rounded-lg border w-60 h-auto"
            />

            <div className="flex gap-3">
              <button
                onClick={handleDownloadQR}
                className="flex-1 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-medium rounded-lg text-sm transition"
              >
                <Download className="w-4 h-4" aria-hidden="true" /> Download
              </button>
              <button
                onClick={handlePrintQR}
                className="flex-1 py-2.5 bg-[#E8F3FE] hover:bg-[#DCEBFC] text-[#1558B0] font-medium rounded-lg text-sm transition"
              >
                <Printer className="w-4 h-4" aria-hidden="true" /> Print
              </button>
              <button
                onClick={handleRegenerateQR}
                className="flex-1 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 font-medium rounded-lg text-sm transition"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" /> New QR
              </button>
              <button
                onClick={() => setQrModal({ show: false, tableId: "", label: "", qrImage: "", qrUrl: "" })}
                className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg text-sm transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}