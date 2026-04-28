"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { AuditLog, GeoListing, Organization } from "@/lib/types";

export default function AdminPage() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [audits, setAudits] = useState<AuditLog[]>([]);
  const [geo, setGeo] = useState<GeoListing[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadAdminData() {
      try {
        const [organizations, auditLogs, geoListings] = await Promise.all([
          apiFetch<Organization[]>("/api/v1/auth/organizations"),
          apiFetch<AuditLog[]>("/api/v1/audit"),
          apiFetch<GeoListing[]>("/api/v1/geo"),
        ]);

        setOrgs(organizations);
        setAudits(auditLogs);
        setGeo(geoListings);
      } catch {
        setError("Admin access requires a signed-in admin account.");
      }
    }

    void loadAdminData();
  }, []);

  return (
    <div style={{ maxWidth: 1280, margin: "0 auto", padding: "40px 24px 64px" }}>
      <div style={{ marginBottom: 30 }}>
        <h1 style={{ fontSize: 34, fontWeight: 700, marginBottom: 8 }}>
          Trust and Admin Console
        </h1>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7, maxWidth: 760 }}>
          Monitor verification, moderation, organization coverage, geo listings,
          and audit activity from one operator view.
        </p>
        {error && <div className="badge badge-danger" style={{ marginTop: 12 }}>{error}</div>}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
          marginBottom: 26,
        }}
      >
        <div className="metric-card">
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Organizations</div>
          <div className="metric-value">{orgs.length}</div>
        </div>
        <div className="metric-card">
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Suppliers and Mfg</div>
          <div className="metric-value">
            {orgs.filter((org) => ["Supplier", "Manufacturer", "Distributor"].includes(org.type)).length}
          </div>
        </div>
        <div className="metric-card">
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Geo Listings</div>
          <div className="metric-value">{geo.length}</div>
        </div>
        <div className="metric-card">
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Audit Events</div>
          <div className="metric-value">{audits.length}</div>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1.2fr) minmax(0, 1fr)",
          gap: 22,
        }}
      >
        <div className="card">
          <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 14 }}>Organization Registry</h2>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Users</th>
                  <th>Teams</th>
                </tr>
              </thead>
              <tbody>
                {orgs.map((org) => (
                  <tr key={org.id}>
                    <td>{org.name}</td>
                    <td>{org.type}</td>
                    <td>{org.users?.length ?? 0}</td>
                    <td>{org.teams?.length ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 14 }}>Latest Audit Trail</h2>
          <div style={{ display: "grid", gap: 12 }}>
                {audits.slice(0, 8).map((log) => (
              <div
                key={log.id}
                style={{
                  padding: "12px 14px",
                  borderRadius: 12,
                  background: "var(--bg-secondary)",
                  border: "1px solid var(--border-color)",
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: 4 }}>
                  {log.action} {log.entity_type}
                </div>
                <div style={{ color: "var(--text-secondary)", fontSize: 14 }}>
                  {log.details || "Operational audit event"}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
