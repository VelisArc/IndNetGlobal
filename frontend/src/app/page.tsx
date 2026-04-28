import Link from "next/link";

const categories = [
  { name: "Electronics", count: 2840, color: "#6366f1" },
  { name: "Industrial Equipment", count: 1560, color: "#8b5cf6" },
  { name: "Raw Materials", count: 980, color: "#06b6d4" },
  { name: "Automotive Parts", count: 1230, color: "#10b981" },
  { name: "Packaging", count: 670, color: "#f59e0b" },
  { name: "Chemicals", count: 890, color: "#f43f5e" },
];

const stats = [
  { label: "Active Suppliers", value: "12,500+" },
  { label: "Products Listed", value: "85,000+" },
  { label: "RFQs Processed", value: "34,000+" },
  { label: "Countries", value: "45+" },
];

const features = [
  {
    title: "B2B Marketplace",
    desc: "Discover verified suppliers, manufacturers, and distributors with structured product data.",
  },
  {
    title: "Private Workspace",
    desc: "Run confidential BOM, procurement, supplier graph, and approval workflows inside your own company space.",
  },
  {
    title: "Connected Operations",
    desc: "Bridge sourcing, logistics, compliance, document handling, and quote comparison in one workflow.",
  },
  {
    title: "Geo Commerce",
    desc: "List industrial land, warehouses, and regional opportunities with map-ready metadata and lead capture.",
  },
  {
    title: "AI Assistance",
    desc: "Support supplier matching, BOM reasoning, quote summary, risk scoring, and procurement recommendations.",
  },
  {
    title: "Trust Layer",
    desc: "Keep org-level isolation, audit logs, verification pipelines, and role-based visibility as core defaults.",
  },
];

export default function Home() {
  return (
    <div style={{ background: "var(--bg-primary)" }}>
      <nav
        className="glass"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          borderBottom: "1px solid var(--border-color)",
        }}
      >
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            padding: "16px 24px",
            display: "flex",
            gap: 16,
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
          }}
        >
          <Link
            href="/"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              textDecoration: "none",
            }}
          >
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: "var(--gradient-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                color: "white",
              }}
            >
              IN
            </div>
            <span
              style={{
                fontSize: 20,
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              IndNetGlobal
            </span>
          </Link>

          <div
            style={{
              display: "flex",
              gap: 12,
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <Link href="/search" style={{ color: "var(--text-secondary)", textDecoration: "none" }}>
              Marketplace
            </Link>
            <Link href="/categories" style={{ color: "var(--text-secondary)", textDecoration: "none" }}>
              Categories
            </Link>
            <Link href="/geo" style={{ color: "var(--text-secondary)", textDecoration: "none" }}>
              Geo Commerce
            </Link>
            <Link href="/workspace" style={{ color: "var(--text-secondary)", textDecoration: "none" }}>
              Workspace
            </Link>
            <Link href="/admin" style={{ color: "var(--text-secondary)", textDecoration: "none" }}>
              Admin
            </Link>
            <Link href="/auth/login" className="btn-secondary" style={{ textDecoration: "none" }}>
              Sign In
            </Link>
            <Link href="/auth/register" className="btn-primary" style={{ textDecoration: "none" }}>
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      <section
        style={{
          position: "relative",
          overflow: "hidden",
          background: "var(--gradient-hero)",
        }}
      >
        <div className="glow-orb" style={{ width: 420, height: 420, background: "#6366f1", top: "6%", left: "10%" }} />
        <div className="glow-orb" style={{ width: 340, height: 340, background: "#06b6d4", bottom: "5%", right: "12%" }} />

        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            padding: "96px 24px 80px",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 32,
            alignItems: "center",
          }}
        >
          <div style={{ position: "relative", zIndex: 2 }}>
            <span className="badge badge-primary" style={{ marginBottom: 18 }}>
              Research-grade B2B platform
            </span>
            <h1
              style={{
                fontSize: "clamp(2.6rem, 6vw, 4.8rem)",
                lineHeight: 1.04,
                fontWeight: 800,
                letterSpacing: "-0.03em",
                marginBottom: 20,
              }}
            >
              Public marketplace.
              <br />
              Private procurement brain.
            </h1>
            <p
              style={{
                fontSize: 18,
                color: "var(--text-secondary)",
                maxWidth: 640,
                lineHeight: 1.7,
                marginBottom: 28,
              }}
            >
              IndNetGlobal combines supplier discovery, BOM workflows, RFQ operations,
              approval routing, documents, geo listings, and AI-ready business data in
              one platform.
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Link href="/workspace" className="btn-primary" style={{ textDecoration: "none" }}>
                Open Workspace
              </Link>
              <Link href="/search" className="btn-secondary" style={{ textDecoration: "none" }}>
                Explore Marketplace
              </Link>
            </div>
          </div>

          <div className="card" style={{ position: "relative", zIndex: 2 }}>
            <div style={{ display: "grid", gap: 14 }}>
              {[
                "Private product blueprint with multi-supplier mapping",
                "Quote comparison and approval workflows",
                "Supplier-buyer chat and document vault",
                "Geo-commerce listings for industrial land and warehouses",
              ].map((item) => (
                <div
                  key={item}
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "center",
                    padding: "14px 16px",
                    borderRadius: 12,
                    background: "rgba(99,102,241,0.08)",
                    border: "1px solid rgba(99,102,241,0.12)",
                  }}
                >
                  <div
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 99,
                      background: "var(--accent-cyan)",
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ color: "var(--text-primary)", lineHeight: 1.5 }}>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section
        style={{
          borderTop: "1px solid var(--border-color)",
          borderBottom: "1px solid var(--border-color)",
          background: "var(--bg-secondary)",
        }}
      >
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            padding: "32px 24px",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 20,
          }}
        >
          {stats.map((item) => (
            <div key={item.label} style={{ textAlign: "center" }}>
              <div className="metric-value" style={{ fontSize: 34 }}>
                {item.value}
              </div>
              <div style={{ marginTop: 6, color: "var(--text-muted)", fontSize: 14 }}>
                {item.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ maxWidth: 1280, margin: "0 auto", padding: "88px 24px" }}>
        <div style={{ maxWidth: 720, marginBottom: 42 }}>
          <h2 style={{ fontSize: 40, fontWeight: 700, marginBottom: 12 }}>
            Built for discoverability outside and operational intelligence inside
          </h2>
          <p style={{ color: "var(--text-secondary)", lineHeight: 1.7 }}>
            The platform keeps public listings and private company graphs separate,
            then connects them through controlled bridges like supplier invites, RFQs,
            shared rooms, and procurement workflows.
          </p>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: 20,
          }}
        >
          {features.map((feature) => (
            <div key={feature.title} className="card">
              <h3 style={{ fontSize: 20, fontWeight: 600, marginBottom: 10 }}>{feature.title}</h3>
              <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                {feature.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section style={{ background: "var(--bg-secondary)", padding: "88px 0" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", padding: "0 24px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "end",
              gap: 16,
              marginBottom: 28,
              flexWrap: "wrap",
            }}
          >
            <div>
              <h2 style={{ fontSize: 38, fontWeight: 700, marginBottom: 10 }}>Category launchpad</h2>
              <p style={{ color: "var(--text-secondary)" }}>
                Start with strong industrial wedges and expand with canonical taxonomy.
              </p>
            </div>
            <Link href="/categories" className="btn-secondary" style={{ textDecoration: "none" }}>
              View All Categories
            </Link>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 18,
            }}
          >
            {categories.map((category) => (
              <Link
                key={category.name}
                href={`/categories/${category.name.toLowerCase().replace(/\s+/g, "-")}`}
                style={{ textDecoration: "none" }}
              >
                <div className="card" style={{ borderTop: `4px solid ${category.color}` }}>
                  <div style={{ fontSize: 18, fontWeight: 600, color: "var(--text-primary)", marginBottom: 6 }}>
                    {category.name}
                  </div>
                  <div style={{ color: "var(--text-muted)" }}>
                    {category.count.toLocaleString()} indexed products
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section style={{ maxWidth: 1280, margin: "0 auto", padding: "88px 24px" }}>
        <div
          className="card animate-pulse-glow"
          style={{
            background:
              "linear-gradient(135deg, rgba(99,102,241,0.1), rgba(6,182,212,0.06))",
            border: "1px solid rgba(99,102,241,0.18)",
            textAlign: "center",
          }}
        >
          <h2 style={{ fontSize: 34, fontWeight: 700, marginBottom: 12 }}>
            Start with procurement and supplier workflows, then expand outward
          </h2>
          <p
            style={{
              color: "var(--text-secondary)",
              maxWidth: 720,
              margin: "0 auto 28px",
              lineHeight: 1.7,
            }}
          >
            The repo now includes a runnable local demo for marketplace, workspace,
            geo listings, admin, auth, chat, RFQs, documents, orders, and BOM.
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/auth/register" className="btn-primary" style={{ textDecoration: "none" }}>
              Create Demo Account
            </Link>
            <Link href="/admin" className="btn-secondary" style={{ textDecoration: "none" }}>
              Open Admin Console
            </Link>
          </div>
        </div>
      </section>

      <footer
        style={{
          borderTop: "1px solid var(--border-color)",
          padding: "32px 24px",
          background: "var(--bg-surface)",
        }}
      >
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: "var(--gradient-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 12,
                color: "white",
              }}
            >
              IN
            </div>
            <span style={{ fontWeight: 600, fontSize: 14 }}>IndNetGlobal</span>
          </div>
          <div style={{ display: "flex", gap: 18, fontSize: 13, color: "var(--text-muted)", flexWrap: "wrap" }}>
            <Link href="/search" style={{ color: "inherit", textDecoration: "none" }}>
              Marketplace
            </Link>
            <Link href="/workspace" style={{ color: "inherit", textDecoration: "none" }}>
              Workspace
            </Link>
            <Link href="/geo" style={{ color: "inherit", textDecoration: "none" }}>
              Geo Commerce
            </Link>
            <Link href="/admin" style={{ color: "inherit", textDecoration: "none" }}>
              Admin
            </Link>
          </div>
          <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
            Copyright 2026 IndNetGlobal
          </div>
        </div>
      </footer>
    </div>
  );
}
