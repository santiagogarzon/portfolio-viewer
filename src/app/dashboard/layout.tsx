import { requireClient } from "@/lib/auth";
import Sidebar from "@/components/Sidebar";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireClient();
  return (
    <div className="app">
      <Sidebar role="client" email={user.email ?? ""} />
      <div className="page-shell">
        <main className="page">{children}</main>
      </div>
    </div>
  );
}
