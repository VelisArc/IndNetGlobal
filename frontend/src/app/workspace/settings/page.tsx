"use client";
import { useEffect, useState } from "react";
import { apiFetch, putJson } from "@/lib/api";

type MeResponse = {
  organization: {
    id: string;
    name: string;
    type: string;
    tax_id?: string | null;
  };
};

export default function SettingsPage() {
  const [form, setForm] = useState({
    orgName: "",
    orgType: "",
    taxId: "",
    pan: "",
    description: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    async function loadSettings() {
      try {
        const me = await apiFetch<MeResponse>("/api/v1/auth/me");
        setForm((current) => ({
          ...current,
          orgName: me.organization.name ?? "",
          orgType: me.organization.type ?? "",
          taxId: me.organization.tax_id ?? "",
        }));
      } catch {
        setMessage("Sign in first to load your organization settings.");
      } finally {
        setLoading(false);
      }
    }

    void loadSettings();
  }, []);

  async function handleSave() {
    try {
      setSaving(true);
      setMessage(null);
      await putJson("/api/v1/orgs/me/profile", {
        description: form.description || null,
      });
      setMessage("Settings saved successfully.");
    } catch {
      setMessage("We could not save settings. Please sign in again and retry.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="animate-fade-in">
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 32 }}>Settings</h1>
      <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 32 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {["Organization", "Team", "Permissions", "Notifications", "API Keys", "Security"].map((s, i) => (
            <div key={i} style={{ padding: "10px 16px", borderRadius: 8, cursor: "pointer", fontSize: 14, fontWeight: i === 0 ? 600 : 400, color: i === 0 ? "var(--accent-primary)" : "var(--text-muted)", background: i === 0 ? "rgba(99,102,241,0.1)" : "transparent" }}>{s}</div>
          ))}
        </div>
        <div>
          <div className="card" style={{ marginBottom: 24 }}>
            <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 20 }}>Organization Details</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div><label style={{ fontSize: 12, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>Company Name</label><input className="input" value={form.orgName} onChange={(event) => setForm((current) => ({ ...current, orgName: event.target.value }))} disabled={loading} /></div>
              <div><label style={{ fontSize: 12, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>Type</label><input className="input" value={form.orgType} onChange={(event) => setForm((current) => ({ ...current, orgType: event.target.value }))} disabled={loading} /></div>
              <div><label style={{ fontSize: 12, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>GST Number</label><input className="input" value={form.taxId} onChange={(event) => setForm((current) => ({ ...current, taxId: event.target.value }))} disabled={loading} /></div>
              <div><label style={{ fontSize: 12, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>PAN</label><input className="input" value={form.pan} onChange={(event) => setForm((current) => ({ ...current, pan: event.target.value }))} placeholder="Optional" /></div>
              <div style={{ gridColumn: "1 / -1" }}><label style={{ fontSize: 12, color: "var(--text-muted)", display: "block", marginBottom: 6 }}>Description</label><textarea className="input" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="Add a short organization profile" style={{ minHeight: 120, resize: "vertical" }} /></div>
            </div>
            <button className="btn-primary" style={{ marginTop: 20 }} onClick={handleSave} disabled={saving || loading}>{saving ? "Saving..." : "Save Changes"}</button>
            {message && <div className={`badge ${message.includes("successfully") ? "badge-success" : "badge-warning"}`} style={{ marginTop: 16 }}>{message}</div>}
          </div>
          <div className="card" style={{ marginBottom: 24 }}>
            <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 20 }}>Security</h3>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: "1px solid var(--border-color)" }}>
              <div><div style={{ fontSize: 14, fontWeight: 500 }}>Two-Factor Authentication</div><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Add extra security to your account</div></div>
              <button className="btn-secondary" style={{ padding: "6px 16px", fontSize: 13 }}>Enable</button>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: "1px solid var(--border-color)" }}>
              <div><div style={{ fontSize: 14, fontWeight: 500 }}>Active Sessions</div><div style={{ fontSize: 12, color: "var(--text-muted)" }}>Manage logged-in devices</div></div>
              <span className="badge badge-success">2 active</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0" }}>
              <div><div style={{ fontSize: 14, fontWeight: 500 }}>Audit Log</div><div style={{ fontSize: 12, color: "var(--text-muted)" }}>View all actions on your account</div></div>
              <button className="btn-secondary" style={{ padding: "6px 16px", fontSize: 13 }}>View Logs</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
