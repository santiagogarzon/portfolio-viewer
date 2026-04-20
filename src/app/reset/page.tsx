"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useI18n } from "@/lib/i18n";
import LanguageToggle from "@/components/LanguageToggle";

export default function ResetPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirm) {
      setError(t("passwordsDontMatch"));
      return;
    }
    setLoading(true);
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setLoading(false);
    if (error) {
      setError(error.message);
      return;
    }
    setOk(true);
    setTimeout(() => {
      router.push("/");
      router.refresh();
    }, 1500);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-brand-700">{t("appName")}</h1>
          <LanguageToggle />
        </div>
        <form onSubmit={onSubmit} className="card space-y-4">
          <h2 className="text-lg font-semibold">{t("newPassword")}</h2>
          <input type="password" required value={newPassword} onChange={e=>setNewPassword(e.target.value)} className="input" placeholder={t("newPassword")} />
          <input type="password" required value={confirm} onChange={e=>setConfirm(e.target.value)} className="input" placeholder={t("confirmPassword")} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          {ok && <p className="text-sm text-emerald-700">{t("passwordChanged")}</p>}
          <button disabled={loading} className="btn-primary w-full">{loading ? t("loading") : t("save")}</button>
        </form>
      </div>
    </div>
  );
}
