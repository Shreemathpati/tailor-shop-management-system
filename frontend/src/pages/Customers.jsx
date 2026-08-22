import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import client from "../api/client";
import Layout from "../components/Layout";

const TAG_FILTERS = ["VIP", "Regular", "Wedding", "Corporate", "High Value", "New Customer"];

export default function Customers() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);

  const load = () => {
    setLoading(true);
    const params = { sort };
    if (search) params.search = search;
    if (tag) params.tag = tag;
    client
      .get("/customers", { params })
      .then((res) => setCustomers(res.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [search, tag, sort]);

  const isFirstTimeEmpty = !loading && customers.length === 0 && !search && !tag;

  return (
    <Layout
      title="Customers"
      subtitle={`${customers.length} shown`}
      actions={<button className="btn btn-brass" onClick={() => setShowNew(true)}>+ Add New Customer</button>}
    >
      <div className="row" style={{ marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <input
          className="search-input"
          placeholder="Search by name, mobile, or WhatsApp…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="gap" style={{ flexWrap: "wrap" }}>
          <select value={tag} onChange={(e) => setTag(e.target.value)} style={{ padding: "9px 11px", border: "1px solid var(--border)", borderRadius: 7 }}>
            <option value="">All tags</option>
            {TAG_FILTERS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} style={{ padding: "9px 11px", border: "1px solid var(--border)", borderRadius: 7 }}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">By name</option>
          </select>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading…</div>
        ) : isFirstTimeEmpty ? (
          <div className="empty-state">
            <p style={{ margin: "0 0 12px", fontWeight: 500 }}>No customers yet</p>
            <p className="muted" style={{ margin: "0 0 16px", fontSize: 13.5 }}>Add your first customer to start managing measurements and orders.</p>
            <button className="btn btn-brass btn-sm" onClick={() => setShowNew(true)}>+ Add Your First Customer</button>
          </div>
        ) : customers.length === 0 ? (
          <div className="empty-state">No customers match your search or filter.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Mobile</th>
                <th>City</th>
                <th>Tags</th>
                <th>Added</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="clickable" onClick={() => navigate(`/customers/${c.id}`)}>
                  <td><strong>{c.full_name}</strong></td>
                  <td className="mono">{c.mobile}</td>
                  <td>{c.city || "—"}</td>
                  <td>
                    {(c.tags || []).map((t) => (
                      <span key={t} className="tag-pill">{t}</span>
                    ))}
                  </td>
                  <td className="muted">{new Date(c.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showNew && (
        <NewCustomerModal
          onClose={() => setShowNew(false)}
          onCreated={(c) => {
            setShowNew(false);
            navigate(`/customers/${c.id}`);
          }}
        />
      )}
    </Layout>
  );
}

const TAG_OPTIONS = ["VIP", "Regular", "Wedding", "Corporate", "High Value", "New Customer"];

function NewCustomerModal({ onClose, onCreated }) {
  const [form, setForm] = useState({ full_name: "", mobile: "", email: "", city: "", address: "", notes: "", tags: [] });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggleTag = (t) =>
    setForm((f) => ({ ...f, tags: f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t] }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await client.post("/customers", form);
      onCreated(res.data);
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not save this customer.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 18 }}>New customer</h2>
        {error && <div className="form-error">{error}</div>}
        <form onSubmit={submit}>
          <div className="field-row">
            <div className="field">
              <label>Full name</label>
              <input required value={form.full_name} onChange={set("full_name")} />
            </div>
            <div className="field">
              <label>Mobile</label>
              <input required value={form.mobile} onChange={set("mobile")} />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Email</label>
              <input type="email" value={form.email} onChange={set("email")} />
            </div>
            <div className="field">
              <label>City</label>
              <input value={form.city} onChange={set("city")} />
            </div>
          </div>
          <div className="field">
            <label>Address</label>
            <textarea rows={2} value={form.address} onChange={set("address")} />
          </div>
          <div className="field">
            <label>Tags</label>
            <div className="gap" style={{ flexWrap: "wrap" }}>
              {TAG_OPTIONS.map((t) => (
                <button
                  type="button"
                  key={t}
                  className="btn btn-sm"
                  style={{
                    background: form.tags.includes(t) ? "var(--brass)" : "transparent",
                    border: "1px solid var(--border)",
                    color: form.tags.includes(t) ? "#1B2430" : "var(--text)",
                  }}
                  onClick={() => toggleTag(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="row" style={{ marginTop: 18 }}>
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button className="btn btn-brass" disabled={busy}>{busy ? "Saving…" : "Save customer"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
