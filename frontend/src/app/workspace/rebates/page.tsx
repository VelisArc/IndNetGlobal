"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { RefreshCw, Plus, Gift, CheckCircle, Banknote, Play } from '@/components/icons/lucide-fallback';
import { toast } from "sonner";

interface Tier {
  from: number;
  to?: number | null;
  rate: number;
}

interface Agreement {
  id: string;
  supplier_id: string;
  name: string;
  description: string | null;
  status: "draft" | "active" | "suspended" | "expired" | "terminated";
  basis: string;
  tier_mode: "progressive" | "flat";
  tiers: Tier[];
  cap: number | null;
  start_date: string;
  end_date: string;
  settlement_frequency: string;
  total_earned: number;
  total_paid: number;
}

interface Claim {
  id: string;
  agreement_id: string;
  period_key: string;
  eligible_spend: number;
  earned_amount: number;
  capped: boolean;
  status: "draft" | "pending" | "approved" | "rejected" | "paid";
  created_at: string;
}

interface Stats {
  total_agreements: number;
  active_agreements: number;
  total_earned: number;
  total_paid: number;
  pending_claims: number;
}

const BASE = "/private/rebates";

export default function RebatesPage() {
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: "", supplier_id: "", basis: "purchase", tier_mode: "progressive", start_date: "", end_date: "", tiers: "0:100000:0.01,100000:500000:0.02,500000::0.03" });
  const [previewSpend, setPreviewSpend] = useState("");
  const [previewResult, setPreviewResult] = useState<any>(null);
  const [selectedAgreement, setSelectedAgreement] = useState<Agreement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [agrRes, clmRes, statsRes] = await Promise.all([
        api.get(`${BASE}/agreements`),
        api.get(`${BASE}/claims`),
        api.get(`${BASE}/stats`),
      ]);
      setAgreements(agrRes.data?.data || []);
      setClaims(clmRes.data?.data || []);
      setStats(statsRes.data || null);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to load rebates data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    try {
      const tiers = form.tiers.split(",").map((part) => {
        const [from, to, rate] = part.split(":");
        return { from: Number(from), to: to ? Number(to) : null, rate: Number(rate) };
      });
      await api.post(`${BASE}/agreements`, {
        name: form.name,
        supplier_id: form.supplier_id,
        basis: form.basis,
        tier_mode: form.tier_mode,
        tiers,
        start_date: form.start_date,
        end_date: form.end_date,
      });
      setShowCreate(false);
      toast.success("Rebate agreement created");
      load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to create agreement");
    }
  };

  const handleActivate = async (id: string) => {
    try {
      await api.post(`${BASE}/agreements/${id}/activate`);
      toast.success("Agreement activated");
      load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to activate agreement");
    }
  };

  const handlePreview = async () => {
    if (!selectedAgreement || !previewSpend) return;
    try {
      const res = await api.post(`${BASE}/agreements/${selectedAgreement.id}/preview`, {
        eligible_spend: Number(previewSpend),
      });
      setPreviewResult(res.data);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to preview rebate");
    }
  };

  const handleClaimAction = async (claimId: string, action: "approve" | "paid") => {
    try {
      await api.post(`${BASE}/claims/${claimId}/${action}`);
      toast.success(`Claim ${action === "approve" ? "approved" : "marked paid"}`);
      load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to update claim");
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-slate-200 rounded w-1/4" />
          <div className="grid grid-cols-4 gap-4">{[1, 2, 3, 4].map((i) => <div key={i} className="h-24 bg-slate-200 rounded" />)}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Supplier Rebates</h1>
          <p className="text-slate-500 mt-1">Volume incentive agreements, tiered accrual and claim settlement</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load}><RefreshCw className="h-4 w-4 mr-1" />Refresh</Button>
          <Button onClick={() => setShowCreate(true)}><Plus className="h-4 w-4 mr-1" />New Agreement</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Agreements</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{stats?.total_agreements || 0}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Active</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{stats?.active_agreements || 0}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Total Earned</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">₹{(stats?.total_earned || 0).toLocaleString()}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Total Paid</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">₹{(stats?.total_paid || 0).toLocaleString()}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-500">Pending Claims</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-amber-600">{stats?.pending_claims || 0}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Rebate Agreements</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-slate-500">
                <th className="py-2 text-left">Name</th><th className="py-2 text-left">Type</th><th className="py-2 text-left">Tiers</th>
                <th className="py-2 text-left">Status</th><th className="py-2 text-left">Earned</th><th className="py-2 text-left">Period</th><th className="py-2 text-left">Actions</th>
              </tr></thead>
              <tbody>
                {agreements.map((a) => (
                  <tr key={a.id} className="border-b hover:bg-slate-50">
                    <td className="py-3 font-medium">{a.name}</td>
                    <td className="py-3">{a.tier_mode}</td>
                    <td className="py-3">{a.tiers.length} tiers</td>
                    <td className="py-3"><Badge variant={a.status === "active" ? "default" : "secondary"}>{a.status}</Badge></td>
                    <td className="py-3">₹{Number(a.total_earned).toLocaleString()}</td>
                    <td className="py-3 text-xs text-slate-500">{new Date(a.start_date).toLocaleDateString()} – {new Date(a.end_date).toLocaleDateString()}</td>
                    <td className="py-3">
                      <div className="flex gap-1">
                        {a.status === "draft" && <Button size="sm" variant="outline" onClick={() => handleActivate(a.id)}><Play className="h-3 w-3 mr-1" />Activate</Button>}
                        <Button size="sm" variant="outline" onClick={() => { setSelectedAgreement(a); setPreviewSpend(""); setPreviewResult(null); }}><Gift className="h-3 w-3 mr-1" />Preview</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {agreements.length === 0 && <p className="text-sm text-slate-500 text-center py-8">No agreements yet. Create one to define a volume incentive.</p>}
          </div>
        </CardContent>
      </Card>

      {selectedAgreement && (
        <Card>
          <CardHeader><CardTitle className="text-base">Rebate Preview — {selectedAgreement.name}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input type="number" placeholder="Eligible spend (₹)" value={previewSpend} onChange={(e) => setPreviewSpend(e.target.value)} className="max-w-xs" />
              <Button onClick={handlePreview} disabled={!previewSpend}>Calculate</Button>
            </div>
            {previewResult && (
              <div className="grid grid-cols-3 gap-4 p-4 bg-slate-50 rounded-lg">
                <div><p className="text-xs text-slate-500">Earned</p><p className="text-xl font-bold text-green-600">₹{previewResult.earned.toLocaleString()}</p></div>
                <div><p className="text-xs text-slate-500">Effective rate</p><p className="text-xl font-bold">{(previewResult.effectiveRate * 100).toFixed(2)}%</p></div>
                <div><p className="text-xs text-slate-500">Capped</p><p className="text-xl font-bold">{previewResult.capped ? "Yes" : "No"}</p></div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Rebate Claims</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-slate-500">
                <th className="py-2 text-left">Period</th><th className="py-2 text-left">Eligible Spend</th><th className="py-2 text-left">Earned</th>
                <th className="py-2 text-left">Capped</th><th className="py-2 text-left">Status</th><th className="py-2 text-left">Actions</th>
              </tr></thead>
              <tbody>
                {claims.map((c) => (
                  <tr key={c.id} className="border-b hover:bg-slate-50">
                    <td className="py-3 font-medium">{c.period_key}</td>
                    <td className="py-3">₹{Number(c.eligible_spend).toLocaleString()}</td>
                    <td className="py-3">₹{Number(c.earned_amount).toLocaleString()}</td>
                    <td className="py-3">{c.capped ? "Yes" : "No"}</td>
                    <td className="py-3"><Badge variant={c.status === "paid" ? "default" : "secondary"}>{c.status}</Badge></td>
                    <td className="py-3">
                      <div className="flex gap-1">
                        {c.status === "pending" && <Button size="sm" onClick={() => handleClaimAction(c.id, "approve")}><CheckCircle className="h-3 w-3 mr-1" />Approve</Button>}
                        {c.status === "approved" && <Button size="sm" onClick={() => handleClaimAction(c.id, "paid")}><Banknote className="h-3 w-3 mr-1" />Mark Paid</Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {claims.length === 0 && <p className="text-sm text-slate-500 text-center py-8">No claims generated yet.</p>}
          </div>
        </CardContent>
      </Card>

      {showCreate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-lg space-y-4">
            <h2 className="text-lg font-bold">New Rebate Agreement</h2>
            <Input placeholder="Agreement name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder="Supplier ID" value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <select value={form.basis} onChange={(e) => setForm({ ...form, basis: e.target.value })} className="px-3 py-2 border rounded-md text-sm">
                <option value="purchase">Purchase</option><option value="invoice">Invoice</option><option value="payment">Payment</option>
              </select>
              <select value={form.tier_mode} onChange={(e) => setForm({ ...form, tier_mode: e.target.value })} className="px-3 py-2 border rounded-md text-sm">
                <option value="progressive">Progressive</option><option value="flat">Flat</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
              <Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
            </div>
            <div>
              <label className="text-xs text-slate-500">Tiers (from:to:rate, comma-separated)</label>
              <Input value={form.tiers} onChange={(e) => setForm({ ...form, tiers: e.target.value })} placeholder="0:100000:0.01,100000::0.02" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button onClick={handleCreate}>Create</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
