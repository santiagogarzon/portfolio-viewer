"use client";

export default function MetricCard({
  label, value, delta, positive, hint,
}: {
  label: string;
  value: string;
  delta?: string;
  positive?: boolean;
  /** Short line under the label (e.g. what is included / excluded). */
  hint?: string;
}) {
  return (
    <div className="card">
      <div className="text-sm text-slate-500">{label}</div>
      {hint && <div className="text-xs text-slate-400 mt-0.5 leading-snug">{hint}</div>}
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {delta && (
        <div className={`mt-1 text-xs ${positive ? "text-emerald-600" : "text-red-600"}`}>
          {delta}
        </div>
      )}
    </div>
  );
}
