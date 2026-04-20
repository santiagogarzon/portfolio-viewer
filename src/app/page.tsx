import { redirect } from "next/navigation";
import { getSessionWithProfile } from "@/lib/auth";

export default async function Home() {
  const { user, profile } = await getSessionWithProfile();
  if (!user || !profile) redirect("/login");
  if (profile.role === "admin") redirect("/admin");
  redirect("/dashboard");
}
