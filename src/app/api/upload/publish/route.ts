import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { fxToUsd, isSupportedCurrency, type Currency } from "@/lib/fx";

function parseYearMonth(periodEnd: string | null) {
  if (!periodEnd) return { year: null, month: null };
  const d = new Date(periodEnd);
  if (isNaN(d.getTime())) return { year: null, month: null };
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

export async function POST(req: Request) {
  await requireAdmin();
  const body = await req.json();
  const { client_id, pdf_path, data, broker_id: explicitBrokerId, currency: explicitCurrency } = body || {};
  if (!client_id || !pdf_path || !data) {
    return NextResponse.json({ error: "missing_fields" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();

  // Resolve broker: explicit (from upload form) > client's legacy default > null
  let brokerId: string | null = explicitBrokerId ?? null;
  if (!brokerId) {
    const { data: client } = await admin
      .from("clients")
      .select("broker_id")
      .eq("id", client_id)
      .single();
    brokerId = client?.broker_id ?? null;
  }

  // Resolve currency: explicit > extracted > broker default > USD
  let currency: Currency = "USD";
  const extractedCcy = typeof data.currency === "string" ? data.currency.toUpperCase() : null;
  if (isSupportedCurrency(explicitCurrency)) {
    currency = explicitCurrency;
  } else if (isSupportedCurrency(extractedCcy)) {
    currency = extractedCcy;
  } else if (brokerId) {
    const { data: broker } = await admin
      .from("brokers")
      .select("default_currency")
      .eq("id", brokerId)
      .single();
    if (isSupportedCurrency(broker?.default_currency)) {
      currency = broker!.default_currency as Currency;
    }
  }

  const { year, month } = parseYearMonth(data.period_end);

  // Snapshot the FX rate for this statement's period_end. Best-effort —
  // if upstream fails we still publish, and the dashboard will treat the
  // statement as unconvertible (i.e. only viewable in native currency).
  const fx_to_usd = await fxToUsd(currency, data.period_end ?? null).catch(() => null);

  const { data: stmt, error: stmtErr } = await admin
    .from("statements")
    .insert({
      client_id,
      broker_id: brokerId,
      period_start: data.period_start,
      period_end: data.period_end,
      year,
      month,
      currency,
      fx_to_usd,
      beginning_value: data.beginning_value,
      ending_value: data.ending_value,
      deposits: data.deposits,
      withdrawals: data.withdrawals,
      dividends: data.dividends,
      market_appreciation: data.market_appreciation,
      expenses: data.expenses,
      realized_gain_loss: data.realized_gain_loss,
      unrealized_gain_loss: data.unrealized_gain_loss,
      pdf_path,
      raw_json: data,
      status: "published",
    })
    .select()
    .single();
  if (stmtErr) return NextResponse.json({ error: stmtErr.message }, { status: 400 });

  // Holdings
  if (Array.isArray(data.holdings) && data.holdings.length > 0) {
    const rows = data.holdings.map((h: any) => ({
      statement_id: stmt.id,
      symbol: h.symbol ?? null,
      description: h.description ?? null,
      asset_type: h.asset_type ?? null,
      quantity: h.quantity ?? null,
      price: h.price ?? null,
      market_value: h.market_value ?? null,
      cost_basis: h.cost_basis ?? null,
      unrealized_gl: h.unrealized_gl ?? null,
      pct_of_account: h.pct_of_account ?? null,
      est_yield: h.est_yield ?? null,
      est_annual_income: h.est_annual_income ?? null,
    }));
    const { error } = await admin.from("holdings").insert(rows);
    if (error) return NextResponse.json({ error: `holdings: ${error.message}` }, { status: 400 });
  }

  // Transactions
  if (Array.isArray(data.transactions) && data.transactions.length > 0) {
    const rows = data.transactions.map((x: any) => ({
      statement_id: stmt.id,
      date: x.date ?? null,
      category: x.category ?? null,
      action: x.action ?? null,
      symbol: x.symbol ?? null,
      description: x.description ?? null,
      quantity: x.quantity ?? null,
      price: x.price ?? null,
      amount: x.amount ?? null,
      realized_gl: x.realized_gl ?? null,
    }));
    const { error } = await admin.from("transactions").insert(rows);
    if (error) return NextResponse.json({ error: `transactions: ${error.message}` }, { status: 400 });
  }

  return NextResponse.json({ ok: true, statement_id: stmt.id, currency, fx_to_usd });
}
