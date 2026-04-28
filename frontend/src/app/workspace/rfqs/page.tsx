"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { Quote, RfqRequest } from "@/lib/types";

export default function RFQsPage() {
  const [rfqs, setRfqs] = useState<RfqRequest[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [tab, setTab] = useState<"rfqs" | "quotes">("rfqs");

  useEffect(() => {
    apiFetch<RfqRequest[]>("/api/v1/rfq").then((result) => {
      if (result) setRfqs(result);
    });
    apiFetch<Quote[]>("/api/v1/rfq/quotes/all").then((result) => {
      if (result) setQuotes(result);
    });
  }, []);

  return (
    <div className="animate-fade-in">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32, gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 700 }}>RFQs and Quotes</h1>
          <p style={{ color: "var(--text-muted)", marginTop: 4 }}>
            Manage quote requests, supplier responses, and comparison workflows.
          </p>
        </div>
        <button className="btn-primary">New RFQ</button>
      </div>

      <div style={{ display: "flex", gap: 4, marginBottom: 24, background: "var(--bg-secondary)", borderRadius: 10, padding: 4, width: "fit-content" }}>
        {(["rfqs", "quotes"] as const).map((item) => (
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
            {item === "rfqs" ? `RFQs (${rfqs.length})` : `Quotes (${quotes.length})`}
          </button>
        ))}
      </div>

      {tab === "rfqs" && (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Product</th>
                <th>Quantity</th>
                <th>Deadline</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rfqs.map((rfq) => (
                <tr key={rfq.id}>
                  <td>{rfq.title}</td>
                  <td>{rfq.product_name}</td>
                  <td>{rfq.quantity.toLocaleString()} {rfq.unit}</td>
                  <td>{rfq.deadline}</td>
                  <td>{rfq.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "quotes" && (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Unit Price</th>
                <th>Total</th>
                <th>Lead Time</th>
                <th>MOQ</th>
                <th>Validity</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((quote) => (
                <tr key={quote.id}>
                  <td>{quote.supplier_organization?.name || "-"}</td>
                  <td>${Number(quote.unit_price).toFixed(2)}</td>
                  <td>${Number(quote.total_price).toLocaleString()}</td>
                  <td>{quote.lead_time_days} days</td>
                  <td>{quote.moq.toLocaleString()}</td>
                  <td>{quote.validity}</td>
                  <td>{quote.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
