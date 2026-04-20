import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireAdmin();
  const { id } = await params;
  const body = await req.json();
  const patch: any = {};
  if (body.status === "draft" || body.status === "published") patch.status = body.status;

  const { data, error } = await supabase
    .from("statements")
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

  // Remove pdf from storage if present
  const { data: row } = await supabase.from("statements").select("pdf_path").eq("id", id).single();
  if (row?.pdf_path) {
    await supabase.storage.from("statements").remove([row.pdf_path]);
  }

  const { error } = await supabase.from("statements").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
