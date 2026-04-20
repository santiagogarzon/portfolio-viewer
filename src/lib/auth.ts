import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase/server";

export type Role = "admin" | "client";

export async function getSessionWithProfile() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  return { supabase, user, profile };
}

export async function requireUser() {
  const data = await getSessionWithProfile();
  if (!data.user || !data.profile) redirect("/login");
  return data as {
    supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
    user: NonNullable<typeof data.user>;
    profile: NonNullable<typeof data.profile>;
  };
}

export async function requireAdmin() {
  const data = await requireUser();
  if (data.profile.role !== "admin") redirect("/dashboard");
  return data;
}

export async function requireClient() {
  const data = await requireUser();
  if (data.profile.role !== "client") redirect("/admin");
  return data;
}
