'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Activity,
  FlaskConical,
  ClipboardList,
  Shield,
  HardHat,
  AlertTriangle,
  Plus,
  Loader2,
  Gauge,
} from '@/components/icons/lucide-fallback';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Modal, ModalHeader, ModalTitle, ModalContent, ModalFooter } from '@/components/ui/modal';
import { apiErrorMessage } from '@/lib/api';
import {
  industrialHygieneApi,
  type IndustrialHygieneSummary,
  type IhAgent,
  type IhSamplingPlan,
  type IhSample,
  type IhExposureAssessment,
  type IhControlMeasure,
  type IhFitTest,
  type IhIncidentExposure,
} from '@/lib/industrial-hygiene';

const AGENT_TYPES = [
  'chemical',
  'physical_noise',
  'physical_vibration',
  'physical_thermal',
  'biological',
  'ergonomic',
  'dust',
  'respirable',
];
const EXPOSURE_ROUTES = ['inhalation', 'dermal', 'ingestion', 'injection'];
const AGENT_SOURCES = ['ACGIH', 'OSHA', 'EU', 'internal'];
const IH_UNITS = ['ppm', 'mg_m3', 'ug_m3', 'db_a', 'm_s2'];
const AGENT_STATUSES = ['active', 'under_review', 'archived'];
const PLAN_STATUSES = ['active', 'overdue', 'suspended'];
const SAMPLE_STATUSES = ['valid', 'invalid_flow', 'invalid_duration', 'voided'];
const ASSESSMENT_STATUSES = ['draft', 'in_review', 'approved', 'closed'];
const RISK_RATINGS = ['acceptable', 'action_required', 'unacceptable', 'intolerable'];
const CONTROL_HIERARCHY = ['elimination', 'substitution', 'engineering', 'administrative', 'ppe'];
const CONTROL_STATUSES = ['planned', 'implemented', 'verified', 'ineffective', 'superseded'];
const FIT_TEST_TYPES = ['qualitative_qlft', 'quantitative_qnft'];
const FIT_TEST_STATUSES = ['valid', 'failed', 'expired'];
const INCIDENT_TYPES = ['spill', 'leak', 'overexposure', 'asphyxiation', 'skin_contact'];
const INCIDENT_STATUSES = ['reported', 'under_investigation', 'medical_review', 'closed'];

type Tab =
  | 'board'
  | 'agents'
  | 'plans'
  | 'samples'
  | 'assessments'
  | 'controls'
  | 'fit-tests'
  | 'incidents';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'board', label: 'Board' },
  { key: 'agents', label: 'Agents & Limits' },
  { key: 'plans', label: 'Sampling Plans' },
  { key: 'samples', label: 'Samples' },
  { key: 'assessments', label: 'Assessments' },
  { key: 'controls', label: 'Controls' },
  { key: 'fit-tests', label: 'Fit Tests' },
  { key: 'incidents', label: 'Incidents' },
];

function fmtDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
}

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['active', 'approved', 'valid', 'verified', 'implemented', 'closed'].includes(status)) return 'default';
  if (['under_review', 'in_review', 'overdue', 'in_progress', 'planned', 'reported'].includes(status))
    return 'secondary';
  if (
    ['unacceptable', 'intolerable', 'invalid_flow', 'invalid_duration', 'voided', 'failed', 'expired', 'ineffective'].includes(
      status,
    )
  )
    return 'destructive';
  return 'outline';
}

export default function IndustrialHygienePage() {
  const [tab, setTab] = useState<Tab>('board');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<IndustrialHygieneSummary | null>(null);
  const [agents, setAgents] = useState<IhAgent[]>([]);
  const [plans, setPlans] = useState<IhSamplingPlan[]>([]);
  const [samples, setSamples] = useState<IhSample[]>([]);
  const [assessments, setAssessments] = useState<IhExposureAssessment[]>([]);
  const [controls, setControls] = useState<IhControlMeasure[]>([]);
  const [fitTests, setFitTests] = useState<IhFitTest[]>([]);
  const [incidents, setIncidents] = useState<IhIncidentExposure[]>([]);

  const [busy, setBusy] = useState<string | null>(null);
  const [agentOpen, setAgentOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [assessmentOpen, setAssessmentOpen] = useState(false);
  const [controlOpen, setControlOpen] = useState(false);
  const [fitTestOpen, setFitTestOpen] = useState(false);
  const [incidentOpen, setIncidentOpen] = useState(false);

  const [agentForm, setAgentForm] = useState<any>({
    code: '',
    name: '',
    cas_number: '',
    agent_type: 'chemical',
    exposure_route: 'inhalation',
    tlv_twa: 0,
    tlv_stel: 0,
    tlv_ceiling: 0,
    oel_limit: 0,
    unit: 'ppm',
    is_carcinogen: false,
    is_sensitizer: false,
    skin_notation: false,
    source: 'ACGIH',
    synopsis: '',
  });
  const [planForm, setPlanForm] = useState<any>({
    name: '',
    agent_id: '',
    area: '',
    department: '',
    job_roles: '',
    required_frequency_days: 90,
    method: '',
    regulatory_driver: '',
    next_due_date: '',
    assigned_name: '',
  });
  const [sampleForm, setSampleForm] = useState<any>({
    plan_id: '',
    worker_id: '',
    worker_name: '',
    role: '',
    area: '',
    sampling_start: '',
    sampling_end: '',
    duration_minutes: 0,
    flow_rate_l_min: 0,
    target_volume_l: 0,
    result_value: 0,
    result_unit: 'ppm',
    laboratory: '',
    lab_reference: '',
    method_blank: false,
  });
  const [assessmentForm, setAssessmentForm] = useState<any>({
    area: '',
    department: '',
    agent_group: '',
    agent_id: '',
    worker_count: 0,
    recommended_controls: '',
    review_due_date: '',
    assessed_by_name: '',
  });
  const [controlForm, setControlForm] = useState<any>({
    assessment_id: '',
    hierarchy_level: 'engineering',
    description: '',
    implemented_date: '',
    residual_index: 0,
    owner_name: '',
  });
  const [fitTestForm, setFitTestForm] = useState<any>({
    worker_id: '',
    worker_name: '',
    respirator_make: '',
    respirator_model: '',
    respirator_size: 'M',
    test_type: 'qualitative_qlft',
    test_date: '',
    passed: true,
    exercised_factor: 0,
    medical_clearance: true,
    clearance_expiry: '',
    next_due_date: '',
  });
  const [incidentForm, setIncidentForm] = useState<any>({
    worker_id: '',
    worker_name: '',
    agent_id: '',
    event_type: 'overexposure',
    occurred_at: '',
    estimated_dose: 0,
    dose_unit: 'ppm',
    medical_followup: false,
    investigation_ref: '',
    location: '',
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, ag, pl, sm, as, ct, ft, inc] = await Promise.all([
        industrialHygieneApi.summary().catch(() => null),
        industrialHygieneApi.listAgents(),
        industrialHygieneApi.listPlans(),
        industrialHygieneApi.listSamples(),
        industrialHygieneApi.listAssessments(),
        industrialHygieneApi.listControls(),
        industrialHygieneApi.listFitTests(),
        industrialHygieneApi.listIncidents(),
      ]);
      setSummary(s);
      setAgents(ag ?? []);
      setPlans(pl ?? []);
      setSamples(sm ?? []);
      setAssessments(as ?? []);
      setControls(ct ?? []);
      setFitTests(ft ?? []);
      setIncidents(inc ?? []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load industrial hygiene data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = useCallback(
    async (key: string, action: () => Promise<any>, successMessage: string) => {
      setBusy(key);
      try {
        await action();
        await load();
        toast.success(successMessage);
      } catch (err: any) {
        toast.error(apiErrorMessage(err, 'Action failed'));
      } finally {
        setBusy(null);
      }
    },
    [load],
  );

  const handleCreateAgent = () =>
    run('agent', () => industrialHygieneApi.createAgent(agentForm), 'Agent registered').finally(() =>
      setAgentOpen(false),
    );

  const handleCreatePlan = () =>
    run(
      'plan',
      () =>
        industrialHygieneApi.createPlan({
          ...planForm,
          job_roles: planForm.job_roles
            ? String(planForm.job_roles)
                .split(',')
                .map((v: string) => v.trim())
                .filter(Boolean)
            : [],
        }),
      'Sampling plan created',
    ).finally(() => setPlanOpen(false));

  const handleCreateSample = () =>
    run('sample', () => industrialHygieneApi.createSample(sampleForm), 'Sample recorded').finally(() =>
      setSampleOpen(false),
    );

  const handleCreateAssessment = () =>
    run(
      'assessment',
      () => industrialHygieneApi.createAssessment(assessmentForm),
      'Assessment created',
    ).finally(() => setAssessmentOpen(false));

  const handleCreateControl = () =>
    run('control', () => industrialHygieneApi.createControl(controlForm), 'Control measure added').finally(() =>
      setControlOpen(false),
    );

  const handleCreateFitTest = () =>
    run('fit-test', () => industrialHygieneApi.createFitTest(fitTestForm), 'Fit test recorded').finally(() =>
      setFitTestOpen(false),
    );

  const handleCreateIncident = () =>
    run('incident', () => industrialHygieneApi.createIncident(incidentForm), 'Incident reported').finally(() =>
      setIncidentOpen(false),
    );

  const handleAgentStatus = (agent: IhAgent, status: string) =>
    run(`agent-${agent.id}`, () => industrialHygieneApi.setAgentStatus(agent.id, { status }), `Agent ${status}`);

  const handlePlanStatus = (plan: IhSamplingPlan, status: string) =>
    run(`plan-${plan.id}`, () => industrialHygieneApi.setPlanStatus(plan.id, { status }), `Plan ${status}`);

  const handleAssessmentStatus = (assessment: IhExposureAssessment, status: string) =>
    run(
      `assessment-${assessment.id}`,
      () => industrialHygieneApi.setAssessmentStatus(assessment.id, { status }),
      `Assessment ${status}`,
    );

  const handleControlStatus = (control: IhControlMeasure, status: string) =>
    run(
      `control-${control.id}`,
      () => industrialHygieneApi.setControlStatus(control.id, { status }),
      `Control ${status}`,
    );

  const handleIncidentStatus = (incident: IhIncidentExposure, status: string) =>
    run(
      `incident-${incident.id}`,
      () => industrialHygieneApi.setIncidentStatus(incident.id, { status }),
      `Incident ${status}`,
    );

  const handleReviewSample = (sample: IhSample, decision: 'accept' | 'void') =>
    run(
      `review-${sample.id}`,
      () => industrialHygieneApi.reviewSample(sample.id, { decision }),
      `Sample ${decision === 'accept' ? 'accepted' : 'voided'}`,
    );

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Activity className="h-6 w-6" /> Industrial Hygiene
          </h1>
          <p className="text-sm text-muted-foreground">
            Hazardous agents and exposure limits, sampling plans and results, exposure assessments with the control
            hierarchy, respirator fit tests and incident exposures.
          </p>
        </div>
        <Button variant="outline" onClick={load}>
          <RefreshCw className="h-4 w-4 mr-2" /> Refresh
        </Button>
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Hazardous agents</div>
                <div className="text-2xl font-bold">{summary.totals?.agents ?? 0}</div>
                <div className="text-xs text-muted-foreground">
                  {agents.filter((a) => a.is_carcinogen).length} carcinogens
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Sampling plans</div>
                <div className="text-2xl font-bold">{summary.totals?.active_plans ?? 0}</div>
                <div className="text-xs text-muted-foreground text-destructive">
                  {summary.totals?.overdue_plans ?? 0} overdue
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Samples</div>
                <div className="text-2xl font-bold">{summary.totals?.samples ?? 0}</div>
                <div className="text-xs text-muted-foreground">
                  {summary.totals?.valid_samples ?? 0} valid
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Time-weighted average</div>
                <div className="text-2xl font-bold">
                  {(summary.time_weighted_average ?? 0).toFixed(2)}
                </div>
                <div className="text-xs text-muted-foreground">
                  {summary.exceedances?.above_tlv ?? 0} at or above TLV-TWA
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Exceedances</div>
                <div className="text-2xl font-bold text-destructive">
                  {summary.exceedances?.stel ?? 0} STEL
                </div>
                <div className="text-xs text-muted-foreground">
                  {summary.exceedances?.ceiling ?? 0} ceiling
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Assessments</div>
                <div className="text-2xl font-bold">{summary.totals?.assessments ?? 0}</div>
                <div className="text-xs text-muted-foreground">
                  {summary.controls_pending_verification ?? 0} controls awaiting verification
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Fit tests</div>
                <div className="text-2xl font-bold">{summary.totals?.fit_tests ?? 0}</div>
                <div className="text-xs text-muted-foreground">
                  {summary.fit_tests_expiring_60d ?? 0} expiring within 60 days
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Open incidents</div>
                <div className="text-2xl font-bold text-destructive">
                  {summary.open_incidents ?? 0}
                </div>
                <div className="text-xs text-muted-foreground">
                  {summary.totals?.incidents ?? 0} reported in total
                </div>
              </CardContent>
            </Card>
          </div>

          {Array.isArray(summary.exceedance_by_agent) && summary.exceedance_by_agent.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Gauge className="h-4 w-4" /> Exposure by agent
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Agent</TableHead>
                      <TableHead>Samples</TableHead>
                      <TableHead>Mean exposure</TableHead>
                      <TableHead>TLV-TWA</TableHead>
                      <TableHead>Index</TableHead>
                      <TableHead>Exceeded</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.exceedance_by_agent.map((row) => (
                      <TableRow key={row.agent_id}>
                        <TableCell className="font-medium">
                          {row.agent_code}
                          <div className="text-xs text-muted-foreground">{row.agent_name}</div>
                        </TableCell>
                        <TableCell>{row.samples}</TableCell>
                        <TableCell>
                          {row.mean_exposure} {row.unit}
                        </TableCell>
                        <TableCell>
                          {row.tlv_twa} {row.unit}
                        </TableCell>
                        <TableCell>{row.exposure_index}%</TableCell>
                        <TableCell>
                          <Badge variant={row.exceeded ? 'destructive' : 'default'}>
                            {row.exceeded ? 'yes' : 'no'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-4 w-4" /> Risk distribution
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                {RISK_RATINGS.map((rating) => (
                  <div key={rating}>
                    <div className="text-xs text-muted-foreground">{rating}</div>
                    <div className="text-lg font-semibold">
                      {summary.risk_distribution?.[rating] ?? 0}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <div className="flex gap-2 flex-wrap">
        {TABS.map((item) => (
          <Button
            key={item.key}
            variant={tab === item.key ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {tab === 'agents' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4" /> Agents & Exposure Limits
            </CardTitle>
            <Button size="sm" onClick={() => setAgentOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Register Agent
            </Button>
          </CardHeader>
          <CardContent>
            {agents.length === 0 ? (
              <EmptyState title="No agents" description="Register a hazardous substance with its exposure limits." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>CAS</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Route</TableHead>
                    <TableHead>TLV-TWA</TableHead>
                    <TableHead>STEL</TableHead>
                    <TableHead>Flags</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agents.map((agent) => (
                    <TableRow key={agent.id}>
                      <TableCell className="font-medium">{agent.code}</TableCell>
                      <TableCell>{agent.name}</TableCell>
                      <TableCell className="text-xs">{agent.cas_number || '—'}</TableCell>
                      <TableCell className="text-xs">{agent.agent_type}</TableCell>
                      <TableCell className="text-xs">{agent.exposure_route}</TableCell>
                      <TableCell>
                        {agent.tlv_twa} {agent.unit}
                      </TableCell>
                      <TableCell>
                        {agent.tlv_stel || '—'} {agent.unit}
                      </TableCell>
                      <TableCell className="text-xs">
                        {agent.is_carcinogen && (
                          <Badge variant="destructive" className="mr-1">
                            carcinogen
                          </Badge>
                        )}
                        {agent.is_sensitizer && (
                          <Badge variant="secondary" className="mr-1">
                            sensitizer
                          </Badge>
                        )}
                        {agent.skin_notation && (
                          <Badge variant="outline" className="mr-1">
                            skin
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(agent.status)}>{agent.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={agent.status}
                          disabled={busy === `agent-${agent.id}`}
                          onChange={(e) => handleAgentStatus(agent, e.target.value)}
                        >
                          {AGENT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'plans' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4" /> Sampling Plans
            </CardTitle>
            <Button size="sm" onClick={() => setPlanOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Plan
            </Button>
          </CardHeader>
          <CardContent>
            {plans.length === 0 ? (
              <EmptyState title="No sampling plans" description="Define a recurring exposure monitoring schedule." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Plan</TableHead>
                    <TableHead>Agent</TableHead>
                    <TableHead>Area</TableHead>
                    <TableHead>Frequency</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Next due</TableHead>
                    <TableHead>Samples</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {plans.map((plan) => (
                    <TableRow key={plan.id}>
                      <TableCell className="font-medium">
                        {plan.plan_number}
                        <div className="text-xs text-muted-foreground">{plan.name}</div>
                      </TableCell>
                      <TableCell>{plan.agent_name || plan.agent_code}</TableCell>
                      <TableCell>{plan.area || '—'}</TableCell>
                      <TableCell>{plan.required_frequency_days}d</TableCell>
                      <TableCell className="text-xs">{plan.method || '—'}</TableCell>
                      <TableCell>{fmtDate(plan.next_due_date)}</TableCell>
                      <TableCell>{plan.sample_count}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(plan.status)}>{plan.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={plan.status}
                          disabled={busy === `plan-${plan.id}`}
                          onChange={(e) => handlePlanStatus(plan, e.target.value)}
                        >
                          {PLAN_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'samples' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4" /> Exposure Samples
            </CardTitle>
            <Button size="sm" onClick={() => setSampleOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Record Sample
            </Button>
          </CardHeader>
          <CardContent>
            {samples.length === 0 ? (
              <EmptyState title="No samples" description="Record a laboratory result against a sampling plan." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Sample</TableHead>
                    <TableHead>Agent</TableHead>
                    <TableHead>Worker</TableHead>
                    <TableHead>Area</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead>Index</TableHead>
                    <TableHead>Exceeded</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {samples.map((sample) => (
                    <TableRow key={sample.id}>
                      <TableCell className="font-medium">{sample.sample_number}</TableCell>
                      <TableCell>{sample.agent_name || sample.agent_code}</TableCell>
                      <TableCell>{sample.worker_name || '—'}</TableCell>
                      <TableCell>{sample.area || '—'}</TableCell>
                      <TableCell>
                        {sample.result_value} {sample.result_unit}
                      </TableCell>
                      <TableCell>{sample.exposure_index}%</TableCell>
                      <TableCell>
                        {sample.stel_exceeded && (
                          <Badge variant="destructive" className="mr-1">
                            STEL
                          </Badge>
                        )}
                        {sample.ceiling_exceeded && <Badge variant="destructive">ceiling</Badge>}
                        {!sample.stel_exceeded && !sample.ceiling_exceeded && '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(sample.status)}>{sample.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          {sample.status !== 'valid' && sample.status !== 'voided' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === `review-${sample.id}`}
                              onClick={() => handleReviewSample(sample, 'accept')}
                            >
                              Accept
                            </Button>
                          )}
                          {sample.status !== 'voided' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy === `review-${sample.id}`}
                              onClick={() => handleReviewSample(sample, 'void')}
                            >
                              Void
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'assessments' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4" /> Exposure Assessments
            </CardTitle>
            <Button size="sm" onClick={() => setAssessmentOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Assessment
            </Button>
          </CardHeader>
          <CardContent>
            {assessments.length === 0 ? (
              <EmptyState title="No assessments" description="Assess an area against its highest measured exposure." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Assessment</TableHead>
                    <TableHead>Area</TableHead>
                    <TableHead>Agent group</TableHead>
                    <TableHead>Workers</TableHead>
                    <TableHead>Index</TableHead>
                    <TableHead>Risk</TableHead>
                    <TableHead>Hierarchy</TableHead>
                    <TableHead>Review due</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assessments.map((assessment) => (
                    <TableRow key={assessment.id}>
                      <TableCell className="font-medium">{assessment.assessment_number}</TableCell>
                      <TableCell>{assessment.area || '—'}</TableCell>
                      <TableCell>{assessment.agent_group || assessment.agent_code || '—'}</TableCell>
                      <TableCell>{assessment.worker_count}</TableCell>
                      <TableCell>{assessment.exposure_index}%</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(assessment.risk_rating)}>{assessment.risk_rating}</Badge>
                      </TableCell>
                      <TableCell className="text-xs">{assessment.control_hierarchy}</TableCell>
                      <TableCell>{fmtDate(assessment.review_due_date)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(assessment.status)}>{assessment.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={assessment.status}
                          disabled={busy === `assessment-${assessment.id}`}
                          onChange={(e) => handleAssessmentStatus(assessment, e.target.value)}
                        >
                          {ASSESSMENT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'controls' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4" /> Control Measures
            </CardTitle>
            <Button size="sm" onClick={() => setControlOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Add Control
            </Button>
          </CardHeader>
          <CardContent>
            {controls.length === 0 ? (
              <EmptyState title="No controls" description="Record the control measures that reduce exposure." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Control</TableHead>
                    <TableHead>Assessment</TableHead>
                    <TableHead>Hierarchy</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Effectiveness</TableHead>
                    <TableHead>Residual index</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {controls.map((control) => (
                    <TableRow key={control.id}>
                      <TableCell className="font-medium">{control.control_number}</TableCell>
                      <TableCell className="text-xs">{control.assessment_number}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{control.hierarchy_level}</Badge>
                      </TableCell>
                      <TableCell className="max-w-[260px] truncate">{control.description}</TableCell>
                      <TableCell>{control.effectiveness_rating}%</TableCell>
                      <TableCell>{control.residual_index}%</TableCell>
                      <TableCell>{control.owner_name || '—'}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(control.status)}>{control.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={control.status}
                          disabled={busy === `control-${control.id}`}
                          onChange={(e) => handleControlStatus(control, e.target.value)}
                        >
                          {CONTROL_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'fit-tests' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <HardHat className="h-4 w-4" /> Respirator Fit Tests
            </CardTitle>
            <Button size="sm" onClick={() => setFitTestOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Record Fit Test
            </Button>
          </CardHeader>
          <CardContent>
            {fitTests.length === 0 ? (
              <EmptyState title="No fit tests" description="Record respirator fit testing for each wearer." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Test</TableHead>
                    <TableHead>Worker</TableHead>
                    <TableHead>Respirator</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Passed</TableHead>
                    <TableHead>Next due</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fitTests.map((test) => (
                    <TableRow key={test.id}>
                      <TableCell className="font-medium">{test.fit_test_number}</TableCell>
                      <TableCell>{test.worker_name || test.worker_id}</TableCell>
                      <TableCell className="text-xs">
                        {test.respirator_make} {test.respirator_model} ({test.respirator_size})
                      </TableCell>
                      <TableCell className="text-xs">{test.test_type}</TableCell>
                      <TableCell>{fmtDate(test.test_date)}</TableCell>
                      <TableCell>
                        <Badge variant={test.passed ? 'default' : 'destructive'}>
                          {test.passed ? 'yes' : 'no'}
                        </Badge>
                      </TableCell>
                      <TableCell>{fmtDate(test.next_due_date)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(test.status)}>{test.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'incidents' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" /> Incident Exposures
            </CardTitle>
            <Button size="sm" onClick={() => setIncidentOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Report Incident
            </Button>
          </CardHeader>
          <CardContent>
            {incidents.length === 0 ? (
              <EmptyState title="No incidents" description="Report a spill, leak or overexposure event." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Incident</TableHead>
                    <TableHead>Worker</TableHead>
                    <TableHead>Agent</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Occurred</TableHead>
                    <TableHead>Dose</TableHead>
                    <TableHead>Medical</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {incidents.map((incident) => (
                    <TableRow key={incident.id}>
                      <TableCell className="font-medium">{incident.incident_number}</TableCell>
                      <TableCell>{incident.worker_name || incident.worker_id}</TableCell>
                      <TableCell>{incident.agent_name || incident.agent_code || '—'}</TableCell>
                      <TableCell className="text-xs">{incident.event_type}</TableCell>
                      <TableCell>{fmtDate(incident.occurred_at)}</TableCell>
                      <TableCell>
                        {incident.estimated_dose} {incident.dose_unit}
                      </TableCell>
                      <TableCell>{incident.medical_followup ? 'Required' : '—'}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(incident.status)}>{incident.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={incident.status}
                          disabled={busy === `incident-${incident.id}`}
                          onChange={(e) => handleIncidentStatus(incident, e.target.value)}
                        >
                          {INCIDENT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Agent modal */}
      <Modal open={agentOpen} onOpenChange={setAgentOpen}>
        <ModalHeader>
          <ModalTitle>Register Hazardous Agent</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Code"
            value={agentForm.code}
            onChange={(e) => setAgentForm({ ...agentForm, code: e.target.value })}
          />
          <Input
            placeholder="Name"
            value={agentForm.name}
            onChange={(e) => setAgentForm({ ...agentForm, name: e.target.value })}
          />
          <Input
            placeholder="CAS number"
            value={agentForm.cas_number}
            onChange={(e) => setAgentForm({ ...agentForm, cas_number: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={agentForm.agent_type}
            onChange={(e) => setAgentForm({ ...agentForm, agent_type: e.target.value })}
          >
            {AGENT_TYPES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <select
            className="w-full border rounded p-2"
            value={agentForm.exposure_route}
            onChange={(e) => setAgentForm({ ...agentForm, exposure_route: e.target.value })}
          >
            {EXPOSURE_ROUTES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <select
            className="w-full border rounded p-2"
            value={agentForm.unit}
            onChange={(e) => setAgentForm({ ...agentForm, unit: e.target.value })}
          >
            {IH_UNITS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <select
            className="w-full border rounded p-2"
            value={agentForm.source}
            onChange={(e) => setAgentForm({ ...agentForm, source: e.target.value })}
          >
            {AGENT_SOURCES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="TLV-TWA"
              value={agentForm.tlv_twa}
              onChange={(e) => setAgentForm({ ...agentForm, tlv_twa: e.target.value })}
            />
            <Input
              type="number"
              placeholder="TLV-STEL"
              value={agentForm.tlv_stel}
              onChange={(e) => setAgentForm({ ...agentForm, tlv_stel: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="TLV-ceiling"
              value={agentForm.tlv_ceiling}
              onChange={(e) => setAgentForm({ ...agentForm, tlv_ceiling: e.target.value })}
            />
            <Input
              type="number"
              placeholder="OEL limit"
              value={agentForm.oel_limit}
              onChange={(e) => setAgentForm({ ...agentForm, oel_limit: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!agentForm.is_carcinogen}
              onChange={(e) => setAgentForm({ ...agentForm, is_carcinogen: e.target.checked })}
            />
            Carcinogen
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!agentForm.is_sensitizer}
              onChange={(e) => setAgentForm({ ...agentForm, is_sensitizer: e.target.checked })}
            />
            Sensitizer
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!agentForm.skin_notation}
              onChange={(e) => setAgentForm({ ...agentForm, skin_notation: e.target.checked })}
            />
            Skin notation
          </label>
          <Input
            placeholder="Synopsis"
            value={agentForm.synopsis}
            onChange={(e) => setAgentForm({ ...agentForm, synopsis: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setAgentOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateAgent} disabled={busy === 'agent'}>
            {busy === 'agent' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Register
          </Button>
        </ModalFooter>
      </Modal>

      {/* Plan modal */}
      <Modal open={planOpen} onOpenChange={setPlanOpen}>
        <ModalHeader>
          <ModalTitle>New Sampling Plan</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Name"
            value={planForm.name}
            onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={planForm.agent_id}
            onChange={(e) => setPlanForm({ ...planForm, agent_id: e.target.value })}
          >
            <option value="">Select agent</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.code} · {agent.name}
              </option>
            ))}
          </select>
          <Input
            placeholder="Area"
            value={planForm.area}
            onChange={(e) => setPlanForm({ ...planForm, area: e.target.value })}
          />
          <Input
            placeholder="Department"
            value={planForm.department}
            onChange={(e) => setPlanForm({ ...planForm, department: e.target.value })}
          />
          <Input
            placeholder="Job roles (comma separated)"
            value={planForm.job_roles}
            onChange={(e) => setPlanForm({ ...planForm, job_roles: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Required frequency (days)"
            value={planForm.required_frequency_days}
            onChange={(e) => setPlanForm({ ...planForm, required_frequency_days: e.target.value })}
          />
          <Input
            placeholder="Method"
            value={planForm.method}
            onChange={(e) => setPlanForm({ ...planForm, method: e.target.value })}
          />
          <Input
            placeholder="Regulatory driver"
            value={planForm.regulatory_driver}
            onChange={(e) => setPlanForm({ ...planForm, regulatory_driver: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Next due date"
            value={planForm.next_due_date}
            onChange={(e) => setPlanForm({ ...planForm, next_due_date: e.target.value })}
          />
          <Input
            placeholder="Assigned to (name)"
            value={planForm.assigned_name}
            onChange={(e) => setPlanForm({ ...planForm, assigned_name: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setPlanOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreatePlan} disabled={busy === 'plan' || !planForm.agent_id}>
            {busy === 'plan' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Create
          </Button>
        </ModalFooter>
      </Modal>

      {/* Sample modal */}
      <Modal open={sampleOpen} onOpenChange={setSampleOpen}>
        <ModalHeader>
          <ModalTitle>Record Exposure Sample</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={sampleForm.plan_id}
            onChange={(e) => setSampleForm({ ...sampleForm, plan_id: e.target.value })}
          >
            <option value="">Select sampling plan</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.plan_number} · {plan.name}
              </option>
            ))}
          </select>
          <Input
            placeholder="Worker id"
            value={sampleForm.worker_id}
            onChange={(e) => setSampleForm({ ...sampleForm, worker_id: e.target.value })}
          />
          <Input
            placeholder="Worker name"
            value={sampleForm.worker_name}
            onChange={(e) => setSampleForm({ ...sampleForm, worker_name: e.target.value })}
          />
          <Input
            placeholder="Role"
            value={sampleForm.role}
            onChange={(e) => setSampleForm({ ...sampleForm, role: e.target.value })}
          />
          <Input
            placeholder="Area"
            value={sampleForm.area}
            onChange={(e) => setSampleForm({ ...sampleForm, area: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="datetime-local"
              placeholder="Sampling start"
              value={sampleForm.sampling_start}
              onChange={(e) => setSampleForm({ ...sampleForm, sampling_start: e.target.value })}
            />
            <Input
              type="datetime-local"
              placeholder="Sampling end"
              value={sampleForm.sampling_end}
              onChange={(e) => setSampleForm({ ...sampleForm, sampling_end: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input
              type="number"
              placeholder="Duration min"
              value={sampleForm.duration_minutes}
              onChange={(e) => setSampleForm({ ...sampleForm, duration_minutes: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Flow L/min"
              value={sampleForm.flow_rate_l_min}
              onChange={(e) => setSampleForm({ ...sampleForm, flow_rate_l_min: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Target volume L"
              value={sampleForm.target_volume_l}
              onChange={(e) => setSampleForm({ ...sampleForm, target_volume_l: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="Result value"
              value={sampleForm.result_value}
              onChange={(e) => setSampleForm({ ...sampleForm, result_value: e.target.value })}
            />
            <Input
              placeholder="Result unit"
              value={sampleForm.result_unit}
              onChange={(e) => setSampleForm({ ...sampleForm, result_unit: e.target.value })}
            />
          </div>
          <Input
            placeholder="Laboratory"
            value={sampleForm.laboratory}
            onChange={(e) => setSampleForm({ ...sampleForm, laboratory: e.target.value })}
          />
          <Input
            placeholder="Lab reference"
            value={sampleForm.lab_reference}
            onChange={(e) => setSampleForm({ ...sampleForm, lab_reference: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!sampleForm.method_blank}
              onChange={(e) => setSampleForm({ ...sampleForm, method_blank: e.target.checked })}
            />
            Method blank
          </label>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setSampleOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateSample} disabled={busy === 'sample' || !sampleForm.plan_id}>
            {busy === 'sample' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Record
          </Button>
        </ModalFooter>
      </Modal>

      {/* Assessment modal */}
      <Modal open={assessmentOpen} onOpenChange={setAssessmentOpen}>
        <ModalHeader>
          <ModalTitle>New Exposure Assessment</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Area"
            value={assessmentForm.area}
            onChange={(e) => setAssessmentForm({ ...assessmentForm, area: e.target.value })}
          />
          <Input
            placeholder="Department"
            value={assessmentForm.department}
            onChange={(e) => setAssessmentForm({ ...assessmentForm, department: e.target.value })}
          />
          <Input
            placeholder="Agent group"
            value={assessmentForm.agent_group}
            onChange={(e) => setAssessmentForm({ ...assessmentForm, agent_group: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={assessmentForm.agent_id}
            onChange={(e) => setAssessmentForm({ ...assessmentForm, agent_id: e.target.value })}
          >
            <option value="">Select agent</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.code} · {agent.name}
              </option>
            ))}
          </select>
          <Input
            type="number"
            placeholder="Worker count"
            value={assessmentForm.worker_count}
            onChange={(e) => setAssessmentForm({ ...assessmentForm, worker_count: e.target.value })}
          />
          <Input
            placeholder="Recommended controls"
            value={assessmentForm.recommended_controls}
            onChange={(e) => setAssessmentForm({ ...assessmentForm, recommended_controls: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Review due date"
            value={assessmentForm.review_due_date}
            onChange={(e) => setAssessmentForm({ ...assessmentForm, review_due_date: e.target.value })}
          />
          <Input
            placeholder="Assessed by (name)"
            value={assessmentForm.assessed_by_name}
            onChange={(e) => setAssessmentForm({ ...assessmentForm, assessed_by_name: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setAssessmentOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateAssessment} disabled={busy === 'assessment'}>
            {busy === 'assessment' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Create
          </Button>
        </ModalFooter>
      </Modal>

      {/* Control modal */}
      <Modal open={controlOpen} onOpenChange={setControlOpen}>
        <ModalHeader>
          <ModalTitle>Add Control Measure</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={controlForm.assessment_id}
            onChange={(e) => setControlForm({ ...controlForm, assessment_id: e.target.value })}
          >
            <option value="">Select assessment</option>
            {assessments.map((assessment) => (
              <option key={assessment.id} value={assessment.id}>
                {assessment.assessment_number} · {assessment.area}
              </option>
            ))}
          </select>
          <select
            className="w-full border rounded p-2"
            value={controlForm.hierarchy_level}
            onChange={(e) => setControlForm({ ...controlForm, hierarchy_level: e.target.value })}
          >
            {CONTROL_HIERARCHY.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Description"
            value={controlForm.description}
            onChange={(e) => setControlForm({ ...controlForm, description: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Implemented date"
            value={controlForm.implemented_date}
            onChange={(e) => setControlForm({ ...controlForm, implemented_date: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Residual exposure index %"
            value={controlForm.residual_index}
            onChange={(e) => setControlForm({ ...controlForm, residual_index: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            Effectiveness is computed server-side from the assessment index versus the residual index.
          </p>
          <Input
            placeholder="Owner (name)"
            value={controlForm.owner_name}
            onChange={(e) => setControlForm({ ...controlForm, owner_name: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setControlOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleCreateControl}
            disabled={busy === 'control' || !controlForm.assessment_id}
          >
            {busy === 'control' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Add
          </Button>
        </ModalFooter>
      </Modal>

      {/* Fit test modal */}
      <Modal open={fitTestOpen} onOpenChange={setFitTestOpen}>
        <ModalHeader>
          <ModalTitle>Record Respirator Fit Test</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Worker id"
            value={fitTestForm.worker_id}
            onChange={(e) => setFitTestForm({ ...fitTestForm, worker_id: e.target.value })}
          />
          <Input
            placeholder="Worker name"
            value={fitTestForm.worker_name}
            onChange={(e) => setFitTestForm({ ...fitTestForm, worker_name: e.target.value })}
          />
          <div className="grid grid-cols-3 gap-2">
            <Input
              placeholder="Make"
              value={fitTestForm.respirator_make}
              onChange={(e) => setFitTestForm({ ...fitTestForm, respirator_make: e.target.value })}
            />
            <Input
              placeholder="Model"
              value={fitTestForm.respirator_model}
              onChange={(e) => setFitTestForm({ ...fitTestForm, respirator_model: e.target.value })}
            />
            <Input
              placeholder="Size"
              value={fitTestForm.respirator_size}
              onChange={(e) => setFitTestForm({ ...fitTestForm, respirator_size: e.target.value })}
            />
          </div>
          <select
            className="w-full border rounded p-2"
            value={fitTestForm.test_type}
            onChange={(e) => setFitTestForm({ ...fitTestForm, test_type: e.target.value })}
          >
            {FIT_TEST_TYPES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            type="date"
            placeholder="Test date"
            value={fitTestForm.test_date}
            onChange={(e) => setFitTestForm({ ...fitTestForm, test_date: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Exercised factor"
            value={fitTestForm.exercised_factor}
            onChange={(e) => setFitTestForm({ ...fitTestForm, exercised_factor: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Medical clearance expiry"
            value={fitTestForm.clearance_expiry}
            onChange={(e) => setFitTestForm({ ...fitTestForm, clearance_expiry: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Next due date"
            value={fitTestForm.next_due_date}
            onChange={(e) => setFitTestForm({ ...fitTestForm, next_due_date: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!fitTestForm.passed}
              onChange={(e) => setFitTestForm({ ...fitTestForm, passed: e.target.checked })}
            />
            Passed
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!fitTestForm.medical_clearance}
              onChange={(e) => setFitTestForm({ ...fitTestForm, medical_clearance: e.target.checked })}
            />
            Medical clearance on file
          </label>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setFitTestOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateFitTest} disabled={busy === 'fit-test'}>
            {busy === 'fit-test' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Record
          </Button>
        </ModalFooter>
      </Modal>

      {/* Incident modal */}
      <Modal open={incidentOpen} onOpenChange={setIncidentOpen}>
        <ModalHeader>
          <ModalTitle>Report Incident Exposure</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Worker id"
            value={incidentForm.worker_id}
            onChange={(e) => setIncidentForm({ ...incidentForm, worker_id: e.target.value })}
          />
          <Input
            placeholder="Worker name"
            value={incidentForm.worker_name}
            onChange={(e) => setIncidentForm({ ...incidentForm, worker_name: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={incidentForm.agent_id}
            onChange={(e) => setIncidentForm({ ...incidentForm, agent_id: e.target.value })}
          >
            <option value="">Select agent</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.code} · {agent.name}
              </option>
            ))}
          </select>
          <select
            className="w-full border rounded p-2"
            value={incidentForm.event_type}
            onChange={(e) => setIncidentForm({ ...incidentForm, event_type: e.target.value })}
          >
            {INCIDENT_TYPES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            type="datetime-local"
            placeholder="Occurred at"
            value={incidentForm.occurred_at}
            onChange={(e) => setIncidentForm({ ...incidentForm, occurred_at: e.target.value })}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="Estimated dose"
              value={incidentForm.estimated_dose}
              onChange={(e) => setIncidentForm({ ...incidentForm, estimated_dose: e.target.value })}
            />
            <Input
              placeholder="Dose unit"
              value={incidentForm.dose_unit}
              onChange={(e) => setIncidentForm({ ...incidentForm, dose_unit: e.target.value })}
            />
          </div>
          <Input
            placeholder="Investigation reference"
            value={incidentForm.investigation_ref}
            onChange={(e) => setIncidentForm({ ...incidentForm, investigation_ref: e.target.value })}
          />
          <Input
            placeholder="Location"
            value={incidentForm.location}
            onChange={(e) => setIncidentForm({ ...incidentForm, location: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!incidentForm.medical_followup}
              onChange={(e) => setIncidentForm({ ...incidentForm, medical_followup: e.target.checked })}
            />
            Medical follow-up required
          </label>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setIncidentOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateIncident} disabled={busy === 'incident'}>
            {busy === 'incident' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Report
          </Button>
        </ModalFooter>
      </Modal>

      {summary && summary.open_incidents > 0 && tab === 'board' && (
        <Card className="border-destructive/50">
          <CardContent className="p-4 flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            <div className="text-sm">
              <span className="font-medium">{summary.open_incidents}</span> incident exposures remain open and
              require investigation and medical review.
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
