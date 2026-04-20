"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n";

type Client = {
  id: string;
  full_name: string;
  email: string;
  broker_id: string | null;
  account_number: string | null;
  is_active: boolean;
  created_at: string;
  broker_name: string | null;
  last_update: string | null;
  broker_count?: number;
};

type Broker = { id: string; name: string };

export default function ClientsClient({
  initial,
  brokers,
}: {
  initial: Client[];
  brokers: Broker[];
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [rows, setRows] = useState(initial);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    broker_id: brokers[0]?.id ?? "",
    account_number: "",
  });
  const [loading, setLoading] = useState(false);
  const [tempPwd, setTempPwd] = useState<string | null>(null);
  const [tempEmail, setTempEmail] = useState<string | null>(null);
  const [tempBannerKind, setTempBannerKind] = useState<"create" | "reset" | null>(null);
  const [copied, setCopied] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const resp = await fetch("/api/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setLoading(false);
    if (!resp.ok) {
      const j = await resp.json().catch(() => ({}));
      return alert(j.error || t("somethingWrong"));
    }
    const j = await resp.json();
    setTempPwd(j.temp_password);
    setTempEmail(j.client.email);
    setTempBannerKind("create");
    setRows((prev) => [{ ...j.client, broker_name: brokers.find((b) => b.id === j.client.broker_id)?.name ?? null, last_update: null }, ...prev]);
    setForm({ full_name: "", email: "", broker_id: brokers[0]?.id ?? "", account_number: "" });
    setShowForm(false);
    router.refresh();
  }

  async function resetPassword(c: Client) {
    if (!confirm(t("confirmResetPassword"))) return;
    const resp = await fetch(`/api/clients/${c.id}/reset-password`, { method: "POST" });
    if (!resp.ok) {
      const j = await resp.json().catch(() => ({}));
      return alert(j.error || t("somethingWrong"));
    }
    const j = await resp.json();
    setTempPwd(j.temp_password);
    setTempEmail(j.email);
    setTempBannerKind("reset");
    router.refresh();
  }

  async function toggleActive(c: Client) {
    const resp = await fetch(`/api/clients/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !c.is_active }),
    });
    if (!resp.ok) return alert(t("somethingWrong"));
    setRows((prev) => prev.map((r) => (r.id === c.id ? { ...r, is_active: !c.is_active } : r)));
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-semibold">{t("clients")}</h1>
        <button className="btn-primary" onClick={() => setShowForm((s) => !s)}>
          {t("newClient")}
        </button>
      </div>

      {tempPwd && tempEmail && (
        <div className="card border-emerald-300 bg-emerald-50">
          <div className="text-sm text-emerald-900 mb-2">
            <strong>{tempEmail}</strong> —{" "}
            {tempBannerKind === "reset" ? t("newTempPasswordReady") : t("tempPasswordCreated")}
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded bg-white border border-emerald-200 px-3 py-2 text-sm">{tempPwd}</code>
            <button
              className="btn-secondary text-xs"
              onClick={() => {
                navigator.clipboard.writeText(tempPwd);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? t("copied") : t("copy")}
            </button>
            <button
              className="btn-secondary text-xs"
              onClick={() => {
                setTempPwd(null);
                setTempEmail(null);
                setTempBannerKind(null);
              }}
            >
              ×
            </button>
          </div>
          <p className="text-xs text-emerald-800 mt-2">{t("tempPasswordCopy")}</p>
        </div>
      )}

      {showForm && (
        <form onSubmit={onSubmit} className="card grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm mb-1">{t("fullName")}</label>
            <input className="input" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm mb-1">{t("email")}</label>
            <input type="email" className="input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm mb-1">
              {t("broker")} <span className="text-xs text-slate-400">({t("optional")})</span>
            </label>
            <select className="input" value={form.broker_id} onChange={(e) => setForm({ ...form, broker_id: e.target.value })}>
              <option value="">—</option>
              {brokers.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <p className="text-xs text-slate-500 mt-1">{t("clientBrokerHint")}</p>
          </div>
          <div>
            <label className="block text-sm mb-1">{t("accountNumber")}</label>
            <input className="input" value={form.account_number} onChange={(e) => setForm({ ...form, account_number: e.target.value })} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>{t("cancel")}</button>
            <button disabled={loading} className="btn-primary">{loading ? t("loading") : t("save")}</button>
          </div>
        </form>
      )}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>{t("fullName")}</th>
              <th>{t("email")}</th>
              <th>{t("broker")}</th>
              <th>{t("accountNumber")}</th>
              <th>{t("lastUpdate")}</th>
              <th>{t("status")}</th>
              <th className="text-right">{t("actions")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td className="font-medium">{c.full_name}</td>
                <td className="text-slate-600">{c.email}</td>
                <td>
                  {c.broker_count && c.broker_count > 1
                    ? `${c.broker_count} ${t("brokers").toLowerCase()}`
                    : c.broker_name ?? "—"}
                </td>
                <td className="font-mono text-xs">{c.account_number ?? "—"}</td>
                <td className="text-slate-600">{c.last_update ?? "—"}</td>
                <td>
                  <span className={c.is_active ? "badge-green" : "badge-gray"}>
                    {c.is_active ? t("active") : t("inactive")}
                  </span>
                </td>
                <td className="text-right space-x-2 whitespace-nowrap">
                  <Link href={`/admin/clients/${c.id}/preview`} className="btn-secondary text-xs">{t("preview")}</Link>
                  <button type="button" className="btn-secondary text-xs" onClick={() => resetPassword(c)}>
                    {t("resetTempPassword")}
                  </button>
                  <button className="btn-secondary text-xs" onClick={() => toggleActive(c)}>
                    {c.is_active ? t("deactivate") : t("activate")}
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="text-center text-slate-500 py-6">—</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
