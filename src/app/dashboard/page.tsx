import { requireClient } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadDashboard, loadStatementDetails } from "@/lib/dashboardData";
import Dashboard from "@/components/Dashboard";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { user } = await requireClient();
  const supabase = await createSupabaseServerClient();
  const { data: client } = await supabase
    .from("clients")
    .select("id")
    .eq("user_id", user.id)
    .single();

  if (!client) {
    return <div className="card text-slate-600">No hay cliente asociado a este usuario.</div>;
  }

  const bundle = await loadDashboard(client.id);
  if (!bundle) return <div className="card">—</div>;

  const statementIds = bundle.statements.map((s) => s.id);
  const { holdings, transactions } = await loadStatementDetails(statementIds);

  return (
    <Dashboard bundle={bundle} holdings={holdings} transactions={transactions} />
  );
}
