'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  ClipboardList,
  FileCheck2,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Tabs } from '@/components/ui/tabs';
import { Toaster, toast } from 'sonner';

const CRITICALITIES = ['critical', 'high', 'medium', 'low'];
const CATEGORIES = ['supplier', 'cyber', 'natural', 'operational', 'financial', 'regulatory', 'technology', 'geopolitical'];
const STRATEGIES = ['backup_restore', 'alternate_site', 'manual_workaround', 'dual_sourcing', 'cloud_failover', 'insurance'];
const STATUSES = ['open', 'contained', 'recovered', 'postmortem', 'closed'];

function shortDate(value: unknown): string {
  if (!value) return '—';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function bandVariant(value: string): 'danger' | 'warning' | 'info' | 'success' | 'default' {
  if (value === 'critical' || value === 'sev1' || value === 'failed') return 'danger';
  if (value === 'high' || value === 'elevated' || value === 'sev2') return 'warning';
  if (value === 'moderate' || value === 'sev3') return 'info';
  if (value === 'active' || value === 'completed' || value === 'closed') return 'success';
  return 'default';
}

export default function ResiliencePage() {
  const [tab, setTab] = useState('processes');
  const [summary, setSummary] = useState<any>(null);
  const [processes, setProcesses] = useState<any[]>([]);
  const [risks, setRisks] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [drills, setDrills] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [gaps, setGaps] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [processModal, setProcessModal] = useState(false);
  const [riskModal, setRiskModal] = useState(false);
  const [planModal, setPlanModal] = useState(false);
  const [drillModal, setDrillModal] = useState(false);
  const [incidentModal, setIncidentModal] = useState(false);

  const [processForm, setProcessForm] = useState({ code: '', name: '', department: '', criticality: 'high', rto_hours: '4', rpo_hours: '1', impact_per_hour: '0', owner_name: '' });
  const [riskForm, setRiskForm] = useState({ title: '', category: 'operational', likelihood: '3', impact: '3', control_effectiveness: '50', owner_name: '', mitigation_plan: '' });
  const [planForm, setPlanForm] = useState({ process_id: '', name: '', strategy: 'backup_restore', summary: '', target_rto_hours: '', target_rpo_hours: '', owner_name: '' });
  const [drillForm, setDrillForm] = useState({ plan_id: '', name: '', scheduled_at: '' });
  const [incidentForm, setIncidentForm] = useState({ title: '', description: '', severity: 'sev3' });

  const load = useCallback(async () => {
    setLoading(true);
    const requests = await Promise.allSettled([
      apiGet<any>('/private/resilience/summary'),
      apiGet<any>('/private/resilience/processes', { limit: 200 }),
      apiGet<any>('/private/resilience/risks', { limit: 200 }),
      apiGet<any>('/private/resilience/plans', { limit: 200 }),
      apiGet<any>('/private/resilience/drills', { limit: 200 }),
      apiGet<any>('/private/resilience/incidents', { limit: 200 }),
      apiGet<any>('/private/resilience/gaps'),
    ]);
    const set = (index: number, setter: (value: any[]) => void) => {
      const result = requests[index];
      if (result.status === 'fulfilled' && Array.isArray(result.value?.items)) setter(result.value.items);
    };
    if (requests[0].status === 'fulfilled') setSummary(requests[0].value);
    set(1, setProcesses); set(2, setRisks); set(3, setPlans); set(4, setDrills); set(5, setIncidents);
    if (requests[6].status === 'fulfilled' && Array.isArray(requests[6].value)) setGaps(requests[6].value);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const runAction = async (action: () => Promise<any>, message: string, after?: () => void) => {
    setBusy(true);
    try {
      const result = await action();
      toast.success(message);
      after?.();
      return result;
    } catch (err) {
      toast.error(apiErrorMessage(err, message));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const submit = async (factory: () => Promise<any>, message: string, close: () => void, reset?: () => void) => {
    const result = await runAction(factory, message, close);
    if (result) { reset?.(); await load(); }
  };

  const completeDrill = async (drill: any) => {
    const rto = String(drill.actual_rto_hours ?? '');
    const rpo = String(drill.actual_rpo_hours ?? '');
    if (!rto || !rpo) { toast.error('Enter measured RTO and RPO before completing'); return; }
    await runAction(
      () => apiPost(`/private/resilience/drills/${drill.id}/complete`, { actual_rto_hours: Number(rto), actual_rpo_hours: Number(rpo), findings: [] }),
      'Drill outcome recorded',
    );
    await load();
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-primary-600" />
            <h1 className="text-2xl font-bold text-text">Business Continuity & Resilience</h1>
          </div>
          <p className="mt-1 max-w-3xl text-sm text-text-muted">
            Quantify process recovery objectives, score continuity risks, rehearse recovery plans with
            measured drills, and manage real incidents through a strict lifecycle.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={() => void load()} disabled={loading}>Refresh</Button>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setProcessModal(true)}>Add process</Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Posture score', value: `${summary?.resilience_score ?? 0}/100`, icon: Activity },
          { label: 'Critical processes', value: `${summary?.covered_critical_processes ?? 0}/${summary?.critical_processes ?? 0}`, icon: ClipboardList },
          { label: 'Open risks', value: summary?.risk_matrix?.open ?? 0, icon: AlertOctagon },
          { label: 'Open incidents', value: summary?.open_incidents ?? 0, icon: FileCheck2 },
        ].map((card) => (
          <Card key={card.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">{card.label}</span>
              <card.icon className="h-4 w-4 text-text-muted" />
            </div>
            <div className="mt-2 text-2xl font-bold text-text">{card.value}</div>
          </Card>
        ))}
      </div>

      {summary?.risk_matrix && (
        <Card className="p-4">
          <div className="mb-3 text-sm font-semibold">Residual risk heat map</div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(summary.risk_matrix.bands as Record<string, number>).map(([band, count]) => (
              <Badge key={band} variant={bandVariant(band)} className="px-3 py-1">{band}: {count}</Badge>
            ))}
            <Badge variant="default" className="px-3 py-1">Average residual: {summary.risk_matrix.average_residual}</Badge>
            {summary.overdue_reviews > 0 && <Badge variant="danger" className="px-3 py-1">{summary.overdue_reviews} overdue reviews</Badge>}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <Tabs
          tabs={[
            { id: 'processes', label: 'Processes', count: processes.length },
            { id: 'risks', label: 'Risks', count: risks.length },
            { id: 'plans', label: 'Recovery plans', count: plans.length },
            { id: 'gaps', label: 'Gap analysis' },
            { id: 'drills', label: 'Drills', count: drills.length },
            { id: 'incidents', label: 'Incidents', count: incidents.length },
          ]}
          activeTab={tab}
          onChange={setTab}
        />

        {tab === 'processes' && (
          <div className="overflow-x-auto p-4">
            {processes.length === 0 ? <EmptyState title="No processes" description="Add a critical process to begin continuity planning." /> : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-text-muted"><tr><th className="p-2">Process</th><th className="p-2">Criticality</th><th className="p-2">RTO</th><th className="p-2">RPO</th><th className="p-2">Impact / hour</th><th className="p-2">Owner</th></tr></thead>
                <tbody>{processes.map((process) => (
                  <tr key={process.id} className="border-t border-border-light">
                    <td className="p-2"><div className="font-semibold">{process.name}</div><div className="text-xs text-text-muted">{process.code} · {process.department}</div></td>
                    <td className="p-2"><Badge variant={bandVariant(process.criticality)}>{process.criticality}</Badge></td>
                    <td className="p-2">{process.rto_hours}h</td><td className="p-2">{process.rpo_hours}h</td>
                    <td className="p-2">{process.impact_per_hour}</td><td className="p-2">{process.owner_name || '—'}</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'risks' && (
          <div className="space-y-3 p-4">
            <div className="flex justify-end"><Button size="sm" onClick={() => setRiskModal(true)}>Add risk</Button></div>
            {risks.length === 0 ? <EmptyState title="No risks" description="Score a continuity risk on likelihood and impact." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-text-muted"><tr><th className="p-2">Risk</th><th className="p-2">Category</th><th className="p-2">Inherent</th><th className="p-2">Residual</th><th className="p-2">Band</th><th className="p-2">Status</th><th className="p-2">Owner</th></tr></thead>
                  <tbody>{risks.map((risk) => (
                    <tr key={risk.id} className="border-t border-border-light">
                      <td className="p-2 font-semibold">{risk.title}</td><td className="p-2">{risk.category}</td>
                      <td className="p-2">{risk.inherent_score}</td><td className="p-2">{risk.residual_score}</td>
                      <td className="p-2"><Badge variant={bandVariant(risk.band)}>{risk.band}</Badge></td>
                      <td className="p-2"><Badge variant="default">{risk.status}</Badge></td><td className="p-2">{risk.owner_name || '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'plans' && (
          <div className="space-y-3 p-4">
            <div className="flex justify-end"><Button size="sm" onClick={() => setPlanModal(true)}>New plan</Button></div>
            {plans.length === 0 ? <EmptyState title="No recovery plans" description="Attach a strategy to a critical process." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-text-muted"><tr><th className="p-2">Plan</th><th className="p-2">Strategy</th><th className="p-2">Target RTO</th><th className="p-2">Target RPO</th><th className="p-2">Status</th><th className="p-2">Next review</th><th className="p-2" /></tr></thead>
                  <tbody>{plans.map((plan) => (
                    <tr key={plan.id} className="border-t border-border-light">
                      <td className="p-2 font-semibold">{plan.name}</td><td className="p-2">{plan.strategy.replace(/_/g, ' ')}</td>
                      <td className="p-2">{plan.target_rto_hours}h</td><td className="p-2">{plan.target_rpo_hours}h</td>
                      <td className="p-2"><Badge variant={bandVariant(plan.status)}>{plan.status}</Badge></td>
                      <td className="p-2">{shortDate(plan.next_review_at)}</td>
                      <td className="p-2 text-right">
                        {plan.status === 'draft' && <Button variant="ghost" size="sm" onClick={() => void runAction(() => apiPatch(`/private/resilience/plans/${plan.id}/status`, { status: 'approved' }), 'Plan approved').then(load)}>Approve</Button>}
                        {plan.status === 'approved' && <Button variant="ghost" size="sm" onClick={() => void runAction(() => apiPatch(`/private/resilience/plans/${plan.id}/status`, { status: 'active' }), 'Plan activated').then(load)}>Activate</Button>}
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'gaps' && (
          <div className="overflow-x-auto p-4">
            {gaps.length === 0 ? <EmptyState title="No gap analysis" description="Add processes and active plans to see coverage." /> : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-text-muted"><tr><th className="p-2">Process</th><th className="p-2">Criticality</th><th className="p-2">Covered</th><th className="p-2">Conformance</th><th className="p-2">RTO gap</th><th className="p-2">RPO gap</th></tr></thead>
                <tbody>{gaps.map((gap) => (
                  <tr key={gap.process_id} className="border-t border-border-light">
                    <td className="p-2 font-semibold">{gap.name}</td>
                    <td className="p-2"><Badge variant={bandVariant(gap.criticality)}>{gap.criticality}</Badge></td>
                    <td className="p-2"><Badge variant={gap.covered ? 'success' : 'danger'}>{gap.covered ? 'yes' : 'no'}</Badge></td>
                    <td className="p-2">{gap.normalised_conformance ?? gap.conformance}</td>
                    <td className="p-2">{gap.rto_gap_hours}h</td><td className="p-2">{gap.rpo_gap_hours}h</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'drills' && (
          <div className="space-y-3 p-4">
            <div className="flex justify-end"><Button size="sm" onClick={() => setDrillModal(true)}>Schedule drill</Button></div>
            {drills.length === 0 ? <EmptyState title="No drills" description="Rehearse a plan and record measured recovery times." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-text-muted"><tr><th className="p-2">Drill</th><th className="p-2">Status</th><th className="p-2">Actual RTO</th><th className="p-2">Actual RPO</th><th className="p-2">Score</th><th className="p-2" /></tr></thead>
                  <tbody>{drills.map((drill) => (
                    <tr key={drill.id} className="border-t border-border-light">
                      <td className="p-2 font-semibold">{drill.name}</td>
                      <td className="p-2"><Badge variant={bandVariant(drill.status)}>{drill.status}</Badge></td>
                      <td className="p-2"><Input type="number" className="w-20" defaultValue={drill.actual_rto_hours ?? ''} onChange={(e) => { drill.actual_rto_hours = e.target.value; }} /></td>
                      <td className="p-2"><Input type="number" className="w-20" defaultValue={drill.actual_rpo_hours ?? ''} onChange={(e) => { drill.actual_rpo_hours = e.target.value; }} /></td>
                      <td className="p-2">{drill.conformance_score}</td>
                      <td className="p-2 text-right">{drill.status !== 'completed' && drill.status !== 'failed' && <Button variant="ghost" size="sm" leftIcon={<PlayCircle className="h-4 w-4" />} onClick={() => void completeDrill(drill)}>Record outcome</Button>}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'incidents' && (
          <div className="space-y-3 p-4">
            <div className="flex justify-end"><Button size="sm" onClick={() => setIncidentModal(true)}>Report incident</Button></div>
            {incidents.length === 0 ? <EmptyState title="No incidents" description="Reported disruptions appear here with a full timeline." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-text-muted"><tr><th className="p-2">Incident</th><th className="p-2">Severity</th><th className="p-2">Status</th><th className="p-2">Started</th><th className="p-2">Resolved</th><th className="p-2" /></tr></thead>
                  <tbody>{incidents.map((incident) => (
                    <tr key={incident.id} className="border-t border-border-light">
                      <td className="p-2 font-semibold">{incident.title}</td>
                      <td className="p-2"><Badge variant={bandVariant(incident.severity)}>{incident.severity}</Badge></td>
                      <td className="p-2"><Badge variant="default">{incident.status}</Badge></td>
                      <td className="p-2">{shortDate(incident.started_at)}</td><td className="p-2">{shortDate(incident.resolved_at)}</td>
                      <td className="p-2 text-right">
                        {incident.status === 'open' && <Button variant="ghost" size="sm" onClick={() => void runAction(() => apiPatch(`/private/resilience/incidents/${incident.id}`, { status: 'contained', note: 'Incident contained' }), 'Incident contained').then(load)}>Contain</Button>}
                        {incident.status === 'contained' && <Button variant="ghost" size="sm" onClick={() => void runAction(() => apiPatch(`/private/resilience/incidents/${incident.id}`, { status: 'recovered', note: 'Service restored' }), 'Incident recovered').then(load)}>Recover</Button>}
                        {incident.status === 'recovered' && <Button variant="ghost" size="sm" onClick={() => void runAction(() => apiPatch(`/private/resilience/incidents/${incident.id}`, { status: 'closed', note: 'Postmortem complete' }), 'Incident closed').then(load)}>Close</Button>}
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Card>

      <Modal isOpen={processModal} onClose={() => setProcessModal(false)} title="Add a critical process" size="lg">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Code *" value={processForm.code} onChange={(e) => setProcessForm({ ...processForm, code: e.target.value })} />
            <Input label="Name *" value={processForm.name} onChange={(e) => setProcessForm({ ...processForm, name: e.target.value })} />
            <Input label="Department" value={processForm.department} onChange={(e) => setProcessForm({ ...processForm, department: e.target.value })} />
            <Select label="Criticality" value={processForm.criticality} onChange={(e) => setProcessForm({ ...processForm, criticality: e.target.value })} options={CRITICALITIES.map((v) => ({ value: v, label: v }))} />
            <Input label="RTO (hours)" type="number" value={processForm.rto_hours} onChange={(e) => setProcessForm({ ...processForm, rto_hours: e.target.value })} />
            <Input label="RPO (hours)" type="number" value={processForm.rpo_hours} onChange={(e) => setProcessForm({ ...processForm, rpo_hours: e.target.value })} />
            <Input label="Impact per hour" type="number" value={processForm.impact_per_hour} onChange={(e) => setProcessForm({ ...processForm, impact_per_hour: e.target.value })} />
            <Input label="Owner" value={processForm.owner_name} onChange={(e) => setProcessForm({ ...processForm, owner_name: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setProcessModal(false)}>Cancel</Button>
            <Button isLoading={busy} onClick={() => void submit(
              () => apiPost('/private/resilience/processes', { ...processForm, rto_hours: Number(processForm.rto_hours), rpo_hours: Number(processForm.rpo_hours), impact_per_hour: Number(processForm.impact_per_hour) }),
              'Process added', () => setProcessModal(false), () => setProcessForm({ code: '', name: '', department: '', criticality: 'high', rto_hours: '4', rpo_hours: '1', impact_per_hour: '0', owner_name: '' }),
            )}>Add process</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={riskModal} onClose={() => setRiskModal(false)} title="Score a continuity risk" size="lg">
        <div className="space-y-4">
          <Input label="Title *" value={riskForm.title} onChange={(e) => setRiskForm({ ...riskForm, title: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Category" value={riskForm.category} onChange={(e) => setRiskForm({ ...riskForm, category: e.target.value })} options={CATEGORIES.map((v) => ({ value: v, label: v }))} />
            <Input label="Likelihood (1-5)" type="number" value={riskForm.likelihood} onChange={(e) => setRiskForm({ ...riskForm, likelihood: e.target.value })} />
            <Input label="Impact (1-5)" type="number" value={riskForm.impact} onChange={(e) => setRiskForm({ ...riskForm, impact: e.target.value })} />
            <Input label="Control effectiveness (%)" type="number" value={riskForm.control_effectiveness} onChange={(e) => setRiskForm({ ...riskForm, control_effectiveness: e.target.value })} />
            <Input label="Owner" value={riskForm.owner_name} onChange={(e) => setRiskForm({ ...riskForm, owner_name: e.target.value })} />
          </div>
          <Input label="Mitigation plan" value={riskForm.mitigation_plan} onChange={(e) => setRiskForm({ ...riskForm, mitigation_plan: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRiskModal(false)}>Cancel</Button>
            <Button isLoading={busy} onClick={() => void submit(
              () => apiPost('/private/resilience/risks', { ...riskForm, likelihood: Number(riskForm.likelihood), impact: Number(riskForm.impact), control_effectiveness: Number(riskForm.control_effectiveness) }),
              'Risk scored', () => setRiskModal(false),
            )}>Add risk</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={planModal} onClose={() => setPlanModal(false)} title="Create a recovery plan" size="lg">
        <div className="space-y-4">
          <Select label="Process *" value={planForm.process_id} onChange={(e) => setPlanForm({ ...planForm, process_id: e.target.value })} options={[{ value: '', label: 'Select a process' }, ...processes.map((p) => ({ value: p.id, label: p.name }))]} />
          <Input label="Plan name *" value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Strategy" value={planForm.strategy} onChange={(e) => setPlanForm({ ...planForm, strategy: e.target.value })} options={STRATEGIES.map((v) => ({ value: v, label: v.replace(/_/g, ' ') }))} />
            <Input label="Owner" value={planForm.owner_name} onChange={(e) => setPlanForm({ ...planForm, owner_name: e.target.value })} />
            <Input label="Target RTO (hours)" type="number" value={planForm.target_rto_hours} onChange={(e) => setPlanForm({ ...planForm, target_rto_hours: e.target.value })} />
            <Input label="Target RPO (hours)" type="number" value={planForm.target_rpo_hours} onChange={(e) => setPlanForm({ ...planForm, target_rpo_hours: e.target.value })} />
          </div>
          <Input label="Summary" value={planForm.summary} onChange={(e) => setPlanForm({ ...planForm, summary: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPlanModal(false)}>Cancel</Button>
            <Button isLoading={busy} onClick={() => void submit(
              () => apiPost('/private/resilience/plans', { ...planForm, target_rto_hours: planForm.target_rto_hours ? Number(planForm.target_rto_hours) : undefined, target_rpo_hours: planForm.target_rpo_hours ? Number(planForm.target_rpo_hours) : undefined }),
              'Plan created', () => setPlanModal(false),
            )}>Create plan</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={drillModal} onClose={() => setDrillModal(false)} title="Schedule a recovery drill" size="lg">
        <div className="space-y-4">
          <Select label="Plan *" value={drillForm.plan_id} onChange={(e) => setDrillForm({ ...drillForm, plan_id: e.target.value })} options={[{ value: '', label: 'Select a plan' }, ...plans.map((p) => ({ value: p.id, label: p.name }))]} />
          <Input label="Drill name *" value={drillForm.name} onChange={(e) => setDrillForm({ ...drillForm, name: e.target.value })} />
          <Input label="Scheduled at (ISO)" value={drillForm.scheduled_at} onChange={(e) => setDrillForm({ ...drillForm, scheduled_at: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDrillModal(false)}>Cancel</Button>
            <Button isLoading={busy} onClick={() => void submit(
              () => apiPost('/private/resilience/drills', { ...drillForm, scheduled_at: drillForm.scheduled_at || undefined }),
              'Drill scheduled', () => setDrillModal(false),
            )}>Schedule</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={incidentModal} onClose={() => setIncidentModal(false)} title="Report a continuity incident" size="lg">
        <div className="space-y-4">
          <Input label="Title *" value={incidentForm.title} onChange={(e) => setIncidentForm({ ...incidentForm, title: e.target.value })} />
          <Select label="Severity" value={incidentForm.severity} onChange={(e) => setIncidentForm({ ...incidentForm, severity: e.target.value })} options={['sev1', 'sev2', 'sev3', 'sev4'].map((v) => ({ value: v, label: v }))} />
          <Input label="Description" value={incidentForm.description} onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIncidentModal(false)}>Cancel</Button>
            <Button isLoading={busy} onClick={() => void submit(
              () => apiPost('/private/resilience/incidents', incidentForm),
              'Incident reported', () => setIncidentModal(false),
            )}>Report</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
