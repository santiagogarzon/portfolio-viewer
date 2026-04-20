import { createSupabaseServerClient } from "@/lib/supabase/server";
import BrokersClient from "./BrokersClient";

export const dynamic = "force-dynamic";

export default async function BrokersPage() {
  const supabase = await createSupabaseServerClient();
  const { data: brokers } = await supabase.from("brokers").select("*").order("name");
  return <BrokersClient initial={brokers ?? []} />;
}
