import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateTempPassword } from "@/lib/tempPassword";

/** Sets a new random password on the client's Supabase Auth user (same flow as initial temp password). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const admin = createSupabaseAdminClient();

  const { data: client, error: findErr } = await admin.from("clients").select("user_id, email").eq("id", id).single();
  if (findErr || !client?.user_id) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const tempPassword = generateTempPassword();
  const { error: updErr } = await admin.auth.admin.updateUserById(client.user_id, { password: tempPassword });
  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  return NextResponse.json({
    temp_password: tempPassword,
    email: client.email,
  });
}
