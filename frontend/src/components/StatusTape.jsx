const STEPS = ["new", "measurement", "cutting", "stitching", "quality_check", "ready", "delivered"];

export default function StatusTape({ status, onSelect, disabled }) {
  const currentIndex = STEPS.indexOf(status);
  const isTerminalOther = currentIndex === -1; // cancelled / alteration_required

  return (
    <div>
      <div className="tape">
        {STEPS.map((step, i) => {
          let cls = "tape-step";
          if (!isTerminalOther) {
            if (i < currentIndex) cls += " done";
            if (i === currentIndex) cls += " current";
          }
          return (
            <div
              key={step}
              className={cls}
              onClick={() => onSelect && !disabled && onSelect(step)}
              style={{ cursor: onSelect && !disabled ? "pointer" : "default" }}
              title={onSelect ? `Move to ${step.replace("_", " ")}` : undefined}
            >
              <div className="dot" />
              <div className="tlabel">{step.replace("_", " ")}</div>
            </div>
          );
        })}
      </div>
      {isTerminalOther && (
        <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
          Current status: <strong style={{ color: "var(--danger)" }}>{status.replace("_", " ")}</strong>
        </p>
      )}
    </div>
  );
}
