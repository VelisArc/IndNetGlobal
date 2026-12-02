"use client";

import React, { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { RefreshCw, Plus, ShieldCheck, CheckCircle, Banknote, Activity } from '@/components/icons/lucide-fallback';
import { toast } from "sonner";

const BASE = "/private/insurance";

type Policy = {
  id: string; policy_number: string; name: string; insurer_name: string;
  insured_id: string; insured_type: string; status: string; start_date: string; end_date: string;
  premium: number; earned_premium: number; total_claims: number; currency: string;
};
type Coverage = {
  id: string; code: string; sum_insured: number; deductible: number;
  copay_pct: number; aggregate_limit: number; paid_to_date: number;
};
type Claim = {
  id: string; claim_number: string; policy_id: string; incident_type: string;
  incident_date: string; freight_booking_id: string | null;
  reported_loss: number; approved_loss: number | null; reserve_amount: number;
  paid_amount: number; status: string; reported_date: string;
};
type FreightBooking = {
  id: string; booking_number: string; status: string; origin: string;
  destination: string; carrier_name: string; declared_value: number;
};

function rows<T = any>(value: any): T[] {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.data)) return value.data;
  return [];
}

function variant(status: string): "primary" | "secondary" | "danger" {
  if (["active", "approved", "settled"].includes(status)) return "primary";
  if (["rejected", "cancelled", "expired", "withdrawn"].includes(status)) return "danger";
  return "secondary";
}

export default function InsurancePage() {
  const [tab, setTab] = useState<"policies" | "claims">("policies");
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [bookings, setBookings] = useState<FreightBooking[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [coverages, setCoverages] = useState<Coverage[]>([]);
  const [selected, setSelected] = useState<Claim | null>(null);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [dialog, setDialog] = useState<string | null>(null);
  const [assessment, setAssessment] = useState<any>(null);
  const [coveragePolicyId, setCoveragePolicyId] = useState("");

  const [policyForm, setPolicyForm] = useState({
    name: "", insurer_name: "", freight_booking_id: "", start_date: "", end_date: "", premium: "",
  });
  const [coverageForm, setCoverageForm] = useState({
    code: "", sum_insured: "", deductible: "0", copay_pct: "0", aggregate_limit: "",
  });
  const [claimForm, setClaimForm] = useState({
    policy_id: "", freight_booking_id: "", incident_type: "cargo_damage", incident_date: "", reported_loss: "", coverage_id: "",
  });
  const [assessForm, setAssessForm] = useState({ assessed_loss: "", notes: "" });
  const [settleForm, setSettleForm] = useState({ amount: "", reference: "" });
  const [claimReason, setClaimReason] = useState('');
  const insuredBookingIds = new Set(
    policies.filter((policy) =>
      policy.insured_type === 'freight_booking' && ['draft', 'active', 'suspended'].includes(policy.status),
    ).map((policy) => policy.insured_id),
  );
  const eligibleBookings = bookings.filter((booking) =>
    ['booked', 'in_transit'].includes(booking.status) &&
    Number(booking.declared_value) > 0 &&
    !insuredBookingIds.has(booking.id),
  );
  const activeCargoPolicies = policies.filter(
    (policy) => policy.status === 'active' && policy.insured_type === 'freight_booking',
  );
  const selectedBooking = (id: string) => bookings.find((booking) => booking.id === id);
  const selectedCoveragePolicy = policies.find((policy) => policy.id === coveragePolicyId);
  const selectedCoverageBooking = selectedCoveragePolicy
    ? selectedBooking(selectedCoveragePolicy.insured_id)
    : undefined;
  const latestAssessment = assessment?.assessment || assessments[0];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, c, s, b] = await Promise.all([
        api.get(`${BASE}/policies?limit=100`),
        api.get(`${BASE}/claims?limit=100`),
        api.get(`${BASE}/stats`),
        api.get('/private/freight/bookings'),
      ]);
      setPolicies(rows<Policy>(p.data));
      setClaims(rows<Claim>(c.data));
      setStats(s.data || null);
      setBookings(rows<FreightBooking>(b.data));
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to load insurance data");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const showCoverages = async (policy: Policy) => {
    try {
      const res = await api.get(`${BASE}/policies/${policy.id}/coverages`);
      setCoveragePolicyId(policy.id);
      setCoverages(rows<Coverage>(res.data));
      setDialog("coverages");
    } catch (error: any) { toast.error(error?.response?.data?.message || "Failed to load coverages"); }
  };

  const beginCoverageForm = (policyId: string) => {
    const policy = policies.find((candidate) => candidate.id === policyId);
    const booking = policy ? selectedBooking(policy.insured_id) : undefined;
    setCoveragePolicyId(policyId);
    setCoverageForm({
      code: '',
      sum_insured: booking ? String(booking.declared_value) : '',
      deductible: '0',
      copay_pct: '0',
      aggregate_limit: '',
    });
    setDialog('coverage');
  };

  const openClaim = async (claim: Claim) => {
    setSelected(claim);
    setAssessment(null);
    setTimeline([]);
    setAssessments([]);
    setSettlements([]);
    setClaimReason('');
    setAssessForm({ assessed_loss: String(claim.approved_loss ?? claim.reported_loss), notes: '' });
    try {
      const [timelineRes, assessmentRes, settlementRes] = await Promise.all([
        api.get(`${BASE}/claims/${claim.id}/timeline`),
        api.get(`${BASE}/claims/${claim.id}/assessments`),
        api.get(`${BASE}/claims/${claim.id}/settlements`),
      ]);
      setTimeline(rows(timelineRes.data));
      const assessmentRows = rows(assessmentRes.data);
      setAssessments(assessmentRows);
      const latest = assessmentRows[0];
      if (latest && claim.status === 'approved') {
        setSettleForm({
          amount: Math.max(0, Number(latest.recommended_payable) - Number(claim.paid_amount)).toFixed(2),
          reference: '',
        });
      }
      setSettlements(rows(settlementRes.data));
    } catch (error: any) { toast.error(error?.response?.data?.message || "Failed to load timeline"); }
  };

  const act = async (claim: Claim, verb: string, body?: any) => {
    try {
      const res = await api.post(`${BASE}/claims/${claim.id}/${verb}`, body || {});
      if (verb === "assess") {
        setAssessment(res.data);
        setSelected({ ...claim, status: 'assessing' });
        setAssessments((current) => [res.data.assessment, ...current]);
        await load();
      }
      else { setSelected(null); setAssessment(null); await load(); }
      toast.success(`Claim ${verb} completed`);
    } catch (error: any) { toast.error(error?.response?.data?.message || `Failed to ${verb} claim`); }
  };

  const policyStatus = async (policy: Policy, status: string) => {
    try {
      if (status === 'active') {
        const response = await api.get(`${BASE}/policies/${policy.id}/coverages`);
        if (rows<Coverage>(response.data).length === 0) {
          throw new Error('Add at least one coverage before activating this policy');
        }
      }
      await api.post(`${BASE}/policies/${policy.id}/status`, { status });
      toast.success(`Policy ${status}`);
      await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || error?.message || "Failed to change policy status"); }
  };

  const refreshEarnedPremium = async (policy: Policy) => {
    try {
      await api.post(`${BASE}/policies/${policy.id}/premium/refresh`, {
        as_of: new Date().toISOString().slice(0, 10),
      });
      toast.success('Earned premium refreshed');
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not refresh earned premium');
    }
  };

  const submit = async (kind: string) => {
    try {
      if (kind === "policy") {
        await api.post(`${BASE}/policies`, {
          ...policyForm,
          insured_id: policyForm.freight_booking_id,
          insured_type: 'freight_booking',
          premium: Number(policyForm.premium),
        });
      } else if (kind === "coverage") {
        const policy = policies.find((p) => p.id === coveragePolicyId);
        if (!policy) throw new Error("Select a policy first");
        await api.post(`${BASE}/policies/${policy.id}/coverages`, {
          code: coverageForm.code,
          sum_insured: Number(coverageForm.sum_insured),
          deductible: Number(coverageForm.deductible),
          copay_pct: Number(coverageForm.copay_pct),
          aggregate_limit: coverageForm.aggregate_limit ? Number(coverageForm.aggregate_limit) : undefined,
        });
      } else if (kind === "claim") {
        await api.post(`${BASE}/claims`, {
          ...claimForm,
          reported_loss: Number(claimForm.reported_loss),
          coverage_id: claimForm.coverage_id || undefined,
        });
      }
      toast.success(`${kind} created`);
      setDialog(null);
      if (kind === 'policy') setPolicyForm({ name: '', insurer_name: '', freight_booking_id: '', start_date: '', end_date: '', premium: '' });
      if (kind === 'claim') setClaimForm({ policy_id: '', freight_booking_id: '', incident_type: 'cargo_damage', incident_date: '', reported_loss: '', coverage_id: '' });
      await load();
    } catch (error: any) { toast.error(error?.response?.data?.message || `Failed to create ${kind}`); }
  };

  const chooseClaimPolicy = async (policyId: string) => {
    const policy = policies.find((candidate) => candidate.id === policyId);
    setClaimForm((current) => ({
      ...current,
      policy_id: policyId,
      freight_booking_id: policy?.insured_id || '',
      coverage_id: '',
    }));
    setCoverages([]);
    if (!policy) return;
    try {
      const response = await api.get(`${BASE}/policies/${policyId}/coverages`);
      setCoverages(rows<Coverage>(response.data));
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not load policy coverages');
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><ShieldCheck /> Insurance Management</h1>
          <p className="text-muted-foreground text-sm">Protect confirmed freight bookings, track cargo claims and control insurer payouts against policy limits.</p>
        </div>
        <Button variant="outline" onClick={load}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-8">
        {[
          ["Policies", stats?.total_policies], ["Active", stats?.active_policies],
          ["Claims", stats?.total_claims], ["Open claims", stats?.open_claims],
          ["Premium", stats?.total_premium], ["Earned premium", stats?.earned_premium],
          ["Paid", stats?.total_paid], ["Reserves", stats?.total_reserves], ["Loss ratio", stats?.loss_ratio],
        ].map(([label, value]) => (
          <Card key={String(label)}><CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-lg font-semibold">{value ?? "—"}</div>
          </CardContent></Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant={tab === "policies" ? "primary" : "outline"} onClick={() => setTab("policies")}>Policies</Button>
        <Button variant={tab === "claims" ? "primary" : "outline"} onClick={() => setTab("claims")}>Claims</Button>
        {tab === "policies" && <>
          <Button onClick={() => setDialog("policy")} disabled={eligibleBookings.length === 0}><Plus className="h-4 w-4 mr-2" />Insure freight booking</Button>
          <Button variant="outline" onClick={() => {
            const draft = policies.find((policy) => policy.status === 'draft');
            if (draft) beginCoverageForm(draft.id);
          }} disabled={!policies.some((policy) => policy.status === 'draft')}><Plus className="h-4 w-4 mr-2" />Add coverage</Button>
        </>}
        {tab === "claims" && <Button onClick={() => setDialog("claim")} disabled={activeCargoPolicies.length === 0}><Plus className="h-4 w-4 mr-2" />File cargo claim</Button>}
      </div>
      {tab === 'policies' && eligibleBookings.length === 0 && <p className="text-sm text-muted-foreground">Confirmed freight bookings need a declared cargo value before they can be insured.</p>}
      {tab === 'claims' && activeCargoPolicies.length === 0 && <p className="text-sm text-muted-foreground">Activate a cargo policy with at least one coverage before filing a claim.</p>}

      {loading ? <Card><CardContent className="p-8 text-center text-muted-foreground">Loading…</CardContent></Card> : (
        <>
          {tab === "policies" && <Card><CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[1120px] text-sm"><thead><tr className="border-b text-left">
              <th className="p-3">Number</th><th className="p-3">Name</th><th className="p-3">Insurer</th>
              <th className="p-3">Insured freight</th><th className="p-3">Period</th><th className="p-3">Premium</th><th className="p-3">Earned</th><th className="p-3">Status</th><th className="p-3">Actions</th>
            </tr></thead><tbody>
              {policies.length === 0 && <tr><td colSpan={9} className="p-6 text-center text-muted-foreground">No cargo policies yet. Confirm a freight booking with declared value, then insure it here.</td></tr>}
              {policies.map((p) => (
                <tr key={p.id} className="border-b">
                  <td className="p-3 font-mono text-xs">{p.policy_number}</td><td className="p-3">{p.name}</td>
                  <td className="p-3">{p.insurer_name}</td>
                  <td className="p-3">{p.insured_type === 'freight_booking' ? selectedBooking(p.insured_id)?.booking_number || p.insured_id : p.insured_type}</td>
                  <td className="p-3">{p.start_date} → {p.end_date}</td>
                  <td className="p-3">{p.currency} {Number(p.premium).toFixed(2)}</td>
                  <td className="p-3">{p.currency} {Number(p.earned_premium).toFixed(2)}</td>
                  <td className="p-3"><Badge variant={variant(p.status)}>{p.status}</Badge></td>
                  <td className="p-3 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => showCoverages(p)}>Coverages</Button>
                    {p.status === "draft" && <Button size="sm" onClick={() => policyStatus(p, "active")}>Activate</Button>}
                    {p.status === "active" && <Button size="sm" variant="ghost" onClick={() => policyStatus(p, "suspended")}>Suspend</Button>}
                    {p.status === "suspended" && <Button size="sm" onClick={() => policyStatus(p, "active")}>Reactivate</Button>}
                    {p.status === "active" && <Button size="sm" variant="outline" onClick={() => refreshEarnedPremium(p)}>Refresh earned</Button>}
                  </td>
                </tr>
              ))}
            </tbody></table>
          </CardContent></Card>}

          {tab === "claims" && <Card><CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[980px] text-sm"><thead><tr className="border-b text-left">
              <th className="p-3">Number</th><th className="p-3">Freight booking</th><th className="p-3">Type / incident</th><th className="p-3">Reported loss</th>
              <th className="p-3">Reserve</th><th className="p-3">Paid</th><th className="p-3">Status</th><th className="p-3">Actions</th>
            </tr></thead><tbody>
              {claims.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-muted-foreground">No cargo claims filed.</td></tr>}
              {claims.map((c) => (
                <tr key={c.id} className="border-b">
                  <td className="p-3 font-mono text-xs">{c.claim_number}</td>
                  <td className="p-3">{selectedBooking(c.freight_booking_id || '')?.booking_number || '—'}</td>
                  <td className="p-3"><div>{c.incident_type}</div><div className="text-xs text-muted-foreground">{c.incident_date}</div></td>
                  <td className="p-3">{Number(c.reported_loss).toFixed(2)}</td>
                  <td className="p-3">{Number(c.reserve_amount).toFixed(2)}</td>
                  <td className="p-3">{Number(c.paid_amount).toFixed(2)}</td>
                  <td className="p-3"><Badge variant={variant(c.status)}>{c.status}</Badge></td>
                  <td className="p-3 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => openClaim(c)}><Activity className="h-3 w-3" />Timeline</Button>
                    {c.status === "intake" && <Button size="sm" onClick={() => act(c, "transition", { status: "validating" })}>Start validation</Button>}
                    {c.status === "validating" && <Button size="sm" variant="outline" onClick={() => openClaim(c)}>Assess</Button>}
                    {c.status === "assessing" && <Button size="sm" variant="outline" onClick={() => openClaim(c)}>Review assessment</Button>}
                    {c.status === "approved" && <Button size="sm" onClick={() => openClaim(c)}><Banknote className="h-3 w-3" />Settle</Button>}
                  </td>
                </tr>
              ))}
            </tbody></table>
          </CardContent></Card>}
        </>
      )}

      {selected && <Card><CardHeader><CardTitle className="flex justify-between">
        <span>Claim {selected.claim_number} — {selected.status}</span>
        <Button size="sm" variant="ghost" onClick={() => { setSelected(null); setAssessment(null); }}>Close</Button>
      </CardTitle></CardHeader><CardContent className="space-y-3">
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><div className="text-xs text-muted-foreground">Freight booking</div><div>{selectedBooking(selected.freight_booking_id || '')?.booking_number || '—'}</div></div>
          <div><div className="text-xs text-muted-foreground">Incident date</div><div>{selected.incident_date}</div></div>
          <div><div className="text-xs text-muted-foreground">Reported loss</div><div>{Number(selected.reported_loss).toFixed(2)}</div></div>
          <div><div className="text-xs text-muted-foreground">Reserve / paid</div><div>{Number(selected.reserve_amount).toFixed(2)} / {Number(selected.paid_amount).toFixed(2)}</div></div>
        </div>
        {selected.status === "intake" && <Button onClick={() => act(selected, "transition", { status: "validating" })}>Start validation</Button>}
        {['intake', 'validating', 'assessing', 'approved'].includes(selected.status) && <div className="flex flex-wrap items-center gap-2">
          {['validating', 'assessing'].includes(selected.status) && <>
            <Input aria-label="Claim rejection reason" placeholder="Reason for rejection" value={claimReason} onChange={(e) => setClaimReason(e.target.value)} />
            <Button variant="danger" disabled={claimReason.trim().length < 3} onClick={() => act(selected, 'transition', { status: 'rejected', reason: claimReason.trim() })}>Reject claim</Button>
          </>}
          <Button variant="outline" onClick={() => act(selected, 'transition', { status: 'withdrawn', reason: claimReason.trim() || undefined })}>Withdraw claim</Button>
        </div>}
        {["validating", "assessing"].includes(selected.status) && <div className="space-y-2 rounded border p-4">
          <h3 className="text-sm font-semibold">Claim assessment</h3>
          <Input placeholder="Assessed loss" type="number" min="0" max={selected.reported_loss} value={assessForm.assessed_loss} onChange={(e) => setAssessForm({ ...assessForm, assessed_loss: e.target.value })} />
          <Input placeholder="Assessment notes" value={assessForm.notes} onChange={(e) => setAssessForm({ ...assessForm, notes: e.target.value })} />
          <div className="flex gap-2">
            <Button variant="outline" disabled={!assessForm.assessed_loss || Number(assessForm.assessed_loss) < 0 || Number(assessForm.assessed_loss) > Number(selected.reported_loss)} onClick={() => act(selected, "assess", { assessed_loss: Number(assessForm.assessed_loss), notes: assessForm.notes })}>Calculate & record</Button>
            {selected.status === 'assessing' && latestAssessment && <Button onClick={() => act(selected, "approve")}><CheckCircle className="h-4 w-4 mr-2" />Approve claim</Button>}
          </div>
          {latestAssessment && <div className="grid gap-2 rounded bg-slate-50 p-3 text-sm sm:grid-cols-4">
            <div><div className="text-xs text-muted-foreground">Assessed loss</div>{Number(latestAssessment.assessed_loss || assessment?.calculation?.loss || 0).toFixed(2)}</div>
            <div><div className="text-xs text-muted-foreground">Deductible</div>{Number(latestAssessment.deductible || assessment?.calculation?.deductible || 0).toFixed(2)}</div>
            <div><div className="text-xs text-muted-foreground">Copay</div>{Number(latestAssessment.copay || assessment?.calculation?.copay || 0).toFixed(2)}</div>
            <div><div className="text-xs text-muted-foreground">Recommended payout</div>{Number(latestAssessment.recommended_payable || assessment?.calculation?.payable || 0).toFixed(2)}</div>
          </div>}
        </div>}
        {selected.status === "approved" && <div className="space-y-2">
          <div className="text-sm text-muted-foreground">Remaining recommended payout: {Math.max(0, Number(latestAssessment?.recommended_payable || 0) - Number(selected.paid_amount)).toFixed(2)}</div>
          <Input placeholder="Settlement amount" type="number" min="0.01" max={Math.max(0, Number(latestAssessment?.recommended_payable || 0) - Number(selected.paid_amount))} value={settleForm.amount} onChange={(e) => setSettleForm({ ...settleForm, amount: e.target.value })} />
          <Input placeholder="Payment reference" value={settleForm.reference} onChange={(e) => setSettleForm({ ...settleForm, reference: e.target.value })} />
          <Button disabled={!settleForm.amount || !settleForm.reference.trim() || Number(settleForm.amount) <= 0} onClick={() => act(selected, "settle", { amount: Number(settleForm.amount), reference: settleForm.reference })}>Record settlement</Button>
        </div>}
        {settlements.length > 0 && <div className="space-y-2">
          <div className="text-sm font-medium">Settlement ledger</div>
          {settlements.map((entry) => <div key={entry.id} className="flex flex-wrap justify-between gap-2 border-b py-2 text-sm">
            <span className="font-mono text-xs">{entry.settlement_number} · {entry.reference}</span>
            <span>{Number(entry.amount).toFixed(2)} · {String(entry.settled_on).slice(0, 10)}</span>
          </div>)}
        </div>}
        <div className="text-sm font-medium">Timeline</div>
        <div className="space-y-1">{timeline.map((e) => (
          <div key={e.id} className="text-xs border-l-2 pl-3 py-1"><Badge variant="outline">{e.action}</Badge>{" "}
            <span className="text-muted-foreground">{new Date(e.created_at).toLocaleString()}</span></div>
        ))}</div>
      </CardContent></Card>}

      {dialog && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4" onClick={() => setDialog(null)}>
        <div role="dialog" aria-modal="true" aria-label="Insurance policy and claim workflow" className="my-auto w-full max-w-lg" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
        <Card><CardHeader><CardTitle>{dialog === 'coverages' ? 'Policy coverage' : dialog === 'policy' ? 'Insure a freight booking' : dialog === 'claim' ? 'File a cargo claim' : 'Add policy coverage'}</CardTitle></CardHeader><CardContent className="space-y-3">
          {dialog === "policy" && <>
            <Input placeholder="Policy name" value={policyForm.name} onChange={(e) => setPolicyForm({ ...policyForm, name: e.target.value })} />
            <Input placeholder="Insurer" value={policyForm.insurer_name} onChange={(e) => setPolicyForm({ ...policyForm, insurer_name: e.target.value })} />
            <label className="block text-sm font-medium">Freight booking
              <select required className="mt-1 w-full rounded border p-2" value={policyForm.freight_booking_id} onChange={(e) => {
                const booking = selectedBooking(e.target.value);
                setPolicyForm({ ...policyForm, freight_booking_id: e.target.value, name: policyForm.name || (booking ? `${booking.booking_number} cargo cover` : '') });
              }}>
                <option value="">Select a confirmed, uninsured booking</option>
                {eligibleBookings.map((booking) => <option key={booking.id} value={booking.id}>
                  {booking.booking_number} · {booking.origin} → {booking.destination} · declared {Number(booking.declared_value).toLocaleString('en-IN')}
                </option>)}
              </select>
            </label>
            {eligibleBookings.length === 0 && <p className="text-sm text-amber-700">No confirmed uninsured bookings with a declared cargo value are available.</p>}
            <Input required aria-label="Coverage start date" placeholder="Start date" type="date" value={policyForm.start_date} onChange={(e) => setPolicyForm({ ...policyForm, start_date: e.target.value })} />
            <Input required aria-label="Coverage end date" placeholder="End date" type="date" value={policyForm.end_date} onChange={(e) => setPolicyForm({ ...policyForm, end_date: e.target.value })} />
            <Input required min="0" placeholder="Premium (INR)" type="number" value={policyForm.premium} onChange={(e) => setPolicyForm({ ...policyForm, premium: e.target.value })} />
          </>}
          {dialog === "coverage" && <>
            <select required className="w-full border rounded p-2" value={coveragePolicyId} onChange={(e) => {
              const policyId = e.target.value;
              setCoveragePolicyId(policyId);
              const policy = policies.find((candidate) => candidate.id === policyId);
              const booking = policy ? selectedBooking(policy.insured_id) : undefined;
              setCoverageForm((current) => ({ ...current, sum_insured: booking ? String(booking.declared_value) : '' }));
            }}>
              <option value="">Select a draft policy</option>{policies.filter((p) => p.status === 'draft').map((p) => <option key={p.id} value={p.id}>{p.policy_number} — {p.name}</option>)}
            </select>
            {selectedCoverageBooking && <p className="text-xs text-muted-foreground">Declared cargo value: {Number(selectedCoverageBooking.declared_value).toLocaleString('en-IN')} INR</p>}
            <Input required placeholder="Coverage code (example: ALL_RISK)" value={coverageForm.code} onChange={(e) => setCoverageForm({ ...coverageForm, code: e.target.value })} />
            <Input required min="0.01" max={selectedCoverageBooking?.declared_value} placeholder="Per-claim sum insured" type="number" value={coverageForm.sum_insured} onChange={(e) => setCoverageForm({ ...coverageForm, sum_insured: e.target.value })} />
            <Input min="0" placeholder="Deductible" type="number" value={coverageForm.deductible} onChange={(e) => setCoverageForm({ ...coverageForm, deductible: e.target.value })} />
            <Input min="0" max="1" step="0.01" placeholder="Copay rate (0 to 1)" type="number" value={coverageForm.copay_pct} onChange={(e) => setCoverageForm({ ...coverageForm, copay_pct: e.target.value })} />
            <Input min="0.01" placeholder="Aggregate policy limit (optional)" type="number" value={coverageForm.aggregate_limit} onChange={(e) => setCoverageForm({ ...coverageForm, aggregate_limit: e.target.value })} />
          </>}
          {dialog === "coverages" && <div className="space-y-3">
            {coverages.length === 0 ? <p className="text-sm text-muted-foreground">No coverages are attached to this policy.</p> : coverages.map((coverage) => <div key={coverage.id} className="rounded border p-3 text-sm">
              <div className="flex items-center justify-between"><span className="font-semibold">{coverage.code}</span><Badge variant="outline">{Number(coverage.sum_insured).toLocaleString('en-IN')} INR / claim</Badge></div>
              <div className="mt-2 text-xs text-muted-foreground">Deductible {Number(coverage.deductible).toLocaleString('en-IN')} · Copay {(Number(coverage.copay_pct) * 100).toFixed(0)}% · Aggregate {coverage.aggregate_limit == null ? '—' : Number(coverage.aggregate_limit).toLocaleString('en-IN')} · Paid to date {Number(coverage.paid_to_date).toLocaleString('en-IN')}</div>
            </div>)}
            {policies.find((policy) => policy.id === coveragePolicyId)?.status === 'draft' && <Button variant="outline" onClick={() => beginCoverageForm(coveragePolicyId)}><Plus className="mr-2 h-4 w-4" />Add coverage</Button>}
          </div>}
          {dialog === "claim" && <>
            <label className="block text-sm font-medium">Active cargo policy
            <select required className="mt-1 w-full rounded border p-2" value={claimForm.policy_id} onChange={(e) => void chooseClaimPolicy(e.target.value)}>
              <option value="">Select active policy</option>{activeCargoPolicies.map((p) => <option key={p.id} value={p.id}>{p.policy_number} — {p.name}</option>)}
            </select>
            </label>
            {selectedBooking(claimForm.freight_booking_id) && <p className="text-xs text-muted-foreground">Covered booking: {selectedBooking(claimForm.freight_booking_id)?.booking_number} · {selectedBooking(claimForm.freight_booking_id)?.origin} → {selectedBooking(claimForm.freight_booking_id)?.destination}</p>}
            <label className="block text-sm font-medium">Coverage
              <select required className="mt-1 w-full rounded border p-2" value={claimForm.coverage_id} onChange={(e) => setClaimForm({ ...claimForm, coverage_id: e.target.value })}>
                <option value="">Select coverage</option>{coverages.map((coverage) => <option key={coverage.id} value={coverage.id}>{coverage.code} · limit {Number(coverage.sum_insured).toLocaleString('en-IN')} INR</option>)}
              </select>
            </label>
            <Input required maxLength={20} placeholder="Incident type (cargo_damage, theft...)" value={claimForm.incident_type} onChange={(e) => setClaimForm({ ...claimForm, incident_type: e.target.value })} />
            <Input required aria-label="Incident date" type="date" value={claimForm.incident_date} onChange={(e) => setClaimForm({ ...claimForm, incident_date: e.target.value })} />
            <Input required min="0.01" max={coverages.find((coverage) => coverage.id === claimForm.coverage_id)?.sum_insured} placeholder="Reported loss (INR)" type="number" value={claimForm.reported_loss} onChange={(e) => setClaimForm({ ...claimForm, reported_loss: e.target.value })} />
          </>}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDialog(null)}>Close</Button>
            {dialog !== 'coverages' && <Button onClick={() => submit(dialog)} disabled={
              (dialog === 'policy' && (!policyForm.freight_booking_id || !policyForm.name.trim() || !policyForm.insurer_name.trim() || !policyForm.start_date || !policyForm.end_date || !policyForm.premium)) ||
              (dialog === 'coverage' && (!coveragePolicyId || !coverageForm.code.trim() || !coverageForm.sum_insured)) ||
              (dialog === 'claim' && (!claimForm.policy_id || !claimForm.coverage_id || !claimForm.incident_date || !claimForm.reported_loss))
            }>{dialog === 'policy' ? 'Create draft policy' : dialog === 'coverage' ? 'Add coverage' : 'File claim'}</Button>}
          </div>
        </CardContent></Card>
        </div>
      </div>}
    </div>
  );
}
