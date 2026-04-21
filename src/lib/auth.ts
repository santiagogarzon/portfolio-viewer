import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase/server";

export type Role = "admin" | "client" | "owner";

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

/** Any staff user: tenant admin OR global owner. */
export async function requireAdmin() {
  const data = await requireUser();
  const role = data.profile.role as Role | undefined;
  if (role !== "admin" && role !== "owner") redirect("/dashboard");
  return data;
}

/** Super-admin only (global scope). */
export async function requireOwner() {
  const data = await requireUser();
  if ((data.profile.role as Role) !== "owner") redirect("/admin");
  return data;
}

export async function requireClient() {
  const data = await requireUser();
  if (data.profile.role !== "client") redirect("/admin");
  return data;
}

export function isOwnerRole(role: unknown): role is "owner" {
  return role === "owner";
}

export function isStaffRole(role: unknown): role is "admin" | "owner" {
  return role === "admin" || role === "owner";
}
