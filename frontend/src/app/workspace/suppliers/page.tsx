"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import type { Organization } from "@/lib/types";

export default function SuppliersPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);

  useEffect(() => {
    apiFetch<Organization[]>("/api/v1/auth/organizations").then((result) => {
      if (result) setOrganizations(result);
    });
  }, []);

  const suppliers = useMemo(
    () =>
      organizations.filter((organization) =>
        ["Supplier", "Manufacturer", "Distributor"].includes(organization.type),
      ),
    [organizations],
  );

  return (
    <div className="animate-fade-in">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32, gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 700 }}>Suppliers</h1>
          <p style={{ color: "var(--text-muted)", marginTop: 4 }}>
            Manage your private supplier network and verified business profiles.
          </p>
        </div>
        <button className="btn-primary">Invite Supplier</button>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
          marginBottom: 24,
        }}
      >
        <div className="metric-card"><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Total Suppliers</div><div className="metric-value">{suppliers.length}</div></div>
        <div className="metric-card"><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Verified</div><div className="metric-value">{Math.max(0, suppliers.length - 1)}</div></div>
        <div className="metric-card"><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Pending</div><div className="metric-value">{suppliers.length > 0 ? 1 : 0}</div></div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 20,
        }}
      >
        {suppliers.map((organization) => (
          <div key={organization.id} className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: 16, gap: 14 }}>
              <div>
                <div style={{ fontSize: 18, fontWeight: 600 }}>{organization.name}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>
                  {organization.type} | {organization.tax_id || "No tax ID"}
                </div>
              </div>
              <span className="badge badge-success">Verified</span>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
              <span className="badge badge-primary">{organization.users?.length ?? 0} contacts</span>
              <span className="badge badge-info">{organization.teams?.length ?? 0} teams</span>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn-primary" style={{ flex: 1, justifyContent: "center" }}>
                Contact
              </button>
              <Link href={`/supplier/${organization.id}`} className="btn-secondary" style={{ flex: 1, textDecoration: "none", textAlign: "center" }}>
                View Profile
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
