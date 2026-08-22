import { useState } from "react";
import Sidebar from "./Sidebar";
import UserMenu from "./UserMenu";

export default function Layout({ title, subtitle, actions, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="app-shell">
      <Sidebar open={open} />
      <div className="main-area">
        <div className="topbar">
          <div className="row" style={{ justifyContent: "flex-start", gap: 14 }}>
            <button
              className="btn btn-outline btn-sm"
              style={{ display: "none" }}
              onClick={() => setOpen((o) => !o)}
              aria-label="Toggle menu"
            >
              ☰
            </button>
            <div>
              <h1>{title}</h1>
              {subtitle && <p>{subtitle}</p>}
            </div>
          </div>
          <div className="gap">
            {actions}
            <UserMenu />
          </div>
        </div>
        <div className="content">{children}</div>
      </div>
    </div>
  );
}
