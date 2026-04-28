"use client";

import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { BomItem, Product } from "@/lib/types";

export default function ProductsBOM() {
  const [bom, setBom] = useState<BomItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [tab, setTab] = useState<"bom" | "products">("bom");

  useEffect(() => {
    apiFetch<BomItem[]>("/api/v1/bom").then((result) => {
      if (result) setBom(result);
    });
    apiFetch<Product[]>("/api/v1/catalog/products").then((result) => {
      if (result) setProducts(result);
    });
  }, []);

  const totalCost = useMemo(
    () => bom.reduce((sum, item) => sum + Number(item.estimated_cost || 0), 0),
    [bom],
  );

  return (
    <div className="animate-fade-in">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32, gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 700 }}>Products and BOM</h1>
          <p style={{ color: "var(--text-muted)", marginTop: 4 }}>
            Manage product blueprints, component sourcing, and public catalog linkage.
          </p>
        </div>
        <button className="btn-primary">Add Component</button>
      </div>

      <div style={{ display: "flex", gap: 4, marginBottom: 24, background: "var(--bg-secondary)", borderRadius: 10, padding: 4, width: "fit-content" }}>
        {(["bom", "products"] as const).map((item) => (
          <button
            key={item}
            onClick={() => setTab(item)}
            style={{
              padding: "8px 20px",
              borderRadius: 8,
              border: "none",
              cursor: "pointer",
              fontSize: 14,
              fontWeight: 500,
              background: tab === item ? "var(--accent-primary)" : "transparent",
              color: tab === item ? "white" : "var(--text-muted)",
            }}
          >
            {item === "bom" ? "BOM Builder" : "Products"}
          </button>
        ))}
      </div>

      {tab === "bom" && (
        <>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 16,
              marginBottom: 24,
            }}
          >
            <div className="metric-card"><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Total Components</div><div className="metric-value">{bom.length}</div></div>
            <div className="metric-card"><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Estimated Cost</div><div className="metric-value">${totalCost.toFixed(2)}</div></div>
            <div className="metric-card"><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Sourcing</div><div className="metric-value">{bom.filter((item) => item.status === "sourcing").length}</div></div>
            <div className="metric-card"><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Ordered</div><div className="metric-value">{bom.filter((item) => item.status === "ordered").length}</div></div>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Category</th>
                  <th>Primary Supplier</th>
                  <th>Backup</th>
                  <th>Cost</th>
                  <th>Lead Time</th>
                  <th>MOQ</th>
                  <th>Status</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {bom.map((item) => (
                  <tr key={item.id}>
                    <td>{item.component_name}</td>
                    <td>{item.component_category}</td>
                    <td>{item.primary_supplier}</td>
                    <td>{item.backup_supplier || "-"}</td>
                    <td>${Number(item.estimated_cost).toFixed(2)}</td>
                    <td>{item.lead_time_days}d</td>
                    <td>{item.moq.toLocaleString()}</td>
                    <td>{item.status}</td>
                    <td>{item.reliability_score ? Number(item.reliability_score).toFixed(1) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "products" && (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Product Name</th>
                <th>Supplier</th>
                <th>Base Price</th>
                <th>MOQ</th>
                <th>Lead Time</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <td>{product.name}</td>
                  <td>{product.organization?.name || "-"}</td>
                  <td>${Number(product.base_price).toFixed(2)}</td>
                  <td>{product.moq.toLocaleString()}</td>
                  <td>{product.lead_time_days} days</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
