"use client";

import { useState, Suspense } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useI18n } from "@/lib/i18n";

function LoginInner() {
  const { t, lang, setLang } = useI18n();
  const router = useRouter();
  const search = useSearchParams();
  const idle = search.get("idle") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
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

    fetch("/api/auth/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", email }),
    }).catch(() => {});

    router.push("/");
    router.refresh();
  }

  return (
    <div style={{
      minHeight: "100vh",
      display: "grid",
      gridTemplateColumns: "1.05fr 1fr",
      background: "var(--paper)",
    }}>
      {/* Left panel — brand */}
      <div style={{
        position: "relative",
        background: "linear-gradient(160deg, var(--navy-900) 0%, var(--navy-800) 55%, var(--navy-700) 100%)",
        color: "#fff",
        padding: "44px 56px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        overflow: "hidden",
      }}>
        {/* Decorative pill bars */}
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }} aria-hidden>
          {[
            { w: 520, h: 58, bg: "#2BA6EE", top: -30, left: -60, op: .20 },
            { w: 420, h: 58, bg: "#6CC3F5", top: 50, left: 20, op: .16 },
            { w: 560, h: 58, bg: "#2DB3A8", top: 150, left: -90, op: .22 },
            { w: 340, h: 58, bg: "#3BC7B5", top: 250, left: 70, op: .14 },
          ].map((p, i) => (
            <div key={i} style={{
              position: "absolute",
              width: p.w, height: p.h,
              background: p.bg,
              top: p.top, left: p.left,
              opacity: p.op,
              borderRadius: 999,
              transform: "rotate(-45deg)",
            }} />
          ))}
          {[
            { w: 620, h: 72, bg: "#2BA6EE", bottom: -40, right: -80, op: .24 },
            { w: 420, h: 72, bg: "#6CC3F5", bottom: 40, right: 0, op: .16 },
            { w: 520, h: 72, bg: "#2DB3A8", bottom: 140, right: -60, op: .22 },
          ].map((p, i) => (
            <div key={i} style={{
              position: "absolute",
              width: p.w, height: p.h,
              background: p.bg,
              bottom: p.bottom, right: p.right,
              opacity: p.op,
              borderRadius: 999,
              transform: "rotate(-45deg)",
            }} />
          ))}
        </div>

        {/* Logo */}
        <div style={{ position: "relative", zIndex: 2 }}>
          <Image src="/logo-light.png" alt="Roy Capital" height={44} width={190} style={{ height: 44, width: "auto" }} priority />
        </div>

        {/* Tagline */}
        <div style={{ position: "relative", zIndex: 2, maxWidth: 460 }}>
          <div style={{
            fontFamily: "var(--f-serif)",
            fontSize: 52,
            lineHeight: 1.12,
            letterSpacing: "0.02em",
            fontOpticalSizing: "auto",
            color: "#fff",
          }}>
            Wealth,<br />clearly consolidated.
          </div>
          <p style={{ marginTop: 22, color: "#BCD0E8", fontSize: 15.5, lineHeight: 1.55, maxWidth: 420 }}>
            One view across Inviu, Pershing, Schwab and Investors Trust — statements, holdings, dividends and performance, unified and always up to date.
          </p>
          <div style={{ marginTop: 28, display: "flex", gap: 18, color: "#8AA3C8", fontSize: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
              </svg>
              <span>{t("login_secure")}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12l5 5 10-11" />
              </svg>
              <span>SOC 2 Type II</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ position: "relative", zIndex: 2, display: "flex", justifyContent: "space-between", color: "#8AA3C8", fontSize: 12 }}>
          <span>{t("login_footer_left")}</span>
          <span>{t("login_footer_right")}</span>
        </div>
      </div>

      {/* Right panel — form */}
      <div style={{ padding: "48px 64px", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: "100%", maxWidth: 420 }}>
          {/* Language toggle */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 42 }}>
            <div className="eyebrow" style={{ color: "var(--navy-700)" }}>Clientes · Advisors</div>
            <div className="seg">
              <button className={lang === "es" ? "on" : ""} onClick={() => setLang("es")}>ES</button>
              <button className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>EN</button>
            </div>
          </div>

          <h1 style={{
            fontFamily: "var(--f-serif)",
            fontSize: 40,
            lineHeight: 1.12,
            letterSpacing: "0.015em",
            fontOpticalSizing: "auto",
            margin: "0 0 8px",
            color: "var(--navy-900)",
          }}>
            {t("login_welcome")}
          </h1>
          <p style={{ color: "var(--ink-500)", fontSize: 14.5, marginTop: 0, marginBottom: 32 }}>
            {t("login_subtitle")}
          </p>

          {idle && (
            <div style={{
              background: "rgba(183,121,31,0.08)",
              border: "1px solid rgba(183,121,31,0.25)",
              color: "var(--warn)",
              padding: "10px 14px",
              borderRadius: 10,
              fontSize: 13,
              marginBottom: 20,
            }}>
              Sesión expirada por inactividad. / Session expired due to inactivity.
            </div>
          )}

          <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 0 }}>
            <div style={{ marginBottom: 16 }}>
              <div className="field-label">{t("login_email")}</div>
              <div style={{ position: "relative" }}>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field"
                  autoComplete="email"
                  style={{ paddingLeft: 40 }}
                />
                <span style={{ position: "absolute", left: 14, top: 13, color: "var(--ink-400)" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 7 9-7" />
                  </svg>
                </span>
              </div>
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div className="field-label">{t("login_password")}</div>
                <Link href="/recover" className="btn-link" style={{ fontSize: 12 }}>{t("login_forgot")}</Link>
              </div>
              <div style={{ position: "relative" }}>
                <input
                  type={showPw ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field"
                  autoComplete="current-password"
                  style={{ paddingLeft: 40, paddingRight: 40 }}
                />
                <span style={{ position: "absolute", left: 14, top: 13, color: "var(--ink-400)" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
                  </svg>
                </span>
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  style={{ position: "absolute", right: 10, top: 10, color: "var(--ink-400)", padding: 4, background: "none", border: "none", cursor: "pointer" }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    {showPw
                      ? <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>
                      : <><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19C5.5 19 2 12 2 12a18 18 0 0 1 5.1-5.9" /><path d="M10.6 5.2A9.7 9.7 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-2.1 3.1" /><line x1="2" y1="2" x2="22" y2="22" /></>
                    }
                  </svg>
                </button>
              </div>
            </div>

            {error && (
              <p style={{ color: "var(--neg)", fontSize: 13, margin: "4px 0 8px" }}>{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{ width: "100%", justifyContent: "center", padding: "12px 14px", marginTop: 10, fontSize: 14 }}
            >
              {loading ? "…" : t("login_signin")}
              {!loading && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              )}
            </button>
          </form>

          <div style={{ marginTop: 36, paddingTop: 20, borderTop: "1px solid var(--line)", fontSize: 12, color: "var(--ink-500)", display: "flex", justifyContent: "space-between" }}>
            <div />
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
              </svg>
              <span>Conexión segura</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>…</div>}>
      <LoginInner />
    </Suspense>
  );
}
