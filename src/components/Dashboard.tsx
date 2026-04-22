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
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Hero / Header */}
      <div className="card-hero">
        {/* Pill accents */}
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: .24 }} aria-hidden>
          <div style={{ position: "absolute", width: 360, height: 44, background: "#2BA6EE", borderRadius: 999, top: -20, right: -40, transform: "rotate(-45deg)" }} />
          <div style={{ position: "absolute", width: 280, height: 44, background: "#2DB3A8", borderRadius: 999, top: 60, right: -80, transform: "rotate(-45deg)" }} />
          <div style={{ position: "absolute", width: 220, height: 44, background: "#6CC3F5", borderRadius: 999, top: 140, right: -20, transform: "rotate(-45deg)" }} />
        </div>

        <div style={{ position: "relative", padding: "26px 30px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 20 }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#9FB6D6" }}>
                <div className="eyebrow" style={{ color: "#9FB6D6" }}>{t("overview")}</div>
                {adminBadge && (
                  <span style={{ background: "rgba(255,183,77,0.18)", color: "#FFD28A", border: "1px solid rgba(255,183,77,0.3)", borderRadius: 999, padding: "2px 10px", fontSize: 10, textTransform: "uppercase", letterSpacing: ".09em", fontWeight: 600 }}>
                    Admin preview
                  </span>
                )}
              </div>
              <h1 style={{ fontFamily: "var(--f-serif)", fontSize: 44, lineHeight: 1, marginTop: 8, letterSpacing: "-0.015em", color: "#fff", margin: "8px 0 0" }}>
                {client.full_name}
              </h1>
              <p style={{ marginTop: 6, color: "#9FB6D6", fontSize: 13 }}>
                {client.account_number ? client.account_number : "—"}
                {brokers.length > 0 && <> · {selectedBrokerLabel}</>}
              </p>
            </div>

            {/* Filters */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, minWidth: 340 }}>
              {[
                {
                  label: t("currency"),
                  value: displayCcy,
                  onChange: (v: string) => setDisplayCcy(v as Currency),
                  options: SUPPORTED_CURRENCIES.map((c) => ({ value: c, label: CURRENCY_LABEL[c] })),
                },
                {
                  label: t("year"),
                  value: String(year),
                  onChange: (v: string) => { setYear(Number(v)); setMonth("all"); },
                  options: (availableYears.length === 0 ? [latestYear] : availableYears).map((y) => ({ value: String(y), label: String(y) })),
                },
                {
                  label: t("month"),
                  value: month === "all" ? "all" : String(month),
                  onChange: (v: string) => setMonth(v === "all" ? "all" : Number(v)),
                  options: [
                    { value: "all", label: t("annual") },
                    ...Array.from(new Set(yearStatements.map((s) => s.month).filter((m): m is number => m != null)))
                      .sort((a, b) => a - b)
                      .map((m) => ({ value: String(m), label: monthName(m, lang) })),
                  ],
                },
              ].map((f, i) => (
                <div key={i}>
                  <div style={{ color: "#9FB6D6", fontSize: 10, textTransform: "uppercase", letterSpacing: ".09em", marginBottom: 3, fontWeight: 600 }}>{f.label}</div>
                  <select
                    value={f.value}
                    onChange={(e) => f.onChange(e.target.value)}
                    style={{ width: "100%", background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", borderRadius: 9, padding: "7px 10px", fontSize: 13, fontWeight: 500, color: "#fff", fontFamily: "var(--f-sans)", cursor: "pointer", outline: "none" }}
                  >
                    {f.options.map((o) => <option key={o.value} value={o.value} style={{ background: "var(--navy-800)", color: "#fff" }}>{o.label}</option>)}
                  </select>
                </div>
              ))}
              {latestFxToUsd[displayCcy] == null && displayCcy !== "USD" && (
                <p style={{ gridColumn: "1 / -1", marginTop: 4, fontSize: 11, color: "#FFD28A" }}>{t("fxUnavailable")}</p>
              )}
            </div>
          </div>

          {/* Key metrics */}
          <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr 1fr", gap: 24, marginTop: 26, alignItems: "end" }}>
            <div>
              <div className="eyebrow" style={{ color: "#9FB6D6" }}>{t("currentValue")}</div>
              <div style={{ fontFamily: "var(--f-serif)", fontSize: 52, lineHeight: 1, letterSpacing: "-0.02em", marginTop: 4, color: "#fff" }} className="tnum">
                {fmtMoney(currentValueDisplay, displayCcy)}
              </div>
            </div>
            {(() => {
              const pct = isAnnual ? netYtdPct : netMonthPct;
              const abs = isAnnual ? netYtdAbs : netMonthAbs;
              const pos = (pct ?? abs) >= 0;
              return (
                <div style={{ padding: "8px 12px", background: pos ? "rgba(14,159,110,0.14)" : "rgba(215,38,61,0.14)", border: `1px solid ${pos ? "rgba(59,199,181,0.3)" : "rgba(215,38,61,0.3)"}`, borderRadius: 10 }}>
                  <div className="eyebrow" style={{ color: "#9FB6D6" }}>{isAnnual ? t("netYtdReturn") : t("netMonthReturn")}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 18, fontWeight: 600, marginTop: 4, color: pos ? "#6FE0C4" : "#FF8A99" }} className="tnum">
                    <span>{pos ? "▲" : "▼"}</span>
                    <span>{pct != null ? fmtPct(pct) : fmtMoney(abs, displayCcy)}</span>
                    {pct != null && <span style={{ fontSize: 13, fontWeight: 400, opacity: .75 }}>· {fmtMoney(abs, displayCcy)}</span>}
                  </div>
                </div>
              );
            })()}
            <div>
              <div className="eyebrow" style={{ color: "#9FB6D6" }}>{t("annualizedReturn")}</div>
              <div style={{ fontSize: 22, fontWeight: 600, marginTop: 4, color: annualizedPct == null ? "rgba(255,255,255,0.5)" : annualizedPct >= 0 ? "#6FE0C4" : "#FF8A99" }} className="tnum">
                {annualizedPct != null ? fmtPct(annualizedPct) : "—"}
              </div>
            </div>
          </div>

          {/* Broker chips */}
          {brokers.length > 1 && (
            <div style={{ marginTop: 22, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <span className="eyebrow" style={{ color: "#9FB6D6", marginRight: 4 }}>{t("brokers")}</span>
              <button
                type="button"
                onClick={selectAllBrokers}
                style={{
                  borderRadius: 999, border: "1px solid", padding: "4px 12px", fontSize: 12, fontWeight: 500, cursor: "pointer", fontFamily: "var(--f-sans)",
                  background: selectedBrokerIds == null ? "#fff" : "rgba(255,255,255,0.1)",
                  color: selectedBrokerIds == null ? "var(--navy-900)" : "#fff",
                  borderColor: selectedBrokerIds == null ? "#fff" : "rgba(255,255,255,0.3)",
                }}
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
                    onClick={() => toggleBroker(b.id)}
                    style={{
                      borderRadius: 999, border: "1px solid", padding: "4px 12px", fontSize: 12, fontWeight: 500, cursor: "pointer", fontFamily: "var(--f-sans)",
                      background: active ? "#fff" : "rgba(255,255,255,0.1)",
                      color: active ? "var(--navy-900)" : visible ? "#fff" : "rgba(255,255,255,0.4)",
                      borderColor: active ? "#fff" : visible ? "rgba(255,255,255,0.3)" : "rgba(255,255,255,0.15)",
                    }}
                  >
                    {b.name} <span style={{ opacity: .7 }}>({b.default_currency})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {!hasData ? (
        <div className="card" style={{ padding: "20px 22px", color: "var(--ink-500)" }}>{t("noData")}</div>
      ) : (
        <>
          {/* ── Investment performance (market only, excludes cash flows) ── */}
          <div>
            <div className="section-title">{t("metricsNetTitle")}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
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
          <div className="card" style={{ padding: "24px 28px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 600, color: "var(--ink-900)" }}>{t("performanceTitle")}</h2>
                <p style={{ marginTop: 4, fontSize: 12.5, color: "var(--ink-500)", maxWidth: 480 }}>{t("performanceHint")}</p>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px 24px", textAlign: "right" }}>
                {[
                  { label: t("compoundedYtd"), value: compoundedYtdPct != null ? fmtPct(compoundedYtdPct) : "—", colored: true, v: compoundedYtdPct },
                  { label: t("annualizedReturn"), value: annualizedPct != null ? fmtPct(annualizedPct) : "—", colored: true, v: annualizedPct },
                  { label: t("positiveMonths"), value: `${positiveMonths}/${performanceData.length}`, colored: false, v: null },
                ].map((s, i) => (
                  <div key={i}>
                    <div className="stat-label">{s.label}</div>
                    <div style={{ marginTop: 2, fontSize: 17, fontWeight: 600, color: s.colored ? (s.v == null ? "var(--ink-300)" : s.v >= 0 ? "var(--pos)" : "var(--neg)") : "var(--ink-900)" }} className="tnum">
                      {s.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ marginTop: 16 }}>
              <PerformanceChart
                data={performanceData}
                monthlyLabel={t("monthlyReturnPct")}
                compoundLabel={t("compoundedYtd")}
              />
            </div>
            {adminBadge && unhealthyCount > 0 && (
              <div className="admin-banner" style={{ marginTop: 12 }}>
                {t("unhealthyStatementsNote")} ({unhealthyCount})
              </div>
            )}
            {(bestMonth || worstMonth) && performanceData.length > 0 && (
              <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                {bestMonth && (
                  <div style={{ padding: "10px 14px", borderRadius: 10, background: "var(--pos-bg)", border: "1px solid rgba(14,159,110,0.2)" }}>
                    <span className="eyebrow" style={{ color: "var(--pos)" }}>{t("bestMonth")}</span>
                    <span className="tnum" style={{ marginLeft: 10, color: "var(--pos)", fontWeight: 600 }}>{bestMonth.label} · {fmtPct(bestMonth.monthPct)}</span>
                  </div>
                )}
                {worstMonth && (
                  <div style={{ padding: "10px 14px", borderRadius: 10, background: "var(--neg-bg)", border: "1px solid rgba(215,38,61,0.2)" }}>
                    <span className="eyebrow" style={{ color: "var(--neg)" }}>{t("worstMonth")}</span>
                    <span className="tnum" style={{ marginLeft: 10, color: "var(--neg)", fontWeight: 600 }}>{worstMonth.label} · {fmtPct(worstMonth.monthPct)}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── Account total + cash flows ── */}
          <div>
            <div className="section-title">{t("metricsAccountTitle")}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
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
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 16 }}>
            <div className="card" style={{ padding: "24px 28px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <h2 style={{ fontSize: 16, fontWeight: 600, color: "var(--ink-900)" }}>{t("portfolioEvolution")}</h2>
                <span style={{ fontSize: 12, color: "var(--ink-400)" }}>{isAnnual ? t("annual") : monthName(month as number, lang)}</span>
              </div>
              <div style={{ marginTop: 12 }}>
                <EvolutionChart data={evolutionData} />
              </div>
            </div>
            <div className="card" style={{ padding: "24px 28px" }}>
              <h2 style={{ fontSize: 16, fontWeight: 600, color: "var(--ink-900)", marginBottom: 12 }}>{t("composition")}</h2>
              <CompositionChart data={compositionData} onSelect={setTypeFilter} selected={typeFilter} />
            </div>
          </div>

          {/* ── Holdings ── */}
          <div className="card" style={{ padding: "24px 28px" }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, color: "var(--ink-900)", marginBottom: 12 }}>{t("holdings")}</h2>
            <HoldingsTable
              holdings={focusHoldings}
              typeFilter={typeFilter}
              onTypeFilter={setTypeFilter}
              currency={displayCcy}
            />
          </div>

          {/* ── Dividends chart (incluye proyección para meses futuros) ── */}
          <div className="card" style={{ padding: "24px 28px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 600, color: "var(--ink-900)" }}>{t("dividendsIncome")}</h2>
                {dividendsRemainingProjected > 0 && (
                  <p style={{ marginTop: 4, fontSize: 12.5, color: "var(--ink-500)", maxWidth: 400 }}>{t("dividendsProjectionHint")}</p>
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px 24px", textAlign: "right" }}>
                <div>
                  <div className="stat-label">{t("dividendsYtdReceived")}</div>
                  <div style={{ marginTop: 2, fontSize: 17, fontWeight: 600, color: "var(--pos)" }} className="tnum">
                    {fmtMoney(dividendsYtdActual, displayCcy)}
                  </div>
                </div>
                {dividendsRemainingProjected > 0 && (
                  <div>
                    <div className="stat-label">{t("dividendsRemaining")}</div>
                    <div style={{ marginTop: 2, fontSize: 17, fontWeight: 600, color: "var(--teal-500)" }} className="tnum">
                      +{fmtMoney(dividendsRemainingProjected, displayCcy)}
                    </div>
                  </div>
                )}
                {dividendsRemainingProjected > 0 && (
                  <div>
                    <div className="stat-label">{t("dividendsTotalEstimate")}</div>
                    <div style={{ marginTop: 2, fontSize: 17, fontWeight: 600, color: "var(--ink-900)" }} className="tnum">
                      {fmtMoney(dividendsYtdActual + dividendsRemainingProjected, displayCcy)}
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div style={{ marginTop: 16 }}>
              <DividendsChart
                data={dividendBars}
                actualLabel={t("dividendsActual")}
                projectedLabel={t("dividendsProjected")}
                currency={displayCcy}
              />
            </div>
          </div>

          {/* ── Transactions ── */}
          <div className="card" style={{ padding: "24px 28px" }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, color: "var(--ink-900)", marginBottom: 12 }}>{t("transactions")}</h2>
            <TransactionsTable transactions={focusTransactions} currency={displayCcy} />
          </div>
        </>
      )}
    </div>
  );
}
