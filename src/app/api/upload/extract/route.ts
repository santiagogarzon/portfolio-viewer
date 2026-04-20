import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { extractStatementFromPdf } from "@/lib/anthropic";
import { rateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  const { user } = await requireAdmin();

  // Rate limit: 60 extractions/min per admin (supports batch uploads).
  const rl = rateLimit(`extract:${user.id}`, 60, 60_000);
  if (!rl.ok) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const form = await req.formData();
  const file = form.get("file") as File | null;
  const clientId = form.get("client_id") as string | null;
  if (!file || !clientId) return NextResponse.json({ error: "missing_file_or_client" }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const b64 = Buffer.from(bytes).toString("base64");

  // Upload PDF to Storage under <client_id>/<timestamp>-<filename>.pdf
  const admin = createSupabaseAdminClient();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${clientId}/${Date.now()}-${safeName}`;
  const { error: upErr } = await admin.storage.from("statements").upload(path, bytes, {
    contentType: "application/pdf",
    upsert: false,
  });
  if (upErr) return NextResponse.json({ error: `storage: ${upErr.message}` }, { status: 400 });

  // Call Claude
  let data;
  try {
    data = await extractStatementFromPdf(b64);
  } catch (err: any) {
    // Clean up uploaded file on extraction failure so we don't leak blobs.
    await admin.storage.from("statements").remove([path]).catch(() => {});
    return NextResponse.json({ error: `extract: ${err?.message ?? "unknown"}` }, { status: 500 });
  }

  return NextResponse.json({ data, pdf_path: path });
}
