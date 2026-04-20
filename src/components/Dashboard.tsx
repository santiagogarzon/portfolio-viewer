"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { demoScale } from "@/lib/demoScale";
import { fmtMoney, fmtPct, monthName } from "@/lib/format";
import MetricCard from "./MetricCard";
import EvolutionChart from "./EvolutionChart";
import CompositionChart from "./CompositionChart";
import DividendsChart from "./DividendsChart";
import HoldingsTable from "./HoldingsTable";
import TransactionsTable from "./TransactionsTable";
import type { DashboardBundle, Holding, Tx, StatementRow } from "@/lib/dashboardData";

/** Dollar return from investments for one statement period — not raw account delta. */
function netInvestmentReturnDollar(s: StatementRow): number {
  const m = s.market_appreciation;
  if (m != null && Number.isFinite(Number(m))) {
    return Number(m);
  }
  const b = Number(s.beginning_value ?? 0);
  const e = Number(s.ending_value ?? 0);
  const dep = Number(s.deposits ?? 0);
  const w = Number(s.withdrawals ?? 0);
  return e - b - dep + w;
}

export default function Dashboard({
  bundle, holdings, transactions, adminBadge,
}: {
  bundle: DashboardBundle;
  holdings: Holding[];
  transactions: Tx[];
  adminBadge?: boolean;
}) {
  const { t, lang } = useI18n();
  const { client, statements, availableYears } = bundle;

  const latestYear = availableYears[availableYears.length - 1] ?? new Date().getFullYear();
  const [year, setYear] = useState<number>(latestYear);
  const [month, setMonth] = useState<number | "all">("all");
  const [typeFilter, setTypeFilter] = useState<string | null>(null);

  const yearStatements = useMemo(
    () => statements.filter((s) => s.year === year).sort((a, b) => (a.month ?? 0) - (b.month ?? 0)),
    [statements, year]
  );
  const allStatementsAsc = useMemo(
    () => statements.slice().sort((a, b) => {
      const ay = (a.year ?? 0) * 100 + (a.month ?? 0);
      const by = (b.year ?? 0) * 100 + (b.month ?? 0);
      return ay - by;
    }),
    [statements]
  );

  const current: StatementRow | null = useMemo(() => {
    if (month === "all") return yearStatements[yearStatements.length - 1] ?? null;
    return yearStatements.find((s) => s.month === month) ?? null;
  }, [yearStatements, month]);

  const allTimeLatest = allStatementsAsc[allStatementsAsc.length - 1] ?? null;

  const firstOfYear = yearStatements[0];
  const lastOfYear = yearStatements[yearStatements.length - 1];

  // Total account change (raw ending − beginning; includes deposits & withdrawals in the $ move)
  const monthReturnAbs = current
    ? (current.ending_value ?? 0) - (current.beginning_value ?? 0)
    : 0;
  const monthReturnPct =
    current && current.beginning_value && current.beginning_value !== 0
      ? (monthReturnAbs / current.beginning_value) * 100
      : 0;

  const ytdAbs =
    firstOfYear && lastOfYear
      ? (lastOfYear.ending_value ?? 0) - (firstOfYear.beginning_value ?? 0)
      : 0;
  const ytdPct =
    firstOfYear && firstOfYear.beginning_value && firstOfYear.beginning_value !== 0
      ? (ytdAbs / firstOfYear.beginning_value) * 100
      : 0;

  const depositsPeriod = useMemo(() => {
    if (month === "all") {
      return yearStatements.reduce((sum, s) => sum + Number(s.deposits ?? 0), 0);
    }
    return Number(current?.deposits ?? 0);
  }, [month, yearStatements, current]);

  const withdrawalsPeriod = useMemo(() => {
    if (month === "all") {
      return yearStatements.reduce((sum, s) => sum + Number(s.withdrawals ?? 0), 0);
    }
    return Number(current?.withdrawals ?? 0);
  }, [month, yearStatements, current]);

  const cashFlowPeriodHint = month === "all" ? t("cashFlowPeriodYear") : t("cashFlowPeriodMonth");

  // Net investment return (market / holdings focus; excludes deposits & withdrawals in % terms)
  const netMonthAbs = current ? netInvestmentReturnDollar(current) : 0;
  const netMonthPct =
    current && current.beginning_value && current.beginning_value !== 0
      ? (netMonthAbs / current.beginning_value) * 100
      : 0;

  const netYtdAbs = yearStatements.reduce((sum, s) => sum + netInvestmentReturnDollar(s), 0);
  const netYtdPct =
    firstOfYear && firstOfYear.beginning_value && firstOfYear.beginning_value !== 0
      ? (netYtdAbs / firstOfYear.beginning_value) * 100
      : 0;

  const divMonth = current?.dividends ?? 0;
  const divYtd = yearStatements.reduce((s, r) => s + (r.dividends ?? 0), 0);

  const evolutionData = useMemo(() => {
    const src = month === "all" ? allStatementsAsc : yearStatements;
    return src.map((s) => ({
      label: s.month != null ? `${monthName(s.month, lang).slice(0, 3)} ${String(s.year).slice(2)}` : (s.period_end ?? ""),
      value: demoScale(Number(s.ending_value ?? 0)) ?? 0,
    }));
  }, [allStatementsAsc, yearStatements, month, lang]);

  // Composition pulled from most recent statement's holdings (or selected month)
  const focusStatementId = current?.id ?? allTimeLatest?.id ?? null;
  const focusHoldings = useMemo(
    () => (focusStatementId ? holdings.filter((h) => h.statement_id === focusStatementId) : []),
    [holdings, focusStatementId]
  );

  const compositionData = useMemo(() => {
    const buckets: Record<string, number> = {};
    for (const h of focusHoldings) {
      const type = (h.asset_type && ["ETF", "Equity", "Cash", "Bond", "Other"].includes(h.asset_type))
        ? h.asset_type
        : "Other";
      const mv = demoScale(h.market_value ?? 0) ?? 0;
      buckets[type] = (buckets[type] ?? 0) + mv;
    }
    return Object.entries(buckets)
      .filter(([, v]) => v > 0)
      .map(([type, value]) => ({ type, value }));
  }, [focusHoldings]);

  const dividendBars = useMemo(() => {
    return yearStatements.map((s) => ({
      label: s.month != null ? monthName(s.month, lang).slice(0, 3) : "—",
      value: demoScale(Number(s.dividends ?? 0)) ?? 0,
    }));
  }, [yearStatements, lang]);

  const focusTransactions = useMemo(() => {
    const ids = new Set(
      month === "all" ? yearStatements.map((s) => s.id) : (current ? [current.id] : [])
    );
    return transactions.filter((x) => ids.has(x.statement_id));
  }, [transactions, yearStatements, month, current]);

  const hasData = statements.length > 0;
  const isAnnual = month === "all";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">{client.full_name}</h1>
            {adminBadge && <span className="badge-blue">Admin preview</span>}
          </div>
          <p className="text-sm text-slate-500">
            {client.broker_name ?? "—"}
            {client.account_number ? ` · ${client.account_number}` : ""}
          </p>
        </div>
        <div className="flex gap-2 items-center text-sm">
          <div>
            <label className="block text-xs text-slate-500">{t("year")}</label>
            <select className="input" value={year} onChange={(e) => { setYear(Number(e.target.value)); setMonth("all"); }}>
              {availableYears.length === 0 && <option value={latestYear}>{latestYear}</option>}
              {availableYears.map((y) => (<option key={y} value={y}>{y}</option>))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500">{t("month")}</label>
            <select className="input" value={month === "all" ? "all" : String(month)} onChange={(e) => setMonth(e.target.value === "all" ? "all" : Number(e.target.value))}>
              <option value="all">{t("annual")}</option>
              {yearStatements.map((s) => s.month != null && (
                <option key={s.id} value={s.month}>{monthName(s.month, lang)}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!hasData ? (
        <div className="card text-slate-500">{t("noData")}</div>
      ) : (
        <>
          {/* Investment performance (net of cash flows in meaning) */}
          <div>
            <h2 className="text-sm font-semibold text-slate-600 mb-2">{t("metricsNetTitle")}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <MetricCard label={t("currentValue")} value={fmtMoney(current?.ending_value ?? allTimeLatest?.ending_value)} />
              {!isAnnual && (
                <MetricCard
                  label={t("netMonthReturn")}
                  hint={t("netReturnHint")}
                  value={fmtMoney(netMonthAbs)}
                  delta={fmtPct(netMonthPct)}
                  positive={netMonthAbs >= 0}
                />
              )}
              {isAnnual && (
                <MetricCard
                  label={t("netYtdReturn")}
                  hint={t("netReturnHint")}
                  value={fmtMoney(netYtdAbs)}
                  delta={fmtPct(netYtdPct)}
                  positive={netYtdAbs >= 0}
                />
              )}
              {!isAnnual && (
                <MetricCard label={t("dividendsMonth")} value={fmtMoney(divMonth)} positive={true} />
              )}
              {isAnnual && (
                <MetricCard label={t("dividendsYtd")} value={fmtMoney(divYtd)} positive={true} />
              )}
            </div>
          </div>

          {/* Total account change + deposits / withdrawals */}
          <div>
            <h2 className="text-sm font-semibold text-slate-600 mb-2">{t("metricsAccountTitle")}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {!isAnnual && (
                <MetricCard
                  label={t("monthReturn")}
                  hint={t("totalReturnHint")}
                  value={fmtMoney(monthReturnAbs)}
                  delta={fmtPct(monthReturnPct)}
                  positive={monthReturnAbs >= 0}
                />
              )}
              {isAnnual && (
                <MetricCard
                  label={t("ytdReturn")}
                  hint={t("totalReturnHint")}
                  value={fmtMoney(ytdAbs)}
                  delta={fmtPct(ytdPct)}
                  positive={ytdAbs >= 0}
                />
              )}
              <MetricCard label={t("deposits")} hint={cashFlowPeriodHint} value={fmtMoney(depositsPeriod)} />
              <MetricCard label={t("withdrawals")} hint={cashFlowPeriodHint} value={fmtMoney(withdrawalsPeriod)} />
            </div>
          </div>

          {/* Charts row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="card lg:col-span-2">
              <h2 className="text-sm font-semibold mb-3">{t("portfolioEvolution")}</h2>
              <EvolutionChart data={evolutionData} />
            </div>
            <div className="card">
              <h2 className="text-sm font-semibold mb-3">{t("composition")}</h2>
              <CompositionChart data={compositionData} onSelect={setTypeFilter} selected={typeFilter} />
            </div>
          </div>

          {/* Holdings */}
          <div className="card">
            <h2 className="text-sm font-semibold mb-3">{t("holdings")}</h2>
            <HoldingsTable
              holdings={focusHoldings}
              typeFilter={typeFilter}
              onTypeFilter={setTypeFilter}
            />
          </div>

          {/* Dividends chart */}
          <div className="card">
            <h2 className="text-sm font-semibold mb-3">{t("dividendsIncome")}</h2>
            <DividendsChart data={dividendBars} />
          </div>

          {/* Transactions */}
          <div className="card">
            <h2 className="text-sm font-semibold mb-3">{t("transactions")}</h2>
            <TransactionsTable transactions={focusTransactions} />
          </div>
        </>
      )}
    </div>
  );
}
