import { useState } from "react";
import client from "../api/client";
import Layout from "../components/Layout";
import { useToast, friendlyError } from "../context/ToastContext";

const DATASETS = [
  { key: "customers", label: "Customers" },
  { key: "orders", label: "Orders" },
  { key: "measurements", label: "Measurements" },
  { key: "payments", label: "Payments" },
  { key: "history", label: "Activity history" },
];

const PRESETS = [
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "year", label: "This year" },
  { value: "all_time", label: "All time" },
  { value: "custom", label: "Custom range" },
];

export default function Reports() {
  const { showToast } = useToast();
  const [selected, setSelected] = useState(new Set(DATASETS.map((d) => d.key)));
  const [preset, setPreset] = useState("month");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const toggle = (key) => {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const download = async () => {
    if (selected.size === 0) {
      setError("Choose at least one type of data to include.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const params = {
        datasets: Array.from(selected).join(","),
        preset,
        ...(preset === "custom" ? { date_from: dateFrom, date_to: dateTo } : {}),
      };
      const res = await client.get("/reports/export", { params, responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "Business_Report.xlsx";
      link.click();
      window.URL.revokeObjectURL(url);
      showToast("Excel file is ready — check your downloads.");
    } catch (err) {
      setError(friendlyError(err, "Could not generate the Excel file. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Layout title="Reports & Export" subtitle="Download your shop's data as an Excel file — owner, manager, and accountant access">
      <div className="card card-pad" style={{ maxWidth: 640 }}>
        {error && <div className="form-error">{error}</div>}

        <div className="field">
          <label>What to include</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
            {DATASETS.map((d) => (
              <button
                key={d.key}
                type="button"
                className="btn btn-sm"
                style={{
                  background: selected.has(d.key) ? "var(--ink)" : "transparent",
                  color: selected.has(d.key) ? "#fff" : "var(--text)",
                  border: "1px solid var(--border)",
                }}
                onClick={() => toggle(d.key)}
              >
                {selected.has(d.key) ? "✓ " : ""}{d.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label>Time period</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
            {PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                className="btn btn-sm"
                style={{
                  background: preset === p.value ? "var(--brass)" : "transparent",
                  color: preset === p.value ? "#1B2430" : "var(--text)",
                  border: "1px solid var(--border)",
                }}
                onClick={() => setPreset(p.value)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {preset === "custom" && (
          <div className="field-row">
            <div className="field"><label>From</label><input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} /></div>
            <div className="field"><label>To</label><input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} /></div>
          </div>
        )}

        <button className="btn btn-brass" style={{ marginTop: 10 }} onClick={download} disabled={busy}>
          {busy ? "Preparing your file…" : "⇩ Download Excel"}
        </button>
        <p className="muted" style={{ fontSize: 12.5, marginTop: 12 }}>
          Only your business's data is ever included in this file — records from other shops are never accessible.
        </p>
      </div>
    </Layout>
  );
}
