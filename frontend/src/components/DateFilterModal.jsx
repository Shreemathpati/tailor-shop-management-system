import { useState } from "react";

const PRESETS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
  { value: "all_time", label: "All time" },
  { value: "custom", label: "Custom range" },
];

export default function DateFilterModal({ title, onClose, onDownload, busy }) {
  const [preset, setPreset] = useState("all_time");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const submit = () => {
    onDownload({ preset, date_from: preset === "custom" ? dateFrom : undefined, date_to: preset === "custom" ? dateTo : undefined });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 6 }}>{title}</h2>
        <p className="muted" style={{ marginBottom: 18, fontSize: 13.5 }}>Choose the period you'd like to include.</p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: preset === "custom" ? 16 : 20 }}>
          {PRESETS.map((p) => (
            <button
              key={p.value}
              type="button"
              className="btn btn-sm"
              style={{
                background: preset === p.value ? "var(--ink)" : "transparent",
                color: preset === p.value ? "#fff" : "var(--text)",
                border: "1px solid var(--border)",
                justifyContent: "flex-start",
              }}
              onClick={() => setPreset(p.value)}
            >
              {p.label}
            </button>
          ))}
        </div>

        {preset === "custom" && (
          <div className="field-row" style={{ marginBottom: 16 }}>
            <div className="field">
              <label>From</label>
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="field">
              <label>To</label>
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
          </div>
        )}

        <div className="row">
          <button className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn btn-brass" onClick={submit} disabled={busy}>
            {busy ? "Preparing…" : "Download Excel"}
          </button>
        </div>
      </div>
    </div>
  );
}
