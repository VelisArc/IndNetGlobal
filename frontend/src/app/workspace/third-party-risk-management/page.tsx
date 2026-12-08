"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus, RefreshCw, Archive, Shield, AlertTriangle, ClipboardCheck, Search,
} from "@/components/icons/lucide-fallback";
import {
  thirdPartyRiskApi,
  RISK_DIMENSIONS,
  type ThirdParty,
  type ThirdPartySummary,
  type ThirdPartyAssessment,
  type ThirdPartyRemediation,
  type ThirdPartyMonitoringEvent,
} from "@/lib/third-party-risk-management-api";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Toaster, toast } from "sonner";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TIER_BADGE: Record<string, string> = {
  critical: "danger",
  high: "warning",
  medium: "info",
  low: "success",
};

const STATUS_BADGE: Record<string, string> = {
  draft: "default",
  screening: "info",
  due_diligence: "warning",
  approved: "info",
  active: "success",
  suspended: "danger",
  rejected: "danger",
};

const NEXT_STATUS: Record<string, string> = {
  draft: "screening",
  screening: "due_diligence",
  due_diligence: "approved",
  approved: "active",
  active: "suspended",
  suspended: "active",
};

const CATEGORIES = [
  "supplier", "vendor", "partner", "contractor",
  "cloud_provider", "outsourced_service", "distributor", "agent",
];

const EVENT_TYPES = [
  "adverse_media", "breach", "regulatory_action", "financial_distress",
  "ownership_change", "sanction_match", "esg_violation",
];

export default function ThirdPartyRiskManagementPage() {
  const [parties, setParties] = useState<ThirdParty[]>([]);
  const [summary, setSummary] = useState<ThirdPartySummary | null>(null);
  const [assessments, setAssessments] = useState<ThirdPartyAssessment[]>([]);
  const [remediations, setRemediations] = useState<ThirdPartyRemediation[]>([]);
  const [events, setEvents] = useState<ThirdPartyMonitoringEvent[]>([]);
  const [highRisk, setHighRisk] = useState<ThirdParty[]>([]);
  const [dueForReview, setDueForReview] = useState<ThirdParty[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [tierFilter, setTierFilter] = useState("all");

  const [createOpen, setCreateOpen] = useState(false);
  const [assessOpen, setAssessOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [target, setTarget] = useState<ThirdParty | null>(null);

  const [form, setForm] = useState({
    legalName: "",
    category: "vendor",
    tier: "medium",
    country: "",
    annualSpend: "0",
    owner: "",
    contactEmail: "",
    servicesDescription: "",
  });
  const [scores, setScores] = useState<Record<string, number>>({});
  const [eventForm, setEventForm] = useState({
    eventType: "adverse_media",
    severity: "medium",
    title: "",
    description: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await thirdPartyRiskApi.listParties({
        search: search || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        tier: tierFilter === "all" ? undefined : tierFilter,
        page,
        limit: 20,
      });
      setParties(res.data.data);
      setTotalPages(res.data.totalPages);
      setTotal(res.data.total);
    } catch {
      setParties([]);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, tierFilter]);

  const loadSide = useCallback(async () => {
    try {
      const [s, hr, dr, adj, ev] = await Promise.all([
        thirdPartyRiskApi.getSummary(),
        thirdPartyRiskApi.highRisk(),
        thirdPartyRiskApi.dueForReview(),
        thirdPartyRiskApi.listRemediations(),
        thirdPartyRiskApi.listMonitoringEvents(),
      ]);
      setSummary(s.data);
      setHighRisk(hr.data.data);
      setDueForReview(dr.data.data);
      setRemediations(adj.data.data);
      setEvents(ev.data.data);
    } catch {
      /* summary panels are best-effort */
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadSide(); }, [loadSide]);

  const handleCreate = async () => {
    if (!form.legalName.trim()) {
      toast.error("Legal name is required");
      return;
    }
    setSaving(true);
    try {
      await thirdPartyRiskApi.createParty({
        legalName: form.legalName,
        category: form.category as any,
        tier: form.tier as any,
        country: form.country || undefined,
        annualSpend: Number(form.annualSpend) || 0,
        owner: form.owner || undefined,
        contactEmail: form.contactEmail || undefined,
        servicesDescription: form.servicesDescription || undefined,
      });
      toast.success("Third party registered");
      setCreateOpen(false);
      setForm({ legalName: "", category: "vendor", tier: "medium", country: "", annualSpend: "0", owner: "", contactEmail: "", servicesDescription: "" });
      load();
      loadSide();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to register third party");
    } finally {
      setSaving(false);
    }
  };

  const handleTransition = async (party: ThirdParty) => {
    const next = NEXT_STATUS[party.status];
    if (!next) {
      toast.error("No valid transition from this status");
      return;
    }
    try {
      await thirdPartyRiskApi.transition(party.id, next as any);
      toast.success(`Third party moved to ${next.replace(/_/g, " ")}`);
      load();
      loadSide();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Transition failed");
    }
  };

  const handleAssess = async () => {
    if (!target) return;
    setSaving(true);
    try {
      await thirdPartyRiskApi.createAssessment(target.id, { dimensionScores: scores });
      const list = await thirdPartyRiskApi.listAssessments(target.id);
      setAssessments(list.data.data);
      toast.success("Assessment recorded");
      setAssessOpen(false);
      setScores({});
      load();
      loadSide();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to record assessment");
    } finally {
      setSaving(false);
    }
  };

  const completeAssessment = async (partyId: string, assessmentId: string) => {
    try {
      await thirdPartyRiskApi.completeAssessment(partyId, assessmentId);
      toast.success("Assessment completed and risk score refreshed");
      load();
      loadSide();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to complete assessment");
    }
  };

  const handleEvent = async () => {
    if (!target) return;
    if (!eventForm.title.trim()) {
      toast.error("Event title is required");
      return;
    }
    setSaving(true);
    try {
      await thirdPartyRiskApi.ingestMonitoringEvent(target.id, {
        eventType: eventForm.eventType,
        severity: eventForm.severity,
        title: eventForm.title,
        description: eventForm.description || undefined,
      });
      toast.success("Monitoring event ingested");
      setEventOpen(false);
      setEventForm({ eventType: "adverse_media", severity: "medium", title: "", description: "" });
      loadSide();
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to ingest event");
    } finally {
      setSaving(false);
    }
  };

  const resolveRemediation = async (id: string) => {
    try {
      await thirdPartyRiskApi.updateRemediation(id, { status: "resolved" });
      toast.success("Remediation resolved");
      loadSide();
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to resolve remediation");
    }
  };

  const archiveParty = async (id: string) => {
    if (!window.confirm("Archive this third party?")) return;
    try {
      await thirdPartyRiskApi.archiveParty(id);
      toast.success("Third party archived");
      load();
      loadSide();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to archive");
    }
  };

  if (loading && parties.length === 0) {
    return (
      <div className="p-6 space-y-6">
        <Toaster />
        <Skeleton className="w-64 h-10" />
        <div className="grid gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} variant="card" />)}
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} variant="card" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-text">Third-Party Risk Management</h2>
          <p className="text-sm text-text-muted mt-1">
            Vendor onboarding, due diligence, continuous monitoring and remediation workflows.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => { load(); loadSide(); }}>
            <RefreshCw className="w-4 h-4" />
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)} disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> Register Third Party
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Third Parties</p>
                <h3 className="text-2xl font-bold text-text">{summary.total}</h3>
              </div>
              <Shield className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">High / Critical Risk</p>
                <h3 className="text-2xl font-bold text-danger">{summary.highRisk}</h3>
              </div>
              <AlertTriangle className="w-8 h-8 text-danger-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Average Risk Score</p>
                <h3 className="text-2xl font-bold text-text">{summary.averageRiskScore}</h3>
              </div>
              <ClipboardCheck className="w-8 h-8 text-info-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Open Remediations</p>
                <h3 className="text-2xl font-bold text-warning">{summary.openRemediations}</h3>
              </div>
              <AlertTriangle className="w-8 h-8 text-warning-600" />
            </div>
          </Card>
        </div>
      )}

      <Tabs defaultValue="parties">
        <TabsList>
          <TabsTrigger value="parties">Third Parties ({total})</TabsTrigger>
          <TabsTrigger value="risk">Risk Watchlists</TabsTrigger>
          <TabsTrigger value="remediations">Remediations</TabsTrigger>
          <TabsTrigger value="events">Monitoring Events</TabsTrigger>
        </TabsList>

        <TabsContent value="parties" className="space-y-4 pt-4">
          <div className="flex flex-col md:flex-row md:items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-light" />
              <Input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search by name or code"
                className="pl-9"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="border border-input bg-background px-3 py-2 text-sm rounded-md"
            >
              <option value="all">All Statuses</option>
              {Object.keys(STATUS_BADGE).map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
            </select>
            <select
              value={tierFilter}
              onChange={(e) => { setTierFilter(e.target.value); setPage(1); }}
              className="border border-input bg-background px-3 py-2 text-sm rounded-md"
            >
              <option value="all">All Tiers</option>
              {Object.keys(TIER_BADGE).map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>

          {parties.length === 0 ? (
            <EmptyState
              icon={<Shield className="w-8 h-8 text-text-light" />}
              title="No third parties registered"
              description="Register your first third party to start onboarding and risk assessment."
              actionLabel="Register Third Party"
              onAction={() => setCreateOpen(true)}
            />
          ) : (
            <div className="space-y-2">
              {parties.map((p) => (
                <Card key={p.id} className="hover:shadow-md transition-shadow">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-text">{p.legalName}</h3>
                        <Badge variant={STATUS_BADGE[p.status] || "default"}>{p.status.replace(/_/g, " ")}</Badge>
                        <Badge variant={TIER_BADGE[p.tier] || "default"}>{p.tier} tier</Badge>
                      </div>
                      <p className="text-sm text-text-muted mt-1 truncate">
                        {p.partyCode} • {p.category.replace(/_/g, " ")} • {p.country || "Country not set"}
                      </p>
                      <div className="flex items-center gap-4 text-xs text-text-muted mt-2 flex-wrap">
                        <span>Risk: <strong className="text-text">{Number(p.riskScore).toFixed(1)}</strong></span>
                        <span>Inherent: {Number(p.inherentRiskScore).toFixed(1)}</span>
                        <span>Residual: {Number(p.residualRiskScore).toFixed(1)}</span>
                        <span>Spend: {Number(p.annualSpend).toLocaleString()}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Button size="sm" variant="outline" onClick={() => { setTarget(p); setAssessOpen(true); }}>
                        Assess
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => { setTarget(p); setEventOpen(true); }}>
                        Monitor
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleTransition(p)}>
                        Advance
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => archiveParty(p.id)}>
                        <Archive className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
        </TabsContent>

        <TabsContent value="risk" className="grid gap-4 md:grid-cols-2 pt-4">
          <Card>
            <h3 className="font-semibold text-text mb-3">High & Critical Risk ({highRisk.length})</h3>
            {highRisk.length === 0 ? (
              <p className="text-sm text-text-muted">No high risk third parties.</p>
            ) : (
              <div className="space-y-2">
                {highRisk.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm border-b border-border pb-2">
                    <span className="text-text truncate">{p.legalName}</span>
                    <Badge variant={TIER_BADGE[p.tier]}>{Number(p.riskScore).toFixed(1)}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card>
            <h3 className="font-semibold text-text mb-3">Due For Review ({dueForReview.length})</h3>
            {dueForReview.length === 0 ? (
              <p className="text-sm text-text-muted">No overdue reviews.</p>
            ) : (
              <div className="space-y-2">
                {dueForReview.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm border-b border-border pb-2">
                    <span className="text-text truncate">{p.legalName}</span>
                    <span className="text-xs text-text-muted">
                      {p.nextReviewDue ? new Date(p.nextReviewDue).toLocaleDateString() : "-"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="remediations" className="pt-4">
          {remediations.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="w-8 h-8 text-text-light" />}
              title="No remediations"
              description="Remediations are auto-created for high and critical monitoring events."
            />
          ) : (
            <div className="space-y-2">
              {remediations.map((r) => (
                <Card key={r.id}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-text">{r.action}</p>
                      <p className="text-xs text-text-muted mt-1">
                        {r.priority} priority • owner {r.owner || "unassigned"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={r.status === "resolved" ? "success" : "warning"}>{r.status.replace(/_/g, " ")}</Badge>
                      {r.status !== "resolved" && (
                        <Button size="sm" variant="outline" onClick={() => resolveRemediation(r.id)}>Resolve</Button>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="events" className="pt-4">
          {events.length === 0 ? (
            <EmptyState
              icon={<AlertTriangle className="w-8 h-8 text-text-light" />}
              title="No monitoring events"
              description="Ingest adverse media, breaches or regulatory actions to start continuous monitoring."
            />
          ) : (
            <div className="space-y-2">
              {events.map((e) => (
                <Card key={e.id}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-text">{e.title}</p>
                      <p className="text-xs text-text-muted mt-1">
                        {e.eventType.replace(/_/g, " ")} • {e.source || "unknown source"} • risk delta +{e.riskDelta}
                      </p>
                    </div>
                    <Badge variant={e.severity === "critical" ? "danger" : e.severity === "high" ? "warning" : "default"}>
                      {e.severity}
                    </Badge>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Register Third Party</DialogTitle>
            <DialogDescription>Onboard a supplier, vendor or partner into the TPRM register.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Legal name" value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="border border-input bg-background px-3 py-2 text-sm rounded-md">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
              </select>
              <select value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })}
                className="border border-input bg-background px-3 py-2 text-sm rounded-md">
                {Object.keys(TIER_BADGE).map((t) => <option key={t} value={t}>{t} tier</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
              <Input placeholder="Annual spend" type="number" value={form.annualSpend} onChange={(e) => setForm({ ...form, annualSpend: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Owner" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
              <Input placeholder="Contact email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
            </div>
            <Input placeholder="Services description" value={form.servicesDescription} onChange={(e) => setForm({ ...form, servicesDescription: e.target.value })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={saving}>Register</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={assessOpen} onOpenChange={setAssessOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Risk Assessment</DialogTitle>
            <DialogDescription>
              Score each risk dimension 0-100 for {target?.legalName}. Weights are applied automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {RISK_DIMENSIONS.map((dim) => (
              <div key={dim} className="flex items-center gap-3">
                <span className="text-sm text-text w-36 capitalize">{dim.replace(/_/g, " ")}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={scores[dim] ?? 50}
                  onChange={(e) => setScores({ ...scores, [dim]: Number(e.target.value) })}
                  className="flex-1"
                />
                <span className="text-sm text-text-muted w-10 text-right">{scores[dim] ?? 50}</span>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssessOpen(false)}>Cancel</Button>
            <Button onClick={handleAssess} disabled={saving}>Save Assessment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={eventOpen} onOpenChange={setEventOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Ingest Monitoring Event</DialogTitle>
            <DialogDescription>Record an external signal affecting {target?.legalName}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <select value={eventForm.eventType} onChange={(e) => setEventForm({ ...eventForm, eventType: e.target.value })}
                className="border border-input bg-background px-3 py-2 text-sm rounded-md">
                {EVENT_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, " ")}</option>)}
              </select>
              <select value={eventForm.severity} onChange={(e) => setEventForm({ ...eventForm, severity: e.target.value })}
                className="border border-input bg-background px-3 py-2 text-sm rounded-md">
                {["critical", "high", "medium", "low", "info"].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <Input placeholder="Event title" value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} />
            <Input placeholder="Description" value={eventForm.description} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEventOpen(false)}>Cancel</Button>
            <Button onClick={handleEvent} disabled={saving}>Ingest Event</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
