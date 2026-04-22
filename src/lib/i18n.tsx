"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Lang = "es" | "en";

type Dict = Record<string, { es: string; en: string }>;

const DICT: Dict = {
  appName: { es: "Portfolio Viewer", en: "Portfolio Viewer" },
  login: { es: "Iniciar sesión", en: "Log in" },
  logout: { es: "Cerrar sesión", en: "Log out" },
  email: { es: "Email", en: "Email" },
  password: { es: "Contraseña", en: "Password" },
  currentPassword: { es: "Contraseña actual", en: "Current password" },
  newPassword: { es: "Nueva contraseña", en: "New password" },
  confirmPassword: { es: "Confirmar contraseña", en: "Confirm password" },
  forgot: { es: "¿Olvidaste tu contraseña?", en: "Forgot your password?" },
  recoverTitle: { es: "Recuperar contraseña", en: "Recover password" },
  recoverBtn: { es: "Enviar enlace", en: "Send link" },
  recoverSent: { es: "Si el email existe, te enviamos un enlace.", en: "If the email exists, we sent a link." },
  profile: { es: "Perfil", en: "Profile" },
  dashboard: { es: "Dashboard", en: "Dashboard" },
  admin: { es: "Admin", en: "Admin" },
  clients: { es: "Clientes", en: "Clients" },
  brokers: { es: "Brokers", en: "Brokers" },
  upload: { es: "Subir statement", en: "Upload statement" },
  statements: { es: "Statements", en: "Statements" },
  newClient: { es: "Nuevo cliente", en: "New client" },
  newBroker: { es: "Nuevo broker", en: "New broker" },
  fullName: { es: "Nombre completo", en: "Full name" },
  country: { es: "País", en: "Country" },
  broker: { es: "Broker", en: "Broker" },
  accountNumber: { es: "N° de cuenta", en: "Account number" },
  save: { es: "Guardar", en: "Save" },
  cancel: { es: "Cancelar", en: "Cancel" },
  delete: { es: "Eliminar", en: "Delete" },
  edit: { es: "Editar", en: "Edit" },
  deactivate: { es: "Desactivar", en: "Deactivate" },
  activate: { es: "Activar", en: "Activate" },
  preview: { es: "Ver como cliente", en: "View as client" },
  actions: { es: "Acciones", en: "Actions" },
  lastUpdate: { es: "Última actualización", en: "Last update" },
  status: { es: "Estado", en: "Status" },
  active: { es: "Activo", en: "Active" },
  inactive: { es: "Inactivo", en: "Inactive" },
  published: { es: "Publicado", en: "Published" },
  draft: { es: "Borrador", en: "Draft" },
  publish: { es: "Publicar", en: "Publish" },
  unpublish: { es: "Despublicar", en: "Unpublish" },
  confirmPublish: { es: "Confirmar y publicar", en: "Confirm and publish" },
  retry: { es: "Reintentar", en: "Retry" },
  period: { es: "Período", en: "Period" },
  selectClient: { es: "Seleccioná un cliente", en: "Select a client" },
  selectFile: { es: "Seleccionar PDF", en: "Select PDF" },
  selectFilesHint: { es: "Podés elegir varios PDF a la vez (Ctrl/Cmd+clic).", en: "You can select multiple PDFs (Ctrl/Cmd+click)." },
  batchExtracting: { es: "Extrayendo…", en: "Extracting…" },
  batchFileProgress: { es: "Archivo", en: "File" },
  ofTotal: { es: "de", en: "of" },
  publishAll: { es: "Publicar todos", en: "Publish all" },
  newBatch: { es: "Nuevo lote", en: "New batch" },
  batchResults: { es: "Resultados", en: "Results" },
  batchError: { es: "Error", en: "Error" },
  extracting: { es: "Extrayendo datos con Claude…", en: "Extracting data with Claude…" },
  uploadedOn: { es: "Subido el", en: "Uploaded on" },
  value: { es: "Valor", en: "Value" },
  currentValue: { es: "Valor actual", en: "Current value" },
  monthReturn: { es: "Rendimiento del mes", en: "Monthly return" },
  ytdReturn: { es: "Rendimiento YTD", en: "YTD return" },
  netMonthReturn: { es: "Rendimiento neto del mes", en: "Net month return" },
  netYtdReturn: { es: "Rendimiento neto YTD", en: "Net YTD return" },
  netReturnHint: {
    es: "Solo mercado e inversiones (sin depósitos ni retiros).",
    en: "Market & investments only (excludes deposits & withdrawals).",
  },
  metricsNetTitle: { es: "Rendimiento de inversiones", en: "Investment performance" },
  metricsAccountTitle: { es: "Cuenta total y flujos de efectivo", en: "Account total & cash flows" },
  totalReturnHint: {
    es: "Cambio de saldo (incluye depósitos y retiros).",
    en: "Balance change (includes deposits & withdrawals).",
  },
  cashFlowPeriodMonth: { es: "Mes seleccionado", en: "Selected month" },
  cashFlowPeriodYear: { es: "Suma en el año", en: "Sum for the year" },
  dividends: { es: "Dividendos", en: "Dividends" },
  dividendsMonth: { es: "Dividendos (mes)", en: "Dividends (month)" },
  dividendsYtd: { es: "Dividendos (YTD)", en: "Dividends (YTD)" },
  portfolioEvolution: { es: "Evolución del portfolio", en: "Portfolio evolution" },
  composition: { es: "Composición actual", en: "Current composition" },
  dividendsIncome: { es: "Dividendos e ingresos", en: "Dividends & income" },
  holdings: { es: "Tenencias", en: "Holdings" },
  transactions: { es: "Transacciones", en: "Transactions" },
  symbol: { es: "Símbolo", en: "Symbol" },
  description: { es: "Descripción", en: "Description" },
  type: { es: "Tipo", en: "Type" },
  quantity: { es: "Cantidad", en: "Quantity" },
  price: { es: "Precio", en: "Price" },
  marketValue: { es: "Valor", en: "Value" },
  unrealizedGl: { es: "G/P no realizada", en: "Unrealized G/L" },
  realizedGl: { es: "G/P realizada", en: "Realized G/L" },
  pctAccount: { es: "% cartera", en: "% of account" },
  date: { es: "Fecha", en: "Date" },
  category: { es: "Categoría", en: "Category" },
  action: { es: "Acción", en: "Action" },
  amount: { es: "Monto", en: "Amount" },
  all: { es: "Todos", en: "All" },
  buys: { es: "Compras", en: "Buys" },
  sells: { es: "Ventas", en: "Sells" },
  interest: { es: "Intereses", en: "Interest" },
  year: { es: "Año", en: "Year" },
  month: { es: "Mes", en: "Month" },
  annual: { es: "Ver anual", en: "Annual view" },
  noData: { es: "Todavía no hay datos para este período.", en: "No data yet for this period." },
  noStatements: { es: "No hay statements cargados.", en: "No statements uploaded." },
  tempPasswordCreated: { es: "Cliente creado. Contraseña temporal:", en: "Client created. Temporary password:" },
  newTempPasswordReady: { es: "Nueva contraseña temporal generada.", en: "New temporary password generated." },
  tempPasswordCopy: { es: "Copiá esta contraseña ahora — no se volverá a mostrar.", en: "Copy this password now — it will not be shown again." },
  resetTempPassword: { es: "Nueva contraseña", en: "New password" },
  confirmResetPassword: {
    es: "¿Generar una nueva contraseña temporal? La anterior dejará de funcionar.",
    en: "Generate a new temporary password? The old one will stop working.",
  },
  copy: { es: "Copiar", en: "Copy" },
  copied: { es: "Copiado", en: "Copied" },
  changePassword: { es: "Cambiar contraseña", en: "Change password" },
  passwordsDontMatch: { es: "Las contraseñas no coinciden.", en: "Passwords don't match." },
  passwordChanged: { es: "Contraseña actualizada.", en: "Password updated." },
  invalidCredentials: { es: "Credenciales inválidas.", en: "Invalid credentials." },
  somethingWrong: { es: "Algo salió mal.", en: "Something went wrong." },
  loading: { es: "Cargando…", en: "Loading…" },
  backToList: { es: "Volver", en: "Back" },
  etf: { es: "ETF", en: "ETF" },
  equity: { es: "Acciones", en: "Equity" },
  bond: { es: "Bonos", en: "Bond" },
  cash: { es: "Efectivo", en: "Cash" },
  other: { es: "Otros", en: "Other" },
  rawExtracted: { es: "Datos extraídos (editables)", en: "Extracted data (editable)" },
  beginningValue: { es: "Valor inicial", en: "Beginning value" },
  endingValue: { es: "Valor final", en: "Ending value" },
  deposits: { es: "Depósitos", en: "Deposits" },
  withdrawals: { es: "Retiros", en: "Withdrawals" },
  marketAppreciation: { es: "Apreciación de mercado", en: "Market appreciation" },
  expenses: { es: "Gastos", en: "Expenses" },
  // Multi-broker / multi-currency
  currency: { es: "Moneda", en: "Currency" },
  defaultCurrency: { es: "Moneda default", en: "Default currency" },
  allBrokers: { es: "Todos los brokers", en: "All brokers" },
  optional: { es: "opcional", en: "optional" },
  clientBrokerHint: {
    es: "Default sugerido al subir statements. Los brokers reales se toman de cada statement.",
    en: "Suggested default when uploading statements. Actual brokers are taken from each statement.",
  },
  brokerPerStatementHint: {
    es: "Se puede cambiar por statement después de extraerlo.",
    en: "Can be changed per statement after extraction.",
  },
  currencyDetectedHint: {
    es: "Moneda detectada del PDF",
    en: "Currency detected from PDF",
  },
  fxUnavailable: {
    es: "Tipo de cambio no disponible — mostrando en moneda original donde aplique.",
    en: "FX rate unavailable — showing in native currency where applicable.",
  },
  // Performance chart / returns
  performanceTitle: { es: "Rendimiento neto", en: "Net performance" },
  performanceHint: {
    es: "% del retorno de inversión mensual (sin depósitos ni retiros). La línea muestra el acumulado compuesto.",
    en: "Monthly investment return % (excludes deposits & withdrawals). Line shows compounded YTD.",
  },
  monthlyReturnPct: { es: "Mensual", en: "Monthly" },
  compoundedYtd: { es: "Acumulado YTD", en: "Compounded YTD" },
  annualizedReturn: { es: "Anualizado", en: "Annualized" },
  annualizedHint: {
    es: "Proyección del rendimiento si este ritmo se sostiene 12 meses.",
    en: "Projected return if this pace holds for 12 months.",
  },
  bestMonth: { es: "Mejor mes", en: "Best month" },
  worstMonth: { es: "Peor mes", en: "Worst month" },
  positiveMonths: { es: "Meses positivos", en: "Positive months" },
  overview: { es: "Resumen", en: "Overview" },
  dividendsActual: { es: "Cobrado", en: "Received" },
  dividendsProjected: { es: "Proyectado", en: "Projected" },
  dividendsProjectionHint: {
    es: "Estimado con el ingreso anual de los holdings actuales (pro-rateado por el resto del año).",
    en: "Estimated from the current holdings' annual income, prorated across the remaining months.",
  },
  dividendsYtdReceived: { es: "Cobrado YTD", en: "Received YTD" },
  dividendsRemaining: { es: "Proyectado restante", en: "Projected remaining" },
  dividendsTotalEstimate: { es: "Total estimado del año", en: "Estimated annual total" },
  estimatedYield: { es: "Yield estimado", en: "Estimated yield" },
  unhealthyStatementsNote: {
    es: "Algunos statements quedaron excluidos del cálculo de % por datos inconsistentes (revisá la extracción).",
    en: "Some statements were excluded from % calculations due to inconsistent data (review extraction).",
  },
  nav_section_portfolio: { es: "Portafolio", en: "Portfolio" },
  nav_section_admin: { es: "Administración", en: "Administration" },
  nav_section_account: { es: "Cuenta", en: "Account" },
  nav_overview: { es: "Resumen", en: "Overview" },
  nav_holdings: { es: "Tenencias", en: "Holdings" },
  nav_dividends: { es: "Dividendos", en: "Dividends" },
  nav_transactions: { es: "Transacciones", en: "Transactions" },
  nav_statements: { es: "Statements", en: "Statements" },
  nav_clients: { es: "Clientes", en: "Clients" },
  nav_brokers: { es: "Brokers", en: "Brokers" },
  nav_upload: { es: "Subir PDF", en: "Upload PDF" },
  nav_profile: { es: "Perfil", en: "Profile" },
  login_welcome: { es: "Bienvenido de nuevo.", en: "Welcome back." },
  login_subtitle: { es: "Ingresá para acceder a tu portafolio.", en: "Sign in to access your portfolio." },
  login_email: { es: "Email", en: "Email" },
  login_password: { es: "Contraseña", en: "Password" },
  login_forgot: { es: "¿Olvidaste tu contraseña?", en: "Forgot your password?" },
  login_signin: { es: "Ingresar", en: "Sign in" },
  login_secure: { es: "Conexión segura", en: "Secure connection" },
  login_footer_left: { es: "© 2026 Roy Capital", en: "© 2026 Roy Capital" },
  login_footer_right: { es: "Política de privacidad", en: "Privacy policy" },
};

type I18nCtx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: keyof typeof DICT) => string;
};

const Ctx = createContext<I18nCtx | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("es");

  useEffect(() => {
    const saved = typeof window !== "undefined" ? (localStorage.getItem("pv-lang") as Lang | null) : null;
    if (saved === "es" || saved === "en") setLangState(saved);
  }, []);

  const setLang = (l: Lang) => {
    setLangState(l);
    if (typeof window !== "undefined") localStorage.setItem("pv-lang", l);
  };

  const t = (key: keyof typeof DICT) => DICT[key]?.[lang] ?? String(key);

  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
