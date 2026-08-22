import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import client from "../api/client";
import Layout from "../components/Layout";
import Badge from "../components/Badge";

const STATUS_FILTERS = ["all", "new", "measurement", "cutting", "stitching", "quality_check", "ready", "delivered", "alteration_required", "cancelled"];

export default function Orders() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [garmentTypes, setGarmentTypes] = useState([]);
  const [status, setStatus] = useState("all");
  const [garmentTypeId, setGarmentTypeId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    client.get("/garment-types").then((res) => setGarmentTypes(res.data));
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = { page_size: 100 };
    if (status !== "all") params.status = status;
    if (dateFrom) params.date_from = dateFrom;
    if (dateTo) params.date_to = dateTo;
    client
      .get("/orders", { params })
      .then((res) => setOrders(garmentTypeId ? res.data.filter((o) => o.garment_type_id === garmentTypeId) : res.data))
      .finally(() => setLoading(false));
  }, [status, garmentTypeId, dateFrom, dateTo]);

  const clearFilters = () => { setStatus("all"); setGarmentTypeId(""); setDateFrom(""); setDateTo(""); };
  const hasExtraFilters = garmentTypeId || dateFrom || dateTo;

  return (
    <Layout
      title="Orders"
      subtitle={`${orders.length} shown`}
      actions={<button className="btn btn-brass" onClick={() => navigate("/orders/new")}>+ New order</button>}
    >
      <div className="gap" style={{ marginBottom: 12, flexWrap: "wrap" }}>
        {STATUS_FILTERS.map((s) => (
          <button
            key={s}
            className="btn btn-sm"
            style={{
              background: status === s ? "var(--ink)" : "transparent",
              color: status === s ? "#fff" : "var(--text)",
              border: "1px solid var(--border)",
            }}
            onClick={() => setStatus(s)}
          >
            {s.replace("_", " ")}
          </button>
        ))}
      </div>

      <div className="row" style={{ marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <div className="gap" style={{ flexWrap: "wrap" }}>
          <select value={garmentTypeId} onChange={(e) => setGarmentTypeId(e.target.value)} style={{ padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 7 }}>
            <option value="">All garments</option>
            {garmentTypes.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <label className="muted" style={{ fontSize: 13 }}>Order date from</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} style={{ padding: "7px 9px", border: "1px solid var(--border)", borderRadius: 7 }} />
          <label className="muted" style={{ fontSize: 13 }}>to</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} style={{ padding: "7px 9px", border: "1px solid var(--border)", borderRadius: 7 }} />
          {hasExtraFilters && <button className="btn btn-outline btn-sm" onClick={clearFilters}>Clear filters</button>}
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading…</div>
        ) : orders.length === 0 ? (
          <div className="empty-state">
            <p style={{ margin: "0 0 12px", fontWeight: 500 }}>No orders in this view</p>
            <p className="muted" style={{ margin: "0 0 16px", fontSize: 13.5 }}>Try a different filter, or create a new order to get started.</p>
            <button className="btn btn-brass btn-sm" onClick={() => navigate("/orders/new")}>+ New Order</button>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Status</th>
                <th>Order date</th>
                <th>Delivery</th>
                <th>Total</th>
                <th>Balance</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="clickable" onClick={() => navigate(`/orders/${o.id}`)}>
                  <td className="mono">{o.order_number}</td>
                  <td><Badge status={o.status} /></td>
                  <td>{new Date(o.order_date).toLocaleDateString()}</td>
                  <td>{o.delivery_date ? new Date(o.delivery_date).toLocaleDateString() : "—"}</td>
                  <td>{o.total.toLocaleString()}</td>
                  <td>{o.balance > 0 ? <strong style={{ color: "var(--danger)" }}>{o.balance.toLocaleString()}</strong> : "Paid"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Layout>
  );
}
