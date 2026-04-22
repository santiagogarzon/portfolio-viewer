"use client";

export default function MetricCard({
  label, value, delta, positive, hint, icon,
}: {
  label: string;
  value: string;
  delta?: string;
  positive?: boolean;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="card card-stat" style={{ padding: "20px 22px" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div className="stat-label">{label}</div>
          {hint && <div className="stat-hint">{hint}</div>}
        </div>
        {icon && (
          <div style={{
            width: 28,
            height: 28,
            borderRadius: 7,
            background: "var(--paper-2)",
            display: "grid",
            placeItems: "center",
            color: "var(--ink-400)",
            fontSize: 13,
            flexShrink: 0,
          }}>
            {icon}
          </div>
        )}
      </div>
      <div className="stat-value tnum">{value}</div>
      {delta && (
        <div style={{
          marginTop: 8,
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
          borderRadius: 999,
          padding: "3px 9px",
          fontSize: 12,
          fontWeight: 500,
          background: positive ? "var(--pos-bg)" : "var(--neg-bg)",
          color: positive ? "var(--pos)" : "var(--neg)",
        }}>
          <span aria-hidden>{positive ? "▲" : "▼"}</span>
          {delta}
        </div>
      )}
    </div>
  );
}
