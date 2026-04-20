import { createSupabaseServerClient } from "@/lib/supabase/server";
import UploadClient from "./UploadClient";
import type { Currency } from "@/lib/currency";

export const dynamic = "force-dynamic";

export default async function UploadPage() {
  const supabase = await createSupabaseServerClient();
  const [{ data: clients }, { data: brokers }] = await Promise.all([
    supabase
      .from("clients")
      .select("id, full_name, broker_id, brokers(name)")
      .eq("is_active", true)
      .order("full_name"),
    supabase
      .from("brokers")
      .select("id, name, default_currency")
      .order("name"),
  ]);
  return (
    <UploadClient
      clients={(clients ?? []).map((c: any) => ({
        id: c.id,
        name: c.full_name,
        broker_id: c.broker_id,
        broker_name: c.brokers?.name ?? null,
      }))}
      brokers={(brokers ?? []).map((b: any) => ({
        id: b.id,
        name: b.name,
        default_currency: (b.default_currency ?? "USD") as Currency,
      }))}
    />
  );
}
