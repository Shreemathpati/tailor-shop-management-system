import { NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const GROUPS = [
  {
    label: null,
    links: [
      { to: "/", label: "Dashboard", icon: "◆", end: true },
      { to: "/customers", label: "Customers", icon: "◍" },
      { to: "/orders", label: "Orders", icon: "▤" },
    ],
  },
  {
    label: "Reports",
    links: [
      { to: "/reports", label: "Reports & Download", icon: "⇩" },
    ],
  },
  {
    label: "Settings",
    links: [
      { to: "/business-profile", label: "Business Profile", icon: "⚙" },
    ],
  },
];

export default function Sidebar({ open }) {
  const { me, logout } = useAuth();
  return (
    <aside className={`sidebar${open ? " open" : ""}`}>
      <div className="sidebar-brand">
        {me?.organization_name || "Your Business"}
        <small>Tailor Management</small>
      </div>
      <nav className="sidebar-nav">
        {GROUPS.map((group, gi) => (
          <div key={gi} style={{ marginTop: gi > 0 ? 14 : 0 }}>
            {group.label && (
              <div style={{
                fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.8px",
                color: "#7C8492", padding: "6px 12px 4px", fontWeight: 600,
              }}>
                {group.label}
              </div>
            )}
            {group.links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) => "sidebar-link" + (isActive ? " active" : "")}
              >
                <span>{l.icon}</span> {l.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-footer">
        <div>{me?.user?.name}</div>
        <span className="role-pill">{me?.user?.role}</span>
        <div style={{ marginTop: 10 }}>
          <button className="btn btn-outline btn-sm" style={{ color: "#EDEEF0", borderColor: "rgba(255,255,255,0.2)" }} onClick={logout}>
            Log out
          </button>
        </div>
      </div>
    </aside>
  );
}
