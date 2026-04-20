// =====================================================================
// FX rates — USD-normalized, with Supabase cache.
//
// Model:
//   - rate(base, quote, date)  = units of `quote` you get for 1 `base`
//   - We always store rates with base='USD' and quote in ('EUR','ARS').
//   - Any statement's `fx_to_usd` is "how many USD is 1 unit of its
//     native currency" at period_end.
//       fx_to_usd('USD', d) = 1
//       fx_to_usd(ccy,   d) = 1 / rate('USD', ccy, d)
//
// Sources (free, no API key):
//   - EUR:  https://api.frankfurter.app  (historical supported)
//   - ARS:  https://api.bluelytics.com.ar (oficial + blue; we use oficial by default)
//
// Everything is admin-side (service role). Client-facing conversion uses
// fx_to_usd already persisted on each statement row.
// =====================================================================

import { createSupabaseAdminClient } from "./supabase/admin";

export type Currency = "USD" | "EUR" | "ARS";
export const SUPPORTED_CURRENCIES: readonly Currency[] = ["USD", "EUR", "ARS"] as const;

export function isSupportedCurrency(c: string | null | undefined): c is Currency {
  return c === "USD" || c === "EUR" || c === "ARS";
}

/** Normalize a date string to YYYY-MM-DD (today if null/invalid). */
function toISO(date: string | Date | null | undefined): string {
  if (!date) return new Date().toISOString().slice(0, 10);
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

type CachedRate = { rate: number; date: string };

/** Read the cached rate for (base, quote) closest to `date` (<= date preferred). */
async function readCachedRate(base: Currency, quote: Currency, date: string): Promise<CachedRate | null> {
  const admin = createSupabaseAdminClient();
  // Prefer a rate for the exact date, otherwise the most recent one <= date,
  // otherwise fall back to the earliest rate > date (e.g. statement pre-dates our history).
  const { data: exact } = await admin
    .from("fx_rates")
    .select("rate, date")
    .eq("base", base)
    .eq("quote", quote)
    .eq("date", date)
    .maybeSingle();
  if (exact) return { rate: Number(exact.rate), date: exact.date };

  const { data: before } = await admin
    .from("fx_rates")
    .select("rate, date")
    .eq("base", base)
    .eq("quote", quote)
    .lte("date", date)
    .order("date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (before) return { rate: Number(before.rate), date: before.date };

  const { data: after } = await admin
    .from("fx_rates")
    .select("rate, date")
    .eq("base", base)
    .eq("quote", quote)
    .gt("date", date)
    .order("date", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (after) return { rate: Number(after.rate), date: after.date };

  return null;
}

async function writeCachedRate(base: Currency, quote: Currency, date: string, rate: number, source: string) {
  const admin = createSupabaseAdminClient();
  await admin.from("fx_rates").upsert(
    { base, quote, date, rate, source },
    { onConflict: "date,base,quote" }
  );
}

// ---------------------------------------------------------------------
// Upstream providers
// ---------------------------------------------------------------------

/** Frankfurter: USD→EUR (and back). Historical supported. */
async function fetchFrankfurterUSDtoEUR(date: string): Promise<number | null> {
  try {
    const url = `https://api.frankfurter.app/${date}?from=USD&to=EUR`;
    const resp = await fetch(url, { headers: { accept: "application/json" } });
    if (!resp.ok) return null;
    const j = (await resp.json()) as { rates?: { EUR?: number } };
    const r = j?.rates?.EUR;
    return typeof r === "number" && Number.isFinite(r) ? r : null;
  } catch {
    return null;
  }
}

/** BlueLytics: historical ARS/USD. Returns "oficial" value (venta). */
async function fetchBlueLyticsUSDtoARS(date: string): Promise<number | null> {
  try {
    // BlueLytics historical endpoint returns all data; we filter by date client-side.
    // Docs: https://bluelytics.com.ar/#!/api
    const [y, m, d] = date.split("-");
    const url = `https://api.bluelytics.com.ar/v2/historical?day=${y}-${m}-${d}`;
    const resp = await fetch(url, { headers: { accept: "application/json" } });
    if (!resp.ok) return null;
    const j = (await resp.json()) as {
      oficial?: { value_sell?: number; value_buy?: number };
      blue?: { value_sell?: number; value_buy?: number };
    };
    // Prefer oficial venta; fall back to blue venta if oficial is missing.
    const sell = j?.oficial?.value_sell ?? j?.blue?.value_sell;
    return typeof sell === "number" && Number.isFinite(sell) ? sell : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------

/**
 * Get USD→quote rate at a specific date. Uses cache, then upstream,
 * then writes the result to cache. Returns null if everything fails.
 */
export async function getUSDRate(quote: Currency, date: string | Date | null | undefined): Promise<number | null> {
  if (quote === "USD") return 1;
  const iso = toISO(date);

  const cached = await readCachedRate("USD", quote, iso);
  // Use cache if it's within 14 days of the requested date.
  if (cached) {
    const ageDays = Math.abs(
      (new Date(iso).getTime() - new Date(cached.date).getTime()) / (1000 * 60 * 60 * 24)
    );
    if (ageDays <= 14) return cached.rate;
  }

  let rate: number | null = null;
  let source = "unknown";
  if (quote === "EUR") {
    rate = await fetchFrankfurterUSDtoEUR(iso);
    source = "frankfurter";
  } else if (quote === "ARS") {
    rate = await fetchBlueLyticsUSDtoARS(iso);
    source = "bluelytics-oficial";
  }

  if (rate == null) {
    // Nothing from upstream — return stale cache if we have any.
    return cached?.rate ?? null;
  }

  await writeCachedRate("USD", quote, iso, rate, source);
  return rate;
}

/**
 * How many USD is 1 unit of `ccy` at `date`.
 *   fx_to_usd('USD') = 1
 *   fx_to_usd('EUR') = 1 / rate(USD,EUR)  (USD per EUR)
 *   fx_to_usd('ARS') = 1 / rate(USD,ARS)
 * Returns null if unresolvable.
 */
export async function fxToUsd(ccy: Currency, date: string | Date | null | undefined): Promise<number | null> {
  if (ccy === "USD") return 1;
  const r = await getUSDRate(ccy, date);
  if (r == null || r === 0) return null;
  return 1 / r;
}

/**
 * Convert an amount from `from` to `to` at `date`. Returns null if we
 * can't resolve both legs. Safe with null/undefined amount.
 */
export async function convertAmount(
  amount: number | null | undefined,
  from: Currency,
  to: Currency,
  date: string | Date | null | undefined
): Promise<number | null> {
  if (amount == null || !Number.isFinite(Number(amount))) return null;
  if (from === to) return Number(amount);
  const fromUsd = await fxToUsd(from, date);
  if (fromUsd == null) return null;
  const usd = Number(amount) * fromUsd;
  if (to === "USD") return usd;
  const toUsdRate = await fxToUsd(to, date);
  if (toUsdRate == null || toUsdRate === 0) return null;
  return usd / toUsdRate;
}
