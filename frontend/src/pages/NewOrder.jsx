import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import client from "../api/client";
import Layout from "../components/Layout";

export default function NewOrder() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const presetCustomerId = params.get("customer");

  const [garmentTypes, setGarmentTypes] = useState([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerOptions, setCustomerOptions] = useState([]);
  const [customer, setCustomer] = useState(null);

  const [garmentTypeId, setGarmentTypeId] = useState("");
  const [latestMeasurement, setLatestMeasurement] = useState(null);
  const [measurementChoice, setMeasurementChoice] = useState("use_latest"); // use_latest | none

  const [form, setForm] = useState({
    quantity: 1, fabric: "", color: "", design_notes: "", special_instructions: "",
    price: "", discount: 0, tax: 0, delivery_date: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    client.get("/garment-types").then((res) => {
      setGarmentTypes(res.data);
      if (res.data[0]) setGarmentTypeId(res.data[0].id);
    });
  }, []);

  useEffect(() => {
    if (presetCustomerId) {
      client.get(`/customers/${presetCustomerId}`).then((res) => setCustomer(res.data));
    }
  }, [presetCustomerId]);

  useEffect(() => {
    if (!customerSearch || customer) return;
    const t = setTimeout(() => {
      client.get("/customers", { params: { search: customerSearch } }).then((res) => setCustomerOptions(res.data));
    }, 250);
    return () => clearTimeout(t);
  }, [customerSearch, customer]);

  useEffect(() => {
    if (!customer || !garmentTypeId) {
      setLatestMeasurement(null);
      return;
    }
    client.get(`/customers/${customer.id}/measurements/latest`).then((res) => {
      const m = res.data.find((x) => x.garment_type_id === garmentTypeId);
      setLatestMeasurement(m || null);
    });
  }, [customer, garmentTypeId]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!customer) { setError("Please select a customer first."); return; }
    setBusy(true);
    try {
      const payload = {
        customer_id: customer.id,
        garment_type_id: garmentTypeId,
        measurement_id: measurementChoice === "use_latest" ? (latestMeasurement?.id || null) : null,
        quantity: Number(form.quantity) || 1,
        fabric: form.fabric,
        color: form.color,
        design_notes: form.design_notes,
        special_instructions: form.special_instructions,
        price: Number(form.price) || 0,
        discount: Number(form.discount) || 0,
        tax: Number(form.tax) || 0,
        delivery_date: form.delivery_date ? new Date(form.delivery_date).toISOString() : null,
      };
      const res = await client.post("/orders", payload);
      navigate(`/orders/${res.data.id}`);
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not create the order.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Layout title="New order" subtitle="Create a new tailoring order">
      <div className="card card-pad" style={{ maxWidth: 640 }}>
        {error && <div className="form-error">{error}</div>}
        <form onSubmit={submit}>
          <div className="field">
            <label>Customer</label>
            {customer ? (
              <div className="row" style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px" }}>
                <div><strong>{customer.full_name}</strong> <span className="muted">· {customer.mobile}</span></div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => { setCustomer(null); setCustomerSearch(""); }}>Change</button>
              </div>
            ) : (
              <>
                <input placeholder="Search customer by name or mobile…" value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} />
                {customerOptions.length > 0 && (
                  <div className="card" style={{ marginTop: 6, maxHeight: 180, overflowY: "auto" }}>
                    {customerOptions.map((c) => (
                      <div
                        key={c.id}
                        style={{ padding: "8px 12px", cursor: "pointer", borderBottom: "1px solid var(--border)" }}
                        onClick={() => { setCustomer(c); setCustomerOptions([]); }}
                      >
                        <strong>{c.full_name}</strong> <span className="muted">· {c.mobile}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="field">
            <label>Garment</label>
            <select value={garmentTypeId} onChange={(e) => setGarmentTypeId(e.target.value)}>
              {garmentTypes.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>

          {customer && garmentTypeId && (
            <div className="field">
              <label>Measurement</label>
              {latestMeasurement ? (
                <div className="card card-pad" style={{ background: "var(--info-bg)", border: "1px solid var(--info)" }}>
                  <div className="row">
                    <div style={{ fontSize: 13 }}>
                      Latest measurement · v{latestMeasurement.version} · {new Date(latestMeasurement.created_at).toLocaleDateString()}
                    </div>
                    <div className="gap">
                      <button type="button" className="btn btn-sm" style={{ background: measurementChoice === "use_latest" ? "var(--info)" : "transparent", color: measurementChoice === "use_latest" ? "#fff" : "var(--info)", border: "1px solid var(--info)" }} onClick={() => setMeasurementChoice("use_latest")}>Use this</button>
                      <button type="button" className="btn btn-sm btn-outline" onClick={() => setMeasurementChoice("none")}>Skip for now</button>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="muted" style={{ fontSize: 13 }}>No measurement on file for this garment yet — you can add one from the customer's profile.</p>
              )}
            </div>
          )}

          <div className="field-row">
            <div className="field"><label>Fabric</label><input value={form.fabric} onChange={set("fabric")} /></div>
            <div className="field"><label>Color</label><input value={form.color} onChange={set("color")} /></div>
          </div>
          <div className="field-row">
            <div className="field"><label>Quantity</label><input type="number" min={1} value={form.quantity} onChange={set("quantity")} /></div>
            <div className="field"><label>Delivery date</label><input type="date" value={form.delivery_date} onChange={set("delivery_date")} /></div>
          </div>
          <div className="field-row">
            <div className="field"><label>Price</label><input type="number" step="0.01" required value={form.price} onChange={set("price")} /></div>
            <div className="field"><label>Discount</label><input type="number" step="0.01" value={form.discount} onChange={set("discount")} /></div>
          </div>
          <div className="field"><label>Tax</label><input type="number" step="0.01" value={form.tax} onChange={set("tax")} /></div>
          <div className="field"><label>Special instructions</label><textarea rows={2} value={form.special_instructions} onChange={set("special_instructions")} /></div>

          <div className="row" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn-outline" onClick={() => navigate(-1)}>Cancel</button>
            <button className="btn btn-brass" disabled={busy}>{busy ? "Creating…" : "Create order"}</button>
          </div>
        </form>
      </div>
    </Layout>
  );
}
