"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus, RefreshCw, Archive, ShieldAlert, Activity, CalendarClock, Search,
} from "@/components/icons/lucide-fallback";
import {
  businessContinuityApi,
  BIA_IMPACT_DIMENSIONS,
  type BcmPlan,
  type BcmSummary,
  type BcmImpactAnalysis,
  type BcmExercise,
  type BcmIncident,
} from "@/lib/business-continuity-management-api";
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

const STATUS_BADGE: Record<string, string> = {
  draft: "default",
  assessment: "info",
  approved: "info",
  active: "success",
  exercise_due: "warning",
  under_review: "warning",
  retired: "default",
};

const CRITICALITY_BADGE: Record<string, string> = {
  critical: "danger",
  high: "warning",
  medium: "info",
  low: "success",
};

export default function BusinessContinuityManagementPage() {
  const [plans, setPlans] = useState<BcmPlan[]>([]);
  const [summary, setSummary] = useState<BcmSummary | null>(null);
  const [bias, setBias] = useState<BcmImpactAnalysis[]>([]);
  const [exercises, setExercises] = useState<BcmExercise[]>([]);
  const [incidents, setIncidents] = useState<BcmIncident[]>([]);
  const [criticalProcesses, setCriticalProcesses] = useState<BcmImpactAnalysis[]>([]);
  const [overduePlans, setOverduePlans] = useState<BcmPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [biaOpen, setBiaOpen] = useState(false);
  const [exerciseOpen, setExerciseOpen] = useState(false);
  const [incidentOpen, setIncidentOpen] = useState(false);
  const [form, setForm] = useState({ name: "", scope: "", owner: "", department: "" });
  const [biaForm, setBiaForm] = useState({
    processName: "",
    description: "",
    rtoHours: "4",
    rpoHours: "1",
    recoveryStrategies: "",
    dependencies: "",
  });
  const [impactScores, setImpactScores] = useState<Record<string, number>>({});
  const [exerciseForm, setExerciseForm] = useState({ type: "tabletop", scheduledAt: "", durationMinutes: "60", objectives: "" });
  const [incidentForm, setIncidentForm] = useState({ title: "", severity: "sev3", activationReason: "" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await businessContinuityApi.listPlans({
        search: search || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        limit: 20,
      });
      setPlans(res.data.data);
      setTotalPages(res.data.totalPages);
      setTotal(res.data.total);
      if (res.data.data.length && !selectedPlan) setSelectedPlan(res.data.data[0].id);
    } catch {
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, selectedPlan]);

  const loadSide = useCallback(async () => {
    try {
      const [s, cp, od, ex, inc] = await Promise.all([
        businessContinuityApi.getSummary(),
        businessContinuityApi.criticalProcesses(),
        businessContinuityApi.overdue(),
        businessContinuityApi.listExercises(),
        businessContinuityApi.listIncidents(),
      ]);
      setSummary(s.data);
      setCriticalProcesses(cp.data.data);
      setOverduePlans(od.data.overduePlans);
      setExercises(ex.data.data);
      setIncidents(inc.data.data);
    } catch {
      /* side panels are best-effort */
    }
  }, []);

  const loadPlanDetail = useCallback(async (planId: string) => {
    try {
      const res = await businessContinuityApi.getPlan(planId);
      setBias(res.data.impactAnalyses || []);
    } catch {
      setBias([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadSide(); }, [loadSide]);
  useEffect(() => { if (selectedPlan) loadPlanDetail(selectedPlan); }, [selectedPlan, loadPlanDetail]);

  const handleCreate = async () => {
    if (!form.name.trim()) {
      toast.error("Plan name is required");
      return;
    }
    setSaving(true);
    try {
      const res = await businessContinuityApi.createPlan({
        name: form.name,
        scope: form.scope || undefined,
        owner: form.owner || undefined,
        department: form.department || undefined,
      });
      toast.success("Continuity plan created");
      setCreateOpen(false);
      setForm({ name: "", scope: "", owner: "", department: "" });
      setSelectedPlan(res.data.id);
      load();
      loadSide();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create plan");
    } finally {
      setSaving(false);
    }
  };

  const transition = async (plan: BcmPlan, status: string) => {
    try {
      await businessContinuityApi.transitionPlan(plan.id, status as any);
      toast.success(`Plan moved to ${status.replace(/_/g, " ")}`);
      load();
      loadSide();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Transition failed");
    }
  };

  const handleBia = async () => {
    if (!selectedPlan) return;
    if (!biaForm.processName.trim()) {
      toast.error("Process name is required");
      return;
    }
    setSaving(true);
    try {
      await businessContinuityApi.createBia(selectedPlan, {
        processName: biaForm.processName,
        description: biaForm.description || undefined,
        impactScores,
        rtoHours: Number(biaForm.rtoHours) || undefined,
        rpoHours: Number(biaForm.rpoHours) || undefined,
        recoveryStrategies: biaForm.recoveryStrategies ? biaForm.recoveryStrategies.split(",").map((s) => s.trim()).filter(Boolean) : [],
        dependencies: biaForm.dependencies ? biaForm.dependencies.split(",").map((s) => s.trim()).filter(Boolean) : [],
      });
      toast.success("Impact analysis recorded");
      setBiaOpen(false);
      setBiaForm({ processName: "", description: "", rtoHours: "4", rpoHours: "1", recoveryStrategies: "", dependencies: "" });
      setImpactScores({});
      loadPlanDetail(selectedPlan);
      loadSide();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to record impact analysis");
    } finally {
      setSaving(false);
    }
  };

  const handleExercise = async () => {
    if (!selectedPlan) return;
    setSaving(true);
    try {
      await businessContinuityApi.createExercise(selectedPlan, {
        type: exerciseForm.type,
        scheduledAt: exerciseForm.scheduledAt || undefined,
        durationMinutes: Number(exerciseForm.durationMinutes) || undefined,
        objectives: exerciseForm.objectives ? exerciseForm.objectives.split("\n").filter(Boolean) : [],
      });
      toast.success("Exercise scheduled");
      setExerciseOpen(false);
      setExerciseForm({ type: "tabletop", scheduledAt: "", durationMinutes: "60", objectives: "" });
      loadSide();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to schedule exercise");
    } finally {
      setSaving(false);
    }
  };

  const completeExercise = async (exercise: BcmExercise) => {
    if (!exercise.planId) return;
    const objectivesMet = window.prompt("How many objectives were met?", "3");
    if (objectivesMet === null) return;
    try {
      await businessContinuityApi.completeExercise(exercise.planId, exercise.id, {
        results: { objectivesMet: Number(objectivesMet) || 0, actualMinutes: exercise.durationMinutes },
      });
      toast.success("Exercise completed and plan health refreshed");
      loadSide();
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to complete exercise");
    }
  };

  const handleIncident = async () => {
    if (!selectedPlan) return;
    if (!incidentForm.title.trim()) {
      toast.error("Incident title is required");
      return;
    }
    setSaving(true);
    try {
      await businessContinuityApi.declareIncident(selectedPlan, {
        title: incidentForm.title,
        severity: incidentForm.severity,
        activationReason: incidentForm.activationReason || undefined,
      });
      toast.success("Continuity incident declared");
      setIncidentOpen(false);
      setIncidentForm({ title: "", severity: "sev3", activationReason: "" });
      loadSide();
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to declare incident");
    } finally {
      setSaving(false);
    }
  };

  const resolveIncident = async (incident: BcmIncident) => {
    const rto = window.prompt("Actual recovery time in hours", "2");
    if (rto === null) return;
    try {
      await businessContinuityApi.resolveIncident(incident.id, {
        rtoAchievedHours: Number(rto) || 0,
        dataLossHours: 0,
      });
      toast.success("Incident resolved and RTO compliance recorded");
      loadSide();
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to resolve incident");
    }
  };

  if (loading && plans.length === 0) {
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
          <h2 className="text-2xl font-bold text-text">Business Continuity Management</h2>
          <p className="text-sm text-text-muted mt-1">
            Continuity plans, business impact analysis, exercises and incident recovery.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => { load(); loadSide(); }}>
            <RefreshCw className="w-4 h-4" />
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)} disabled={saving}>
            <Plus className="w-4 h-4 mr-2" /> New Continuity Plan
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Continuity Plans</p>
                <h3 className="text-2xl font-bold text-text">{summary.totalPlans}</h3>
              </div>
              <ShieldAlert className="w-8 h-8 text-primary-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Avg Plan Health</p>
                <h3 className="text-2xl font-bold text-text">{summary.averageHealthScore}</h3>
              </div>
              <Activity className="w-8 h-8 text-success-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Critical Processes</p>
                <h3 className="text-2xl font-bold text-danger">
                  {summary.byCriticality?.critical ?? 0}
                </h3>
              </div>
              <ShieldAlert className="w-8 h-8 text-danger-600" />
            </div>
          </Card>
          <Card>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-text-muted">Open Incidents</p>
                <h3 className="text-2xl font-bold text-warning">{summary.openIncidents}</h3>
              </div>
              <CalendarClock className="w-8 h-8 text-warning-600" />
            </div>
          </Card>
        </div>
      )}

      <Tabs defaultValue="plans">
        <TabsList>
          <TabsTrigger value="plans">Plans ({total})</TabsTrigger>
          <TabsTrigger value="bia">Impact Analysis</TabsTrigger>
          <TabsTrigger value="exercises">Exercises</TabsTrigger>
          <TabsTrigger value="incidents">Incidents</TabsTrigger>
        </TabsList>

        <TabsContent value="plans" className="space-y-4 pt-4">
          <div className="flex flex-col md:flex-row md:items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-light" />
              <Input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search plans"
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
          </div>

          {plans.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="w-8 h-8 text-text-light" />}
              title="No continuity plans"
              description="Create a continuity plan to start impact analysis and exercises."
              actionLabel="Create Plan"
              onAction={() => setCreateOpen(true)}
            />
          ) : (
            <div className="space-y-2">
              {plans.map((p) => (
                <Card
                  key={p.id}
                  className={`hover:shadow-md transition-shadow ${selectedPlan === p.id ? "border-primary-300" : ""}`}
                  onClick={() => setSelectedPlan(p.id)}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-text">{p.name}</h3>
                        <Badge variant={STATUS_BADGE[p.status] || "default"}>{p.status.replace(/_/g, " ")}</Badge>
                      </div>
                      <p className="text-sm text-text-muted mt-1 truncate">{p.planCode} • {p.department || "No department"}</p>
                      <div className="flex items-center gap-4 text-xs text-text-muted mt-2 flex-wrap">
                        <span>Health: <strong className="text-text">{Number(p.healthScore).toFixed(1)}</strong></span>
                        <span>Last exercise: {p.lastExercisedAt ? new Date(p.lastExercisedAt).toLocaleDateString() : "never"}</span>
                        <span>Next due: {p.nextExerciseDue ? new Date(p.nextExerciseDue).toLocaleDateString() : "not scheduled"}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap" onClick={(e) => e.stopPropagation()}>
                      <Button size="sm" variant="outline" onClick={() => transition(p, "assessment")}>Assess</Button>
                      <Button size="sm" variant="outline" onClick={() => transition(p, "approved")}>Approve</Button>
                      <Button size="sm" variant="outline" onClick={() => transition(p, "active")}>Activate</Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          if (!window.confirm("Archive this plan?")) return;
                          await businessContinuityApi.archivePlan(p.id);
                          toast.success("Plan archived");
                          load();
                          loadSide();
                        }}
                      >
                        <Archive className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />

          {overduePlans.length > 0 && (
            <Card className="border-danger-200">
              <h3 className="font-semibold text-text mb-2">Overdue Exercises ({overduePlans.length})</h3>
              <div className="space-y-1">
                {overduePlans.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm">
                    <span className="text-text">{p.name}</span>
                    <span className="text-xs text-danger">
                      due {p.nextExerciseDue ? new Date(p.nextExerciseDue).toLocaleDateString() : "-"}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="bia" className="space-y-3 pt-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setBiaOpen(true)} disabled={!selectedPlan}>
              <Plus className="w-4 h-4 mr-2" /> Add Impact Analysis
            </Button>
          </div>
          {bias.length === 0 ? (
            <EmptyState
              icon={<Activity className="w-8 h-8 text-text-light" />}
              title="No impact analysis"
              description="Score business processes to derive criticality, RTO and RPO targets."
              actionLabel="Add Impact Analysis"
              onAction={() => setBiaOpen(true)}
            />
          ) : (
            bias.map((b) => (
              <Card key={b.id}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-text">{b.processName}</h3>
                      <Badge variant={CRITICALITY_BADGE[b.criticality]}>{b.criticality}</Badge>
                    </div>
                    <p className="text-xs text-text-muted mt-1">
                      Criticality score {Number(b.criticalityScore).toFixed(1)} • BIA score {Number(b.biaScore).toFixed(1)}
                    </p>
                    <p className="text-xs text-text-muted mt-1">
                      RTO {b.rtoHours}h • RPO {b.rpoHours}h • strategies {(b.recoveryStrategies || []).length}
                    </p>
                  </div>
                  <Badge variant="info">MTD {b.maxTolerableDowntimeHours}h</Badge>
                </div>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="exercises" className="space-y-3 pt-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setExerciseOpen(true)} disabled={!selectedPlan}>
              <Plus className="w-4 h-4 mr-2" /> Schedule Exercise
            </Button>
          </div>
          {exercises.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="w-8 h-8 text-text-light" />}
              title="No exercises scheduled"
              description="Run tabletop, simulation or full-scale drills to validate continuity plans."
              actionLabel="Schedule Exercise"
              onAction={() => setExerciseOpen(true)}
            />
          ) : (
            exercises.map((ex) => (
              <Card key={ex.id}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-text capitalize">{ex.type.replace(/_/g, " ")}</h3>
                      <Badge variant={ex.status === "completed" ? "success" : ex.status === "cancelled" ? "danger" : "warning"}>
                        {ex.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-text-muted mt-1">
                      {ex.scheduledAt ? new Date(ex.scheduledAt).toLocaleString() : "unscheduled"} • {ex.durationMinutes} min
                      {ex.completedAt ? ` • score ${Number(ex.score).toFixed(1)}` : ""}
                    </p>
                  </div>
                  {ex.status !== "completed" && ex.status !== "cancelled" && (
                    <Button size="sm" variant="outline" onClick={() => completeExercise(ex)}>Complete</Button>
                  )}
                </div>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="incidents" className="space-y-3 pt-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setIncidentOpen(true)} disabled={!selectedPlan}>
              <Plus className="w-4 h-4 mr-2" /> Declare Incident
            </Button>
          </div>
          {incidents.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="w-8 h-8 text-text-light" />}
              title="No continuity incidents"
              description="Declare an incident to activate a continuity plan and track RTO compliance."
              actionLabel="Declare Incident"
              onAction={() => setIncidentOpen(true)}
            />
          ) : (
            incidents.map((inc) => (
              <Card key={inc.id}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-text">{inc.title}</h3>
                      <Badge variant={inc.severity === "sev1" ? "danger" : inc.severity === "sev2" ? "warning" : "default"}>
                        {inc.severity.toUpperCase()}
                      </Badge>
                      <Badge variant={inc.status === "resolved" ? "success" : "warning"}>{inc.status.replace(/_/g, " ")}</Badge>
                    </div>
                    <p className="text-xs text-text-muted mt-1">
                      {inc.incidentCode} • declared {inc.declaredAt ? new Date(inc.declaredAt).toLocaleString() : "-"}
                      {inc.resolvedAt ? ` • RTO achieved ${Number(inc.rtoAchievedHours).toFixed(1)}h` : ""}
                    </p>
                  </div>
                  {inc.status !== "resolved" && (
                    <Button size="sm" variant="outline" onClick={() => resolveIncident(inc)}>Resolve</Button>
                  )}
                </div>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>New Continuity Plan</DialogTitle>
            <DialogDescription>Define the scope and ownership of a business continuity plan.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Plan name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder="Scope" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Owner" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
              <Input placeholder="Department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={saving}>Create Plan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={biaOpen} onOpenChange={setBiaOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Business Impact Analysis</DialogTitle>
            <DialogDescription>
              Score impact dimensions 0-100. Criticality, RTO/RPO defaults and BIA score are computed automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Process name" value={biaForm.processName} onChange={(e) => setBiaForm({ ...biaForm, processName: e.target.value })} />
            <Input placeholder="Description" value={biaForm.description} onChange={(e) => setBiaForm({ ...biaForm, description: e.target.value })} />
            <div className="space-y-2">
              {BIA_IMPACT_DIMENSIONS.map((dim) => (
                <div key={dim} className="flex items-center gap-3">
                  <span className="text-sm text-text w-32 capitalize">{dim}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={impactScores[dim] ?? 50}
                    onChange={(e) => setImpactScores({ ...impactScores, [dim]: Number(e.target.value) })}
                    className="flex-1"
                  />
                  <span className="text-sm text-text-muted w-10 text-right">{impactScores[dim] ?? 50}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="RTO (hours)" type="number" value={biaForm.rtoHours} onChange={(e) => setBiaForm({ ...biaForm, rtoHours: e.target.value })} />
              <Input placeholder="RPO (hours)" type="number" value={biaForm.rpoHours} onChange={(e) => setBiaForm({ ...biaForm, rpoHours: e.target.value })} />
            </div>
            <Input placeholder="Recovery strategies (comma separated)" value={biaForm.recoveryStrategies} onChange={(e) => setBiaForm({ ...biaForm, recoveryStrategies: e.target.value })} />
            <Input placeholder="Dependencies (comma separated)" value={biaForm.dependencies} onChange={(e) => setBiaForm({ ...biaForm, dependencies: e.target.value })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBiaOpen(false)}>Cancel</Button>
            <Button onClick={handleBia} disabled={saving}>Save Analysis</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={exerciseOpen} onOpenChange={setExerciseOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Schedule Continuity Exercise</DialogTitle>
            <DialogDescription>Plan a tabletop, simulation, technical or full-scale drill.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <select value={exerciseForm.type} onChange={(e) => setExerciseForm({ ...exerciseForm, type: e.target.value })}
              className="border border-input bg-background px-3 py-2 text-sm rounded-md w-full">
              {["tabletop", "simulation", "full_scale", "technical"].map((t) => (
                <option key={t} value={t}>{t.replace(/_/g, " ")}</option>
              ))}
            </select>
            <Input type="datetime-local" value={exerciseForm.scheduledAt} onChange={(e) => setExerciseForm({ ...exerciseForm, scheduledAt: e.target.value })} />
            <Input type="number" placeholder="Duration (minutes)" value={exerciseForm.durationMinutes} onChange={(e) => setExerciseForm({ ...exerciseForm, durationMinutes: e.target.value })} />
            <textarea
              placeholder="Objectives (one per line)"
              value={exerciseForm.objectives}
              onChange={(e) => setExerciseForm({ ...exerciseForm, objectives: e.target.value })}
              className="w-full border border-input bg-background px-3 py-2 text-sm rounded-md h-24"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExerciseOpen(false)}>Cancel</Button>
            <Button onClick={handleExercise} disabled={saving}>Schedule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={incidentOpen} onOpenChange={setIncidentOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Declare Continuity Incident</DialogTitle>
            <DialogDescription>Activates the selected continuity plan for response and recovery.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Incident title" value={incidentForm.title} onChange={(e) => setIncidentForm({ ...incidentForm, title: e.target.value })} />
            <select value={incidentForm.severity} onChange={(e) => setIncidentForm({ ...incidentForm, severity: e.target.value })}
              className="border border-input bg-background px-3 py-2 text-sm rounded-md w-full">
              {["sev1", "sev2", "sev3", "sev4"].map((s) => <option key={s} value={s}>{s.toUpperCase()}</option>)}
            </select>
            <Input placeholder="Activation reason" value={incidentForm.activationReason} onChange={(e) => setIncidentForm({ ...incidentForm, activationReason: e.target.value })} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIncidentOpen(false)}>Cancel</Button>
            <Button onClick={handleIncident} disabled={saving}>Declare</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
