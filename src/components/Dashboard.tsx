"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { demoScale } from "@/lib/demoScale";
import { fmtMoney, fmtPct, monthName } from "@/lib/format";
import {
  SUPPORTED_CURRENCIES,
  CURRENCY_LABEL,
  convertNativeToDisplay,
  type Currency,
} from "@/lib/currency";
import MetricCard from "./MetricCard";
import EvolutionChart from "./EvolutionChart";
import CompositionChart from "./CompositionChart";
import DividendsChart from "./DividendsChart";
import HoldingsTable from "./HoldingsTable";
import TransactionsTable from "./TransactionsTable";
import type { DashboardBundle, Holding, Tx, StatementRow } from "@/lib/dashboardData";

// ---------------------------------------------------------------------
// Per-statement money conversion.
// amount (native currency) * fx_to_usd  → USD  → / displayFxToUsd → display
// Returns null when either leg is unresolvable.
// ---------------------------------------------------------------------
function toDisplayFactory(display: Currency, latestFxToUsd: Record<Currency, number | null>) {
  const dfx = latestFxToUsd[display];
  return function toDisplay(amount: number | null | undefined, s: StatementRow): number | null {
    return convertNativeToDisplay(amount, s.fx_to_usd, display, dfx);
  };
}

/** Net investment return for ONE statement, in the statement's native currency.
 *  (Callers convert the result to display currency afterwards.) */
function netInvestmentReturnNative(s: StatementRow): number {
  const m = s.market_appreciation;
  if (m != null && Number.isFinite(Number(m))) return Number(m);
  const b = Number(s.beginning_value ?? 0);
  const e = Number(s.ending_value ?? 0);
  const dep = Number(s.deposits ?? 0);
  const w = Number(s.withdrawals ?? 0);
  return e - b - dep + w;
}

/** Sum converted values; skip nulls. Returns 0 if everything is null. */
function sumConverted(
  rows: StatementRow[],
  pick: (s: StatementRow) => number | null | undefined,
  toDisplay: (v: number | null | undefined, s: StatementRow) => number | null
): number {
  let out = 0;
  for (const r of rows) {
    const v = toDisplay(pick(r), r);
    if (v != null && Number.isFinite(v)) out += v;
  }
  return out;
}

// For period aggregation when the same month has multiple statements
// (different brokers), collapse by `${year}-${month}` and sum in display ccy.
type PeriodKey = string; // "YYYY-MM" or "YYYY-PE" (period_end) if month missing
function periodKey(s: StatementRow): PeriodKey {
  if (s.year != null && s.month != null) return `${s.year}-${String(s.month).padStart(2, "0")}`;
  return s.period_end ?? s.id;
}

export default function Dashboard({
  bundle,
  holdings,
  transactions,
  adminBadge,
}: {
  bundle: DashboardBundle;
  holdings: Holding[];
  transactions: Tx[];
  adminBadge?: boolean;
}) {
  const { t, lang } = useI18n();
  const { client, statements, availableYears, brokers, latestFxToUsd } = bundle;

  const latestYear = availableYears[availableYears.length - 1] ?? new Date().getFullYear();
  const [year, setYear] = useState<number>(latestYear);
  const [month, setMonth] = useState<number | "all">("all");
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [displayCcy, setDisplayCcy] = useState<Currency>("USD");
  // null = all brokers
  const [selectedBrokerIds, setSelectedBrokerIds] = useState<Set<string> | null>(null);

  const toDisplay = useMemo(
    () => toDisplayFactory(displayCcy, latestFxToUsd),
    [displayCcy, latestFxToUsd]
  );

  // Statements filtered by selected brokers (if any).
  const brokerFilteredStatements = useMemo(() => {
    if (!selectedBrokerIds) return statements;
    return statements.filter((s) => s.broker_id && selectedBrokerIds.has(s.broker_id));
  }, [statements, selectedBrokerIds]);

  const yearStatements = useMemo(
    () =>
      brokerFilteredStatements
        .filter((s) => s.year === year)
        .sort((a, b) => (a.month ?? 0) - (b.month ?? 0)),
    [brokerFilteredStatements, year]
  );

  // Month buckets for "current" view: all statements in the selected month
  // across all selected brokers.
  const currentMonthStatements = useMemo(() => {
    if (month === "all") return [];
    return yearStatements.filter((s) => s.month === month);
  }, [yearStatements, month]);

  // Statements used for single-period metric cards (monthly view or last available)
  const focusStatements = useMemo(() => {
    if (month !== "all") return currentMonthStatements;
    // Annual view — focus on most recent month within the year
    const lastMonth = yearStatements.length
      ? yearStatements[yearStatements.length - 1].month
      : null;
    if (lastMonth == null) return [];
    return yearStatements.filter((s) => s.month === lastMonth);
  }, [yearStatements, currentMonthStatements, month]);

  // --- Cash flows ---
  const depositsPeriod = useMemo(() => {
    const rows = month === "all" ? yearStatements : currentMonthStatements;
    return sumConverted(rows, (s) => s.deposits, toDisplay);
  }, [month, yearStatements, currentMonthStatements, toDisplay]);

  const withdrawalsPeriod = useMemo(() => {
    const rows = month === "all" ? yearStatements : currentMonthStatements;
    return sumConverted(rows, (s) => s.withdrawals, toDisplay);
  }, [month, yearStatements, currentMonthStatements, toDisplay]);

  // --- Current portfolio value ---
  const currentValueDisplay = useMemo(() => {
    return sumConverted(focusStatements, (s) => s.ending_value, toDisplay);
  }, [focusStatements, toDisplay]);

  // --- Monthly total return (account change; includes deposits/withdrawals in $) ---
  const monthBeginning = useMemo(
    () => sumConverted(currentMonthStatements, (s) => s.beginning_value, toDisplay),
    [currentMonthStatements, toDisplay]
  );
  const monthEnding = useMemo(
    () => sumConverted(currentMonthStatements, (s) => s.ending_value, toDisplay),
    [currentMonthStatements, toDisplay]
  );
  const monthReturnAbs = monthEnding - monthBeginning;
  const monthReturnPct =
    monthBeginning && monthBeginning !== 0 ? (monthReturnAbs / monthBeginning) * 100 : 0;

  // --- YTD total return ---
  // Beginning = sum of (first statement per broker, in the year). Ending = sum of last per broker.
  const firstPerBrokerOfYear = useMemo(() => {
    const acc = new Map<string, StatementRow>();
    for (const s of yearStatements) {
      const key = s.broker_id ?? "__nobroker";
      const cur = acc.get(key);
      if (!cur || (s.month ?? 99) < (cur.month ?? 99)) acc.set(key, s);
    }
    return Array.from(acc.values());
  }, [yearStatements]);
  const lastPerBrokerOfYear = useMemo(() => {
    const acc = new Map<string, StatementRow>();
    for (const s of yearStatements) {
      const key = s.broker_id ?? "__nobroker";
      const cur = acc.get(key);
      if (!cur || (s.month ?? -1) > (cur.month ?? -1)) acc.set(key, s);
    }
    return Array.from(acc.values());
  }, [yearStatements]);

  const ytdBeginning = useMemo(
    () => sumConverted(firstPerBrokerOfYear, (s) => s.beginning_value, toDisplay),
    [firstPerBrokerOfYear, toDisplay]
  );
  const ytdEnding = useMemo(
    () => sumConverted(lastPerBrokerOfYear, (s) => s.ending_value, toDisplay),
    [lastPerBrokerOfYear, toDisplay]
  );
  const ytdAbs = ytdEnding - ytdBeginning;
  const ytdPct = ytdBeginning && ytdBeginning !== 0 ? (ytdAbs / ytdBeginning) * 100 : 0;

  // --- Net investment return (market only, excludes cash flows) ---
  const netMonthAbs = useMemo(() => {
    let sum = 0;
    for (const s of currentMonthStatements) {
      const v = toDisplay(netInvestmentReturnNative(s), s);
      if (v != null) sum += v;
    }
    return sum;
  }, [currentMonthStatements, toDisplay]);
  const netMonthPct =
    monthBeginning && monthBeginning !== 0 ? (netMonthAbs / monthBeginning) * 100 : 0;

  const netYtdAbs = useMemo(() => {
    let sum = 0;
    for (const s of yearStatements) {
      const v = toDisplay(netInvestmentReturnNative(s), s);
      if (v != null) sum += v;
    }
    return sum;
  }, [yearStatements, toDisplay]);
  const netYtdPct =
    ytdBeginning && ytdBeginning !== 0 ? (netYtdAbs / ytdBeginning) * 100 : 0;

  // --- Dividends ---
  const divMonth = useMemo(
    () => sumConverted(currentMonthStatements, (s) => s.dividends, toDisplay),
    [currentMonthStatements, toDisplay]
  );
  const divYtd = useMemo(
    () => sumConverted(yearStatements, (s) => s.dividends, toDisplay),
    [yearStatements, toDisplay]
  );

  // --- Evolution (monthly ending value, summed across brokers, converted) ---
  const evolutionData = useMemo(() => {
    const src = month === "all" ? brokerFilteredStatements : yearStatements;
    const byPeriod = new Map<PeriodKey, { label: string; value: number; year?: number; month?: number }>();
    for (const s of src) {
      const key = periodKey(s);
      const v = toDisplay(s.ending_value, s) ?? 0;
      const cur = byPeriod.get(key);
      if (cur) {
        cur.value += v;
      } else {
        const label =
          s.month != null
            ? `${monthName(s.month, lang).slice(0, 3)} ${String(s.year).slice(2)}`
            : (s.period_end ?? "");
        byPeriod.set(key, { label, value: v, year: s.year ?? undefined, month: s.month ?? undefined });
      }
    }
    // Sort chronologically
    return Array.from(byPeriod.entries())
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([, v]) => ({ label: v.label, value: demoScale(v.value) ?? 0 }));
  }, [brokerFilteredStatements, yearStatements, month, lang, toDisplay]);

  // --- Holdings / composition for the focus period ---
  const focusStatementIds = useMemo(() => new Set(focusStatements.map((s) => s.id)), [focusStatements]);
  const focusHoldingsRaw = useMemo(
    () => holdings.filter((h) => focusStatementIds.has(h.statement_id)),
    [holdings, focusStatementIds]
  );

  // Convert holdings to display currency using their statement's fx_to_usd.
  const stmtById = useMemo(() => {
    const m = new Map<string, StatementRow>();
    for (const s of statements) m.set(s.id, s);
    return m;
  }, [statements]);

  const focusHoldings = useMemo(() => {
    return focusHoldingsRaw.map((h) => {
      const s = stmtById.get(h.statement_id);
      if (!s) return h;
      return {
        ...h,
        price: s ? toDisplay(h.price, s) : h.price,
        market_value: s ? toDisplay(h.market_value, s) : h.market_value,
        cost_basis: s ? toDisplay(h.cost_basis, s) : h.cost_basis,
        unrealized_gl: s ? toDisplay(h.unrealized_gl, s) : h.unrealized_gl,
      };
    });
  }, [focusHoldingsRaw, stmtById, toDisplay]);

  const compositionData = useMemo(() => {
    const buckets: Record<string, number> = {};
    for (const h of focusHoldings) {
      const type =
        h.asset_type && ["ETF", "Equity", "Cash", "Bond", "Other"].includes(h.asset_type)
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
    // Sum dividends per month in the year across selected brokers
    const byMonth = new Map<number, number>();
    for (const s of yearStatements) {
      if (s.month == null) continue;
      const v = toDisplay(s.dividends, s) ?? 0;
      byMonth.set(s.month, (byMonth.get(s.month) ?? 0) + v);
    }
    return Array.from(byMonth.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([m, v]) => ({ label: monthName(m, lang).slice(0, 3), value: demoScale(v) ?? 0 }));
  }, [yearStatements, lang, toDisplay]);

  const focusTransactions = useMemo(() => {
    const ids = new Set(
      month === "all" ? yearStatements.map((s) => s.id) : currentMonthStatements.map((s) => s.id)
    );
    // Transactions are left in their native currency — show a column with currency badge.
    // For simple numeric columns, convert using their statement's rate.
    return transactions
      .filter((x) => ids.has(x.statement_id))
      .map((x) => {
        const s = stmtById.get(x.statement_id);
        if (!s) return x;
        return {
          ...x,
          amount: toDisplay(x.amount, s),
          price: toDisplay(x.price, s),
          realized_gl: toDisplay(x.realized_gl, s),
        };
      });
  }, [transactions, yearStatements, currentMonthStatements, month, stmtById, toDisplay]);

  const hasData = statements.length > 0;
  const isAnnual = month === "all";
  const cashFlowPeriodHint = isAnnual ? t("cashFlowPeriodYear") : t("cashFlowPeriodMonth");

  // --- Broker filter helpers ---
  function toggleBroker(id: string) {
    setSelectedBrokerIds((prev) => {
      // From "all brokers", one click isolates that broker (intuitive drill-down).
      if (prev == null) {
        return new Set([id]);
      }
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      if (next.size === 0) return new Set(); // empty = show nothing
      if (next.size === brokers.length) return null; // all = collapse back to null
      return next;
    });
  }
  function selectAllBrokers() {
    setSelectedBrokerIds(null);
  }
  const isBrokerActive = (id: string) => selectedBrokerIds == null || selectedBrokerIds.has(id);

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
            {client.account_number ? client.account_number : "—"}
            {brokers.length > 0 && (
              <>
                {" · "}
                {brokers.length === 1
                  ? brokers[0].name
                  : `${brokers.length} ${t("brokers").toLowerCase()}`}
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-end text-sm">
          <div>
            <label className="block text-xs text-slate-500">{t("currency")}</label>
            <select
              className="input"
              value={displayCcy}
              onChange={(e) => setDisplayCcy(e.target.value as Currency)}
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c} value={c}>{CURRENCY_LABEL[c]}</option>
              ))}
            </select>
            {latestFxToUsd[displayCcy] == null && displayCcy !== "USD" && (
              <p className="text-xs text-amber-600 mt-1">{t("fxUnavailable")}</p>
            )}
          </div>
          <div>
            <label className="block text-xs text-slate-500">{t("year")}</label>
            <select
              className="input"
              value={year}
              onChange={(e) => { setYear(Number(e.target.value)); setMonth("all"); }}
            >
              {availableYears.length === 0 && <option value={latestYear}>{latestYear}</option>}
              {availableYears.map((y) => (<option key={y} value={y}>{y}</option>))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500">{t("month")}</label>
            <select
              className="input"
              value={month === "all" ? "all" : String(month)}
              onChange={(e) => setMonth(e.target.value === "all" ? "all" : Number(e.target.value))}
            >
              <option value="all">{t("annual")}</option>
              {Array.from(new Set(yearStatements.map((s) => s.month).filter((m): m is number => m != null)))
                .sort((a, b) => a - b)
                .map((m) => (
                  <option key={m} value={m}>{monthName(m, lang)}</option>
                ))}
            </select>
          </div>
        </div>
      </div>

      {/* Broker chips */}
      {brokers.length > 1 && (
        <div className="card">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 mr-1">{t("brokers")}:</span>
            <button
              type="button"
              className={`px-3 py-1 rounded-full text-xs border ${
                selectedBrokerIds == null
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-300 hover:border-slate-500"
              }`}
              onClick={selectAllBrokers}
            >
              {t("allBrokers")}
            </button>
            {brokers.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`px-3 py-1 rounded-full text-xs border ${
                  isBrokerActive(b.id) && selectedBrokerIds != null
                    ? "bg-brand-600 text-white border-brand-600"
                    : isBrokerActive(b.id)
                    ? "bg-white text-slate-700 border-slate-300 hover:border-slate-500"
                    : "bg-slate-100 text-slate-400 border-slate-200 hover:border-slate-400"
                }`}
                onClick={() => toggleBroker(b.id)}
              >
                {b.name}
                <span className="ml-1 opacity-60">({b.default_currency})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {!hasData ? (
        <div className="card text-slate-500">{t("noData")}</div>
      ) : (
        <>
          {/* Investment performance (net of cash flows in meaning) */}
          <div>
            <h2 className="text-sm font-semibold text-slate-600 mb-2">{t("metricsNetTitle")}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <MetricCard
                label={t("currentValue")}
                value={fmtMoney(currentValueDisplay, displayCcy)}
              />
              {!isAnnual && (
                <MetricCard
                  label={t("netMonthReturn")}
                  hint={t("netReturnHint")}
                  value={fmtMoney(netMonthAbs, displayCcy)}
                  delta={fmtPct(netMonthPct)}
                  positive={netMonthAbs >= 0}
                />
              )}
              {isAnnual && (
                <MetricCard
                  label={t("netYtdReturn")}
                  hint={t("netReturnHint")}
                  value={fmtMoney(netYtdAbs, displayCcy)}
                  delta={fmtPct(netYtdPct)}
                  positive={netYtdAbs >= 0}
                />
              )}
              {!isAnnual && (
                <MetricCard label={t("dividendsMonth")} value={fmtMoney(divMonth, displayCcy)} positive={true} />
              )}
              {isAnnual && (
                <MetricCard label={t("dividendsYtd")} value={fmtMoney(divYtd, displayCcy)} positive={true} />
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
                  value={fmtMoney(monthReturnAbs, displayCcy)}
                  delta={fmtPct(monthReturnPct)}
                  positive={monthReturnAbs >= 0}
                />
              )}
              {isAnnual && (
                <MetricCard
                  label={t("ytdReturn")}
                  hint={t("totalReturnHint")}
                  value={fmtMoney(ytdAbs, displayCcy)}
                  delta={fmtPct(ytdPct)}
                  positive={ytdAbs >= 0}
                />
              )}
              <MetricCard label={t("deposits")} hint={cashFlowPeriodHint} value={fmtMoney(depositsPeriod, displayCcy)} />
              <MetricCard label={t("withdrawals")} hint={cashFlowPeriodHint} value={fmtMoney(withdrawalsPeriod, displayCcy)} />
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
              currency={displayCcy}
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
            <TransactionsTable transactions={focusTransactions} currency={displayCcy} />
          </div>
        </>
      )}
    </div>
  );
}
