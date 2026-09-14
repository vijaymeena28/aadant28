"use client";

import { useState, useEffect } from "react";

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
    label: string;
    qrImage: string;
    qrUrl: string;
  }>({ show: false, label: "", qrImage: "", qrUrl: "" });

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
    } catch (err) {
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
    } catch (err) {
      alert("Something went wrong");
    }
  };

  // QR code dikhao
  const handleShowQR = async (tableId: string, label: string) => {
    try {
      const res = await fetch(`/api/tables/qr?tableId=${tableId}`);
      const data = await res.json();
      if (data.success) {
        setQrModal({
          show: true,
          label,
          qrImage: data.data.qrImage,
          qrUrl: data.data.qrUrl,
        });
      } else {
        alert(data.error);
      }
    } catch (err) {
      alert("QR generation failed");
    }
  };

  // QR download karo
  const handleDownloadQR = () => {
    const link = document.createElement("a");
    link.download = `QR-${qrModal.label}.png`;
    link.href = qrModal.qrImage;
    link.click();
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
            className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
            onKeyDown={(e) => e.key === "Enter" && handleAddArea()}
          />
          <button
            onClick={handleAddArea}
            className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg text-sm transition"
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
              className="px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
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
              className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
              onKeyDown={(e) => e.key === "Enter" && handleAddTable()}
            />
            <button
              onClick={handleAddTable}
              className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg text-sm transition"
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
            <h3 className="font-semibold text-gray-900 mb-3">
              📍 {area.name}
              <span className="text-sm font-normal text-gray-500 ml-2">
                ({area.tables.length} tables)
              </span>
            </h3>

            {area.tables.length === 0 ? (
              <p className="text-sm text-gray-400">No tables in this area yet</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {area.tables.map((table) => (
                  <div
                    key={table.id}
                    className="border border-gray-200 rounded-lg p-3 text-center hover:border-orange-300 hover:shadow-sm transition"
                  >
                    <p className="font-semibold text-gray-900 mb-2">{table.label}</p>
                    <button
                      onClick={() => handleShowQR(table.id, table.label)}
                      className="text-xs text-orange-500 hover:text-orange-600 font-medium"
                    >
                      📱 View QR
                    </button>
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
              src={qrModal.qrImage}
              alt={`QR for ${qrModal.label}`}
              className="mx-auto mb-4 rounded-lg border"
              width={250}
              height={250}
            />

            <div className="flex gap-3">
              <button
                onClick={handleDownloadQR}
                className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg text-sm transition"
              >
                ⬇️ Download QR
              </button>
              <button
                onClick={() => setQrModal({ show: false, label: "", qrImage: "", qrUrl: "" })}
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