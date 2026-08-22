import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import client from "../api/client";
import Layout from "../components/Layout";
import Badge from "../components/Badge";
import StatusTape from "../components/StatusTape";
import { useAuth } from "../context/AuthContext";

export default function OrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { me } = useAuth();
  const [order, setOrder] = useState(null);
  const [customer, setCustomer] = useState(null);
  const [garment, setGarment] = useState(null);
  const [payments, setPayments] = useState([]);
  const [showPayment, setShowPayment] = useState(false);
  const currency = me?.currency === "INR" ? "₹" : (me?.currency || "");

  const load = useCallback(() => {
    client.get(`/orders/${id}`).then((res) => {
      setOrder(res.data);
      client.get(`/customers/${res.data.customer_id}`).then((r) => setCustomer(r.data));
      client.get("/garment-types").then((r) => setGarment(r.data.find((g) => g.id === res.data.garment_type_id)));
    });
    client.get(`/orders/${id}/payments`).then((res) => setPayments(res.data));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const changeStatus = async (status) => {
    await client.put(`/orders/${id}/status`, { status });
    load();
  };

  const downloadInvoice = async () => {
    const res = await client.get(`/orders/${id}/invoice`, { responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `Invoice_${order.order_number}.pdf`;
    link.click();
    window.URL.revokeObjectURL(url);
  };

  if (!order) return <Layout title="Order"><p className="muted">Loading…</p></Layout>;

  return (
    <Layout
      title={order.order_number}
      subtitle={customer ? `${customer.full_name} · ${customer.mobile}` : ""}
      actions={
        <>
          <button className="btn btn-outline" onClick={downloadInvoice}>Download invoice</button>
          {order.balance > 0 && <button className="btn btn-brass" onClick={() => setShowPayment(true)}>+ Record payment</button>}
        </>
      }
    >
      <div className="card card-pad" style={{ marginBottom: 18 }}>
        <div className="row" style={{ marginBottom: 14 }}>
          <div className="gap">
            <Badge status={order.status} />
            <span className="muted" style={{ fontSize: 13 }}>
              Ordered {new Date(order.order_date).toLocaleDateString()}
              {order.delivery_date && ` · Due ${new Date(order.delivery_date).toLocaleDateString()}`}
            </span>
          </div>
        </div>
        {order.status !== "cancelled" && (
          <StatusTape status={order.status} onSelect={changeStatus} />
        )}
        {order.status !== "cancelled" && order.status !== "alteration_required" && (
          <div className="gap" style={{ marginTop: 12 }}>
            <button className="btn btn-outline btn-sm" onClick={() => changeStatus("alteration_required")}>Mark needs alteration</button>
            <button className="btn btn-outline btn-sm" style={{ color: "var(--danger)" }} onClick={() => changeStatus("cancelled")}>Cancel order</button>
          </div>
        )}
      </div>

      <div className="field-row" style={{ alignItems: "flex-start" }}>
        <div className="card card-pad">
          <h3 style={{ marginBottom: 12, fontSize: 16 }}>Order details</h3>
          <DetailRow label="Garment" value={garment?.name || "—"} />
          <DetailRow label="Fabric / Color" value={`${order.fabric || "—"} ${order.color ? "· " + order.color : ""}`} />
          <DetailRow label="Quantity" value={order.quantity} />
          {order.special_instructions && <DetailRow label="Instructions" value={order.special_instructions} />}
        </div>

        <div className="card card-pad">
          <h3 style={{ marginBottom: 12, fontSize: 16 }}>Billing</h3>
          <DetailRow label="Price" value={`${currency}${order.price.toLocaleString()}`} />
          <DetailRow label="Discount" value={`${currency}${order.discount.toLocaleString()}`} />
          <DetailRow label="Tax" value={`${currency}${order.tax.toLocaleString()}`} />
          <DetailRow label="Total" value={<strong>{currency}{order.total.toLocaleString()}</strong>} />
          <DetailRow label="Paid" value={`${currency}${order.paid.toLocaleString()}`} />
          <DetailRow label="Balance" value={
            order.balance > 0
              ? <strong style={{ color: "var(--danger)" }}>{currency}{order.balance.toLocaleString()}</strong>
              : <strong style={{ color: "var(--success)" }}>Fully paid</strong>
          } />
        </div>
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="card-pad" style={{ borderBottom: "1px solid var(--border)" }}>
          <h3 style={{ fontSize: 16 }}>Payment history</h3>
        </div>
        {payments.length === 0 ? (
          <div className="empty-state">No payments recorded yet.</div>
        ) : (
          <table className="data-table">
            <thead><tr><th>Date</th><th>Type</th><th>Method</th><th>Amount</th></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td>{new Date(p.created_at).toLocaleDateString()}</td>
                  <td style={{ textTransform: "capitalize" }}>{p.type}</td>
                  <td style={{ textTransform: "capitalize" }}>{p.method.replace("_", " ")}</td>
                  <td>{p.type === "refund" ? "-" : ""}{currency}{p.amount.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showPayment && (
        <PaymentModal
          orderId={id}
          balance={order.balance}
          currency={currency}
          onClose={() => setShowPayment(false)}
          onSaved={() => { setShowPayment(false); load(); }}
        />
      )}
    </Layout>
  );
}

function DetailRow({ label, value }) {
  return (
    <div className="row" style={{ padding: "6px 0", fontSize: 14 }}>
      <span className="muted">{label}</span>
      <span>{value}</span>
    </div>
  );
}

function PaymentModal({ orderId, balance, currency, onClose, onSaved }) {
  const [amount, setAmount] = useState(balance);
  const [method, setMethod] = useState("cash");
  const [type, setType] = useState(balance > 0 ? "partial" : "advance");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await client.post(`/orders/${orderId}/payments`, { amount: Number(amount), method, type });
      onSaved();
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not record payment.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 6 }}>Record payment</h2>
        <p className="muted" style={{ marginBottom: 16, fontSize: 13 }}>Remaining balance: {currency}{balance.toLocaleString()}</p>
        {error && <div className="form-error">{error}</div>}
        <form onSubmit={submit}>
          <div className="field">
            <label>Amount</label>
            <input type="number" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="field-row">
            <div className="field">
              <label>Type</label>
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="advance">Advance</option>
                <option value="partial">Partial</option>
                <option value="final">Final</option>
                <option value="refund">Refund</option>
              </select>
            </div>
            <div className="field">
              <label>Method</label>
              <select value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button className="btn btn-brass" disabled={busy}>{busy ? "Saving…" : "Record payment"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
