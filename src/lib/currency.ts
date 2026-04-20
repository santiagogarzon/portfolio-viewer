// Client-side currency helpers. No network calls — works off fx_to_usd
// values already persisted with each statement (so historical views stay
// stable).

export type Currency = "USD" | "EUR" | "ARS";
export const SUPPORTED_CURRENCIES: readonly Currency[] = ["USD", "EUR", "ARS"] as const;

export function isSupportedCurrency(c: string | null | undefined): c is Currency {
  return c === "USD" || c === "EUR" || c === "ARS";
}

export const CURRENCY_SYMBOL: Record<Currency, string> = {
  USD: "US$",
  EUR: "€",
  ARS: "AR$",
};

export const CURRENCY_LABEL: Record<Currency, string> = {
  USD: "USD (US Dollar)",
  EUR: "EUR (Euro)",
  ARS: "ARS (Peso Argentino)",
};

/**
 * Convert an amount from its native currency to the display currency,
 * using the per-statement fx_to_usd snapshot and the latest usd→display
 * rate (provided via `displayFxUsd` map).
 *
 *   nativeToUsd = amount * fx_to_usd(native)
 *   usd         = nativeToUsd
 *   displayAmt  = usd / fx_to_usd(display)
 *
 * `displayFxUsd` is "USD per 1 unit of display currency" (so for USD→ARS,
 * if 1 ARS = 0.001 USD, we divide the usd amount by 0.001 to get ARS).
 */
export function convertNativeToDisplay(
  amount: number | null | undefined,
  nativeFxToUsd: number | null | undefined,
  display: Currency,
  displayFxToUsd: number | null | undefined
): number | null {
  if (amount == null || !Number.isFinite(Number(amount))) return null;
  const nfx = nativeFxToUsd == null ? 1 : Number(nativeFxToUsd);
  if (!Number.isFinite(nfx) || nfx <= 0) return null;
  const usd = Number(amount) * nfx;
  if (display === "USD") return usd;
  const dfx = displayFxToUsd == null ? null : Number(displayFxToUsd);
  if (dfx == null || !Number.isFinite(dfx) || dfx <= 0) return null;
  return usd / dfx;
}
