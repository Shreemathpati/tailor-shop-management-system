import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import client from "../api/client";
import { useAuth } from "../context/AuthContext";

const dismissKey = (orgId) => `onboarding_dismissed_${orgId}`;

export default function OnboardingChecklist() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const [steps, setSteps] = useState(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (!me) return;
    const orgId = me.user.organization_id;
    setDismissed(localStorage.getItem(dismissKey(orgId)) === "1");

    (async () => {
      try {
        const [profileRes, customersRes, ordersRes] = await Promise.all([
          client.get("/business-profile"),
          client.get("/customers", { params: { page_size: 5 } }),
          client.get("/orders", { params: { page_size: 5 } }),
        ]);

        const hasProfile = !!(profileRes.data.address || profileRes.data.gst_number);
        const hasCustomer = customersRes.data.length > 0;
        const hasOrder = ordersRes.data.length > 0;

        let hasMeasurement = false;
        let hasPayment = false;

        if (hasCustomer) {
          const summary = await client.get(`/customers/${customersRes.data[0].id}/summary`);
          hasMeasurement = summary.data.num_measurements > 0;
        }
        if (hasOrder) {
          const payments = await client.get(`/orders/${ordersRes.data[0].id}/payments`);
          hasPayment = payments.data.length > 0;
        }

        setSteps([
          { label: "Create your business profile", done: hasProfile, action: () => navigate("/business-profile") },
          { label: "Add your first customer", done: hasCustomer, action: () => navigate("/customers") },
          { label: "Add customer measurements", done: hasMeasurement, action: () => navigate("/customers") },
          { label: "Create your first order", done: hasOrder, action: () => navigate("/orders/new") },
          { label: "Record your first payment", done: hasPayment, action: () => navigate("/orders") },
        ]);
      } catch {
        setSteps(null);
      }
    })();
  }, [me, navigate]);

  if (!steps || dismissed) return null;

  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null; // fully complete, no need to show

  const dismiss = () => {
    localStorage.setItem(dismissKey(me.user.organization_id), "1");
    setDismissed(true);
  };

  return (
    <div className="card card-pad" style={{ marginBottom: 20, background: "linear-gradient(135deg, #FBF7EF, #FFFFFF)" }}>
      <div className="row" style={{ marginBottom: 4 }}>
        <h3 style={{ fontSize: 17 }}>Get Your Tailor Shop Ready</h3>
        <button className="btn btn-outline btn-sm" onClick={dismiss}>Dismiss</button>
      </div>
      <p className="muted" style={{ fontSize: 13, margin: "0 0 14px" }}>{doneCount} of {steps.length} completed</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {steps.map((s, i) => (
          <div
            key={i}
            className="row"
            style={{
              padding: "9px 12px", borderRadius: 8, cursor: s.done ? "default" : "pointer",
              background: s.done ? "var(--success-bg)" : "#fff", border: "1px solid var(--border)",
            }}
            onClick={() => !s.done && s.action()}
          >
            <span style={{ fontSize: 13.5, color: s.done ? "var(--success)" : "var(--text)", fontWeight: s.done ? 500 : 600 }}>
              {s.done ? "✓ " : `${i + 1}. `}{s.label}
            </span>
            {!s.done && <span className="muted" style={{ fontSize: 12 }}>→</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
