"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { DocumentRecord } from "@/lib/types";

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);

  useEffect(() => {
    apiFetch<DocumentRecord[]>("/api/v1/documents").then((result) => {
      if (result) setDocuments(result);
    });
  }, []);

  return (
    <div className="animate-fade-in">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32, gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 700 }}>Documents and Compliance</h1>
          <p style={{ color: "var(--text-muted)", marginTop: 4 }}>
            Manage GST, certificates, NDA, invoices, and supporting compliance records.
          </p>
        </div>
        <button className="btn-primary">Upload Document</button>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
          gap: 16,
        }}
      >
        {documents.map((document) => (
          <div key={document.id} className="card">
            <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>{document.name}</div>
            <div style={{ color: "var(--text-muted)", marginBottom: 12 }}>
              Type: {document.doc_type} | Version {document.version ?? 1}
            </div>
            <span className={`badge ${document.status === "active" ? "badge-success" : "badge-warning"}`}>
              {document.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
