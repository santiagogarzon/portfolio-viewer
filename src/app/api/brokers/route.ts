import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { isSupportedCurrency } from "@/lib/fx";

export async function POST(req: Request) {
  const { supabase, user } = await requireAdmin();
  const body = await req.json();
  const defaultCurrency = isSupportedCurrency(body.default_currency) ? body.default_currency : "USD";
  const { data, error } = await supabase
    .from("brokers")
    .insert({
      name: body.name,
      country: body.country || null,
      default_currency: defaultCurrency,
      created_by: user.id,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data);
}
