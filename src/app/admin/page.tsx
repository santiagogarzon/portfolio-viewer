import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const supabase = await createSupabaseServerClient();
  const [{ count: clients }, { count: brokers }, { count: statements }] = await Promise.all([
    supabase.from("clients").select("*", { count: "exact", head: true }),
    supabase.from("brokers").select("*", { count: "exact", head: true }),
    supabase.from("statements").select("*", { count: "exact", head: true }),
  ]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.01em", color: "var(--ink-900)" }}>Admin</h1>
        <p style={{ marginTop: 4, color: "var(--ink-500)", fontSize: 14 }}>Panel de administración</p>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
        {[
          { href: "/admin/clients", label: "Clientes", count: clients ?? 0 },
          { href: "/admin/brokers", label: "Brokers", count: brokers ?? 0 },
          { href: "/admin/statements", label: "Statements", count: statements ?? 0 },
        ].map((item) => (
          <Link key={item.href} href={item.href} className="card card-stat" style={{ padding: "20px 22px", display: "block" }}>
            <div className="stat-label">{item.label}</div>
            <div className="stat-value tnum">{item.count}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
