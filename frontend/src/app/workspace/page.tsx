"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { BomItem, DocumentRecord, Product, PurchaseOrder, RfqRequest } from "@/lib/types";

type DashboardState = {
  products: Product[];
  rfqs: RfqRequest[];
  orders: PurchaseOrder[];
  bom: BomItem[];
  docs: DocumentRecord[];
};

export default function WorkspaceDashboard() {
  const [data, setData] = useState<DashboardState>({
    products: [],
    rfqs: [],
    orders: [],
    bom: [],
    docs: [],
  });

  useEffect(() => {
    async function loadDashboard() {
      try {
        const [products, rfqs, orders, bom, docs] = await Promise.all([
          apiFetch<Product[]>("/api/v1/catalog/products"),
          apiFetch<RfqRequest[]>("/api/v1/rfq"),
          apiFetch<PurchaseOrder[]>("/api/v1/procurement/orders"),
          apiFetch<BomItem[]>("/api/v1/bom"),
          apiFetch<DocumentRecord[]>("/api/v1/documents"),
        ]);

        setData({
          products,
          rfqs,
          orders,
          bom,
          docs,
        });
      } catch {
        setData({
          products: [],
          rfqs: [],
          orders: [],
          bom: [],
          docs: [],
        });
      }
    }

    void loadDashboard();
  }, []);

  const metrics = [
    { label: "Products Listed", value: data.products.length, trend: "+12%" },
    { label: "Active RFQs", value: data.rfqs.length, trend: "+8%" },
    { label: "Purchase Orders", value: data.orders.length, trend: "+5%" },
    { label: "BOM Components", value: data.bom.length, trend: "+15%" },
  ];

  return (
    <div className="animate-fade-in">
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: 28, fontWeight: 700 }}>Dashboard</h1>
        <p style={{ color: "var(--text-muted)", marginTop: 4 }}>
          Procurement workspace snapshot across marketplace, RFQ, BOM, and document flows.
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 20,
          marginBottom: 32,
        }}
      >
        {metrics.map((metric) => (
          <div key={metric.label} className="metric-card">
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 8 }}>
              {metric.label}
            </div>
            <div className="metric-value">{metric.value}</div>
            <div style={{ marginTop: 12, fontSize: 12, color: "#34d399" }}>
              {metric.trend} this month
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: 24,
        }}
      >
        <div className="card">
          <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 14 }}>Recent RFQs</h3>
          <div style={{ display: "grid", gap: 12 }}>
            {data.rfqs.slice(0, 4).map((rfq) => (
              <div key={rfq.id} style={{ paddingBottom: 12, borderBottom: "1px solid var(--border-color)" }}>
                <div style={{ fontWeight: 500 }}>{rfq.title}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  Qty: {rfq.quantity.toLocaleString()} {rfq.unit} | {rfq.category}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 14 }}>Purchase Orders</h3>
          <div style={{ display: "grid", gap: 12 }}>
            {data.orders.slice(0, 4).map((po) => (
              <div key={po.id} style={{ paddingBottom: 12, borderBottom: "1px solid var(--border-color)" }}>
                <div style={{ fontWeight: 500 }}>{po.po_number}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  ${Number(po.total_amount).toLocaleString()} {po.currency} | {po.status}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 14 }}>BOM Overview</h3>
          <div style={{ display: "grid", gap: 12 }}>
            {data.bom.slice(0, 4).map((item) => (
              <div key={item.id} style={{ paddingBottom: 12, borderBottom: "1px solid var(--border-color)" }}>
                <div style={{ fontWeight: 500 }}>{item.component_name}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  {item.primary_supplier} | ${Number(item.estimated_cost).toFixed(2)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 14 }}>Recent Documents</h3>
          <div style={{ display: "grid", gap: 12 }}>
            {data.docs.slice(0, 4).map((doc) => (
              <div key={doc.id} style={{ paddingBottom: 12, borderBottom: "1px solid var(--border-color)" }}>
                <div style={{ fontWeight: 500 }}>{doc.name}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  {doc.doc_type} | {doc.status}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
