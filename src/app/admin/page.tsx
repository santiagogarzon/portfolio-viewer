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
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link href="/admin/clients" className="card hover:border-brand-500">
          <div className="text-sm text-slate-500">Clients</div>
          <div className="text-3xl font-semibold">{clients ?? 0}</div>
        </Link>
        <Link href="/admin/brokers" className="card hover:border-brand-500">
          <div className="text-sm text-slate-500">Brokers</div>
          <div className="text-3xl font-semibold">{brokers ?? 0}</div>
        </Link>
        <Link href="/admin/statements" className="card hover:border-brand-500">
          <div className="text-sm text-slate-500">Statements</div>
          <div className="text-3xl font-semibold">{statements ?? 0}</div>
        </Link>
      </div>
    </div>
  );
}
