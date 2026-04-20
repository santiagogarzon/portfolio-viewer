"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n";

type Row = {
  id: string;
  client_name: string;
  broker_name: string;
  currency: string;
  fx_to_usd: number | null;
  period_start: string | null;
  period_end: string | null;
  status: "draft" | "published";
  created_at: string;
};

export default function StatementsClient({ initial }: { initial: Row[] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [rows, setRows] = useState(initial);

  async function setStatus(id: string, status: "draft" | "published") {
    const resp = await fetch(`/api/statements/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!resp.ok) return alert(t("somethingWrong"));
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    router.refresh();
  }

  async function remove(id: string) {
    if (!confirm("¿Eliminar statement?")) return;
    const resp = await fetch(`/api/statements/${id}`, { method: "DELETE" });
    if (!resp.ok) return alert(t("somethingWrong"));
    setRows((prev) => prev.filter((r) => r.id !== id));
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("statements")}</h1>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>{t("fullName")}</th>
              <th>{t("broker")}</th>
              <th>{t("currency")}</th>
              <th>{t("period")}</th>
              <th>{t("uploadedOn")}</th>
              <th>{t("status")}</th>
              <th className="text-right">{t("actions")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="font-medium">{r.client_name}</td>
                <td>{r.broker_name}</td>
                <td className="font-mono text-xs">
                  {r.currency}
                  {r.fx_to_usd != null && r.currency !== "USD" && (
                    <span className="text-slate-400 ml-1">
                      (1 = {Number(r.fx_to_usd).toPrecision(4)} USD)
                    </span>
                  )}
                </td>
                <td>{r.period_start ?? "—"} / {r.period_end ?? "—"}</td>
                <td className="text-slate-600">{new Date(r.created_at).toLocaleString()}</td>
                <td>
                  <span className={r.status === "published" ? "badge-green" : "badge-gray"}>
                    {r.status === "published" ? t("published") : t("draft")}
                  </span>
                </td>
                <td className="text-right space-x-2 whitespace-nowrap">
                  {r.status === "published" ? (
                    <button className="btn-secondary text-xs" onClick={() => setStatus(r.id, "draft")}>{t("unpublish")}</button>
                  ) : (
                    <button className="btn-primary text-xs" onClick={() => setStatus(r.id, "published")}>{t("publish")}</button>
                  )}
                  <button className="btn-danger text-xs" onClick={() => remove(r.id)}>{t("delete")}</button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="text-center text-slate-500 py-6">{t("noStatements")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
