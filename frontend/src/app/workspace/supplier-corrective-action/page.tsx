'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  ShieldAlert,
  ClipboardList,
  Factory,
  FileCheck2,
  Gauge,
  Plus,
  Loader2,
  AlertTriangle,
  CheckCircle2,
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
  supplierCorrectiveActionApi,
  type ScaSummary,
  type SupplierNcr,
  type CorrectiveAction,
  type ContainmentAction,
  type ScaTask,
  type QualityAgreement,
  type SupplierScorecard,
} from '@/lib/supplier-corrective-action';

const NCR_STATUSES = [
  'open',
  'containment',
  'supplier_response',
  'scar_issued',
  'verification',
  'closed',
  'cancelled',
];
const SEVERITIES = ['minor', 'major', 'critical'];
const DEFECT_CATEGORIES = [
  'dimensional',
  'material',
  'packaging',
  'documentation',
  'functionality',
  'contamination',
  'quantity',
  'labeling',
  'other',
];
const DETECTION_STAGES = ['incoming', 'in_process', 'final', 'customer', 'field'];
const SCAR_STATUSES = [
  'issued',
  'supplier_response',
  'sqe_review',
  'approved',
  'verification',
  'closed',
  'escalated',
  'overdue',
];
const VERIFICATION_METHODS = ['audit', 'sample_reinspection', 'data_review'];
const CONTAINMENT_STATUSES = ['open', 'in_progress', 'complete', 'verified', 'cancelled'];
const TASK_STATUSES = ['pending', 'in_progress', 'complete', 'late'];
const MILESTONES = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'];
const AGREEMENT_STATUSES = ['draft', 'active', 'expiring', 'expired', 'terminated'];
const GRADES = ['A', 'B', 'C', 'D', 'F'];

type Tab = 'board' | 'ncrs' | 'containment' | 'scars' | 'agreements' | 'scorecards';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'board', label: 'Board' },
  { key: 'ncrs', label: 'NCRs' },
  { key: 'containment', label: 'Containment' },
  { key: 'scars', label: 'SCARs' },
  { key: 'agreements', label: 'Quality Agreements' },
  { key: 'scorecards', label: 'Scorecards' },
];

function fmtDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
}

function fmtMoney(value?: number | null, currency = 'USD'): string {
  const amount = Number(value) || 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['closed', 'complete', 'verified', 'active', 'approved'].includes(status)) return 'default';
  if (['open', 'containment', 'supplier_response', 'scar_issued', 'sqe_review', 'verification', 'in_progress', 'pending', 'expiring'].includes(status))
    return 'secondary';
  if (['critical', 'cancelled', 'escalated', 'overdue', 'late', 'terminated', 'expired', 'F', 'D'].includes(status))
    return 'destructive';
  return 'outline';
}

export default function SupplierCorrectiveActionPage() {
  const [tab, setTab] = useState<Tab>('board');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<ScaSummary | null>(null);
  const [ncrs, setNcrs] = useState<SupplierNcr[]>([]);
  const [containments, setContainments] = useState<ContainmentAction[]>([]);
  const [scars, setScars] = useState<CorrectiveAction[]>([]);
  const [agreements, setAgreements] = useState<QualityAgreement[]>([]);
  const [scorecards, setScorecards] = useState<SupplierScorecard[]>([]);
  const [tasks, setTasks] = useState<ScaTask[]>([]);
  const [selectedScar, setSelectedScar] = useState<CorrectiveAction | null>(null);

  const [busy, setBusy] = useState<string | null>(null);
  const [ncrOpen, setNcrOpen] = useState(false);
  const [containmentOpen, setContainmentOpen] = useState(false);
  const [scarOpen, setScarOpen] = useState(false);
  const [agreementOpen, setAgreementOpen] = useState(false);
  const [scorecardOpen, setScorecardOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [responseOpen, setResponseOpen] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [escalateOpen, setEscalateOpen] = useState(false);
  const [actionScar, setActionScar] = useState<CorrectiveAction | null>(null);

  const [responseForm, setResponseForm] = useState<any>({
    d1_team: '',
    d2_problem_description: '',
    d4_root_cause: '',
    d5_planned_corrective_action: '',
    d7_prevention: '',
  });
  const [verifyForm, setVerifyForm] = useState<any>({
    verification_method: 'audit',
    effectiveness_score: 100,
    d6_implemented_date: '',
    d8_closure_validation: '',
  });
  const [escalateForm, setEscalateForm] = useState<any>({ reason: '' });

  const [ncrForm, setNcrForm] = useState<any>({
    supplier_id: '',
    supplier_name: '',
    po_number: '',
    part_number: '',
    part_description: '',
    defect_category: 'dimensional',
    severity: 'minor',
    detection_stage: 'incoming',
    quantity_affected: 0,
    quantity_received: 0,
    cost_of_poor_quality: 0,
    description: '',
    supplier_contact: '',
    supplier_contact_email: '',
  });
  const [containmentForm, setContainmentForm] = useState<any>({
    ncr_id: '',
    sort_at_supplier: true,
    sort_in_house: false,
    hundred_percent_inspection: false,
    certificate_of_conformance: false,
    sorted_qty: 0,
    defective_qty: 0,
    due_date: '',
  });
  const [scarForm, setScarForm] = useState<any>({
    ncr_id: '',
    response_due_days: 30,
    due_date: '',
    assigned_to: '',
    assigned_name: '',
    notes: '',
  });
  const [agreementForm, setAgreementForm] = useState<any>({
    supplier_id: '',
    supplier_name: '',
    scope_of_supply: '',
    spec_revisions: '',
    ppap_level: 3,
    certificate_requirements: '',
    audit_frequency_months: 12,
    effective_date: '',
    expiry_date: '',
    renewal_notice_days: 90,
    clauses: '',
  });
  const [scorecardForm, setScorecardForm] = useState<any>({
    supplier_id: '',
    supplier_name: '',
    period_start: '',
    period_end: '',
    parts_received: 0,
    parts_defective: 0,
    otif_pct: 100,
    scar_count: 0,
    ncr_count: 0,
    avg_response_hours: 0,
    sla_compliance_pct: 100,
    agreement_compliance_pct: 100,
    notes: '',
  });
  const [taskForm, setTaskForm] = useState<any>({
    milestone: 'D1',
    title: '',
    description: '',
    assigned_to: '',
    assigned_name: '',
    due_date: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, n, c, sc, qa, scd] = await Promise.all([
        supplierCorrectiveActionApi.summary(),
        supplierCorrectiveActionApi.listNcrs(),
        supplierCorrectiveActionApi.listContainments(),
        supplierCorrectiveActionApi.listCorrectiveActions(),
        supplierCorrectiveActionApi.listQualityAgreements(),
        supplierCorrectiveActionApi.listScorecards(),
      ]);
      setSummary(s);
      setNcrs(n ?? []);
      setContainments(c ?? []);
      setScars(sc ?? []);
      setAgreements(qa ?? []);
      setScorecards(scd ?? []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load corrective action data'));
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

  const openTasks = useCallback(async (scar: CorrectiveAction) => {
    setSelectedScar(scar);
    setTaskOpen(true);
    setBusy('tasks');
    try {
      const rows = await supplierCorrectiveActionApi.listTasks(scar.id);
      setTasks(rows ?? []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load SCAR tasks'));
      setTasks([]);
    } finally {
      setBusy(null);
    }
  }, []);

  const handleCreateNcr = () =>
    run('ncr', () => supplierCorrectiveActionApi.createNcr(ncrForm), 'NCR raised').finally(() =>
      setNcrOpen(false),
    );

  const handleCreateContainment = () =>
    run(
      'containment',
      () => supplierCorrectiveActionApi.createContainment(containmentForm.ncr_id, containmentForm),
      'Containment action opened',
    ).finally(() => setContainmentOpen(false));

  const handleCreateScar = () =>
    run(
      'scar',
      () => supplierCorrectiveActionApi.issueScar(scarForm.ncr_id, scarForm),
      'Corrective action issued',
    ).finally(() => setScarOpen(false));

  const handleCreateAgreement = () =>
    run(
      'agreement',
      () => supplierCorrectiveActionApi.createQualityAgreement(agreementForm),
      'Quality agreement created',
    ).finally(() => setAgreementOpen(false));

  const handleCreateScorecard = () =>
    run(
      'scorecard',
      () => supplierCorrectiveActionApi.createScorecard(scorecardForm),
      'Scorecard recorded',
    ).finally(() => setScorecardOpen(false));

  const handleCreateTask = () => {
    if (!selectedScar) return;
    return run(
      'task',
      () => supplierCorrectiveActionApi.createTask(selectedScar.id, taskForm),
      '8D task added',
    ).finally(() => {
      setTaskOpen(false);
      if (selectedScar) openTasks(selectedScar);
    });
  };

  const handleNcrStatus = (ncr: SupplierNcr, status: string) =>
    run(`ncr-status-${ncr.id}`, () => supplierCorrectiveActionApi.setNcrStatus(ncr.id, { status }), `NCR ${status}`);

  const handleContainmentStatus = (item: ContainmentAction, status: string) =>
    run(
      `cont-status-${item.id}`,
      () => supplierCorrectiveActionApi.updateContainment(item.id, { status }),
      `Containment ${status}`,
    );

  const handleCompleteContainment = (item: ContainmentAction) =>
    run(
      `cont-complete-${item.id}`,
      () =>
        supplierCorrectiveActionApi.completeContainment(item.id, {
          defective_qty: item.defective_qty,
        }),
      'Containment completed',
    );

  const handleVerifyContainment = (item: ContainmentAction) =>
    run(
      `cont-verify-${item.id}`,
      () => supplierCorrectiveActionApi.verifyContainment(item.id, {}),
      'Containment verified',
    );

  const handleScarAction = (scar: CorrectiveAction, action: 'review' | 'approve' | 'close') => {
    const api = {
      review: supplierCorrectiveActionApi.reviewScar,
      approve: supplierCorrectiveActionApi.approveScar,
      close: supplierCorrectiveActionApi.closeScar,
    }[action];
    return run(`scar-${action}-${scar.id}`, () => api(scar.id, {}), `SCAR ${action}`);
  };

  const handleSubmitResponse = () => {
    if (!actionScar) return;
    return run(
      'response',
      () => supplierCorrectiveActionApi.respondScar(actionScar.id, responseForm),
      'Supplier response recorded',
    ).finally(() => setResponseOpen(false));
  };

  const handleSubmitVerification = () => {
    if (!actionScar) return;
    return run(
      'verify',
      () => supplierCorrectiveActionApi.verifyScar(actionScar.id, verifyForm),
      'SCAR verified',
    ).finally(() => setVerifyOpen(false));
  };

  const handleSubmitEscalation = () => {
    if (!actionScar) return;
    return run(
      'escalate',
      () => supplierCorrectiveActionApi.escalateScar(actionScar.id, escalateForm),
      'SCAR escalated',
    ).finally(() => setEscalateOpen(false));
  };

  const handleAgreementStatus = (agreement: QualityAgreement, action: 'activate' | 'terminate') => {
    const api =
      action === 'activate'
        ? supplierCorrectiveActionApi.activateQualityAgreement
        : supplierCorrectiveActionApi.terminateQualityAgreement;
    return run(`qa-${action}-${agreement.id}`, () => api(agreement.id, {}), `Agreement ${action}d`);
  };

  const handleCompleteTask = (task: ScaTask) =>
    run(`task-${task.id}`, () => supplierCorrectiveActionApi.completeTask(task.id, {}), 'Task completed').then(
      () => {
        if (selectedScar) openTasks(selectedScar);
      },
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
            <ShieldAlert className="h-6 w-6" /> Supplier Corrective Action
          </h1>
          <p className="text-sm text-muted-foreground">
            Supplier NCRs, containment actions, 8D-driven corrective action requests, quality agreements and scorecards.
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
                <div className="text-xs text-muted-foreground">Open NCRs</div>
                <div className="text-2xl font-bold">{summary.open_ncrs ?? 0}</div>
                <div className="text-xs text-muted-foreground">
                  {summary.critical_ncrs ?? 0} critical
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Overdue responses</div>
                <div className="text-2xl font-bold text-destructive">{summary.overdue_responses ?? 0}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Awaiting verification</div>
                <div className="text-2xl font-bold">{summary.verification_pending ?? 0}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Containment open</div>
                <div className="text-2xl font-bold">{summary.containment_open ?? 0}</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Avg SCAR cycle time</div>
                <div className="text-2xl font-bold">{summary.avg_scar_cycle_time_days ?? 0}d</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Agreements expiring</div>
                <div className="text-2xl font-bold">{summary.agreements_expiring_90d ?? 0}</div>
                <div className="text-xs text-muted-foreground">next 90 days</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Quality agreements</div>
                <div className="text-2xl font-bold">{summary.agreements?.total ?? 0}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Grade distribution</div>
                <div className="text-sm font-medium mt-1">
                  {GRADES.map((g) => `${g}:${summary.grade_distribution?.[g] ?? 0}`).join('  ')}
                </div>
              </CardContent>
            </Card>
          </div>

          {Array.isArray(summary.ppm_trend) && summary.ppm_trend.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Gauge className="h-4 w-4" /> Supplier PPM trend
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Period</TableHead>
                      <TableHead>PPM</TableHead>
                      <TableHead>Composite</TableHead>
                      <TableHead>Grade</TableHead>
                      <TableHead>Trend</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.ppm_trend.map((row, idx) => (
                      <TableRow key={`${row.period_start}-${idx}`}>
                        <TableCell>
                          {fmtDate(row.period_start)} → {fmtDate(row.period_end)}
                        </TableCell>
                        <TableCell>{row.ppm}</TableCell>
                        <TableCell>{row.composite_score}</TableCell>
                        <TableCell>
                          <Badge variant={statusVariant(row.grade)}>{row.grade}</Badge>
                        </TableCell>
                        <TableCell>{row.trend}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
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

      {tab === 'ncrs' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4" /> Supplier NCRs
            </CardTitle>
            <Button size="sm" onClick={() => setNcrOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Raise NCR
            </Button>
          </CardHeader>
          <CardContent>
            {ncrs.length === 0 ? (
              <EmptyState title="No NCRs" description="Raise a nonconformance report against a received lot." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>NCR</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Part</TableHead>
                    <TableHead>Defect</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Qty</TableHead>
                    <TableHead>CoPQ</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ncrs.map((ncr) => (
                    <TableRow key={ncr.id}>
                      <TableCell className="font-medium">{ncr.ncr_number}</TableCell>
                      <TableCell>{ncr.supplier_name || '—'}</TableCell>
                      <TableCell>{ncr.part_number || '—'}</TableCell>
                      <TableCell>{ncr.defect_category}</TableCell>
                      <TableCell>
                        <Badge variant={ncr.severity === 'critical' ? 'destructive' : 'outline'}>
                          {ncr.severity}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {ncr.quantity_affected} / {ncr.quantity_received}
                      </TableCell>
                      <TableCell>{fmtMoney(ncr.cost_of_poor_quality)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(ncr.status)}>{ncr.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={ncr.status}
                          disabled={busy === `ncr-status-${ncr.id}`}
                          onChange={(e) => handleNcrStatus(ncr, e.target.value)}
                        >
                          {NCR_STATUSES.map((s) => (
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

      {tab === 'containment' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Factory className="h-4 w-4" /> Containment Actions
            </CardTitle>
            <Button size="sm" onClick={() => setContainmentOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Open Containment
            </Button>
          </CardHeader>
          <CardContent>
            {containments.length === 0 ? (
              <EmptyState title="No containment actions" description="Open containment to shield the business while a SCAR runs." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Measures</TableHead>
                    <TableHead>Sorted</TableHead>
                    <TableHead>Defective</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {containments.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">{item.containment_number}</TableCell>
                      <TableCell>{item.supplier_name || '—'}</TableCell>
                      <TableCell className="text-xs">
                        {[
                          item.sort_at_supplier && 'sort@supplier',
                          item.sort_in_house && 'sort in-house',
                          item.hundred_percent_inspection && '100% insp',
                          item.certificate_of_conformance && 'CoC',
                        ]
                          .filter(Boolean)
                          .join(', ') || '—'}
                      </TableCell>
                      <TableCell>{item.sorted_qty}</TableCell>
                      <TableCell>{item.defective_qty}</TableCell>
                      <TableCell>{fmtDate(item.due_date)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(item.status)}>{item.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {(item.status === 'open' || item.status === 'in_progress') && (
                            <>
                              {item.status === 'open' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busy === `cont-status-${item.id}`}
                                  onClick={() => handleContainmentStatus(item, 'in_progress')}
                                >
                                  Start
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy === `cont-complete-${item.id}`}
                                onClick={() => handleCompleteContainment(item)}
                              >
                                Complete
                              </Button>
                            </>
                          )}
                          {item.status === 'complete' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === `cont-verify-${item.id}`}
                              onClick={() => handleVerifyContainment(item)}
                            >
                              Verify
                            </Button>
                          )}
                          {['verified', 'cancelled'].includes(item.status) && '—'}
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

      {tab === 'scars' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <ClipboardList className="h-4 w-4" /> Corrective Action Requests
            </CardTitle>
            <Button size="sm" onClick={() => setScarOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Issue SCAR
            </Button>
          </CardHeader>
          <CardContent>
            {scars.length === 0 ? (
              <EmptyState title="No corrective actions" description="Issue a SCAR from an open NCR to drive an 8D." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>SCAR</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Issued</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead>Effectiveness</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scars.map((scar) => (
                    <TableRow key={scar.id}>
                      <TableCell className="font-medium">{scar.scar_number}</TableCell>
                      <TableCell>{scar.supplier_name || '—'}</TableCell>
                      <TableCell>{fmtDate(scar.issued_date)}</TableCell>
                      <TableCell>{fmtDate(scar.due_date)}</TableCell>
                      <TableCell>{scar.effectiveness_score || '—'}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(scar.status)}>{scar.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openTasks(scar)}
                            disabled={busy === 'tasks'}
                          >
                            8D
                          </Button>
                          {(scar.status === 'issued' || scar.status === 'overdue') && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === 'response'}
                              onClick={() => {
                                setActionScar(scar);
                                setResponseForm({
                                  d1_team: scar.d1_team || '',
                                  d2_problem_description: scar.d2_problem_description || '',
                                  d4_root_cause: scar.d4_root_cause || '',
                                  d5_planned_corrective_action: scar.d5_planned_corrective_action || '',
                                  d7_prevention: scar.d7_prevention || '',
                                });
                                setResponseOpen(true);
                              }}
                            >
                              Respond
                            </Button>
                          )}
                          {(scar.status === 'supplier_response' || scar.status === 'overdue') && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === `scar-review-${scar.id}`}
                              onClick={() => handleScarAction(scar, 'review')}
                            >
                              Review
                            </Button>
                          )}
                          {scar.status === 'sqe_review' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === `scar-approve-${scar.id}`}
                              onClick={() => handleScarAction(scar, 'approve')}
                            >
                              Approve
                            </Button>
                          )}
                          {scar.status === 'approved' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === 'verify'}
                              onClick={() => {
                                setActionScar(scar);
                                setVerifyForm({
                                  verification_method: 'audit',
                                  effectiveness_score: 100,
                                  d6_implemented_date: scar.d6_implemented_date || '',
                                  d8_closure_validation: scar.d8_closure_validation || '',
                                });
                                setVerifyOpen(true);
                              }}
                            >
                              Verify
                            </Button>
                          )}
                          {scar.status !== 'closed' && scar.status !== 'escalated' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy === 'escalate'}
                              onClick={() => {
                                setActionScar(scar);
                                setEscalateForm({ reason: '' });
                                setEscalateOpen(true);
                              }}
                            >
                              Escalate
                            </Button>
                          )}
                          {scar.status === 'verification' && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy === `scar-close-${scar.id}`}
                              onClick={() => handleScarAction(scar, 'close')}
                            >
                              Close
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

      {tab === 'agreements' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4" /> Quality Agreements
            </CardTitle>
            <Button size="sm" onClick={() => setAgreementOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Agreement
            </Button>
          </CardHeader>
          <CardContent>
            {agreements.length === 0 ? (
              <EmptyState title="No quality agreements" description="Record the PPAP level, certification and audit commitments." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Scope</TableHead>
                    <TableHead>PPAP</TableHead>
                    <TableHead>Audit (months)</TableHead>
                    <TableHead>Expiry</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agreements.map((agreement) => (
                    <TableRow key={agreement.id}>
                      <TableCell className="font-medium">{agreement.agreement_number}</TableCell>
                      <TableCell>{agreement.supplier_name || '—'}</TableCell>
                      <TableCell className="max-w-[220px] truncate">{agreement.scope_of_supply || '—'}</TableCell>
                      <TableCell>Level {agreement.ppap_level}</TableCell>
                      <TableCell>{agreement.audit_frequency_months}</TableCell>
                      <TableCell>
                        {fmtDate(agreement.expiry_date)}
                        {agreement.renewal_reminder && (
                          <Badge variant="destructive" className="ml-2">
                            renewal due
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(agreement.status)}>{agreement.status}</Badge>
                      </TableCell>
                      <TableCell>
                        {agreement.status === 'draft' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy === `qa-activate-${agreement.id}`}
                            onClick={() => handleAgreementStatus(agreement, 'activate')}
                          >
                            Activate
                          </Button>
                        )}
                        {agreement.status === 'active' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy === `qa-terminate-${agreement.id}`}
                            onClick={() => handleAgreementStatus(agreement, 'terminate')}
                          >
                            Terminate
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'scorecards' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Gauge className="h-4 w-4" /> Supplier Scorecards
            </CardTitle>
            <Button size="sm" onClick={() => setScorecardOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Record Scorecard
            </Button>
          </CardHeader>
          <CardContent>
            {scorecards.length === 0 ? (
              <EmptyState title="No scorecards" description="Record a period scorecard to grade supplier performance." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Period</TableHead>
                    <TableHead>PPM</TableHead>
                    <TableHead>OTIF</TableHead>
                    <TableHead>NCRs</TableHead>
                    <TableHead>SCARs</TableHead>
                    <TableHead>Composite</TableHead>
                    <TableHead>Grade</TableHead>
                    <TableHead>Trend</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scorecards.map((card) => (
                    <TableRow key={card.id}>
                      <TableCell className="font-medium">{card.supplier_name || '—'}</TableCell>
                      <TableCell>
                        {fmtDate(card.period_start)} → {fmtDate(card.period_end)}
                      </TableCell>
                      <TableCell>{card.ppm}</TableCell>
                      <TableCell>{card.otif_pct}%</TableCell>
                      <TableCell>{card.ncr_count}</TableCell>
                      <TableCell>{card.scar_count}</TableCell>
                      <TableCell>{card.composite_score}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(card.grade)}>{card.grade}</Badge>
                      </TableCell>
                      <TableCell>{card.trend}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* NCR modal */}
      <Modal open={ncrOpen} onOpenChange={setNcrOpen}>
        <ModalHeader>
          <ModalTitle>Raise Supplier NCR</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Supplier id"
            value={ncrForm.supplier_id}
            onChange={(e) => setNcrForm({ ...ncrForm, supplier_id: e.target.value })}
          />
          <Input
            placeholder="Supplier name"
            value={ncrForm.supplier_name}
            onChange={(e) => setNcrForm({ ...ncrForm, supplier_name: e.target.value })}
          />
          <Input
            placeholder="PO number"
            value={ncrForm.po_number}
            onChange={(e) => setNcrForm({ ...ncrForm, po_number: e.target.value })}
          />
          <Input
            placeholder="Part number"
            value={ncrForm.part_number}
            onChange={(e) => setNcrForm({ ...ncrForm, part_number: e.target.value })}
          />
          <Input
            placeholder="Part description"
            value={ncrForm.part_description}
            onChange={(e) => setNcrForm({ ...ncrForm, part_description: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={ncrForm.defect_category}
            onChange={(e) => setNcrForm({ ...ncrForm, defect_category: e.target.value })}
          >
            {DEFECT_CATEGORIES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <select
            className="w-full border rounded p-2"
            value={ncrForm.severity}
            onChange={(e) => setNcrForm({ ...ncrForm, severity: e.target.value })}
          >
            {SEVERITIES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <select
            className="w-full border rounded p-2"
            value={ncrForm.detection_stage}
            onChange={(e) => setNcrForm({ ...ncrForm, detection_stage: e.target.value })}
          >
            {DETECTION_STAGES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            type="number"
            placeholder="Quantity affected"
            value={ncrForm.quantity_affected}
            onChange={(e) => setNcrForm({ ...ncrForm, quantity_affected: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Quantity received"
            value={ncrForm.quantity_received}
            onChange={(e) => setNcrForm({ ...ncrForm, quantity_received: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Cost of poor quality"
            value={ncrForm.cost_of_poor_quality}
            onChange={(e) => setNcrForm({ ...ncrForm, cost_of_poor_quality: e.target.value })}
          />
          <Input
            placeholder="Description"
            value={ncrForm.description}
            onChange={(e) => setNcrForm({ ...ncrForm, description: e.target.value })}
          />
          <Input
            placeholder="Supplier contact"
            value={ncrForm.supplier_contact}
            onChange={(e) => setNcrForm({ ...ncrForm, supplier_contact: e.target.value })}
          />
          <Input
            placeholder="Supplier contact email"
            value={ncrForm.supplier_contact_email}
            onChange={(e) => setNcrForm({ ...ncrForm, supplier_contact_email: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setNcrOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateNcr} disabled={busy === 'ncr'}>
            {busy === 'ncr' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Raise
          </Button>
        </ModalFooter>
      </Modal>

      {/* Containment modal */}
      <Modal open={containmentOpen} onOpenChange={setContainmentOpen}>
        <ModalHeader>
          <ModalTitle>Open Containment Action</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={containmentForm.ncr_id}
            onChange={(e) => setContainmentForm({ ...containmentForm, ncr_id: e.target.value })}
          >
            <option value="">Select NCR</option>
            {ncrs.map((ncr) => (
              <option key={ncr.id} value={ncr.id}>
                {ncr.ncr_number} · {ncr.supplier_name}
              </option>
            ))}
          </select>
          {[
            ['sort_at_supplier', 'Sort at supplier'],
            ['sort_in_house', 'Sort in-house'],
            ['hundred_percent_inspection', '100% inspection'],
            ['certificate_of_conformance', 'Certificate of conformance'],
          ].map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!!containmentForm[key]}
                onChange={(e) => setContainmentForm({ ...containmentForm, [key]: e.target.checked })}
              />
              {label}
            </label>
          ))}
          <Input
            type="number"
            placeholder="Sorted quantity"
            value={containmentForm.sorted_qty}
            onChange={(e) => setContainmentForm({ ...containmentForm, sorted_qty: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Defective quantity"
            value={containmentForm.defective_qty}
            onChange={(e) => setContainmentForm({ ...containmentForm, defective_qty: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Due date"
            value={containmentForm.due_date}
            onChange={(e) => setContainmentForm({ ...containmentForm, due_date: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setContainmentOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleCreateContainment}
            disabled={busy === 'containment' || !containmentForm.ncr_id}
          >
            {busy === 'containment' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Open
          </Button>
        </ModalFooter>
      </Modal>

      {/* SCAR modal */}
      <Modal open={scarOpen} onOpenChange={setScarOpen}>
        <ModalHeader>
          <ModalTitle>Issue Corrective Action Request</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={scarForm.ncr_id}
            onChange={(e) => setScarForm({ ...scarForm, ncr_id: e.target.value })}
          >
            <option value="">Select NCR</option>
            {ncrs.map((ncr) => (
              <option key={ncr.id} value={ncr.id}>
                {ncr.ncr_number} · {ncr.supplier_name}
              </option>
            ))}
          </select>
          <Input
            type="number"
            placeholder="Response due (days)"
            value={scarForm.response_due_days}
            onChange={(e) => setScarForm({ ...scarForm, response_due_days: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Due date"
            value={scarForm.due_date}
            onChange={(e) => setScarForm({ ...scarForm, due_date: e.target.value })}
          />
          <Input
            placeholder="Assigned to (user id)"
            value={scarForm.assigned_to}
            onChange={(e) => setScarForm({ ...scarForm, assigned_to: e.target.value })}
          />
          <Input
            placeholder="Assigned to (name)"
            value={scarForm.assigned_name}
            onChange={(e) => setScarForm({ ...scarForm, assigned_name: e.target.value })}
          />
          <Input
            placeholder="Notes"
            value={scarForm.notes}
            onChange={(e) => setScarForm({ ...scarForm, notes: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setScarOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateScar} disabled={busy === 'scar' || !scarForm.ncr_id}>
            {busy === 'scar' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Issue
          </Button>
        </ModalFooter>
      </Modal>

      {/* Agreement modal */}
      <Modal open={agreementOpen} onOpenChange={setAgreementOpen}>
        <ModalHeader>
          <ModalTitle>New Quality Agreement</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Supplier id"
            value={agreementForm.supplier_id}
            onChange={(e) => setAgreementForm({ ...agreementForm, supplier_id: e.target.value })}
          />
          <Input
            placeholder="Supplier name"
            value={agreementForm.supplier_name}
            onChange={(e) => setAgreementForm({ ...agreementForm, supplier_name: e.target.value })}
          />
          <Input
            placeholder="Scope of supply"
            value={agreementForm.scope_of_supply}
            onChange={(e) => setAgreementForm({ ...agreementForm, scope_of_supply: e.target.value })}
          />
          <Input
            placeholder="Spec revisions"
            value={agreementForm.spec_revisions}
            onChange={(e) => setAgreementForm({ ...agreementForm, spec_revisions: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={agreementForm.ppap_level}
            onChange={(e) => setAgreementForm({ ...agreementForm, ppap_level: e.target.value })}
          >
            {[0, 1, 2, 3, 4, 5].map((v) => (
              <option key={v} value={v}>
                PPAP Level {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Certificate requirements"
            value={agreementForm.certificate_requirements}
            onChange={(e) =>
              setAgreementForm({ ...agreementForm, certificate_requirements: e.target.value })
            }
          />
          <Input
            type="number"
            placeholder="Audit frequency (months)"
            value={agreementForm.audit_frequency_months}
            onChange={(e) =>
              setAgreementForm({ ...agreementForm, audit_frequency_months: e.target.value })
            }
          />
          <Input
            type="date"
            placeholder="Effective date"
            value={agreementForm.effective_date}
            onChange={(e) => setAgreementForm({ ...agreementForm, effective_date: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Expiry date"
            value={agreementForm.expiry_date}
            onChange={(e) => setAgreementForm({ ...agreementForm, expiry_date: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Renewal notice (days)"
            value={agreementForm.renewal_notice_days}
            onChange={(e) => setAgreementForm({ ...agreementForm, renewal_notice_days: e.target.value })}
          />
          <Input
            placeholder="Clauses"
            value={agreementForm.clauses}
            onChange={(e) => setAgreementForm({ ...agreementForm, clauses: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setAgreementOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateAgreement} disabled={busy === 'agreement'}>
            {busy === 'agreement' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Create
          </Button>
        </ModalFooter>
      </Modal>

      {/* Scorecard modal */}
      <Modal open={scorecardOpen} onOpenChange={setScorecardOpen}>
        <ModalHeader>
          <ModalTitle>Record Supplier Scorecard</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Supplier id"
            value={scorecardForm.supplier_id}
            onChange={(e) => setScorecardForm({ ...scorecardForm, supplier_id: e.target.value })}
          />
          <Input
            placeholder="Supplier name"
            value={scorecardForm.supplier_name}
            onChange={(e) => setScorecardForm({ ...scorecardForm, supplier_name: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Period start"
            value={scorecardForm.period_start}
            onChange={(e) => setScorecardForm({ ...scorecardForm, period_start: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Period end"
            value={scorecardForm.period_end}
            onChange={(e) => setScorecardForm({ ...scorecardForm, period_end: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Parts received"
            value={scorecardForm.parts_received}
            onChange={(e) => setScorecardForm({ ...scorecardForm, parts_received: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Parts defective"
            value={scorecardForm.parts_defective}
            onChange={(e) => setScorecardForm({ ...scorecardForm, parts_defective: e.target.value })}
          />
          <Input
            type="number"
            placeholder="OTIF %"
            value={scorecardForm.otif_pct}
            onChange={(e) => setScorecardForm({ ...scorecardForm, otif_pct: e.target.value })}
          />
          <Input
            type="number"
            placeholder="SCAR count"
            value={scorecardForm.scar_count}
            onChange={(e) => setScorecardForm({ ...scorecardForm, scar_count: e.target.value })}
          />
          <Input
            type="number"
            placeholder="NCR count"
            value={scorecardForm.ncr_count}
            onChange={(e) => setScorecardForm({ ...scorecardForm, ncr_count: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Avg response hours"
            value={scorecardForm.avg_response_hours}
            onChange={(e) => setScorecardForm({ ...scorecardForm, avg_response_hours: e.target.value })}
          />
          <Input
            type="number"
            placeholder="SLA compliance %"
            value={scorecardForm.sla_compliance_pct}
            onChange={(e) => setScorecardForm({ ...scorecardForm, sla_compliance_pct: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Agreement compliance %"
            value={scorecardForm.agreement_compliance_pct}
            onChange={(e) =>
              setScorecardForm({ ...scorecardForm, agreement_compliance_pct: e.target.value })
            }
          />
          <Input
            placeholder="Notes"
            value={scorecardForm.notes}
            onChange={(e) => setScorecardForm({ ...scorecardForm, notes: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setScorecardOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateScorecard} disabled={busy === 'scorecard'}>
            {busy === 'scorecard' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Record
          </Button>
        </ModalFooter>
      </Modal>

      {/* 8D task modal */}
      <Modal open={taskOpen} onOpenChange={setTaskOpen}>
        <ModalHeader>
          <ModalTitle>8D Tasks{selectedScar ? ` — ${selectedScar.scar_number}` : ''}</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          {tasks.length === 0 ? (
            <EmptyState title="No tasks" description="No 8D milestones have been added to this SCAR." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Task</TableHead>
                  <TableHead>Milestone</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tasks.map((task) => (
                  <TableRow key={task.id}>
                    <TableCell className="font-medium">{task.task_number}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{task.milestone}</Badge>
                    </TableCell>
                    <TableCell>{task.title}</TableCell>
                    <TableCell>{fmtDate(task.due_date)}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(task.status)}>{task.status}</Badge>
                    </TableCell>
                    <TableCell>
                      {task.status !== 'complete' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy === `task-${task.id}`}
                          onClick={() => handleCompleteTask(task)}
                        >
                          Complete
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <div className="border-t pt-3 space-y-2">
            <div className="text-sm font-medium">Add milestone task</div>
            <select
              className="w-full border rounded p-2"
              value={taskForm.milestone}
              onChange={(e) => setTaskForm({ ...taskForm, milestone: e.target.value })}
            >
              {MILESTONES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
            <Input
              placeholder="Task title"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
            />
            <Input
              placeholder="Description"
              value={taskForm.description}
              onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
            />
            <Input
              placeholder="Assigned to (name)"
              value={taskForm.assigned_name}
              onChange={(e) => setTaskForm({ ...taskForm, assigned_name: e.target.value })}
            />
            <Input
              type="date"
              placeholder="Due date"
              value={taskForm.due_date}
              onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
            />
            <Button onClick={handleCreateTask} disabled={busy === 'task' || !taskForm.title}>
              {busy === 'task' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Add Task
            </Button>
          </div>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setTaskOpen(false)}>
            Close
          </Button>
        </ModalFooter>
      </Modal>

      {/* 8D supplier response modal */}
      <Modal open={responseOpen} onOpenChange={setResponseOpen}>
        <ModalHeader>
          <ModalTitle>
            Supplier 8D Response{actionScar ? ` — ${actionScar.scar_number}` : ''}
          </ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="D1 — team"
            value={responseForm.d1_team}
            onChange={(e) => setResponseForm({ ...responseForm, d1_team: e.target.value })}
          />
          <Input
            placeholder="D2 — problem description"
            value={responseForm.d2_problem_description}
            onChange={(e) =>
              setResponseForm({ ...responseForm, d2_problem_description: e.target.value })
            }
          />
          <Input
            placeholder="D4 — root cause (required)"
            value={responseForm.d4_root_cause}
            onChange={(e) => setResponseForm({ ...responseForm, d4_root_cause: e.target.value })}
          />
          <Input
            placeholder="D5 — planned corrective action (required)"
            value={responseForm.d5_planned_corrective_action}
            onChange={(e) =>
              setResponseForm({ ...responseForm, d5_planned_corrective_action: e.target.value })
            }
          />
          <Input
            placeholder="D7 — prevention (required)"
            value={responseForm.d7_prevention}
            onChange={(e) => setResponseForm({ ...responseForm, d7_prevention: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setResponseOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmitResponse}
            disabled={
              busy === 'response' ||
              !responseForm.d4_root_cause ||
              !responseForm.d5_planned_corrective_action ||
              !responseForm.d7_prevention
            }
          >
            {busy === 'response' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Submit Response
          </Button>
        </ModalFooter>
      </Modal>

      {/* SCAR verification modal */}
      <Modal open={verifyOpen} onOpenChange={setVerifyOpen}>
        <ModalHeader>
          <ModalTitle>
            Verify Corrective Action{actionScar ? ` — ${actionScar.scar_number}` : ''}
          </ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={verifyForm.verification_method}
            onChange={(e) => setVerifyForm({ ...verifyForm, verification_method: e.target.value })}
          >
            {VERIFICATION_METHODS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            type="number"
            placeholder="Effectiveness score %"
            value={verifyForm.effectiveness_score}
            onChange={(e) => setVerifyForm({ ...verifyForm, effectiveness_score: e.target.value })}
          />
          <Input
            type="date"
            placeholder="D6 — implemented date"
            value={verifyForm.d6_implemented_date}
            onChange={(e) => setVerifyForm({ ...verifyForm, d6_implemented_date: e.target.value })}
          />
          <Input
            placeholder="D8 — closure validation"
            value={verifyForm.d8_closure_validation}
            onChange={(e) => setVerifyForm({ ...verifyForm, d8_closure_validation: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setVerifyOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmitVerification} disabled={busy === 'verify'}>
            {busy === 'verify' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Verify
          </Button>
        </ModalFooter>
      </Modal>

      {/* SCAR escalation modal */}
      <Modal open={escalateOpen} onOpenChange={setEscalateOpen}>
        <ModalHeader>
          <ModalTitle>
            Escalate Corrective Action{actionScar ? ` — ${actionScar.scar_number}` : ''}
          </ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Escalation reason"
            value={escalateForm.reason}
            onChange={(e) => setEscalateForm({ ...escalateForm, reason: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            A reason is required unless the supplier response is already past its due date.
          </p>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setEscalateOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmitEscalation} disabled={busy === 'escalate'}>
            {busy === 'escalate' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Escalate
          </Button>
        </ModalFooter>
      </Modal>

      {summary && summary.critical_ncrs > 0 && tab === 'board' && (
        <Card className="border-destructive/50">
          <CardContent className="p-4 flex items-center gap-3">
            {summary.critical_ncrs > 0 ? (
              <AlertTriangle className="h-5 w-5 text-destructive" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-green-600" />
            )}
            <div className="text-sm">
              <span className="font-medium">{summary.critical_ncrs}</span> critical NCRs are open and need immediate
              containment.
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
