import { requireAdmin } from "@/lib/auth";
import Sidebar from "@/components/Sidebar";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAdmin();
  return (
    <div className="app">
      <Sidebar role="admin" email={user.email ?? ""} />
      <div className="page-shell">
        <main className="page">{children}</main>
      </div>
    </div>
  );
}
