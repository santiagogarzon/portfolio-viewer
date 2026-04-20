"use client";

import { useI18n } from "@/lib/i18n";

export default function LanguageToggle() {
  const { lang, setLang } = useI18n();
  return (
    <div className="inline-flex rounded-md border border-slate-300 bg-white text-xs overflow-hidden">
      <button
        className={`px-2 py-1 ${lang === "es" ? "bg-brand-600 text-white" : "text-slate-700"}`}
        onClick={() => setLang("es")}
        type="button"
      >
        ES
      </button>
      <button
        className={`px-2 py-1 ${lang === "en" ? "bg-brand-600 text-white" : "text-slate-700"}`}
        onClick={() => setLang("en")}
        type="button"
      >
        EN
      </button>
    </div>
  );
}
