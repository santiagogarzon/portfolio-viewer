"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n";

export default function ProfileForm({
  email,
  fullName,
  role,
}: {
  email: string;
  fullName: string;
  role: "admin" | "client";
}) {
  const { t } = useI18n();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    if (newPassword !== confirm) {
      setErr(t("passwordsDontMatch"));
      return;
    }
    setLoading(true);
    const resp = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    setLoading(false);
    if (!resp.ok) {
      const j = await resp.json().catch(() => ({}));
      setErr(j.error === "invalid_current" ? t("invalidCredentials") : t("somethingWrong"));
      return;
    }
    setMsg(t("passwordChanged"));
    setCurrentPassword("");
    setNewPassword("");
    setConfirm("");
  }

  return (
    <div className="space-y-6">
      <div className="card">
        <h2 className="text-lg font-semibold mb-3">{t("profile")}</h2>
        <dl className="grid grid-cols-3 gap-2 text-sm">
          <dt className="text-slate-500">{t("fullName")}</dt><dd className="col-span-2">{fullName || "—"}</dd>
          <dt className="text-slate-500">{t("email")}</dt><dd className="col-span-2">{email}</dd>
          <dt className="text-slate-500">Role</dt><dd className="col-span-2 capitalize">{role}</dd>
        </dl>
      </div>

      <form onSubmit={onSubmit} className="card space-y-3">
        <h2 className="text-lg font-semibold">{t("changePassword")}</h2>
        <input
          type="password"
          required
          placeholder={t("currentPassword")}
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className="input"
          autoComplete="current-password"
        />
        <input
          type="password"
          required
          minLength={8}
          placeholder={t("newPassword")}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className="input"
          autoComplete="new-password"
        />
        <input
          type="password"
          required
          placeholder={t("confirmPassword")}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="input"
          autoComplete="new-password"
        />
        {err && <p className="text-sm text-red-600">{err}</p>}
        {msg && <p className="text-sm text-emerald-700">{msg}</p>}
        <button disabled={loading} className="btn-primary">{loading ? t("loading") : t("save")}</button>
      </form>
    </div>
  );
}
