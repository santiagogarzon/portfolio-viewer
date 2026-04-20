"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n";

type Broker = { id: string; name: string; country: string | null };

export default function BrokersClient({ initial }: { initial: Broker[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [rows, setRows] = useState<Broker[]>(initial);
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [editing, setEditing] = useState<Broker | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const url = editing ? `/api/brokers/${editing.id}` : "/api/brokers";
    const method = editing ? "PATCH" : "POST";
    const resp = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, country }),
    });
    setLoading(false);
    if (!resp.ok) return alert(t("somethingWrong"));
    setName(""); setCountry(""); setEditing(null);
    router.refresh();
    const j = await resp.json();
    if (editing) {
      setRows((prev) => prev.map((b) => (b.id === j.id ? j : b)));
    } else {
      setRows((prev) => [...prev, j]);
    }
  }

  async function onDelete(id: string) {
    if (!confirm("¿Eliminar broker?")) return;
    const resp = await fetch(`/api/brokers/${id}`, { method: "DELETE" });
    if (!resp.ok) return alert(t("somethingWrong"));
    setRows((prev) => prev.filter((b) => b.id !== id));
    router.refresh();
  }

  function startEdit(b: Broker) {
    setEditing(b);
    setName(b.name);
    setCountry(b.country ?? "");
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("brokers")}</h1>
      <form onSubmit={onSubmit} className="card flex flex-col sm:flex-row gap-3 sm:items-end">
        <div className="flex-1">
          <label className="block text-sm mb-1">{t("fullName")}</label>
          <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="flex-1">
          <label className="block text-sm mb-1">{t("country")}</label>
          <input className="input" value={country} onChange={(e) => setCountry(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <button disabled={loading} className="btn-primary">{editing ? t("save") : t("newBroker")}</button>
          {editing && (
            <button type="button" className="btn-secondary" onClick={() => { setEditing(null); setName(""); setCountry(""); }}>
              {t("cancel")}
            </button>
          )}
        </div>
      </form>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>{t("fullName")}</th>
              <th>{t("country")}</th>
              <th className="text-right">{t("actions")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td>{b.name}</td>
                <td>{b.country ?? "—"}</td>
                <td className="text-right space-x-2">
                  <button className="btn-secondary text-xs" onClick={() => startEdit(b)}>{t("edit")}</button>
                  <button className="btn-danger text-xs" onClick={() => onDelete(b.id)}>{t("delete")}</button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={3} className="text-center text-slate-500 py-6">—</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
