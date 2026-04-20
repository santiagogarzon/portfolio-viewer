import { requireAdmin } from "@/lib/auth";
import NavHeader from "@/components/NavHeader";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireAdmin();
  return (
    <div>
      <NavHeader role="admin" email={user.email ?? ""} />
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
