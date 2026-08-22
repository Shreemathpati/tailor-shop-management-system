import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import client from "../api/client";
import Layout from "../components/Layout";
import OnboardingChecklist from "../components/OnboardingChecklist";
import { useAuth } from "../context/AuthContext";

export default function Dashboard() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    client
      .get("/dashboard/stats")
      .then((res) => setStats(res.data))
      .catch(() => setError("Could not load today's stats."));
  }, []);

  const currency = me?.currency === "INR" ? "₹" : (me?.currency || "");

  return (
    <Layout
      title="Today at a glance"
      subtitle={new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
      actions={
        <>
          <button className="btn btn-outline" onClick={() => navigate("/customers")}>+ New customer</button>
          <button className="btn btn-brass" onClick={() => navigate("/orders")}>+ New order</button>
        </>
      }
    >
      {error && <div className="form-error">{error}</div>}
      {!stats && !error && <p className="muted">Loading…</p>}

      <OnboardingChecklist />

      {stats && (
        <>
          <div className="stat-grid">
            <StatCard label="Orders received" value={stats.orders_received_today} />
            <StatCard label="Due today" value={stats.orders_due_today} />
            <StatCard label="Ready for pickup" value={stats.orders_ready} accent />
            <StatCard label="Delivered today" value={stats.orders_delivered_today} />
            <StatCard label="New customers" value={stats.new_customers_today} />
            <StatCard label="Sales today" value={`${currency}${stats.sales_today.toLocaleString()}`} accent />
            <StatCard label="Collected today" value={`${currency}${stats.payments_collected_today.toLocaleString()}`} accent />
            <StatCard label="Pending payments" value={`${currency}${stats.pending_payments_total.toLocaleString()}`} alert={stats.pending_payments_total > 0} />
          </div>

          {stats.overdue_orders > 0 && (
            <div className="card card-pad" style={{ borderColor: "var(--danger)", background: "var(--danger-bg)" }}>
              <strong style={{ color: "var(--danger)" }}>
                {stats.overdue_orders} order{stats.overdue_orders > 1 ? "s are" : " is"} overdue for delivery.
              </strong>{" "}
              <a href="/orders" style={{ color: "var(--danger)", textDecoration: "underline" }}>Review overdue orders →</a>
            </div>
          )}

          {stats.overdue_orders === 0 && (
            <div className="card card-pad">
              <p className="muted" style={{ margin: 0 }}>
                No overdue deliveries right now. Nice and on schedule.
              </p>
            </div>
          )}
        </>
      )}
    </Layout>
  );
}

function StatCard({ label, value, accent, alert }) {
  return (
    <div className={`stat-card${accent ? " accent" : ""}${alert ? " alert" : ""}`}>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
    </div>
  );
}
