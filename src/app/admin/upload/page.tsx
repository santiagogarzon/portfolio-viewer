import { createSupabaseServerClient } from "@/lib/supabase/server";
import UploadClient from "./UploadClient";

export const dynamic = "force-dynamic";

export default async function UploadPage() {
  const supabase = await createSupabaseServerClient();
  const { data: clients } = await supabase
    .from("clients")
    .select("id, full_name, broker_id, brokers(name)")
    .eq("is_active", true)
    .order("full_name");
  return (
    <UploadClient
      clients={(clients ?? []).map((c: any) => ({
        id: c.id,
        name: c.full_name,
        broker_id: c.broker_id,
        broker_name: c.brokers?.name ?? null,
      }))}
    />
  );
}
