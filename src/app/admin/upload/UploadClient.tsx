"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import { fmtMoney } from "@/lib/format";
import { SUPPORTED_CURRENCIES, type Currency } from "@/lib/currency";

type ClientOpt = { id: string; name: string; broker_id: string | null; broker_name: string | null };
type BrokerOpt = { id: string; name: string; default_currency: Currency };

type Extracted = {
  client_name: string | null;
  account_number: string | null;
  currency: Currency | null;
  period_start: string | null;
  period_end: string | null;
  beginning_value: number | null;
  ending_value: number | null;
  deposits: number | null;
  withdrawals: number | null;
  dividends: number | null;
  market_appreciation: number | null;
  expenses: number | null;
  realized_gain_loss: number | null;
  unrealized_gain_loss: number | null;
  holdings: any[];
  transactions: any[];
};

type BatchItem = {
  id: string;
  fileName: string;
  pdf_path: string | null;
  data: Extracted | null;
  error: string | null;
  broker_id: string | null;
  currency: Currency;
};

export default function UploadClient({
  clients,
  brokers,
}: {
  clients: ClientOpt[];
  brokers: BrokerOpt[];
}) {
  const { t } = useI18n();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [clientId, setClientId] = useState(clients[0]?.id ?? "");
  const [brokerId, setBrokerId] = useState<string>(brokers[0]?.id ?? "");
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [publishingAll, setPublishingAll] = useState(false);

  function brokerDefaultCurrency(bid: string | null): Currency {
    if (!bid) return "USD";
    return brokers.find((b) => b.id === bid)?.default_currency ?? "USD";
  }

  function clearBatch() {
    setBatchItems([]);
    setExpandedId(null);
    setError(null);
    setProgress(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function onExtract(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const input = fileInputRef.current;
    const files = input?.files ? Array.from(input.files) : [];
    if (!clientId || files.length === 0) return;

    setLoading(true);
    setBatchItems([]);
    setExpandedId(null);

    const results: BatchItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setProgress({ current: i + 1, total: files.length });

      const fd = new FormData();
      fd.append("client_id", clientId);
      fd.append("file", file);

      const resp = await fetch("/api/upload/extract", { method: "POST", body: fd });
      const baseBroker = brokerId || null;
      const defaultCcy = brokerDefaultCurrency(baseBroker);
      if (!resp.ok) {
        const j = await resp.json().catch(() => ({}));
        results.push({
          id: crypto.randomUUID(),
          fileName: file.name,
          pdf_path: null,
          data: null,
          error: typeof j.error === "string" ? j.error : t("somethingWrong"),
          broker_id: baseBroker,
          currency: defaultCcy,
        });
      } else {
        const j = await resp.json();
        const extracted = j.data as Extracted;
        // Detected currency from PDF wins over broker default. UI still lets admin override.
        const detected =
          extracted?.currency && SUPPORTED_CURRENCIES.includes(extracted.currency)
            ? (extracted.currency as Currency)
            : defaultCcy;
        results.push({
          id: crypto.randomUUID(),
          fileName: file.name,
          pdf_path: j.pdf_path,
          data: extracted,
          error: null,
          broker_id: baseBroker,
          currency: detected,
        });
      }
      setBatchItems([...results]);
    }

    setProgress(null);
    setLoading(false);
    const firstOk = results.find((r) => r.data && !r.error);
    if (firstOk) setExpandedId(firstOk.id);
  }

  function updateFieldItem(itemId: string, key: keyof Extracted, value: Extracted[keyof Extracted]) {
    setBatchItems((prev) =>
      prev.map((it) =>
        it.id === itemId && it.data ? { ...it, data: { ...it.data, [key]: value } } : it
      )
    );
  }

  function updateItemMeta(itemId: string, patch: Partial<Pick<BatchItem, "broker_id" | "currency">>) {
    setBatchItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, ...patch } : it)));
  }

  async function publishItem(item: BatchItem) {
    if (!item.data || !item.pdf_path || !clientId) return;
    setPublishingId(item.id);
    setError(null);
    const resp = await fetch("/api/upload/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        pdf_path: item.pdf_path,
        broker_id: item.broker_id,
        currency: item.currency,
        data: item.data,
      }),
    });
    setPublishingId(null);
    if (!resp.ok) {
      const j = await resp.json().catch(() => ({}));
      setError(j.error || t("somethingWrong"));
      return;
    }
    router.push("/admin/statements");
    router.refresh();
  }

  async function publishAll() {
    const ready = batchItems.filter((b) => b.data && b.pdf_path && !b.error);
    if (ready.length === 0) return;
    setPublishingAll(true);
    setError(null);
    for (const item of ready) {
      const resp = await fetch("/api/upload/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: clientId,
          pdf_path: item.pdf_path,
          broker_id: item.broker_id,
          currency: item.currency,
          data: item.data,
        }),
      });
      if (!resp.ok) {
        const j = await resp.json().catch(() => ({}));
        setError(`${item.fileName}: ${j.error || t("somethingWrong")}`);
        setPublishingAll(false);
        return;
      }
    }
    setPublishingAll(false);
    router.push("/admin/statements");
    router.refresh();
  }

  const readyCount = batchItems.filter((b) => b.data && b.pdf_path && !b.error).length;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("upload")}</h1>

      <form onSubmit={onExtract} className="card space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm mb-1">{t("selectClient")}</label>
            <select className="input" value={clientId} onChange={(e) => setClientId(e.target.value)} required>
              <option value="">—</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.broker_name ? `— ${c.broker_name}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm mb-1">{t("broker")}</label>
            <select className="input" value={brokerId} onChange={(e) => setBrokerId(e.target.value)} required>
              <option value="">—</option>
              {brokers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.default_currency})
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 mt-1">{t("brokerPerStatementHint")}</p>
          </div>
        </div>
        <div>
          <label className="block text-sm mb-1">{t("selectFile")}</label>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            multiple
            required
            className="block w-full text-sm"
          />
          <p className="text-xs text-slate-500 mt-1">{t("selectFilesHint")}</p>
        </div>
        {error && !batchItems.length && <p className="text-sm text-red-600">{error}</p>}
        {progress && (
          <p className="text-sm text-slate-600">
            {t("batchExtracting")} {t("batchFileProgress")} {progress.current} {t("ofTotal")} {progress.total}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button disabled={loading} className="btn-primary">
            {loading ? t("extracting") : t("upload")}
          </button>
          {batchItems.length > 0 && (
            <button type="button" className="btn-secondary" onClick={clearBatch}>
              {t("newBatch")}
            </button>
          )}
        </div>
      </form>

      {batchItems.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t("batchResults")}</h2>
            {readyCount > 1 && (
              <button
                type="button"
                disabled={publishingAll || !!publishingId}
                className="btn-primary text-sm"
                onClick={() => void publishAll()}
              >
                {publishingAll ? t("loading") : t("publishAll")}
              </button>
            )}
          </div>
          {error && batchItems.length > 0 && <p className="text-sm text-red-600">{error}</p>}

          {batchItems.map((item) => (
            <div key={item.id} className="card space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-medium text-slate-800">{item.fileName}</div>
                  {item.error && (
                    <p className="text-sm text-red-600 mt-1">
                      {t("batchError")}: {item.error}
                    </p>
                  )}
                  {item.data && !item.error && (
                    <p className="text-xs text-slate-500 mt-1">
                      {item.data.period_end ?? "—"} · {item.data.account_number ?? "—"}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {item.data && !item.error && (
                    <>
                      <button
                        type="button"
                        className="btn-secondary text-xs"
                        onClick={() => setExpandedId((e) => (e === item.id ? null : item.id))}
                      >
                        {expandedId === item.id ? t("cancel") : t("edit")}
                      </button>
                      <button
                        type="button"
                        disabled={!!publishingId || publishingAll}
                        className="btn-primary text-xs"
                        onClick={() => void publishItem(item)}
                      >
                        {publishingId === item.id ? t("loading") : t("confirmPublish")}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {item.data && !item.error && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-200 pt-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">{t("broker")}</label>
                    <select
                      className="input"
                      value={item.broker_id ?? ""}
                      onChange={(e) => {
                        const bid = e.target.value || null;
                        updateItemMeta(item.id, {
                          broker_id: bid,
                          // If user hasn't manually overridden currency, refresh to new broker's default
                          currency: item.currency ?? brokerDefaultCurrency(bid),
                        });
                      }}
                    >
                      <option value="">—</option>
                      {brokers.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.default_currency})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">{t("currency")}</label>
                    <select
                      className="input"
                      value={item.currency}
                      onChange={(e) => updateItemMeta(item.id, { currency: e.target.value as Currency })}
                    >
                      {SUPPORTED_CURRENCIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    {item.data.currency && item.data.currency !== item.currency && (
                      <p className="text-xs text-amber-600 mt-1">
                        {t("currencyDetectedHint")}: {item.data.currency}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {item.data && !item.error && expandedId === item.id && (
                <ExtractedEditor
                  extracted={item.data}
                  onUpdate={(key, value) => updateFieldItem(item.id, key, value)}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ExtractedEditor({
  extracted,
  onUpdate,
}: {
  extracted: Extracted;
  onUpdate: <K extends keyof Extracted>(key: K, value: Extracted[K]) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-4 border-t border-slate-200 pt-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <LabeledInput
          label="Account number"
          value={extracted.account_number}
          onChange={(v) => onUpdate("account_number", v)}
        />
        <LabeledInput
          label="Period start (YYYY-MM-DD)"
          value={extracted.period_start}
          onChange={(v) => onUpdate("period_start", v)}
        />
        <LabeledInput
          label="Period end (YYYY-MM-DD)"
          value={extracted.period_end}
          onChange={(v) => onUpdate("period_end", v)}
        />
        <LabeledNumber label={t("beginningValue")} value={extracted.beginning_value} onChange={(v) => onUpdate("beginning_value", v)} />
        <LabeledNumber label={t("endingValue")} value={extracted.ending_value} onChange={(v) => onUpdate("ending_value", v)} />
        <LabeledNumber label={t("deposits")} value={extracted.deposits} onChange={(v) => onUpdate("deposits", v)} />
        <LabeledNumber label={t("withdrawals")} value={extracted.withdrawals} onChange={(v) => onUpdate("withdrawals", v)} />
        <LabeledNumber label={t("dividends")} value={extracted.dividends} onChange={(v) => onUpdate("dividends", v)} />
        <LabeledNumber label={t("marketAppreciation")} value={extracted.market_appreciation} onChange={(v) => onUpdate("market_appreciation", v)} />
        <LabeledNumber label={t("expenses")} value={extracted.expenses} onChange={(v) => onUpdate("expenses", v)} />
        <LabeledNumber label={t("realizedGl")} value={extracted.realized_gain_loss} onChange={(v) => onUpdate("realized_gain_loss", v)} />
        <LabeledNumber label={t("unrealizedGl")} value={extracted.unrealized_gain_loss} onChange={(v) => onUpdate("unrealized_gain_loss", v)} />
      </div>

      <details className="rounded border border-slate-200 p-3 text-sm" open>
        <summary className="cursor-pointer font-medium">
          {t("holdings")} ({extracted.holdings?.length ?? 0})
        </summary>
        <div className="table-wrap mt-3">
          <table className="table">
            <thead>
              <tr>
                <th>{t("symbol")}</th>
                <th>{t("description")}</th>
                <th>{t("type")}</th>
                <th className="text-right">{t("quantity")}</th>
                <th className="text-right">{t("price")}</th>
                <th className="text-right">{t("marketValue")}</th>
                <th className="text-right">{t("unrealizedGl")}</th>
              </tr>
            </thead>
            <tbody>
              {(extracted.holdings ?? []).map((h, i) => (
                <tr key={i}>
                  <td className="font-mono">{h.symbol ?? "—"}</td>
                  <td>{h.description ?? "—"}</td>
                  <td>{h.asset_type ?? "—"}</td>
                  <td className="text-right">{h.quantity ?? "—"}</td>
                  <td className="text-right">{fmtMoney(h.price, extracted.currency ?? "USD")}</td>
                  <td className="text-right">{fmtMoney(h.market_value, extracted.currency ?? "USD")}</td>
                  <td className="text-right">{fmtMoney(h.unrealized_gl, extracted.currency ?? "USD")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <details className="rounded border border-slate-200 p-3 text-sm">
        <summary className="cursor-pointer font-medium">
          {t("transactions")} ({extracted.transactions?.length ?? 0})
        </summary>
        <div className="table-wrap mt-3">
          <table className="table">
            <thead>
              <tr>
                <th>{t("date")}</th>
                <th>{t("category")}</th>
                <th>{t("action")}</th>
                <th>{t("symbol")}</th>
                <th className="text-right">{t("quantity")}</th>
                <th className="text-right">{t("amount")}</th>
              </tr>
            </thead>
            <tbody>
              {(extracted.transactions ?? []).map((x, i) => (
                <tr key={i}>
                  <td>{x.date ?? "—"}</td>
                  <td>{x.category ?? "—"}</td>
                  <td>{x.action ?? "—"}</td>
                  <td className="font-mono">{x.symbol ?? "—"}</td>
                  <td className="text-right">{x.quantity ?? "—"}</td>
                  <td className="text-right">{fmtMoney(x.amount, extracted.currency ?? "USD")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function LabeledInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
}) {
  return (
    <div>
      <label className="block text-xs text-slate-500 mb-1">{label}</label>
      <input className="input" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} />
    </div>
  );
}

function LabeledNumber({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  return (
    <div>
      <label className="block text-xs text-slate-500 mb-1">{label}</label>
      <input
        type="number"
        step="any"
        className="input font-mono"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
      />
    </div>
  );
}
