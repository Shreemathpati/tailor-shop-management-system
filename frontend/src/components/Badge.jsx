const STATUS_COLORS = {
  new: { bg: "#EEF0F3", fg: "#4A5568" },
  measurement: { bg: "#E9F0F6", fg: "#4B6E92" },
  cutting: { bg: "#FBF2DF", fg: "#B5872C" },
  stitching: { bg: "#F6ECD9", fg: "#966A22" },
  quality_check: { bg: "#EFEAF6", fg: "#6C5A9E" },
  ready: { bg: "#E7F1EB", fg: "#3F7D58" },
  delivered: { bg: "#DCEEE2", fg: "#2F6B4F" },
  alteration_required: { bg: "#F8E9E4", fg: "#B3452F" },
  cancelled: { bg: "#F0F0EE", fg: "#8A8F97" },
};

export default function Badge({ status }) {
  const c = STATUS_COLORS[status] || STATUS_COLORS.new;
  return (
    <span className="badge" style={{ background: c.bg, color: c.fg }}>
      {String(status || "").replace(/_/g, " ")}
    </span>
  );
}
