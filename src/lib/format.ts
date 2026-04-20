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

export function monthLabel(year: number, month: number, lang: "es" | "en" = "es") {
  const d = new Date(year, month - 1, 1);
  return d.toLocaleString(lang === "es" ? "es-AR" : "en-US", { month: "short", year: "numeric" });
}

export function monthName(month: number, lang: "es" | "en" = "es") {
  const d = new Date(2000, month - 1, 1);
  return d.toLocaleString(lang === "es" ? "es-AR" : "en-US", { month: "long" });
}
