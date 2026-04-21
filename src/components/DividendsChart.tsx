"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  Cell,
  Legend,
} from "recharts";
import { fmtMoneyPlain } from "@/lib/format";

export type DividendBar = {
  label: string;
  value: number;
  projected?: boolean;
};

export default function DividendsChart({
  data,
  projectedLabel,
  actualLabel,
  currency = "USD",
}: {
  data: DividendBar[];
  projectedLabel?: string;
  actualLabel?: string;
  currency?: string;
}) {
  if (data.length === 0) {
    return <div className="text-sm text-slate-500">—</div>;
  }
  const hasProjected = data.some((d) => d.projected);
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
          <defs>
            <pattern id="divProjectedPattern" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="#a7f3d0" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="#10b981" strokeWidth="2" />
            </pattern>
          </defs>
          <CartesianGrid stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
          <YAxis
            tickFormatter={(v) => `${Math.round(v).toLocaleString()}`}
            tick={{ fontSize: 12, fill: "#64748b" }}
            axisLine={false}
            tickLine={false}
            width={60}
          />
          <Tooltip
            formatter={(v: any, _n, entry: any) => [
              fmtMoneyPlain(Number(v), currency),
              entry?.payload?.projected ? (projectedLabel ?? "Projected") : (actualLabel ?? "Actual"),
            ]}
            cursor={{ fill: "#f8fafc" }}
            contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e2e8f0" }}
          />
          {hasProjected && (
            <Legend
              verticalAlign="top"
              align="right"
              height={24}
              iconSize={10}
              iconType="square"
              payload={[
                { value: actualLabel ?? "Actual", type: "square", id: "actual", color: "#10b981" },
                { value: projectedLabel ?? "Projected", type: "square", id: "projected", color: "#a7f3d0" },
              ]}
            />
          )}
          <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={44}>
            {data.map((d, i) => (
              <Cell
                key={i}
                fill={d.projected ? "url(#divProjectedPattern)" : "#10b981"}
                stroke={d.projected ? "#10b981" : "none"}
                strokeWidth={d.projected ? 1 : 0}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
