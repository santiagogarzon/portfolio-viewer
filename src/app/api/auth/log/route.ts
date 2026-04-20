import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const { action, email } = await req.json().catch(() => ({}));
  if (!action) return NextResponse.json({ ok: false }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    null;
  const ua = req.headers.get("user-agent") || null;

  const admin = createSupabaseAdminClient();
  await admin.from("access_logs").insert({
    user_id: user?.id ?? null,
    email: user?.email ?? email ?? null,
    ip,
    user_agent: ua,
    action,
  });

  return NextResponse.json({ ok: true });
}
