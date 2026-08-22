export default function ConfirmDialog({ title, message, confirmLabel = "Confirm", danger, onConfirm, onCancel }) {
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 8, fontSize: 19 }}>{title}</h2>
        <p className="muted" style={{ marginBottom: 20, fontSize: 14, lineHeight: 1.5 }}>{message}</p>
        <div className="row">
          <button className="btn btn-outline" onClick={onCancel}>Cancel</button>
          <button
            className="btn"
            style={{ background: danger ? "var(--danger)" : "var(--ink)", color: "#fff" }}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
