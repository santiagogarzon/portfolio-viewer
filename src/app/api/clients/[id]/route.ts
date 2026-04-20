import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const body = await req.json();
  const admin = createSupabaseAdminClient();

  const patch: any = {};
  if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
  if (body.full_name) patch.full_name = body.full_name;
  if (body.broker_id !== undefined) patch.broker_id = body.broker_id || null;
  if (body.account_number !== undefined) patch.account_number = body.account_number || null;

  const { data, error } = await admin
    .from("clients")
    .update(patch)
    .eq("id", id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Mirror is_active to profile
  if (typeof body.is_active === "boolean" && data?.user_id) {
    await admin.from("profiles").update({ is_active: body.is_active }).eq("id", data.user_id);
  }
  return NextResponse.json(data);
}
