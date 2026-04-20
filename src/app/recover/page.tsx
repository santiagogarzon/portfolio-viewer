"use client";

import { useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useI18n } from "@/lib/i18n";
import LanguageToggle from "@/components/LanguageToggle";

export default function RecoverPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl}/reset`,
    });
    setSent(true);
    setLoading(false);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-brand-700">{t("appName")}</h1>
          <LanguageToggle />
        </div>
        <form onSubmit={onSubmit} className="card space-y-4">
          <h2 className="text-lg font-semibold">{t("recoverTitle")}</h2>
          {sent ? (
            <p className="text-sm text-emerald-700">{t("recoverSent")}</p>
          ) : (
            <>
              <div>
                <label className="block text-sm mb-1">{t("email")}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input"
                />
              </div>
              <button disabled={loading} className="btn-primary w-full">
                {loading ? t("loading") : t("recoverBtn")}
              </button>
            </>
          )}
          <div className="text-center text-sm">
            <Link href="/login" className="text-brand-600 hover:underline">{t("login")}</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
