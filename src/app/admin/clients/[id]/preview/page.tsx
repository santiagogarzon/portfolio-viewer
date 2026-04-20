import Link from "next/link";
import { loadDashboard, loadStatementDetails } from "@/lib/dashboardData";
import Dashboard from "@/components/Dashboard";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const bundle = await loadDashboard(id, { asAdmin: true });
  if (!bundle) {
    return (
      <div className="card">
        Client not found · <Link className="text-brand-600" href="/admin/clients">back</Link>
      </div>
    );
  }
  const { holdings, transactions } = await loadStatementDetails(bundle.statements.map((s) => s.id));
  return (
    <div className="space-y-3">
      <Link href="/admin/clients" className="btn-secondary text-xs inline-block">← Back</Link>
      <Dashboard bundle={bundle} holdings={holdings} transactions={transactions} adminBadge />
    </div>
  );
}
