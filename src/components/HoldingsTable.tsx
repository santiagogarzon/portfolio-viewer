"use client";

import { useMemo, useState } from "react";
import { fmtMoney, fmtNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

type H = {
  symbol: string | null;
  description: string | null;
  asset_type: string | null;
  quantity: number | null;
  price: number | null;
  market_value: number | null;
  unrealized_gl: number | null;
  pct_of_account: number | null;
};

type SortKey = keyof H;
type SortDir = "asc" | "desc";

export default function HoldingsTable({
  holdings, typeFilter, onTypeFilter, currency = "USD",
}: {
  holdings: H[];
  typeFilter: string | null;
  onTypeFilter: (t: string | null) => void;
  currency?: string;
}) {
  const { t } = useI18n();
  const [sortKey, setSortKey] = useState<SortKey>("market_value");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const rows = useMemo(() => {
    let r = holdings.slice();
    if (typeFilter) r = r.filter((h) => (h.asset_type ?? "Other") === typeFilter);
    r.sort((a, b) => {
      const va = a[sortKey] ?? -Infinity;
      const vb = b[sortKey] ?? -Infinity;
      if (typeof va === "number" && typeof vb === "number") {
        return sortDir === "asc" ? va - vb : vb - va;
      }
      return sortDir === "asc"
        ? String(va).localeCompare(String(vb))
        : String(vb).localeCompare(String(va));
    });
    return r;
  }, [holdings, typeFilter, sortKey, sortDir]);

  function Header({ k, label, align = "left" }: { k: SortKey; label: string; align?: "left" | "right" }) {
    const active = sortKey === k;
    return (
      <th
        className={`cursor-pointer select-none ${align === "right" ? "text-right" : ""}`}
        onClick={() => {
          if (active) setSortDir(sortDir === "asc" ? "desc" : "asc");
          else { setSortKey(k); setSortDir("desc"); }
        }}
      >
        {label} {active ? (sortDir === "asc" ? "↑" : "↓") : ""}
      </th>
    );
  }

  const types = Array.from(new Set(holdings.map((h) => h.asset_type ?? "Other")));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-500">{t("type")}:</span>
        <button
          className={`px-2 py-1 rounded-full border ${typeFilter === null ? "bg-brand-600 text-white border-brand-600" : "bg-white border-slate-300"}`}
          onClick={() => onTypeFilter(null)}
        >
          {t("all")}
        </button>
        {types.map((ty) => (
          <button
            key={ty}
            className={`px-2 py-1 rounded-full border ${typeFilter === ty ? "bg-brand-600 text-white border-brand-600" : "bg-white border-slate-300"}`}
            onClick={() => onTypeFilter(ty)}
          >
            {ty}
          </button>
        ))}
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <Header k="symbol" label={t("symbol")} />
              <Header k="description" label={t("description")} />
              <Header k="asset_type" label={t("type")} />
              <Header k="quantity" label={t("quantity")} align="right" />
              <Header k="price" label={t("price")} align="right" />
              <Header k="market_value" label={t("marketValue")} align="right" />
              <Header k="unrealized_gl" label={t("unrealizedGl")} align="right" />
              <Header k="pct_of_account" label={t("pctAccount")} align="right" />
            </tr>
          </thead>
          <tbody>
            {rows.map((h, i) => (
              <tr key={i}>
                <td className="font-mono">{h.symbol ?? "—"}</td>
                <td>{h.description ?? "—"}</td>
                <td>{h.asset_type ?? "—"}</td>
                <td className="text-right">{fmtNumber(h.quantity, 4)}</td>
                <td className="text-right">{fmtMoney(h.price, currency)}</td>
                <td className="text-right font-medium">{fmtMoney(h.market_value, currency)}</td>
                <td className={`text-right ${(h.unrealized_gl ?? 0) >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                  {fmtMoney(h.unrealized_gl, currency)}
                </td>
                <td className="text-right">{h.pct_of_account != null ? `${h.pct_of_account.toFixed(2)}%` : "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} className="text-center text-slate-500 py-6">—</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
