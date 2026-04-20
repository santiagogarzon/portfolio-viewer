"use client";

import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { fmtMoneyPlain } from "@/lib/format";

const COLORS: Record<string, string> = {
  ETF: "#2563eb",
  Equity: "#10b981",
  Bond: "#a855f7",
  Cash: "#64748b",
  Other: "#f59e0b",
};

export default function CompositionChart({
  data,
  onSelect,
  selected,
}: {
  data: { type: string; value: number }[];
  onSelect?: (type: string | null) => void;
  selected?: string | null;
}) {
  if (data.length === 0) {
    return <div className="text-sm text-slate-500">—</div>;
  }
  return (
    <div className="h-80">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="type"
            innerRadius={55}
            outerRadius={95}
            paddingAngle={2}
            onClick={(d: any) => onSelect?.(selected === d.type ? null : d.type)}
          >
            {data.map((e) => (
              <Cell
                key={e.type}
                fill={COLORS[e.type] ?? "#94a3b8"}
                stroke={selected && selected !== e.type ? "#fff" : "none"}
                style={{ cursor: "pointer", opacity: selected && selected !== e.type ? 0.4 : 1 }}
              />
            ))}
          </Pie>
          <Tooltip formatter={(v: any) => fmtMoneyPlain(Number(v))} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
