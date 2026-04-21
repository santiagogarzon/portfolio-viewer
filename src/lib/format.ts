import { demoScale } from "./demoScale";

/**
 * ARS tends to show up as very large numbers — drop fraction digits
 * for readability, and use es-AR grouping.
 */
function localeFor(currency: string): string {
  return currency === "ARS" ? "es-AR" : "en-US";
}
function fractionDigitsFor(currency: string, value: number): number {
  if (currency === "ARS") return 0;
  // Hide decimals on very large numbers even for USD/EUR
  return Math.abs(value) >= 100_000 ? 0 : 2;
}

/** Formats a raw DB amount with demo scaling applied. */
export function fmtMoney(n: number | null | undefined, currency = "USD") {
  const scaled = demoScale(n);
  if (scaled === null) return "—";
  return new Intl.NumberFormat(localeFor(currency), {
    style: "currency",
    currency,
    maximumFractionDigits: fractionDigitsFor(currency, scaled),
  }).format(scaled);
}

/** Format an amount that is already demo-scaled (e.g. chart tooltip when series values are scaled). */
export function fmtMoneyPlain(n: number | null | undefined, currency = "USD") {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat(localeFor(currency), {
    style: "currency",
    currency,
    maximumFractionDigits: fractionDigitsFor(currency, n),
  }).format(n);
}

export function fmtNumber(n: number | null | undefined, digits = 2) {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(n);
}

export function fmtPct(n: number | null | undefined, digits = 2) {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

/**
 * Returns a return-% that's safe to display, or null when the inputs
 * look corrupted. A typical cause is a statement where `beginning_value`
 * was mis-extracted (e.g. $1.10 instead of $1,000,000) — dividing the
 * dollar gain by that blows up to ±millions of %.
 *
 * Rules:
 *  - beginning must be positive and ≥ $1
 *  - beginning should be ≥ 5% of |ending| (weeds out mis-extractions)
 *  - resulting % must be within [-maxPct, maxPct]
 */
export function safeReturnPct(
  net: number | null | undefined,
  beginning: number | null | undefined,
  ending?: number | null | undefined,
  opts: { maxPct?: number } = {}
): number | null {
  const maxPct = opts.maxPct ?? 500;
  if (net == null || beginning == null) return null;
  if (!Number.isFinite(net) || !Number.isFinite(beginning)) return null;
  if (beginning <= 0 || Math.abs(beginning) < 1) return null;
  if (ending != null && Number.isFinite(ending) && Math.abs(ending) > 0) {
    if (Math.abs(beginning) < Math.abs(ending) * 0.05) return null;
  }
  const pct = (net / beginning) * 100;
  if (!Number.isFinite(pct)) return null;
  if (Math.abs(pct) > maxPct) return null;
  return pct;
}

/** Same idea, but when you only have the raw beginning number (no ending context). */
export function isPlausibleBeginning(
  beginning: number | null | undefined,
  ending?: number | null | undefined
): boolean {
  if (beginning == null || !Number.isFinite(beginning)) return false;
  if (beginning <= 0 || Math.abs(beginning) < 1) return false;
  if (ending != null && Number.isFinite(ending) && Math.abs(ending) > 0) {
    if (Math.abs(beginning) < Math.abs(ending) * 0.05) return false;
  }
  return true;
}

export function monthLabel(year: number, month: number, lang: "es" | "en" = "es") {
  const d = new Date(year, month - 1, 1);
  return d.toLocaleString(lang === "es" ? "es-AR" : "en-US", { month: "short", year: "numeric" });
}

export function monthName(month: number, lang: "es" | "en" = "es") {
  const d = new Date(2000, month - 1, 1);
  return d.toLocaleString(lang === "es" ? "es-AR" : "en-US", { month: "long" });
}
