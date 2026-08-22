import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    owner_name: "",
    business_name: "",
    mobile: "",
    email: "",
    password: "",
    country: "India",
    city: "",
    currency: "INR",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await register(form);
      navigate("/");
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not create your workroom. Please check the details.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card" style={{ maxWidth: 480 }}>
        <h1>Set up your workroom</h1>
        <p className="sub">We'll create your shop with default garment types and measurement templates already configured.</p>
        {error && <div className="form-error">{error}</div>}
        <form onSubmit={submit}>
          <div className="field-row">
            <div className="field">
              <label>Owner name</label>
              <input required value={form.owner_name} onChange={set("owner_name")} />
            </div>
            <div className="field">
              <label>Shop name</label>
              <input required value={form.business_name} onChange={set("business_name")} />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label>Mobile</label>
              <input required value={form.mobile} onChange={set("mobile")} />
            </div>
            <div className="field">
              <label>City</label>
              <input value={form.city} onChange={set("city")} />
            </div>
          </div>
          <div className="field">
            <label>Email</label>
            <input type="email" required value={form.email} onChange={set("email")} />
          </div>
          <div className="field">
            <label>Password</label>
            <input type="password" required minLength={6} value={form.password} onChange={set("password")} />
          </div>
          <div className="field-row">
            <div className="field">
              <label>Country</label>
              <input value={form.country} onChange={set("country")} />
            </div>
            <div className="field">
              <label>Currency</label>
              <input value={form.currency} onChange={set("currency")} />
            </div>
          </div>
          <button className="btn btn-brass" style={{ width: "100%", justifyContent: "center", padding: "11px 0" }} disabled={busy}>
            {busy ? "Creating workroom…" : "Create workroom"}
          </button>
        </form>
        <div className="auth-switch">
          Already have an account? <Link to="/login">Sign in</Link>
        </div>
      </div>
    </div>
  );
}
