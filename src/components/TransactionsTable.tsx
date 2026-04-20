"use client";

import { useMemo, useState } from "react";
import { fmtMoney } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

type T = {
  date: string | null;
  category: string | null;
  action: string | null;
  symbol: string | null;
  description: string | null;
  amount: number | null;
  realized_gl: number | null;
};

type Filter = "all" | "buy" | "sell" | "dividend" | "interest";

function matches(tx: T, f: Filter): boolean {
  if (f === "all") return true;
  const hay = `${tx.category ?? ""} ${tx.action ?? ""} ${tx.description ?? ""}`.toLowerCase();
  if (f === "buy") return /buy|compra|purchase/.test(hay);
  if (f === "sell") return /sell|venta|sale|redempt/.test(hay);
  if (f === "dividend") return /dividend|divid/.test(hay);
  if (f === "interest") return /interest|inter[eé]s/.test(hay);
  return true;
}

export default function TransactionsTable({
  transactions,
  currency = "USD",
}: {
  transactions: T[];
  currency?: string;
}) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<Filter>("all");
  const rows = useMemo(() => transactions.filter((x) => matches(x, filter)), [transactions, filter]);

  const buttons: { k: Filter; label: string }[] = [
    { k: "all", label: t("all") },
    { k: "buy", label: t("buys") },
    { k: "sell", label: t("sells") },
    { k: "dividend", label: t("dividends") },
    { k: "interest", label: t("interest") },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-xs">
        {buttons.map((b) => (
          <button
            key={b.k}
            className={`px-2 py-1 rounded-full border ${filter === b.k ? "bg-brand-600 text-white border-brand-600" : "bg-white border-slate-300"}`}
            onClick={() => setFilter(b.k)}
          >
            {b.label}
          </button>
        ))}
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>{t("date")}</th>
              <th>{t("category")}</th>
              <th>{t("symbol")}</th>
              <th>{t("description")}</th>
              <th className="text-right">{t("amount")}</th>
              <th className="text-right">{t("realizedGl")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x, i) => (
              <tr key={i}>
                <td>{x.date ?? "—"}</td>
                <td>{x.category ?? x.action ?? "—"}</td>
                <td className="font-mono">{x.symbol ?? "—"}</td>
                <td className="max-w-sm truncate" title={x.description ?? ""}>{x.description ?? "—"}</td>
                <td className={`text-right ${(x.amount ?? 0) >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                  {fmtMoney(x.amount, currency)}
                </td>
                <td className={`text-right ${(x.realized_gl ?? 0) >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                  {fmtMoney(x.realized_gl, currency)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="text-center text-slate-500 py-6">—</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
