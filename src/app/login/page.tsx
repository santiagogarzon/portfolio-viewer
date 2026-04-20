"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useI18n } from "@/lib/i18n";
import LanguageToggle from "@/components/LanguageToggle";

function LoginInner() {
  const { t } = useI18n();
  const router = useRouter();
  const search = useSearchParams();
  const idle = search.get("idle") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createSupabaseBrowserClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });

    if (signInError) {
      setError(t("invalidCredentials"));
      setLoading(false);
      return;
    }

    // Log the access event (fire and forget)
    fetch("/api/auth/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", email }),
    }).catch(() => {});

    router.push("/");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-brand-700">{t("appName")}</h1>
          <LanguageToggle />
        </div>
        <form onSubmit={onSubmit} className="card space-y-4">
          <h2 className="text-lg font-semibold">{t("login")}</h2>
          {idle && (
            <div className="rounded-md bg-amber-50 text-amber-900 text-sm p-2 border border-amber-200">
              {/* session expired message */}
              Sesión expirada por inactividad. / Session expired due to inactivity.
            </div>
          )}
          <div>
            <label className="block text-sm mb-1">{t("email")}</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input"
              autoComplete="email"
            />
          </div>
          <div>
            <label className="block text-sm mb-1">{t("password")}</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input"
              autoComplete="current-password"
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? t("loading") : t("login")}
          </button>
          <div className="text-center text-sm">
            <Link href="/recover" className="text-brand-600 hover:underline">{t("forgot")}</Link>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">…</div>}>
      <LoginInner />
    </Suspense>
  );
}
