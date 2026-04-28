"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { Product } from "@/lib/types";

export default function SearchPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  useEffect(() => {
    apiFetch<Product[]>("/api/v1/catalog/products").then((result) => {
      if (result) {
        setProducts(result);
      }
    });
  }, []);

  const filtered = useMemo(() => {
    return products.filter((product) => {
      const queryMatch =
        !query ||
        product.name.toLowerCase().includes(query.toLowerCase()) ||
        product.organization?.name?.toLowerCase().includes(query.toLowerCase()) ||
        product.category?.name?.toLowerCase().includes(query.toLowerCase());

      const categoryMatch =
        categoryFilter === "all" ||
        product.category?.name?.toLowerCase().includes(categoryFilter);

      return queryMatch && categoryMatch;
    });
  }, [categoryFilter, products, query]);

  return (
    <div style={{ background: "var(--bg-primary)", minHeight: "100vh" }}>
      <nav
        style={{
          borderBottom: "1px solid var(--border-color)",
          background: "var(--bg-surface)",
          position: "sticky",
          top: 0,
          zIndex: 50,
        }}
      >
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            padding: "16px 24px",
            display: "flex",
            alignItems: "center",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <Link
            href="/"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              textDecoration: "none",
            }}
          >
            <div
              style={{
                width: 32,
                height: 32,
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
            <span style={{ fontWeight: 700, color: "var(--text-primary)" }}>
              IndNetGlobal
            </span>
          </Link>
          <input
            className="input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products, suppliers, components..."
            style={{ flex: 1, minWidth: 240 }}
          />
          <Link href="/workspace" style={{ color: "var(--text-muted)", textDecoration: "none", fontSize: 13 }}>
            Workspace
          </Link>
          <Link href="/geo" style={{ color: "var(--text-muted)", textDecoration: "none", fontSize: 13 }}>
            Geo
          </Link>
        </div>
      </nav>

      <div
        style={{
          maxWidth: 1280,
          margin: "0 auto",
          padding: "32px 24px",
          display: "grid",
          gridTemplateColumns: "280px minmax(0, 1fr)",
          gap: 24,
        }}
      >
        <aside className="card" style={{ height: "fit-content" }}>
          <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>Search Filters</h3>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 12, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>
              Category
            </label>
            <select
              className="input"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="all">All Categories</option>
              <option value="electronics">Electronics</option>
              <option value="industrial">Industrial</option>
              <option value="materials">Raw Materials</option>
            </select>
          </div>
          <div style={{ display: "grid", gap: 10, color: "var(--text-secondary)", fontSize: 14 }}>
            <div>Public marketplace discovery</div>
            <div>Supplier and product matching</div>
            <div>RFQ bridge into private workspace</div>
          </div>
        </aside>

        <section>
          <div style={{ marginBottom: 20, display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <div style={{ fontSize: 14, color: "var(--text-muted)" }}>
              Showing {filtered.length} products
            </div>
            <Link href="/workspace/rfqs" className="btn-secondary" style={{ textDecoration: "none" }}>
              Open RFQ Desk
            </Link>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
              gap: 16,
            }}
          >
            {filtered.map((product) => (
              <Link
                key={product.id}
                href={`/product/${product.id}`}
                style={{ textDecoration: "none" }}
              >
                <div className="card" style={{ cursor: "pointer", height: "100%" }}>
                  <div
                    style={{
                      height: 120,
                      borderRadius: 10,
                      background:
                        "linear-gradient(135deg, var(--bg-secondary), var(--bg-card))",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: 16,
                      color: "var(--text-muted)",
                      letterSpacing: "0.14em",
                    }}
                  >
                    PRODUCT
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4, color: "var(--text-primary)" }}>
                    {product.name}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 10 }}>
                    {product.organization?.name || "Supplier"} | {product.category?.name || "Catalog"}
                  </div>
                  <div style={{ display: "grid", gap: 6, color: "var(--text-secondary)", fontSize: 14 }}>
                    <div>Base price: ${Number(product.base_price).toFixed(2)}</div>
                    <div>MOQ: {product.moq.toLocaleString()}</div>
                    <div>Lead time: {product.lead_time_days} days</div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
