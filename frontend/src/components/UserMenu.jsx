import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function UserMenu() {
  const { me, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  if (!me) return null;

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        className="btn btn-outline btn-sm"
        onClick={() => setOpen((o) => !o)}
        style={{ display: "flex", alignItems: "center", gap: 8 }}
      >
        <span style={{
          width: 24, height: 24, borderRadius: "50%", background: "var(--ink)", color: "#fff",
          display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700,
        }}>
          {(me.user?.name || "?").charAt(0).toUpperCase()}
        </span>
        {me.user?.name} <span style={{ fontSize: 10 }}>▾</span>
      </button>

      {open && (
        <div className="card" style={{
          position: "absolute", right: 0, top: "calc(100% + 6px)", minWidth: 200, zIndex: 30, overflow: "hidden",
        }}>
          <MenuItem label="Business Profile" onClick={() => { setOpen(false); navigate("/business-profile"); }} />
          <MenuItem label="Reports & Export" onClick={() => { setOpen(false); navigate("/reports"); }} />
          <div style={{ borderTop: "1px solid var(--border)" }} />
          <MenuItem label="Log out" onClick={() => { setOpen(false); logout(); navigate("/login"); }} danger />
        </div>
      )}
    </div>
  );
}

function MenuItem({ label, onClick, danger }) {
  return (
    <div
      onClick={onClick}
      style={{
        padding: "10px 14px", fontSize: 13.5, cursor: "pointer",
        color: danger ? "var(--danger)" : "var(--text)", fontWeight: 500,
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = "#FAFAF8")}
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >
      {label}
    </div>
  );
}
