"use client";

import React, { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { RefreshCw, Plus, Lock, Eye, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

const BASE = "/private/data-protection";

type Policy = {
  id: string; name: string; field_name: string; pii_kind: string;
  strategy: string; version: number; enabled: boolean;
};
type Run = {
  id: string; name: string; records_processed: number;
  fields_protected: number; tokens_created: number; created_at: string;
};

export default function DataProtectionPage() {
  const [tab, setTab] = useState<"policies" | "runs" | "events">("policies");
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<string | null>(null);
  const [maskResult, setMaskResult] = useState<any>(null);
  const [revealed, setRevealed] = useState<any>(null);

  const [policyForm, setPolicyForm] = useState({
    name: "", field_name: "", pii_kind: "email", strategy: "mask", version: "1",
  });
  const [maskForm, setMaskForm] = useState({ payload: "{\n  \"email\": \"alice@example.com\"\n}", fields: "", run_name: "" });
  const [token, setToken] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, r, e, s] = await Promise.all([
        api.get(`${BASE}/policies`), api.get(`${BASE}/runs`),
        api.get(`${BASE}/events`), api.get(`${BASE}/stats`),
      ]);
      setPolicies(p.data?.data || []);
      setRuns(r.data?.data || []);
      setEvents(e.data?.data || []);
      setStats(s.data || null);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to load data protection settings");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const submitPolicy = async () => {
    try {
      await api.post(`${BASE}/policies`, {
        ...policyForm, version: Number(policyForm.version),
      });
      toast.success("Masking policy created");
      setDialog(null);
      await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || "Failed to create policy"); }
  };

  const runMask = async () => {
    try {
      const payload = JSON.parse(maskForm.payload);
      const fields = maskForm.fields.split(",").map((f) => f.trim()).filter(Boolean);
      const res = await api.post(`${BASE}/mask`, {
        payload,
        fields: fields.length ? fields : undefined,
        run_name: maskForm.run_name || undefined,
      });
      setMaskResult(res.data);
      toast.success("Payload masked");
      await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || "Failed to mask payload"); }
  };

  const reveal = async () => {
    try {
      const res = await api.post(`${BASE}/detokenize`, { token });
      setRevealed(res.data);
      toast.success("Token revealed and audited");
      await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || "Failed to reveal token"); }
  };

  const toggle = async (policy: Policy) => {
    try {
      await api.post(`${BASE}/policies/${policy.id}/enabled`, { enabled: !policy.enabled });
      await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || "Failed to update policy"); }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><ShieldCheck /> Data Protection</h1>
          <p className="text-muted-foreground text-sm">
            Format-preserving masking and keyed, deterministic tokenisation for sensitive fields.
          </p>
        </div>
        <Button variant="outline" onClick={load}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          ["Policies", stats?.total_policies], ["Enabled", stats?.enabled_policies],
          ["Tokenizers", stats?.tokenize_policies], ["Runs", stats?.total_runs],
          ["Fields protected", stats?.fields_protected], ["Tokens created", stats?.tokens_created],
        ].map(([label, value]) => (
          <Card key={String(label)}><CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-xl font-semibold">{value ?? "—"}</div>
          </CardContent></Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {(["policies", "runs", "events"] as const).map((t) => (
          <Button key={t} variant={tab === t ? "primary" : "outline"} onClick={() => setTab(t)}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </Button>
        ))}
        <Button onClick={() => setDialog("policy")}><Plus className="h-4 w-4 mr-2" />New policy</Button>
        <Button variant="outline" onClick={() => setDialog("mask")}><Lock className="h-4 w-4 mr-2" />Mask payload</Button>
        <Button variant="outline" onClick={() => setDialog("reveal")}><Eye className="h-4 w-4 mr-2" />Reveal token</Button>
      </div>

      {loading ? <Card><CardContent className="p-8 text-center text-muted-foreground">Loading…</CardContent></Card> : (
        <>
          {tab === "policies" && <Card><CardContent className="p-0">
            <table className="w-full text-sm"><thead><tr className="border-b text-left">
              <th className="p-3">Name</th><th className="p-3">Field</th><th className="p-3">PII kind</th>
              <th className="p-3">Strategy</th><th className="p-3">Version</th><th className="p-3">Enabled</th><th className="p-3">Action</th>
            </tr></thead><tbody>
              {policies.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">No masking policies configured.</td></tr>}
              {policies.map((p) => (
                <tr key={p.id} className="border-b">
                  <td className="p-3">{p.name}</td><td className="p-3 font-mono text-xs">{p.field_name}</td>
                  <td className="p-3"><Badge variant="outline">{p.pii_kind}</Badge></td>
                  <td className="p-3"><Badge variant={p.strategy === "tokenize" ? "primary" : "secondary"}>{p.strategy}</Badge></td>
                  <td className="p-3">v{p.version}</td><td className="p-3">{p.enabled ? "Yes" : "No"}</td>
                  <td className="p-3"><Button size="sm" variant="outline" onClick={() => toggle(p)}>{p.enabled ? "Disable" : "Enable"}</Button></td>
                </tr>
              ))}
            </tbody></table>
          </CardContent></Card>}

          {tab === "runs" && <Card><CardContent className="p-0">
            <table className="w-full text-sm"><thead><tr className="border-b text-left">
              <th className="p-3">Run</th><th className="p-3">Records</th><th className="p-3">Fields protected</th>
              <th className="p-3">Tokens</th><th className="p-3">Created</th>
            </tr></thead><tbody>
              {runs.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No masking runs yet.</td></tr>}
              {runs.map((r) => (
                <tr key={r.id} className="border-b"><td className="p-3">{r.name}</td>
                  <td className="p-3">{r.records_processed}</td><td className="p-3">{r.fields_protected}</td>
                  <td className="p-3">{r.tokens_created}</td>
                  <td className="p-3">{new Date(r.created_at).toLocaleString()}</td></tr>
              ))}
            </tbody></table>
          </CardContent></Card>}

          {tab === "events" && <Card><CardContent className="p-0">
            <table className="w-full text-sm"><thead><tr className="border-b text-left">
              <th className="p-3">Action</th><th className="p-3">Actor</th><th className="p-3">Time</th>
            </tr></thead><tbody>
              {events.length === 0 && <tr><td colSpan={3} className="p-6 text-center text-muted-foreground">No protection events yet.</td></tr>}
              {events.map((e) => (
                <tr key={e.id} className="border-b"><td className="p-3"><Badge variant="outline">{e.action}</Badge></td>
                  <td className="p-3 font-mono text-xs">{e.actor_user_id?.slice(0, 8) || "—"}</td>
                  <td className="p-3">{new Date(e.created_at).toLocaleString()}</td></tr>
              ))}
            </tbody></table>
          </CardContent></Card>}
        </>
      )}

      {dialog && <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setDialog(null)}>
        <div className="w-full max-w-xl" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
          <Card><CardHeader><CardTitle>{dialog === "policy" ? "Create masking policy" : dialog === "mask" ? "Mask a payload" : "Reveal a token"}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {dialog === "policy" && <>
                <Input placeholder="Policy name" value={policyForm.name} onChange={(e) => setPolicyForm({ ...policyForm, name: e.target.value })} />
                <Input placeholder="Field path (e.g. user.email)" value={policyForm.field_name} onChange={(e) => setPolicyForm({ ...policyForm, field_name: e.target.value })} />
                <select className="w-full border rounded p-2" value={policyForm.pii_kind} onChange={(e) => setPolicyForm({ ...policyForm, pii_kind: e.target.value })}>
                  {["email", "phone", "card", "aadhaar", "pan", "generic"].map((k) => <option key={k}>{k}</option>)}
                </select>
                <select className="w-full border rounded p-2" value={policyForm.strategy} onChange={(e) => setPolicyForm({ ...policyForm, strategy: e.target.value })}>
                  {["mask", "tokenize", "redact"].map((s) => <option key={s}>{s}</option>)}
                </select>
                <Input placeholder="Version" type="number" value={policyForm.version} onChange={(e) => setPolicyForm({ ...policyForm, version: e.target.value })} />
                <Button onClick={submitPolicy}>Create policy</Button>
              </>}
              {dialog === "mask" && <>
                <textarea className="w-full h-40 border rounded p-2 font-mono text-xs" value={maskForm.payload}
                  onChange={(e) => setMaskForm({ ...maskForm, payload: e.target.value })} />
                <Input placeholder="Fields (comma separated, optional)" value={maskForm.fields}
                  onChange={(e) => setMaskForm({ ...maskForm, fields: e.target.value })} />
                <Input placeholder="Run name (optional)" value={maskForm.run_name}
                  onChange={(e) => setMaskForm({ ...maskForm, run_name: e.target.value })} />
                <Button onClick={runMask}>Mask payload</Button>
                {maskResult && <pre className="text-xs bg-muted p-2 rounded overflow-auto">{JSON.stringify(maskResult, null, 2)}</pre>}
              </>}
              {dialog === "reveal" && <>
                <Input placeholder="Token (tok_v1_…)" value={token} onChange={(e) => setToken(e.target.value)} />
                <Button onClick={reveal}>Reveal</Button>
                {revealed && <pre className="text-xs bg-muted p-2 rounded">{JSON.stringify(revealed, null, 2)}</pre>}
              </>}
              <Button variant="outline" onClick={() => setDialog(null)}>Close</Button>
            </CardContent>
          </Card>
        </div>
      </div>}
    </div>
  );
}
