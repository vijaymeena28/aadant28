"use client";

import { useState, useEffect } from "react";
import { makeQrCard, qrFileName } from "@/lib/qr-card";
import { BUSINESS } from "@/lib/business";

interface Table {
  id: string;
  label: string;
  qrCodeId: string;
  qrActive: boolean;
}

interface DiningArea {
  id: string;
  name: string;
  tables: Table[];
}

export default function TablesPage() {
  const [diningAreas, setDiningAreas] = useState<DiningArea[]>([]);
  const [loading, setLoading] = useState(true);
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
      const res = await fetch("/api/tables");
      const data = await res.json();
      if (data.success) {
        setDiningAreas(data.data.diningAreas);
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

  useEffect(() => {
    fetchData();
  }, []);

  // Naya dining area banao
  const handleAddArea = async () => {
    if (!newAreaName.trim()) return;
    try {
      const res = await fetch("/api/dining-areas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newAreaName }),
      });
      const data = await res.json();
      if (data.success) {
        setNewAreaName("");
        fetchData();
      } else {
        alert(data.error);
      }
    } catch {
      alert("Something went wrong");
    }
  };

  // Naya table banao
  const handleAddTable = async () => {
    if (!newTableLabel.trim() || !selectedAreaId) return;
    try {
      const res = await fetch("/api/tables", {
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
        alert(data.error);
      }
    } catch {
      alert("Something went wrong");
    }
  };

  // QR code dikhao
  const handleShowQR = async (tableId: string, label: string) => {
    try {
      const res = await fetch(`/api/tables/qr?tableId=${tableId}`);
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
        alert(data.error);
      }
    } catch {
      alert("QR generation failed");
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
        alert(data.error);
        return false;
      }
      fetchData();
      return true;
    } catch {
      alert("Something went wrong");
      return false;
    }
  };

  const handleRenameArea = (area: DiningArea) => {
    const name = prompt("New dining area name", area.name);
    if (name && name.trim() && name.trim() !== area.name) {
      callApi("/api/dining-areas", "PATCH", { diningAreaId: area.id, name });
    }
  };

  const handleDeleteArea = (area: DiningArea) => {
    if (!confirm(`Delete "${area.name}"?`)) return;
    callApi(`/api/dining-areas?diningAreaId=${area.id}`, "DELETE");
  };

  const handleRenameTable = (table: Table) => {
    const label = prompt("New table label", table.label);
    if (label && label.trim() && label.trim() !== table.label) {
      callApi("/api/tables", "PATCH", { tableId: table.id, label });
    }
  };

  const handleDeleteTable = (table: Table) => {
    if (!confirm(`Delete table "${table.label}"? Its QR code will stop working.`)) return;
    callApi(`/api/tables?tableId=${table.id}`, "DELETE");
  };

  const handleToggleQR = (table: Table) => {
    callApi("/api/tables", "PATCH", { tableId: table.id, qrActive: !table.qrActive });
  };

  const handleRegenerateQR = async () => {
    if (!confirm("Generate a new QR code? The old printed QR will stop working immediately.")) return;
    const ok = await callApi("/api/tables", "PATCH", { tableId: qrModal.tableId, regenerateQr: true });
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

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-gray-500">Loading...</p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Tables & QR Codes</h1>
      <p className="text-gray-500 mb-8">Manage dining areas, tables and QR codes</p>

      {/* Add Dining Area */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
        <h2 className="font-semibold text-gray-900 mb-3">Add Dining Area</h2>
        <div className="flex gap-3">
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
          <div className="flex gap-3">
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
          <p className="text-3xl mb-3">🪑</p>
          <p className="text-gray-500">No dining areas yet. Add one above to get started!</p>
        </div>
      ) : (
        diningAreas.map((area) => (
          <div key={area.id} className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-900">
                📍 {area.name}
                <span className="text-sm font-normal text-gray-500 ml-2">
                  ({area.tables.length} tables)
                </span>
              </h3>
              <div className="flex gap-3 text-xs">
                <button onClick={() => handleRenameArea(area)} className="text-gray-500 hover:text-gray-800">✏️ Rename</button>
                <button onClick={() => handleDeleteArea(area)} className="text-red-500 hover:text-red-700">🗑️ Delete</button>
              </div>
            </div>

            {area.tables.length === 0 ? (
              <p className="text-sm text-gray-400">No tables in this area yet</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {area.tables.map((table) => (
                  <div
                    key={table.id}
                    className="border border-gray-200 rounded-lg p-3 text-center hover:border-[#9CC4F0] hover:shadow-sm transition"
                  >
                    <p className="font-semibold text-gray-900 mb-1">{table.label}</p>
                    {!table.qrActive && (
                      <p className="text-[10px] text-red-600 bg-red-50 rounded px-1 mb-1">QR OFF</p>
                    )}
                    <button
                      onClick={() => handleShowQR(table.id, table.label)}
                      className="text-xs text-[#1E6FD9] hover:text-[#1558B0] font-medium"
                    >
                      📱 View QR
                    </button>
                    <div className="flex justify-center gap-2 mt-2 text-xs">
                      <button onClick={() => handleToggleQR(table)} title={table.qrActive ? "Disable QR" : "Enable QR"} className="text-gray-500 hover:text-gray-800">
                        {table.qrActive ? "⏸️" : "▶️"}
                      </button>
                      <button onClick={() => handleRenameTable(table)} title="Rename" className="text-gray-500 hover:text-gray-800">✏️</button>
                      <button onClick={() => handleDeleteTable(table)} title="Delete" className="text-red-500 hover:text-red-700">🗑️</button>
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
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full text-center">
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
                ⬇️ Download
              </button>
              <button
                onClick={handlePrintQR}
                className="flex-1 py-2.5 bg-[#E8F3FE] hover:bg-[#DCEBFC] text-[#1558B0] font-medium rounded-lg text-sm transition"
              >
                🖨️ Print
              </button>
              <button
                onClick={handleRegenerateQR}
                className="flex-1 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 font-medium rounded-lg text-sm transition"
              >
                🔄 New QR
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