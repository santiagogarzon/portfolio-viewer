import { createSupabaseServerClient } from "@/lib/supabase/server";
import ClientsClient from "./ClientsClient";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const supabase = await createSupabaseServerClient();
  const [{ data: clients }, { data: brokers }] = await Promise.all([
    supabase
      .from("clients")
      .select("id, full_name, email, broker_id, account_number, is_active, created_at, brokers(name)")
      .order("created_at", { ascending: false }),
    supabase.from("brokers").select("id, name").order("name"),
  ]);

  // Last-update per client
  const clientIds = (clients ?? []).map((c) => c.id);
  const lastByClient: Record<string, string | null> = {};
  if (clientIds.length) {
    const { data: stmts } = await supabase
      .from("statements")
      .select("client_id, period_end")
      .in("client_id", clientIds)
      .order("period_end", { ascending: false });
    for (const s of stmts ?? []) {
      if (!lastByClient[s.client_id]) lastByClient[s.client_id] = s.period_end;
    }
  }

  return (
    <ClientsClient
      initial={(clients ?? []).map((c: any) => ({
        ...c,
        broker_name: c.brokers?.name ?? null,
        last_update: lastByClient[c.id] ?? null,
      }))}
      brokers={brokers ?? []}
    />
  );
}
