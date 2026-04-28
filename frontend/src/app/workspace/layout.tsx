"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/workspace", label: "Dashboard" },
  { href: "/workspace/products", label: "Products and BOM" },
  { href: "/workspace/suppliers", label: "Suppliers" },
  { href: "/workspace/rfqs", label: "RFQs" },
  { href: "/workspace/orders", label: "Orders" },
  { href: "/workspace/chat", label: "Chat" },
  { href: "/workspace/documents", label: "Documents" },
  { href: "/workspace/approvals", label: "Approvals" },
  { href: "/workspace/analytics", label: "Analytics" },
  { href: "/workspace/settings", label: "Settings" },
];

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "var(--bg-primary)" }}>
      <aside className="sidebar" style={{ width: collapsed ? 88 : 260, transition: "width 0.3s ease" }}>
        <div
          style={{
            padding: "20px 16px",
            borderBottom: "1px solid var(--border-color)",
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: "var(--gradient-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 14,
                color: "white",
                flexShrink: 0,
              }}
            >
              IN
            </div>
            {!collapsed && (
              <span style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>
                IndNetGlobal
              </span>
            )}
          </Link>
          <button
            onClick={() => setCollapsed((current) => !current)}
            style={{
              marginLeft: "auto",
              background: "none",
              border: "none",
              color: "var(--text-muted)",
              cursor: "pointer",
              fontSize: 16,
            }}
          >
            {collapsed ? ">" : "<"}
          </button>
        </div>

        <div style={{ padding: "12px 8px", display: "flex", flexDirection: "column", gap: 2 }}>
          {navItems.map((item) => {
            const isActive = pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`sidebar-link ${isActive ? "active" : ""}`}
                style={{
                  padding: collapsed ? "12px 10px" : "10px 16px",
                  justifyContent: collapsed ? "center" : "flex-start",
                  borderLeft: collapsed ? "none" : undefined,
                }}
              >
                {collapsed ? item.label.slice(0, 2) : item.label}
              </Link>
            );
          })}
        </div>
      </aside>

      <main style={{ flex: 1, marginLeft: collapsed ? 88 : 260, transition: "margin-left 0.3s ease" }}>
        <header
          style={{
            minHeight: 64,
            borderBottom: "1px solid var(--border-color)",
            background: "var(--bg-surface)",
            display: "flex",
            alignItems: "center",
            padding: "12px 32px",
            justifyContent: "space-between",
            gap: 16,
            position: "sticky",
            top: 0,
            zIndex: 30,
            flexWrap: "wrap",
          }}
        >
          <input
            className="input"
            placeholder="Search workspace..."
            style={{ width: 320, maxWidth: "100%", background: "var(--bg-secondary)" }}
          />
          <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            <Link href="/search" style={{ color: "var(--text-muted)", textDecoration: "none", fontSize: 13 }}>
              Marketplace
            </Link>
            <Link href="/geo" style={{ color: "var(--text-muted)", textDecoration: "none", fontSize: 13 }}>
              Geo
            </Link>
            <Link href="/admin" style={{ color: "var(--text-muted)", textDecoration: "none", fontSize: 13 }}>
              Admin
            </Link>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: "50%",
                background: "var(--gradient-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              RK
            </div>
          </div>
        </header>
        <div style={{ padding: 32 }}>{children}</div>
      </main>
    </div>
  );
}
