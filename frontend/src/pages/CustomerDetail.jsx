import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import client from "../api/client";
import Layout from "../components/Layout";
import Badge from "../components/Badge";
import ConfirmDialog from "../components/ConfirmDialog";
import DateFilterModal from "../components/DateFilterModal";
import { useAuth } from "../context/AuthContext";
import { useToast, friendlyError } from "../context/ToastContext";

const TABS = ["Overview", "Measurements", "Orders", "Payments", "History"];

export default function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { me } = useAuth();
  const { showToast } = useToast();
  const [customer, setCustomer] = useState(null);
  const [summary, setSummary] = useState(null);
  const [tab, setTab] = useState("Overview");
  const [showEdit, setShowEdit] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [showDownload, setShowDownload] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const currency = me?.currency === "INR" ? "₹" : (me?.currency || "");

  const load = useCallback(() => {
    client.get(`/customers/${id}`).then((res) => setCustomer(res.data));
    client.get(`/customers/${id}/summary`).then((res) => setSummary(res.data));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const deleteCustomer = async () => {
    try {
      await client.delete(`/customers/${id}`);
      showToast("Customer deleted.");
      navigate("/customers");
    } catch (err) {
      showToast(friendlyError(err, "Could not delete this customer."), "error");
    }
  };

  const downloadHistory = async ({ preset, date_from, date_to }) => {
    setDownloading(true);
    try {
      const res = await client.get(`/customers/${id}/export`, {
        params: { preset, date_from, date_to },
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${customer.full_name.replace(/\s+/g, "_")}_Report.xlsx`;
      link.click();
      window.URL.revokeObjectURL(url);
      setShowDownload(false);
      showToast("Excel file is ready — check your downloads.");
    } catch (err) {
      showToast(friendlyError(err, "Could not prepare the Excel file. Please try again."), "error");
    } finally {
      setDownloading(false);
    }
  };

  if (!customer) {
    return (
      <Layout title="Customer">
        <p className="muted">Loading…</p>
      </Layout>
    );
  }

  return (
    <Layout
      title={customer.full_name}
      subtitle={`${customer.mobile}${customer.city ? " · " + customer.city : ""}`}
      actions={
        <>
          <button className="btn btn-outline" onClick={() => setShowDownload(true)}>⇩ Download History</button>
          <button className="btn btn-outline" onClick={() => setShowEdit(true)}>Edit Customer</button>
          <button className="btn btn-brass" onClick={() => navigate(`/orders/new?customer=${id}`)}>+ New order</button>
        </>
      }
    >
      {summary && (
        <div className="stat-grid">
          <MiniStat label="Total orders" value={summary.total_orders} />
          <MiniStat label="Total spent" value={`${currency}${summary.total_spent.toLocaleString()}`} />
          <MiniStat label="Pending balance" value={`${currency}${summary.pending_balance.toLocaleString()}`} alert={summary.pending_balance > 0} />
          <MiniStat label="Measurements" value={summary.num_measurements} />
          <MiniStat label="Customer since" value={new Date(summary.customer_since).toLocaleDateString()} />
        </div>
      )}

      <div className="tabs">
        {TABS.map((t) => (
          <div key={t} className={`tab${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>
            {t}
          </div>
        ))}
      </div>

      {tab === "Overview" && <Overview customer={customer} onDelete={() => setShowDelete(true)} />}
      {tab === "Measurements" && <Measurements customerId={id} />}
      {tab === "Orders" && <Orders customerId={id} />}
      {tab === "Payments" && <Payments customerId={id} currency={currency} />}
      {tab === "History" && <History customerId={id} />}

      {showEdit && (
        <EditCustomerModal
          customer={customer}
          onClose={() => setShowEdit(false)}
          onSaved={() => { setShowEdit(false); load(); showToast("Customer details updated successfully."); }}
        />
      )}

      {showDelete && (
        <ConfirmDialog
          title="Delete this customer?"
          message="This removes the customer from your active list. Their order and payment history is kept for your records and can be restored by support if needed."
          confirmLabel="Delete customer"
          danger
          onCancel={() => setShowDelete(false)}
          onConfirm={() => { setShowDelete(false); deleteCustomer(); }}
        />
      )}

      {showDownload && (
        <DateFilterModal
          title="Download customer history"
          busy={downloading}
          onClose={() => setShowDownload(false)}
          onDownload={downloadHistory}
        />
      )}
    </Layout>
  );
}

function MiniStat({ label, value, alert }) {
  return (
    <div className={`stat-card${alert ? " alert" : ""}`}>
      <div className="label">{label}</div>
      <div className="value" style={{ fontSize: 20 }}>{value}</div>
    </div>
  );
}

function Field({ label, value }) {
  return (
    <div>
      <div style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", marginBottom: 4 }}>{label}</div>
      <p style={{ margin: 0 }}>{value || "—"}</p>
    </div>
  );
}

function Overview({ customer, onDelete }) {
  return (
    <div className="card card-pad">
      <div className="field-row" style={{ marginBottom: 14 }}>
        <Field label="Email" value={customer.email} />
        <Field label="WhatsApp" value={customer.whatsapp} />
      </div>
      <div style={{ marginBottom: 14 }}>
        <Field label="Address" value={customer.address} />
      </div>
      <div className="field-row" style={{ marginBottom: 14 }}>
        <Field label="Date of birth" value={customer.dob} />
        <Field label="Notes" value={customer.notes} />
      </div>
      <div style={{ marginBottom: 18 }}>
        {(customer.tags || []).length > 0
          ? (customer.tags || []).map((t) => <span key={t} className="tag-pill">{t}</span>)
          : <span className="muted" style={{ fontSize: 13 }}>No tags yet</span>}
      </div>
      <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
        <button className="btn btn-outline btn-sm" style={{ color: "var(--danger)" }} onClick={onDelete}>
          Delete customer
        </button>
      </div>
    </div>
  );
}

function EditCustomerModal({ customer, onClose, onSaved }) {
  const [form, setForm] = useState({
    full_name: customer.full_name, mobile: customer.mobile, whatsapp: customer.whatsapp,
    email: customer.email, address: customer.address, city: customer.city, dob: customer.dob,
    notes: customer.notes, tags: (customer.tags || []).join(", "),
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim() || !form.mobile.trim()) {
      setError("Name and mobile number are required.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      await client.put(`/customers/${customer.id}`, {
        ...form,
        tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
      });
      onSaved();
    } catch (err) {
      setError(friendlyError(err, "Could not save changes. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 18 }}>Edit Customer</h2>
        {error && <div className="form-error">{error}</div>}
        <form onSubmit={submit}>
          <div className="field-row">
            <div className="field"><label>Full name</label><input required value={form.full_name} onChange={set("full_name")} /></div>
            <div className="field"><label>Mobile</label><input required value={form.mobile} onChange={set("mobile")} /></div>
          </div>
          <div className="field-row">
            <div className="field"><label>WhatsApp</label><input value={form.whatsapp} onChange={set("whatsapp")} /></div>
            <div className="field"><label>Email</label><input type="email" value={form.email} onChange={set("email")} /></div>
          </div>
          <div className="field"><label>Address</label><textarea rows={2} value={form.address} onChange={set("address")} /></div>
          <div className="field-row">
            <div className="field"><label>City</label><input value={form.city} onChange={set("city")} /></div>
            <div className="field"><label>Date of birth</label><input type="date" value={form.dob} onChange={set("dob")} /></div>
          </div>
          <div className="field"><label>Tags (comma separated)</label><input value={form.tags} onChange={set("tags")} placeholder="VIP, Wedding" /></div>
          <div className="field"><label>Notes</label><textarea rows={2} value={form.notes} onChange={set("notes")} /></div>
          <div className="row" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button className="btn btn-brass" disabled={busy}>{busy ? "Saving…" : "Save Changes"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Measurements({ customerId }) {
  const { showToast } = useToast();
  const [garmentTypes, setGarmentTypes] = useState([]);
  const [measurements, setMeasurements] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [showNew, setShowNew] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [viewing, setViewing] = useState(null);

  const load = useCallback(() => {
    client.get(`/customers/${customerId}/measurements`).then((res) => setMeasurements(res.data));
  }, [customerId]);

  useEffect(() => {
    client.get("/garment-types").then((res) => setGarmentTypes(res.data));
    client.get("/measurement-templates").then((res) => setTemplates(res.data));
    load();
  }, [load]);

  const byGarment = {};
  for (const m of measurements) {
    if (!byGarment[m.garment_type_id]) byGarment[m.garment_type_id] = [];
    byGarment[m.garment_type_id].push(m);
  }

  const garmentName = (id) => garmentTypes.find((g) => g.id === id)?.name || "Garment";

  return (
    <div>
      <div className="row" style={{ marginBottom: 14 }}>
        <p className="muted" style={{ margin: 0 }}>Every save creates a new version — nothing is ever overwritten.</p>
        <button className="btn btn-brass btn-sm" onClick={() => setShowNew(true)}>+ Add measurement</button>
      </div>

      {Object.keys(byGarment).length === 0 && (
        <div className="card empty-state">
          <p style={{ margin: "0 0 12px", fontWeight: 500 }}>No measurements added yet</p>
          <p className="muted" style={{ margin: "0 0 16px", fontSize: 13.5 }}>Add the customer's measurements to quickly create future orders.</p>
          <button className="btn btn-brass btn-sm" onClick={() => setShowNew(true)}>+ Add Measurement</button>
        </div>
      )}

      {Object.entries(byGarment).map(([gtId, versions]) => {
        const latest = versions[0];
        const isOpen = expanded[gtId];
        return (
          <div className="card card-pad" key={gtId} style={{ marginBottom: 12 }}>
            <div className="row">
              <div>
                <strong>{garmentName(gtId)}</strong>{" "}
                <span className="tag-pill" style={{ background: "var(--success-bg)", color: "var(--success)" }}>Latest · v{latest.version}</span>{" "}
                <span className="muted mono" style={{ fontSize: 12 }}>{new Date(latest.created_at).toLocaleString()}</span>
              </div>
              <div className="gap">
                <button className="btn btn-outline btn-sm" onClick={() => { setShowNew(gtId); }}>Update</button>
                {versions.length > 1 && (
                  <button className="btn btn-outline btn-sm" onClick={() => setExpanded((e) => ({ ...e, [gtId]: !isOpen }))}>
                    {isOpen ? "Hide history" : `${versions.length - 1} earlier version${versions.length > 2 ? "s" : ""}`}
                  </button>
                )}
              </div>
            </div>
            <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: "10px 24px" }}>
              {Object.entries(latest.values || {}).map(([k, v]) => (
                <div key={k} style={{ minWidth: 90 }}>
                  <div className="muted" style={{ fontSize: 11, textTransform: "uppercase" }}>{k}</div>
                  <div style={{ fontWeight: 600 }}>{v}</div>
                </div>
              ))}
            </div>
            {latest.notes && <p className="muted" style={{ marginTop: 8, fontSize: 13 }}>{latest.notes}</p>}

            {isOpen && (
              <div style={{ marginTop: 14, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                {versions.slice(1).map((v) => (
                  <div key={v.id} className="row" style={{ marginBottom: 8, fontSize: 13 }}>
                    <span>
                      <span className="mono muted">v{v.version}</span> · {new Date(v.created_at).toLocaleDateString()}
                    </span>
                    <button className="btn btn-outline btn-sm" onClick={() => setViewing(v)}>View</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {showNew && (
        <NewMeasurementModal
          customerId={customerId}
          garmentTypes={garmentTypes}
          templates={templates}
          presetGarmentId={typeof showNew === "string" ? showNew : undefined}
          onClose={() => setShowNew(false)}
          onSaved={() => { setShowNew(false); load(); showToast("Measurement saved successfully."); }}
        />
      )}

      {viewing && (
        <ViewMeasurementModal garmentName={garmentName(viewing.garment_type_id)} measurement={viewing} onClose={() => setViewing(null)} />
      )}
    </div>
  );
}

function ViewMeasurementModal({ garmentName, measurement, onClose }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 4 }}>{garmentName} — Version {measurement.version}</h2>
        <p className="muted" style={{ marginBottom: 16, fontSize: 13 }}>
          {new Date(measurement.created_at).toLocaleString()}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 24px", marginBottom: measurement.notes ? 14 : 0 }}>
          {Object.entries(measurement.values || {}).map(([k, v]) => (
            <div key={k} style={{ minWidth: 100 }}>
              <div className="muted" style={{ fontSize: 11, textTransform: "uppercase" }}>{k}</div>
              <div style={{ fontWeight: 600 }}>{v}</div>
            </div>
          ))}
        </div>
        {measurement.notes && <p className="muted" style={{ fontSize: 13 }}>{measurement.notes}</p>}
        <div className="row" style={{ marginTop: 18 }}>
          <span />
          <button className="btn btn-outline" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

function NewMeasurementModal({ customerId, garmentTypes, templates, presetGarmentId, onClose, onSaved }) {
  const [garmentTypeId, setGarmentTypeId] = useState(presetGarmentId || garmentTypes[0]?.id || "");
  const [values, setValues] = useState({});
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const template = templates.find((t) => t.garment_type_id === garmentTypeId);
  const fields = template?.fields || [];

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await client.post(`/customers/${customerId}/measurements`, { garment_type_id: garmentTypeId, values, notes });
      onSaved();
    } catch (err) {
      setError(friendlyError(err, "Could not save this measurement. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 6 }}>{presetGarmentId ? "Update measurement" : "Add measurement"}</h2>
        <p className="muted" style={{ marginBottom: 16, fontSize: 13 }}>This saves as a new version — the previous one stays in history.</p>
        {error && <div className="form-error">{error}</div>}
        <form onSubmit={submit}>
          <div className="field">
            <label>Garment type</label>
            <select value={garmentTypeId} onChange={(e) => { setGarmentTypeId(e.target.value); setValues({}); }} disabled={!!presetGarmentId}>
              {garmentTypes.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <div className="field-row" style={{ flexWrap: "wrap" }}>
            {fields.map((f) => (
              <div className="field" key={f.name} style={{ minWidth: 140, flex: "1 0 45%" }}>
                <label>{f.name}{f.unit ? ` (${f.unit})` : ""}</label>
                <input
                  value={values[f.name] || ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <div className="field">
            <label>Notes</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button className="btn btn-brass" disabled={busy}>{busy ? "Saving…" : "Save version"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Orders({ customerId }) {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    client.get("/orders", { params: { customer_id: customerId } }).then((res) => { setOrders(res.data); setLoaded(true); });
  }, [customerId]);

  if (loaded && orders.length === 0) {
    return (
      <div className="card empty-state">
        <p style={{ margin: "0 0 12px", fontWeight: 500 }}>No orders yet</p>
        <p className="muted" style={{ margin: "0 0 16px", fontSize: 13.5 }}>Create the customer's first order to start tracking work and payments.</p>
        <button className="btn btn-brass btn-sm" onClick={() => navigate(`/orders/new?customer=${customerId}`)}>+ New Order</button>
      </div>
    );
  }

  return (
    <div className="card">
      <table className="data-table">
        <thead>
          <tr><th>Order</th><th>Status</th><th>Delivery</th><th>Balance</th></tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id} className="clickable" onClick={() => navigate(`/orders/${o.id}`)}>
              <td className="mono">{o.order_number}</td>
              <td><Badge status={o.status} /></td>
              <td>{o.delivery_date ? new Date(o.delivery_date).toLocaleDateString() : "—"}</td>
              <td>{o.balance > 0 ? <strong style={{ color: "var(--danger)" }}>{o.balance}</strong> : "Paid"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Payments({ customerId, currency }) {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    client.get("/orders", { params: { customer_id: customerId, page_size: 200 } }).then(async (res) => {
      setOrders(res.data);
      const all = await Promise.all(res.data.map((o) => client.get(`/orders/${o.id}/payments`)));
      const flat = all.flatMap((r, i) => r.data.map((p) => ({ ...p, order_number: res.data[i].order_number })));
      flat.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      setPayments(flat);
      setLoaded(true);
    });
  }, [customerId]);

  if (loaded && payments.length === 0) {
    return (
      <div className="card empty-state">
        <p style={{ margin: "0 0 12px", fontWeight: 500 }}>No payments recorded yet</p>
        <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Payments recorded against this customer's orders will show up here.</p>
      </div>
    );
  }

  return (
    <div className="card">
      <table className="data-table">
        <thead><tr><th>Date</th><th>Order</th><th>Type</th><th>Method</th><th>Amount</th></tr></thead>
        <tbody>
          {payments.map((p) => (
            <tr key={p.id} className="clickable" onClick={() => navigate(`/orders/${p.order_id}`)}>
              <td>{new Date(p.created_at).toLocaleDateString()}</td>
              <td className="mono">{p.order_number}</td>
              <td style={{ textTransform: "capitalize" }}>{p.type}</td>
              <td style={{ textTransform: "capitalize" }}>{p.method.replace("_", " ")}</td>
              <td>{p.type === "refund" ? "-" : ""}{currency}{p.amount.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function History({ customerId }) {
  const [entries, setEntries] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    client.get(`/customers/${customerId}/history`, { params: { preset: "all_time" } }).then((res) => {
      setEntries(res.data);
      setLoaded(true);
    });
  }, [customerId]);

  if (loaded && entries.length === 0) {
    return <div className="card empty-state">No activity recorded for this customer yet.</div>;
  }

  const describe = (e) => {
    const label = e.action.replace(/\./g, " ").replace(/_/g, " ");
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  return (
    <div className="card card-pad">
      {entries.map((e, i) => (
        <div key={i} style={{ display: "flex", gap: 14, paddingBottom: 16, marginBottom: 16, borderBottom: i < entries.length - 1 ? "1px solid var(--border)" : "none" }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--brass)", marginTop: 6, flexShrink: 0 }} />
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>{describe(e)}</div>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
              {new Date(e.date).toLocaleString()} {e.user_name ? `· ${e.user_name}` : ""}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
