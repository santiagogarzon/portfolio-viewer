"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import LanguageToggle from "./LanguageToggle";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function NavHeader({
  role,
  email,
}: {
  role: "admin" | "client";
  email: string;
}) {
  const { t } = useI18n();
  const router = useRouter();

  async function logout() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    await fetch("/api/auth/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    }).catch(() => {});
    router.push("/login");
    router.refresh();
  }

  const adminLinks = [
    { href: "/admin/clients",    label: t("clients") },
    { href: "/admin/brokers",    label: t("brokers") },
    { href: "/admin/upload",     label: t("upload") },
    { href: "/admin/statements", label: t("statements") },
  ];
  const clientLinks = [
    { href: "/dashboard", label: t("dashboard") },
  ];
  const links = role === "admin" ? adminLinks : clientLinks;

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href={role === "admin" ? "/admin" : "/dashboard"} className="font-semibold text-brand-700">
            {t("appName")}
          </Link>
          <nav className="flex flex-wrap gap-4 text-sm">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="text-slate-700 hover:text-brand-700">
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <Link href="/profile" className="hover:text-brand-700">{t("profile")}</Link>
          <span className="text-slate-400">·</span>
          <span className="hidden sm:inline">{email}</span>
          <LanguageToggle />
          <button onClick={logout} className="btn-secondary text-xs">{t("logout")}</button>
        </div>
      </div>
    </header>
  );
}
