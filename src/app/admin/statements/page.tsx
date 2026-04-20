import { createSupabaseServerClient } from "@/lib/supabase/server";
import StatementsClient from "./StatementsClient";

export const dynamic = "force-dynamic";

export default async function StatementsPage() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("statements")
    .select("id, client_id, broker_id, currency, fx_to_usd, period_start, period_end, year, month, status, created_at, clients(full_name), brokers(name)")
    .order("created_at", { ascending: false });

  const rows = (data ?? []).map((s: any) => ({
    id: s.id,
    client_name: s.clients?.full_name ?? "—",
    broker_name: s.brokers?.name ?? "—",
    currency: s.currency ?? "USD",
    fx_to_usd: s.fx_to_usd ?? null,
    period_start: s.period_start,
    period_end: s.period_end,
    status: s.status,
    created_at: s.created_at,
  }));
  return <StatementsClient initial={rows} />;
}
