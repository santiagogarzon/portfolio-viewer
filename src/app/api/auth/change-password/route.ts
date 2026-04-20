import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { currentPassword, newPassword } = await req.json().catch(() => ({}));
  if (!currentPassword || !newPassword || newPassword.length < 8) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  // Verify current password by signing in with it.
  const verify = await supabase.auth.signInWithPassword({
    email: user.email!,
    password: currentPassword,
  });
  if (verify.error) {
    return NextResponse.json({ error: "invalid_current" }, { status: 400 });
  }

  // Use admin client so we don't disturb the user's cookie session.
  const admin = createSupabaseAdminClient();
  const { error } = await admin.auth.admin.updateUserById(user.id, { password: newPassword });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Log
  await admin.from("access_logs").insert({
    user_id: user.id,
    email: user.email,
    action: "password_change",
    ip:
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      null,
    user_agent: req.headers.get("user-agent") || null,
  });

  return NextResponse.json({ ok: true });
}
