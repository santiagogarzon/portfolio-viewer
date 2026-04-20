import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { isSupportedCurrency } from "@/lib/fx";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  const body = await req.json();
  const patch: Record<string, unknown> = {
    name: body.name,
    country: body.country || null,
  };
  if (isSupportedCurrency(body.default_currency)) {
    patch.default_currency = body.default_currency;
  }
  const { data, error } = await supabase
    .from("brokers")
    .update(patch)
    .eq("id", id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  const { error } = await supabase.from("brokers").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
