import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateTempPassword } from "@/lib/tempPassword";

export async function POST(req: Request) {
  const { user } = await requireAdmin();
  const body = await req.json();
  const { full_name, email, broker_id, account_number } = body;
  if (!full_name || !email) {
    return NextResponse.json({ error: "missing_fields" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const tempPassword = generateTempPassword();

  // 1. Create auth user
  const { data: userRes, error: userErr } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: { full_name },
  });
  if (userErr || !userRes.user) {
    return NextResponse.json({ error: userErr?.message ?? "user_create_failed" }, { status: 400 });
  }

  // 2. Create profile row (role=client)
  const { error: profErr } = await admin.from("profiles").insert({
    id: userRes.user.id,
    email,
    full_name,
    role: "client",
    broker_id: broker_id || null,
  });
  if (profErr) {
    await admin.auth.admin.deleteUser(userRes.user.id);
    return NextResponse.json({ error: profErr.message }, { status: 400 });
  }

  // 3. Create client row — owned by the admin who is creating it.
  const { data: clientRow, error: clientErr } = await admin
    .from("clients")
    .insert({
      user_id: userRes.user.id,
      full_name,
      email,
      broker_id: broker_id || null,
      account_number: account_number || null,
      created_by: user.id,
    })
    .select()
    .single();
  if (clientErr) {
    await admin.auth.admin.deleteUser(userRes.user.id);
    return NextResponse.json({ error: clientErr.message }, { status: 400 });
  }

  return NextResponse.json({
    client: clientRow,
    temp_password: tempPassword,
  });
}
