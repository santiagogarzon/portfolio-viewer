import { createSupabaseServerClient } from "./supabase/server";

export type DashboardBundle = {
  client: {
    id: string;
    full_name: string;
    broker_name: string | null;
    account_number: string | null;
  };
  statements: StatementRow[];
  availableYears: number[];
};

export type StatementRow = {
  id: string;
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
    .select("id, full_name, account_number, brokers(name)")
    .eq("id", clientId)
    .single();
  if (!client) return null;

  const q = supabase
    .from("statements")
    .select(
      "id, year, month, period_start, period_end, beginning_value, ending_value, deposits, withdrawals, dividends, market_appreciation, expenses, realized_gain_loss, unrealized_gain_loss, status"
    )
    .eq("client_id", clientId)
    .order("period_end", { ascending: true });
  if (!opts?.asAdmin) q.eq("status", "published");
  const { data: statementsRaw } = await q;
  const statements: StatementRow[] = (statementsRaw ?? []).map((s: any) => ({
    id: s.id,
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

  const availableYears = Array.from(
    new Set(statements.map((s) => s.year).filter((y): y is number => typeof y === "number"))
  ).sort();

  return {
    client: {
      id: client.id,
      full_name: client.full_name,
      broker_name: (client as any).brokers?.name ?? null,
      account_number: (client as any).account_number ?? null,
    },
    statements,
    availableYears,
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
