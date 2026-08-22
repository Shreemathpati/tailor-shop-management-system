import { useEffect, useState } from "react";
import client from "../api/client";
import Layout from "../components/Layout";
import { useAuth } from "../context/AuthContext";
import { useToast, friendlyError } from "../context/ToastContext";

const CURRENCIES = ["INR", "USD", "GBP", "EUR", "AED", "PKR", "BDT", "NPR"];

export default function BusinessProfile() {
  const { me } = useAuth();
  const { showToast } = useToast();
  const [org, setOrg] = useState(null);
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const isOwner = me?.user?.role === "owner";

  const load = () => {
    client.get("/business-profile").then((res) => {
      setOrg(res.data);
      setForm(res.data);
    });
  };

  useEffect(() => { load(); }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const { name, owner_name, mobile, country, city, currency, address, gst_number, website, whatsapp } = form;
      const res = await client.put("/business-profile", { name, owner_name, mobile, country, city, currency, address, gst_number, website, whatsapp });
      setOrg(res.data);
      setForm(res.data);
      setEditing(false);
      showToast("Business profile updated successfully.");
    } catch (err) {
      setError(friendlyError(err, "Could not save your business profile. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    setForm(org);
    setEditing(false);
    setError("");
  };

  if (!org) {
    return <Layout title="Business Profile"><p className="muted">Loading…</p></Layout>;
  }

  return (
    <Layout
      title="Business Profile"
      subtitle="Your shop's information, shown on invoices and used across the app"
      actions={
        isOwner && !editing ? (
          <button className="btn btn-brass" onClick={() => setEditing(true)}>Edit Profile</button>
        ) : null
      }
    >
      <div className="card card-pad" style={{ maxWidth: 640 }}>
        {!isOwner && (
          <div className="form-error" style={{ background: "var(--info-bg)", color: "var(--info)" }}>
            Only the business owner can edit this page. You can still view the details below.
          </div>
        )}
        {error && <div className="form-error">{error}</div>}

        {editing ? (
          <form onSubmit={save}>
            <div className="field-row">
              <div className="field"><label>Business name</label><input required value={form.name} onChange={set("name")} /></div>
              <div className="field"><label>Owner name</label><input required value={form.owner_name} onChange={set("owner_name")} /></div>
            </div>
            <div className="field-row">
              <div className="field"><label>Mobile number</label><input required value={form.mobile} onChange={set("mobile")} /></div>
              <div className="field"><label>WhatsApp number</label><input value={form.whatsapp} onChange={set("whatsapp")} /></div>
            </div>
            <div className="field"><label>Business address</label><textarea rows={2} value={form.address} onChange={set("address")} /></div>
            <div className="field-row">
              <div className="field"><label>City</label><input value={form.city} onChange={set("city")} /></div>
              <div className="field"><label>Country</label><input value={form.country} onChange={set("country")} /></div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Currency</label>
                <select value={form.currency} onChange={set("currency")}>
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="field"><label>GST / Tax number</label><input value={form.gst_number} onChange={set("gst_number")} /></div>
            </div>
            <div className="field"><label>Website (optional)</label><input value={form.website} onChange={set("website")} placeholder="https://" /></div>

            <div className="row" style={{ marginTop: 8 }}>
              <button type="button" className="btn btn-outline" onClick={cancel}>Cancel</button>
              <button className="btn btn-brass" disabled={saving}>{saving ? "Saving…" : "Save Changes"}</button>
            </div>
          </form>
        ) : (
          <div>
            <ReadRow label="Business name" value={org.name} />
            <ReadRow label="Owner name" value={org.owner_name} />
            <ReadRow label="Mobile" value={org.mobile} />
            <ReadRow label="WhatsApp" value={org.whatsapp || "—"} />
            <ReadRow label="Email" value={org.email} />
            <ReadRow label="Address" value={org.address || "—"} />
            <ReadRow label="City / Country" value={`${org.city || "—"}, ${org.country}`} />
            <ReadRow label="Currency" value={org.currency} />
            <ReadRow label="GST / Tax number" value={org.gst_number || "—"} />
            <ReadRow label="Website" value={org.website || "—"} />
          </div>
        )}
      </div>
    </Layout>
  );
}

function ReadRow({ label, value }) {
  return (
    <div className="row" style={{ padding: "9px 0", borderBottom: "1px solid var(--border)", fontSize: 14 }}>
      <span className="muted">{label}</span>
      <span style={{ fontWeight: 500 }}>{value}</span>
    </div>
  );
}
