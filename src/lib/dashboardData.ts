import { createSupabaseServerClient } from "./supabase/server";
import { fxToUsd, type Currency } from "./fx";

export type BrokerRef = { id: string; name: string; default_currency: Currency };

export type DashboardBundle = {
  client: {
    id: string;
    full_name: string;
    account_number: string | null;
  };
  /** Every broker that shows up in this client's statements. */
  brokers: BrokerRef[];
  statements: StatementRow[];
  availableYears: number[];
  /**
   * Latest USD-per-1-unit rate for each supported currency. The dashboard
   * uses these to display values in a user-picked currency. We also
   * keep each statement's historical fx_to_usd for back-conversion to USD.
   */
  latestFxToUsd: Record<Currency, number | null>;
};

export type StatementRow = {
  id: string;
  broker_id: string | null;
  broker_name: string | null;
  currency: Currency;
  /** USD per 1 unit of `currency`, captured at period_end. Null if unresolvable. */
  fx_to_usd: number | null;
  year: number | null;
  month: number | null;
  period_start: string | null;
  period_end: string | null;
  beginning_value: number | null;
  ending_value: number | null;
  deposits: number | null;
  withdrawals: number | null;
  dividends: number | null;
  market_appreciation: number | null;
  expenses: number | null;
  realized_gain_loss: number | null;
  unrealized_gain_loss: number | null;
};

export type Holding = {
  id: string;
  statement_id: string;
  symbol: string | null;
  description: string | null;
  asset_type: string | null;
  quantity: number | null;
  price: number | null;
  market_value: number | null;
  cost_basis: number | null;
  unrealized_gl: number | null;
  pct_of_account: number | null;
  est_yield: number | null;
  est_annual_income: number | null;
};

export type Tx = {
  id: string;
  statement_id: string;
  date: string | null;
  category: string | null;
  action: string | null;
  symbol: string | null;
  description: string | null;
  quantity: number | null;
  price: number | null;
  amount: number | null;
  realized_gl: number | null;
};

// Fetches everything needed to render the dashboard for a given client_id.
// If `asAdmin` is true, includes draft statements too (for admin preview).
export async function loadDashboard(
  clientId: string,
  opts?: { asAdmin?: boolean }
): Promise<DashboardBundle | null> {
  const supabase = await createSupabaseServerClient();

  const { data: client } = await supabase
    .from("clients")
    .select("id, full_name, account_number")
    .eq("id", clientId)
    .single();
  if (!client) return null;

  const q = supabase
    .from("statements")
    .select(
      "id, broker_id, currency, fx_to_usd, year, month, period_start, period_end, beginning_value, ending_value, deposits, withdrawals, dividends, market_appreciation, expenses, realized_gain_loss, unrealized_gain_loss, status, brokers(id, name, default_currency)"
    )
    .eq("client_id", clientId)
    .order("period_end", { ascending: true });
  if (!opts?.asAdmin) q.eq("status", "published");
  const { data: statementsRaw } = await q;

  const statements: StatementRow[] = (statementsRaw ?? []).map((s: any) => ({
    id: s.id,
    broker_id: s.broker_id ?? null,
    broker_name: s.brokers?.name ?? null,
    currency: (s.currency ?? "USD") as Currency,
    fx_to_usd: s.fx_to_usd == null ? null : Number(s.fx_to_usd),
    year: s.year,
    month: s.month,
    period_start: s.period_start,
    period_end: s.period_end,
    beginning_value: s.beginning_value,
    ending_value: s.ending_value,
    deposits: s.deposits,
    withdrawals: s.withdrawals,
    dividends: s.dividends,
    market_appreciation: s.market_appreciation,
    expenses: s.expenses,
    realized_gain_loss: s.realized_gain_loss,
    unrealized_gain_loss: s.unrealized_gain_loss,
  }));

  // Unique brokers from statements
  const brokerMap = new Map<string, BrokerRef>();
  for (const s of statementsRaw ?? []) {
    const b = (s as any).brokers;
    if (b?.id && !brokerMap.has(b.id)) {
      brokerMap.set(b.id, {
        id: b.id,
        name: b.name,
        default_currency: (b.default_currency ?? "USD") as Currency,
      });
    }
  }
  const brokers = Array.from(brokerMap.values()).sort((a, b) => a.name.localeCompare(b.name));

  const availableYears = Array.from(
    new Set(statements.map((s) => s.year).filter((y): y is number => typeof y === "number"))
  ).sort();

  // Latest rates (used only to display back-to-native amounts in a currency
  // the user picks — e.g. "show me my USD balance in EUR today").
  const today = new Date().toISOString().slice(0, 10);
  const [eur, ars] = await Promise.all([
    fxToUsd("EUR", today).catch(() => null),
    fxToUsd("ARS", today).catch(() => null),
  ]);
  const latestFxToUsd: Record<Currency, number | null> = {
    USD: 1,
    EUR: eur,
    ARS: ars,
  };

  return {
    client: {
      id: client.id,
      full_name: client.full_name,
      account_number: (client as any).account_number ?? null,
    },
    brokers,
    statements,
    availableYears,
    latestFxToUsd,
  };
}

export async function loadStatementDetails(statementIds: string[]) {
  if (statementIds.length === 0) return { holdings: [] as Holding[], transactions: [] as Tx[] };
  const supabase = await createSupabaseServerClient();
  const [{ data: holdings }, { data: transactions }] = await Promise.all([
    supabase.from("holdings").select("*").in("statement_id", statementIds),
    supabase.from("transactions").select("*").in("statement_id", statementIds).order("date", { ascending: false }),
  ]);
  return {
    holdings: (holdings ?? []) as Holding[],
    transactions: (transactions ?? []) as Tx[],
  };
}
