"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { demoScale } from "@/lib/demoScale";
import { fmtMoney, fmtPct, monthName, safeReturnPct, isPlausibleBeginning } from "@/lib/format";
import {
  SUPPORTED_CURRENCIES,
  CURRENCY_LABEL,
  convertNativeToDisplay,
  type Currency,
} from "@/lib/currency";
import MetricCard from "./MetricCard";
import EvolutionChart from "./EvolutionChart";
import CompositionChart from "./CompositionChart";
import DividendsChart, { type DividendBar } from "./DividendsChart";
import PerformanceChart, { type PerformancePoint } from "./PerformanceChart";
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

  // --- Per-statement health map: flags rows where beginning_value looks
  //     corrupted (typical cause: PDF mis-extraction -> $1.10 instead of
  //     $1M). These rows still contribute their $ values to current-value
  //     totals, but are EXCLUDED from any % denominator so one bad row
  //     can't turn the dashboard into "+5,986,505%". -------------------
  const statementHealth = useMemo(() => {
    const m = new Map<string, { beg: number; end: number } | null>();
    for (const s of statements) {
      const beg = toDisplay(s.beginning_value, s);
      const end = toDisplay(s.ending_value, s);
      if (isPlausibleBeginning(beg, end) && beg != null) {
        m.set(s.id, { beg, end: end ?? 0 });
      } else {
        m.set(s.id, null);
      }
    }
    return m;
  }, [statements, toDisplay]);

  const isHealthy = (s: StatementRow) => statementHealth.get(s.id) != null;
  const unhealthyCount = useMemo(
    () => yearStatements.filter((s) => !isHealthy(s)).length,
    [yearStatements, statementHealth]
  );

  // --- Current portfolio value ---
  const currentValueDisplay = useMemo(() => {
    return sumConverted(focusStatements, (s) => s.ending_value, toDisplay);
  }, [focusStatements, toDisplay]);

  // --- Monthly total return (account change; includes deposits/withdrawals in $) ---
  // Only sums over healthy statements so a bad row doesn't skew the denominator.
  const monthBeginning = useMemo(
    () => sumConverted(currentMonthStatements.filter(isHealthy), (s) => s.beginning_value, toDisplay),
    [currentMonthStatements, toDisplay, statementHealth]
  );
  const monthEnding = useMemo(
    () => sumConverted(currentMonthStatements.filter(isHealthy), (s) => s.ending_value, toDisplay),
    [currentMonthStatements, toDisplay, statementHealth]
  );
  const monthReturnAbs = monthEnding - monthBeginning;
  const monthReturnPct = safeReturnPct(monthReturnAbs, monthBeginning, monthEnding);

  // --- YTD total return ---
  // Beginning = sum of (first HEALTHY statement per broker, in the year).
  // Ending = sum of last HEALTHY per broker (falls back to last otherwise).
  const firstPerBrokerOfYear = useMemo(() => {
    const acc = new Map<string, StatementRow>();
    for (const s of yearStatements) {
      if (!isHealthy(s)) continue;
      const key = s.broker_id ?? "__nobroker";
      const cur = acc.get(key);
      if (!cur || (s.month ?? 99) < (cur.month ?? 99)) acc.set(key, s);
    }
    return Array.from(acc.values());
  }, [yearStatements, statementHealth]);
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
  const ytdPct = safeReturnPct(ytdAbs, ytdBeginning, ytdEnding);

  // --- Net investment return (market only, excludes cash flows) ---
  const netMonthAbs = useMemo(() => {
    let sum = 0;
    for (const s of currentMonthStatements) {
      if (!isHealthy(s)) continue; // skip corrupted rows from dollar totals too
      const v = toDisplay(netInvestmentReturnNative(s), s);
      if (v != null) sum += v;
    }
    return sum;
  }, [currentMonthStatements, toDisplay, statementHealth]);
  const netMonthPct = safeReturnPct(netMonthAbs, monthBeginning, monthEnding);

  const netYtdAbs = useMemo(() => {
    let sum = 0;
    for (const s of yearStatements) {
      if (!isHealthy(s)) continue;
      const v = toDisplay(netInvestmentReturnNative(s), s);
      if (v != null) sum += v;
    }
    return sum;
  }, [yearStatements, toDisplay, statementHealth]);
  const netYtdPct = safeReturnPct(netYtdAbs, ytdBeginning, ytdEnding);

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

  // ---------------------------------------------------------------------
  // Performance (%): per-month net return across selected brokers, plus
  // compounded YTD. Handles multi-currency by converting to display ccy
  // for both numerator (net return) and denominator (beginning value).
  //
  // Corrupted statements (see statementHealth) are excluded from BOTH
  // sides of the ratio, so a single mis-extracted beginning_value cannot
  // turn a 5% YTD into "+5,986,505%".
  // ---------------------------------------------------------------------
  const performanceData: PerformancePoint[] = useMemo(() => {
    // Group by month, summing only healthy statements.
    type Agg = { net: number; beg: number; end: number };
    const byMonth = new Map<number, Agg>();
    for (const s of yearStatements) {
      if (s.month == null) continue;
      if (!isHealthy(s)) continue;
      const net = toDisplay(netInvestmentReturnNative(s), s);
      const beg = toDisplay(s.beginning_value, s);
      const end = toDisplay(s.ending_value, s);
      const cur = byMonth.get(s.month) ?? { net: 0, beg: 0, end: 0 };
      if (net != null && Number.isFinite(net)) cur.net += net;
      if (beg != null && Number.isFinite(beg)) cur.beg += beg;
      if (end != null && Number.isFinite(end)) cur.end += end;
      byMonth.set(s.month, cur);
    }

    const months = Array.from(byMonth.entries()).sort((a, b) => a[0] - b[0]);
    const out: PerformancePoint[] = [];
    let compound = 1; // multiplicative accumulator over VALID months only
    for (const [m, agg] of months) {
      const pct = safeReturnPct(agg.net, agg.beg, agg.end, { maxPct: 200 });
      if (pct == null) continue; // skip garbage months entirely
      compound *= 1 + pct / 100;
      out.push({
        label: `${monthName(m, lang).slice(0, 3)} ${String(year).slice(2)}`,
        monthPct: pct,
        cumulativePct: (compound - 1) * 100,
      });
    }
    return out;
  }, [yearStatements, year, lang, toDisplay, statementHealth]);

  // Annualized YTD: compound monthly returns, project to 12 months.
  const { annualizedPct, compoundedYtdPct, positiveMonths, bestMonth, worstMonth } = useMemo(() => {
    if (performanceData.length === 0) {
      return {
        annualizedPct: null as number | null,
        compoundedYtdPct: null as number | null,
        positiveMonths: 0,
        bestMonth: null as PerformancePoint | null,
        worstMonth: null as PerformancePoint | null,
      };
    }
    const last = performanceData[performanceData.length - 1];
    const months = performanceData.length;
    const growth = 1 + last.cumulativePct / 100;
    const annual = growth > 0 ? Math.pow(growth, 12 / months) - 1 : null;
    let pos = 0;
    let best = performanceData[0];
    let worst = performanceData[0];
    for (const p of performanceData) {
      if (p.monthPct > 0) pos += 1;
      if (p.monthPct > best.monthPct) best = p;
      if (p.monthPct < worst.monthPct) worst = p;
    }
    return {
      annualizedPct: annual != null ? annual * 100 : null,
      compoundedYtdPct: last.cumulativePct,
      positiveMonths: pos,
      bestMonth: best,
      worstMonth: worst,
    };
  }, [performanceData]);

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

  // Dividends: actual (observed) + projected (for the rest of the year).
  // Projection method:
  //   1) preferred → sum of est_annual_income of the latest holdings PER BROKER
  //      divided by 12, applied to each remaining month;
  //   2) fallback   → monthly run-rate = YTD dividends / months_with_data,
  //      applied to each remaining month.
  // The split is per-broker so if one broker has est_annual_income and the
  // other doesn't, each is projected with its best available source.
  const { dividendBars, dividendsYtdActual, dividendsRemainingProjected } = useMemo(() => {
    const isCurrentYear = year === new Date().getFullYear();
    const currentMonthNow = new Date().getMonth() + 1; // 1..12
    // Last month for which we ALREADY have statements (so we project AFTER that).
    const monthsWithData = Array.from(
      new Set(yearStatements.map((s) => s.month).filter((m): m is number => m != null))
    ).sort((a, b) => a - b);
    const lastMonthWithData = monthsWithData.length ? monthsWithData[monthsWithData.length - 1] : 0;
    // For current year we project past both "now" and the last data month.
    const startProjectMonth = isCurrentYear
      ? Math.max(lastMonthWithData, currentMonthNow - 1) + 1
      : lastMonthWithData + 1;

    // 1. Observed dividends by month (display ccy, across selected brokers).
    const actualByMonth = new Map<number, number>();
    for (const s of yearStatements) {
      if (s.month == null) continue;
      const v = toDisplay(s.dividends, s) ?? 0;
      actualByMonth.set(s.month, (actualByMonth.get(s.month) ?? 0) + v);
    }
    const ytdActual = Array.from(actualByMonth.values()).reduce((a, b) => a + b, 0);

    // 2. Monthly projection per broker.
    //    Per broker, pick the most recent statement of the YEAR (so projection
    //    reflects the latest holdings for that broker). If that statement's
    //    holdings provide est_annual_income, use it. Otherwise use run-rate.
    const perBrokerMonthly = new Map<string, number>();
    // Run-rate fallback baseline (display ccy): avg of observed months.
    const runRateFallback = monthsWithData.length ? ytdActual / monthsWithData.length : 0;

    const brokerLatestStmt = new Map<string, StatementRow>();
    for (const s of yearStatements) {
      const key = s.broker_id ?? "__nobroker";
      const cur = brokerLatestStmt.get(key);
      if (!cur || (s.month ?? -1) > (cur.month ?? -1)) brokerLatestStmt.set(key, s);
    }

    const brokerKeysInView = Array.from(brokerLatestStmt.keys());
    for (const key of brokerKeysInView) {
      const stmt = brokerLatestStmt.get(key)!;
      // Holdings for this statement → sum est_annual_income, convert to display.
      const hs = holdings.filter((h) => h.statement_id === stmt.id);
      const nativeAnnual = hs.reduce((acc, h) => {
        const v = h.est_annual_income;
        return acc + (v != null && Number.isFinite(Number(v)) ? Number(v) : 0);
      }, 0);
      let monthly: number;
      if (nativeAnnual > 0) {
        const displayAnnual = toDisplay(nativeAnnual, stmt) ?? 0;
        monthly = displayAnnual / 12;
      } else {
        // Distribute the run-rate fallback across brokers in proportion to
        // this broker's share of observed YTD dividends.
        const brokerYtd = yearStatements
          .filter((s) => (s.broker_id ?? "__nobroker") === key)
          .reduce((acc, s) => acc + (toDisplay(s.dividends, s) ?? 0), 0);
        const share = ytdActual > 0 ? brokerYtd / ytdActual : 1 / Math.max(brokerKeysInView.length, 1);
        monthly = runRateFallback * share;
      }
      perBrokerMonthly.set(key, monthly);
    }

    const projectedMonthly = Array.from(perBrokerMonthly.values()).reduce((a, b) => a + b, 0);

    // 3. Build the bar series: months 1..12 for the selected year; actual
    //    where we have data, projected for months > lastMonthWithData (in
    //    past years we never project).
    const bars: DividendBar[] = [];
    const canProject = isCurrentYear && projectedMonthly > 0;
    let projectedTotal = 0;
    for (let m = 1; m <= 12; m++) {
      const actual = actualByMonth.get(m);
      if (actual != null && actual !== 0) {
        bars.push({
          label: monthName(m, lang).slice(0, 3),
          value: demoScale(actual) ?? 0,
        });
      } else if (canProject && m >= startProjectMonth) {
        projectedTotal += projectedMonthly;
        bars.push({
          label: monthName(m, lang).slice(0, 3),
          value: demoScale(projectedMonthly) ?? 0,
          projected: true,
        });
      } else if (actual != null) {
        // month observed with $0 received
        bars.push({ label: monthName(m, lang).slice(0, 3), value: 0 });
      }
      // else: month is in a past year with no data — skip entirely.
    }

    return {
      dividendBars: bars,
      dividendsYtdActual: ytdActual,
      dividendsRemainingProjected: projectedTotal,
    };
  }, [yearStatements, holdings, lang, toDisplay, year]);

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
  const selectedBrokerLabel = useMemo(() => {
    if (selectedBrokerIds == null) return t("allBrokers");
    if (selectedBrokerIds.size === 1) {
      const id = Array.from(selectedBrokerIds)[0];
      return brokers.find((b) => b.id === id)?.name ?? t("broker");
    }
    return `${selectedBrokerIds.size} ${t("brokers").toLowerCase()}`;
  }, [selectedBrokerIds, brokers, t]);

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
    <div className="space-y-8">
      {/* Hero / Header */}
      <div className="card-hero">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-white/70">
              {t("overview")}
              {adminBadge && (
                <span className="ml-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] tracking-normal">
                  Admin preview
                </span>
              )}
            </div>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">{client.full_name}</h1>
            <p className="mt-1 text-sm text-white/75">
              {client.account_number ? client.account_number : "—"}
              {brokers.length > 0 && (
                <>
                  {" · "}
                  {selectedBrokerLabel}
                </>
              )}
            </p>
            <div className="mt-6 flex flex-wrap items-end gap-8">
              <div>
                <div className="text-xs uppercase tracking-wider text-white/70">{t("currentValue")}</div>
                <div className="mt-1 text-4xl font-semibold tracking-tight">
                  {fmtMoney(currentValueDisplay, displayCcy)}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-white/70">
                  {isAnnual ? t("netYtdReturn") : t("netMonthReturn")}
                </div>
                {(() => {
                  const pct = isAnnual ? netYtdPct : netMonthPct;
                  const abs = isAnnual ? netYtdAbs : netMonthAbs;
                  const positive = (pct ?? abs) >= 0;
                  return (
                    <div
                      className={`mt-1 inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${
                        positive ? "bg-emerald-400/25 text-emerald-100" : "bg-red-400/25 text-red-100"
                      }`}
                    >
                      <span aria-hidden>{positive ? "▲" : "▼"}</span>
                      {pct != null ? fmtPct(pct) : fmtMoney(abs, displayCcy)}
                      {pct != null && (
                        <span className="text-white/75">· {fmtMoney(abs, displayCcy)}</span>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-white/70">{t("annualizedReturn")}</div>
                <div
                  className={`mt-1 text-2xl font-semibold tracking-tight ${
                    annualizedPct == null
                      ? "text-white/70"
                      : annualizedPct >= 0
                      ? "text-emerald-200"
                      : "text-red-200"
                  }`}
                >
                  {annualizedPct != null ? fmtPct(annualizedPct) : "—"}
                </div>
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-3 gap-2 text-xs text-slate-900 sm:min-w-[360px]">
            <div>
              <label className="block text-[10px] font-medium uppercase tracking-wider text-white/70">
                {t("currency")}
              </label>
              <select
                className="mt-1 w-full rounded-md border border-white/20 bg-white/90 px-2.5 py-1.5 text-sm text-slate-900 backdrop-blur focus:outline-none focus:ring-2 focus:ring-white/50"
                value={displayCcy}
                onChange={(e) => setDisplayCcy(e.target.value as Currency)}
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c} value={c}>{CURRENCY_LABEL[c]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-medium uppercase tracking-wider text-white/70">
                {t("year")}
              </label>
              <select
                className="mt-1 w-full rounded-md border border-white/20 bg-white/90 px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-white/50"
                value={year}
                onChange={(e) => { setYear(Number(e.target.value)); setMonth("all"); }}
              >
                {availableYears.length === 0 && <option value={latestYear}>{latestYear}</option>}
                {availableYears.map((y) => (<option key={y} value={y}>{y}</option>))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-medium uppercase tracking-wider text-white/70">
                {t("month")}
              </label>
              <select
                className="mt-1 w-full rounded-md border border-white/20 bg-white/90 px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-white/50"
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
            {latestFxToUsd[displayCcy] == null && displayCcy !== "USD" && (
              <p className="col-span-3 mt-1 text-[11px] text-amber-200">{t("fxUnavailable")}</p>
            )}
          </div>
        </div>

        {/* Broker chips inside hero for tight layout */}
        {brokers.length > 1 && (
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-white/70 mr-1">
              {t("brokers")}
            </span>
            <button
              type="button"
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                selectedBrokerIds == null
                  ? "bg-white text-slate-900 border-white"
                  : "bg-white/10 text-white border-white/30 hover:bg-white/20"
              }`}
              onClick={selectAllBrokers}
            >
              {t("allBrokers")}
            </button>
            {brokers.map((b) => {
              const active = isBrokerActive(b.id) && selectedBrokerIds != null;
              const visible = isBrokerActive(b.id);
              return (
                <button
                  key={b.id}
                  type="button"
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-white text-slate-900 border-white"
                      : visible
                      ? "bg-white/10 text-white border-white/30 hover:bg-white/20"
                      : "bg-transparent text-white/50 border-white/20 hover:text-white/80"
                  }`}
                  onClick={() => toggleBroker(b.id)}
                >
                  {b.name}
                  <span className="ml-1 opacity-70">({b.default_currency})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!hasData ? (
        <div className="card text-slate-500">{t("noData")}</div>
      ) : (
        <>
          {/* ── Investment performance (market only, excludes cash flows) ── */}
          <div>
            <div className="section-title">{t("metricsNetTitle")}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <MetricCard
                label={t("currentValue")}
                value={fmtMoney(currentValueDisplay, displayCcy)}
                icon="$"
              />
              {!isAnnual && (
                <MetricCard
                  label={t("netMonthReturn")}
                  hint={t("netReturnHint")}
                  value={fmtMoney(netMonthAbs, displayCcy)}
                  delta={netMonthPct != null ? fmtPct(netMonthPct) : undefined}
                  positive={netMonthAbs >= 0}
                  icon="%"
                />
              )}
              {isAnnual && (
                <MetricCard
                  label={t("netYtdReturn")}
                  hint={t("netReturnHint")}
                  value={fmtMoney(netYtdAbs, displayCcy)}
                  delta={netYtdPct != null ? fmtPct(netYtdPct) : undefined}
                  positive={netYtdAbs >= 0}
                  icon="%"
                />
              )}
              {!isAnnual && (
                <MetricCard label={t("dividendsMonth")} value={fmtMoney(divMonth, displayCcy)} positive icon="◆" />
              )}
              {isAnnual && (
                <MetricCard label={t("dividendsYtd")} value={fmtMoney(divYtd, displayCcy)} positive icon="◆" />
              )}
            </div>
          </div>

          {/* ── Performance chart (monthly % + compounded + annualized) ── */}
          <div className="card">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{t("performanceTitle")}</h2>
                <p className="mt-1 text-xs text-slate-500 max-w-lg leading-snug">{t("performanceHint")}</p>
              </div>
              <div className="grid grid-cols-3 gap-3 sm:gap-6 text-right">
                <div>
                  <div className="stat-label">{t("compoundedYtd")}</div>
                  <div className={`mt-0.5 text-lg font-semibold tabular-nums ${
                    compoundedYtdPct == null
                      ? "text-slate-400"
                      : compoundedYtdPct >= 0
                      ? "text-emerald-600"
                      : "text-red-600"
                  }`}>
                    {compoundedYtdPct != null ? fmtPct(compoundedYtdPct) : "—"}
                  </div>
                </div>
                <div>
                  <div className="stat-label">{t("annualizedReturn")}</div>
                  <div className={`mt-0.5 text-lg font-semibold tabular-nums ${
                    annualizedPct == null
                      ? "text-slate-400"
                      : annualizedPct >= 0
                      ? "text-emerald-600"
                      : "text-red-600"
                  }`}>
                    {annualizedPct != null ? fmtPct(annualizedPct) : "—"}
                  </div>
                </div>
                <div>
                  <div className="stat-label">{t("positiveMonths")}</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
                    {positiveMonths}/{performanceData.length}
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-4">
              <PerformanceChart
                data={performanceData}
                monthlyLabel={t("monthlyReturnPct")}
                compoundLabel={t("compoundedYtd")}
              />
            </div>
            {adminBadge && unhealthyCount > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {t("unhealthyStatementsNote")} ({unhealthyCount})
              </div>
            )}
            {(bestMonth || worstMonth) && performanceData.length > 0 && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {bestMonth && (
                  <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 px-4 py-3 text-xs">
                    <span className="font-medium uppercase tracking-wider text-emerald-700">
                      {t("bestMonth")}
                    </span>
                    <span className="ml-2 text-slate-600">{bestMonth.label}</span>
                    <span className="ml-2 font-semibold text-emerald-700">{fmtPct(bestMonth.monthPct)}</span>
                  </div>
                )}
                {worstMonth && (
                  <div className="rounded-xl border border-red-100 bg-red-50/50 px-4 py-3 text-xs">
                    <span className="font-medium uppercase tracking-wider text-red-700">
                      {t("worstMonth")}
                    </span>
                    <span className="ml-2 text-slate-600">{worstMonth.label}</span>
                    <span className="ml-2 font-semibold text-red-700">{fmtPct(worstMonth.monthPct)}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── Account total + cash flows ── */}
          <div>
            <div className="section-title">{t("metricsAccountTitle")}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {!isAnnual && (
                <MetricCard
                  label={t("monthReturn")}
                  hint={t("totalReturnHint")}
                  value={fmtMoney(monthReturnAbs, displayCcy)}
                  delta={monthReturnPct != null ? fmtPct(monthReturnPct) : undefined}
                  positive={monthReturnAbs >= 0}
                  icon="Δ"
                />
              )}
              {isAnnual && (
                <MetricCard
                  label={t("ytdReturn")}
                  hint={t("totalReturnHint")}
                  value={fmtMoney(ytdAbs, displayCcy)}
                  delta={ytdPct != null ? fmtPct(ytdPct) : undefined}
                  positive={ytdAbs >= 0}
                  icon="Δ"
                />
              )}
              <MetricCard label={t("deposits")} hint={cashFlowPeriodHint} value={fmtMoney(depositsPeriod, displayCcy)} icon="↓" />
              <MetricCard label={t("withdrawals")} hint={cashFlowPeriodHint} value={fmtMoney(withdrawalsPeriod, displayCcy)} icon="↑" />
            </div>
          </div>

          {/* ── Evolution + composition ── */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="card lg:col-span-2">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">{t("portfolioEvolution")}</h2>
                <span className="text-xs text-slate-400">{isAnnual ? t("annual") : monthName(month as number, lang)}</span>
              </div>
              <div className="mt-3">
                <EvolutionChart data={evolutionData} />
              </div>
            </div>
            <div className="card">
              <h2 className="text-base font-semibold text-slate-900">{t("composition")}</h2>
              <div className="mt-3">
                <CompositionChart data={compositionData} onSelect={setTypeFilter} selected={typeFilter} />
              </div>
            </div>
          </div>

          {/* ── Holdings ── */}
          <div className="card">
            <h2 className="text-base font-semibold text-slate-900 mb-3">{t("holdings")}</h2>
            <HoldingsTable
              holdings={focusHoldings}
              typeFilter={typeFilter}
              onTypeFilter={setTypeFilter}
              currency={displayCcy}
            />
          </div>

          {/* ── Dividends chart (incluye proyección para meses futuros) ── */}
          <div className="card">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{t("dividendsIncome")}</h2>
                {dividendsRemainingProjected > 0 && (
                  <p className="mt-1 text-xs text-slate-500 max-w-md leading-snug">
                    {t("dividendsProjectionHint")}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3 sm:gap-6 text-right">
                <div>
                  <div className="stat-label">{t("dividendsYtdReceived")}</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-700">
                    {fmtMoney(dividendsYtdActual, displayCcy)}
                  </div>
                </div>
                {dividendsRemainingProjected > 0 && (
                  <div>
                    <div className="stat-label">{t("dividendsRemaining")}</div>
                    <div className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-500">
                      +{fmtMoney(dividendsRemainingProjected, displayCcy)}
                    </div>
                  </div>
                )}
                {dividendsRemainingProjected > 0 && (
                  <div>
                    <div className="stat-label">{t("dividendsTotalEstimate")}</div>
                    <div className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
                      {fmtMoney(dividendsYtdActual + dividendsRemainingProjected, displayCcy)}
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="mt-4">
              <DividendsChart
                data={dividendBars}
                actualLabel={t("dividendsActual")}
                projectedLabel={t("dividendsProjected")}
                currency={displayCcy}
              />
            </div>
          </div>

          {/* ── Transactions ── */}
          <div className="card">
            <h2 className="text-base font-semibold text-slate-900 mb-3">{t("transactions")}</h2>
            <TransactionsTable transactions={focusTransactions} currency={displayCcy} />
          </div>
        </>
      )}
    </div>
  );
}
