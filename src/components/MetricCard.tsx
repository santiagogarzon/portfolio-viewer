"use client";

export default function MetricCard({
  label, value, delta, positive, hint, icon,
}: {
  label: string;
  value: string;
  delta?: string;
  positive?: boolean;
  /** Short line under the label (e.g. what is included / excluded). */
  hint?: string;
  /** Optional emoji or single-character icon to anchor the top-right. */
  icon?: React.ReactNode;
}) {
  return (
    <div className="card-stat">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="stat-label">{label}</div>
          {hint && <div className="stat-hint">{hint}</div>}
        </div>
        {icon && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-500 text-sm">
            {icon}
          </div>
        )}
      </div>
      <div className="stat-value">{value}</div>
      {delta && (
        <div
          className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
            positive ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
          }`}
        >
          <span aria-hidden>{positive ? "▲" : "▼"}</span>
          {delta}
        </div>
      )}
    </div>
  );
}
