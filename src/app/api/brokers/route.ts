import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";

export async function POST(req: Request) {
  const { supabase } = await requireAdmin();
  const body = await req.json();
  const { data, error } = await supabase
    .from("brokers")
    .insert({ name: body.name, country: body.country || null })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
