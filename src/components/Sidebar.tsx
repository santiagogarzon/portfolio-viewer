"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useI18n } from "@/lib/i18n";

// SVG icons matching the design system
function IcoGrid() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7.5" height="9" rx="1.6" />
      <rect x="13.5" y="3" width="7.5" height="5.5" rx="1.6" />
      <rect x="13.5" y="11.5" width="7.5" height="9.5" rx="1.6" />
      <rect x="3" y="15" width="7.5" height="6" rx="1.6" />
    </svg>
  );
}
function IcoWallet() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="6" width="18" height="13" rx="2.5" />
      <path d="M3 9h18" />
      <circle cx="16.5" cy="13.5" r="1.2" />
    </svg>
  );
}
function IcoDollar() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v18" />
      <path d="M17 7H9.5a2.5 2.5 0 0 0 0 5h5a2.5 2.5 0 0 1 0 5H7" />
    </svg>
  );
}
function IcoTx() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h13" /><path d="M14 4l3 3-3 3" />
      <path d="M20 17H7" /><path d="M10 20l-3-3 3-3" />
    </svg>
  );
}
function IcoClients() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <circle cx="17" cy="7" r="2.5" />
      <path d="M15 14.5c3 .3 5 2.6 5 5.5" />
    </svg>
  );
}
function IcoBrokers() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10l9-6 9 6" /><path d="M5 10v9h14v-9" /><path d="M9 19v-6h6v6" />
    </svg>
  );
}
function IcoUpload() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 15V4" /><path d="M7 9l5-5 5 5" />
      <path d="M5 17v2.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V17" />
    </svg>
  );
}
function IcoDocs() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3h8l5 5v12a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V4.5A1.5 1.5 0 0 1 6.5 3z" />
      <path d="M14 3v5h5" /><path d="M8 13h8M8 17h5" />
    </svg>
  );
}
function IcoUser() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20c0-4 3.4-7 7.5-7s7.5 3 7.5 7" />
    </svg>
  );
}
function IcoLogout() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 4h3.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H15" />
      <path d="M10 12h10" /><path d="M14 8l4 4-4 4" />
    </svg>
  );
}

type NavItem =
  | { type: "section"; label: string; adminOnly?: boolean }
  | { type: "link"; href: string; label: string; icon: React.ReactNode; adminOnly?: boolean };

export default function Sidebar({
  role,
  email,
}: {
  role: "admin" | "client";
  email: string;
}) {
  const { t, lang, setLang } = useI18n();
  const pathname = usePathname();
  const router = useRouter();

  const initials = email
    .split("@")[0]
    .split(/[._-]/)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .slice(0, 2)
    .join("");

  async function logout() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    await fetch("/api/auth/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    }).catch(() => {});
    router.push("/login");
    router.refresh();
  }

  const items: NavItem[] = [
    { type: "section", label: t("nav_section_portfolio") },
    { type: "link", href: "/dashboard", label: t("nav_overview"), icon: <IcoGrid /> },
    { type: "link", href: "/dashboard#holdings", label: t("nav_holdings"), icon: <IcoWallet /> },
    { type: "link", href: "/dashboard#dividends", label: t("nav_dividends"), icon: <IcoDollar /> },
    { type: "link", href: "/dashboard#transactions", label: t("nav_transactions"), icon: <IcoTx /> },
    { type: "section", label: t("nav_section_admin"), adminOnly: true },
    { type: "link", href: "/admin/clients", label: t("clients"), icon: <IcoClients />, adminOnly: true },
    { type: "link", href: "/admin/brokers", label: t("brokers"), icon: <IcoBrokers />, adminOnly: true },
    { type: "link", href: "/admin/upload", label: t("upload"), icon: <IcoUpload />, adminOnly: true },
    { type: "link", href: "/admin/statements", label: t("statements"), icon: <IcoDocs />, adminOnly: true },
    { type: "section", label: t("nav_section_account") },
    { type: "link", href: "/profile", label: t("profile"), icon: <IcoUser /> },
  ];

  return (
    <aside className="sb">
      <div className="sb-brand">
        <Image
          src="/logo-light.png"
          alt="Roy Capital"
          height={38}
          width={160}
          style={{ height: 38, width: "auto" }}
          priority
        />
      </div>

      <nav style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {items.map((item, i) => {
          if (item.adminOnly && role !== "admin") return null;

          if (item.type === "section") {
            return (
              <div key={i} className="sb-section">
                {item.label}
              </div>
            );
          }

          const isActive = item.href === "/dashboard"
            ? pathname === "/dashboard" || pathname.startsWith("/dashboard")
            : pathname === item.href || pathname.startsWith(item.href + "/");

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`sb-item${isActive ? " active" : ""}`}
            >
              <span className="sb-ico">{item.icon}</span>
              <span>{item.label}</span>
              {isActive && (
                <span
                  style={{
                    marginLeft: "auto",
                    width: 4,
                    height: 4,
                    borderRadius: 999,
                    background: "var(--blue-400)",
                    flexShrink: 0,
                  }}
                />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="sb-foot">
        <div className="sb-user">
          <div className="sb-avatar">{initials || "U"}</div>
          <div style={{ lineHeight: 1.25, minWidth: 0, flex: 1 }}>
            <div className="sb-user-name">{email.split("@")[0]}</div>
            <div className="sb-user-mail">{email}</div>
          </div>
        </div>

        <button className="sb-item" style={{ marginTop: 10, color: "#A9BAD4" }} onClick={logout}>
          <span className="sb-ico"><IcoLogout /></span>
          <span>{t("logout")}</span>
        </button>

        <div style={{ display: "flex", gap: 2, padding: "10px 10px 0" }}>
          <button
            onClick={() => setLang("es")}
            style={{
              padding: "4px 8px",
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 500,
              cursor: "pointer",
              border: "none",
              fontFamily: "inherit",
              background: lang === "es" ? "rgba(255,255,255,0.12)" : "transparent",
              color: lang === "es" ? "#fff" : "#7E93B3",
            }}
          >
            ES
          </button>
          <button
            onClick={() => setLang("en")}
            style={{
              padding: "4px 8px",
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 500,
              cursor: "pointer",
              border: "none",
              fontFamily: "inherit",
              background: lang === "en" ? "rgba(255,255,255,0.12)" : "transparent",
              color: lang === "en" ? "#fff" : "#7E93B3",
            }}
          >
            EN
          </button>
        </div>
      </div>
    </aside>
  );
}
