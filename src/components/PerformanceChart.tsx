"use client";

import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  ReferenceLine,
  Cell,
} from "recharts";
import { fmtPct } from "@/lib/format";

export type PerformancePoint = {
  label: string;        // "Ene 25"
  monthPct: number;     // monthly net return %
  cumulativePct: number;// compounded YTD %
};

function CustomTooltip({ active, payload, label, monthlyLabel, compoundLabel }: any) {
  if (!active || !payload?.length) return null;
  const m = payload.find((p: any) => p.dataKey === "monthPct");
  const c = payload.find((p: any) => p.dataKey === "cumulativePct");
  return (
    <div className="rounded-md border border-slate-200 bg-white/95 backdrop-blur px-3 py-2 text-xs shadow-md">
      <div className="font-medium text-slate-700">{label}</div>
      {m && (
        <div className="mt-1 flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-brand-600" />
          <span className="text-slate-500">{monthlyLabel}</span>
          <span className={`ml-auto font-medium ${m.value >= 0 ? "text-emerald-600" : "text-red-600"}`}>
            {fmtPct(m.value)}
          </span>
        </div>
      )}
      {c && (
        <div className="mt-0.5 flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-slate-800" />
          <span className="text-slate-500">{compoundLabel}</span>
          <span className={`ml-auto font-medium ${c.value >= 0 ? "text-emerald-600" : "text-red-600"}`}>
            {fmtPct(c.value)}
          </span>
        </div>
      )}
    </div>
  );
}

export default function PerformanceChart({
  data,
  monthlyLabel,
  compoundLabel,
}: {
  data: PerformancePoint[];
  monthlyLabel: string;
  compoundLabel: string;
}) {
  if (data.length === 0) {
    return <div className="text-sm text-slate-500">—</div>;
  }
  return (
    <div className="h-80">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="pvBarPos" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity={0.95} />
              <stop offset="100%" stopColor="#10b981" stopOpacity={0.85} />
            </linearGradient>
            <linearGradient id="pvBarNeg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f87171" stopOpacity={0.95} />
              <stop offset="100%" stopColor="#ef4444" stopOpacity={0.85} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
          <YAxis
            tickFormatter={(v) => `${v.toFixed(1)}%`}
            tick={{ fontSize: 12, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
            width={50}
          />
          <ReferenceLine y={0} stroke="#cbd5e1" strokeWidth={1} />
          <Tooltip
            content={<CustomTooltip monthlyLabel={monthlyLabel} compoundLabel={compoundLabel} />}
            cursor={{ fill: "#f8fafc" }}
          />
          <Bar dataKey="monthPct" radius={[6, 6, 0, 0]} maxBarSize={44}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.monthPct >= 0 ? "url(#pvBarPos)" : "url(#pvBarNeg)"} />
            ))}
          </Bar>
          <Line
            type="monotone"
            dataKey="cumulativePct"
            stroke="#0f172a"
            strokeWidth={2.5}
            dot={{ r: 3, strokeWidth: 0, fill: "#0f172a" }}
            activeDot={{ r: 5 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
