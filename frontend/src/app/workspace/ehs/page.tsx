'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertOctagon,
  ClipboardCheck,
  Flame,
  HardHat,
  Plus,
  RefreshCw,
  ShieldAlert,
  Siren,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

const BASE = '/private/ehs';

const RISK_LEVELS = ['low', 'medium', 'high', 'critical'];
const HAZARD_CATEGORIES = [
  'physical',
  'chemical',
  'biological',
  'ergonomic',
  'psychosocial',
  'electrical',
  'fire',
  'mechanical',
  'environmental',
  'other',
];
const INCIDENT_TYPES = [
  'injury',
  'near_miss',
  'property_damage',
  'environmental',
  'fire',
  'chemical_spill',
  'vehicle',
  'security',
  'other',
];
const SEVERITIES = ['minor', 'moderate', 'major', 'critical', 'fatality'];
const ACTION_PRIORITIES = ['low', 'medium', 'high', 'critical'];
const INSPECTION_TYPES = [
  'routine',
  'safety_walk',
  'equipment',
  'fire',
  'environmental',
  'permit_audit',
  'regulatory',
];
const PERMIT_TYPES = [
  'hot_work',
  'confined_space',
  'work_at_height',
  'electrical',
  'excavation',
  'chemical_handling',
  'lockout_tagout',
  'general',
];

interface Summary {
  open_hazards: number;
  hazards_by_level: Record<string, number>;
  hazards_review_due: number;
  incidents_total: number;
  incidents_last_30_days: number;
  incidents_last_365_days: number;
  recordable_incidents: number;
  lost_time_incidents: number;
  lost_time_days: number;
  open_investigations: number;
  reportable_incidents: number;
  unreported_reportable: number;
  days_since_last_lost_time: number | null;
  open_actions: number;
  overdue_actions: number;
  due_soon_actions: number;
  actions_awaiting_verification: number;
  active_permits: number;
  permits_expiring_24h: number;
  suspended_permits: number;
  expired_permits: number;
  inspections_due_7d: number;
  inspections_overdue: number;
  average_inspection_score: number;
  safety_rates: {
    ltifr: number | null;
    trir: number | null;
    dart_rate: number | null;
    severity_rate: number | null;
    hours_worked: number;
    factor: number;
  };
}

interface Dashboard {
  summary: Summary;
  risk_matrix: Array<{
    likelihood: number;
    severity: number;
    count: number;
    risk_score: number;
    risk_level: string;
  }>;
  incidents_by_type: Array<{ type: string; count: number }>;
  incidents_by_severity: Array<{ severity: string; count: number }>;
  incident_trend: Array<{ period: string; count: number }>;
  hazards_due_review: Array<{
    id: string;
    hazard_code: string;
    title: string;
    risk_level: string;
    next_review_date: string | null;
    overdue: boolean;
    days_until: number | null;
  }>;
  overdue_actions: Array<{
    id: string;
    action_number: string;
    title: string;
    priority: string;
    due_date: string;
    source_type: string;
    days_overdue: number;
  }>;
  expiring_permits: Array<{
    id: string;
    permit_number: string;
    permit_type: string;
    location: string;
    valid_to: string;
    status: string;
    remaining_hours: number;
  }>;
  upcoming_inspections: Array<{
    id: string;
    inspection_number: string;
    inspection_type: string;
    area: string;
    scheduled_date: string;
    status: string;
    days_until: number;
  }>;
  permit_coordination_warnings: Array<{ first: string; second: string; reason: string }>;
}

interface Hazard {
  id: string;
  hazard_code: string;
  title: string;
  description: string;
  category: string;
  location: string;
  process_area: string;
  likelihood: number;
  severity: number;
  risk_score: number;
  risk_level: string;
  controls: string;
  ppe_required: string[];
  residual_likelihood: number | null;
  residual_severity: number | null;
  residual_score: number | null;
  residual_level: string | null;
  status: string;
  next_review_date: string | null;
  review?: { due: boolean; overdue: boolean; days_until: number | null };
}

interface Incident {
  id: string;
  incident_number: string;
  incident_type: string;
  severity: string;
  occurred_at: string;
  reported_at: string;
  location: string;
  description: string;
  persons_affected: number;
  injuries: number;
  lost_time_days: number;
  restricted_days: number;
  medical_treatment: boolean;
  recordable: boolean;
  reportable: boolean;
  regulatory_body: string;
  regulatory_reference: string;
  regulatory_reported_at: string | null;
  investigation_status: string;
  status: string;
  root_cause: string;
  investigation_notes: string;
  immediate_actions: string;
}

interface CorrectiveAction {
  id: string;
  action_number: string;
  source_type: string;
  source_id: string | null;
  title: string;
  description: string;
  priority: string;
  assigned_to: string | null;
  due_date: string;
  status: string;
  completion_notes: string;
  effectiveness_notes: string;
  due?: { state: string; days_overdue: number; days_until_due: number };
}

interface ChecklistItem {
  label: string;
  weight: number;
  compliant: boolean;
  critical?: boolean;
  notes?: string;
}

interface Inspection {
  id: string;
  inspection_number: string;
  inspection_type: string;
  area: string;
  scheduled_date: string;
  completed_date: string | null;
  status: string;
  score: number | null;
  findings_count: number;
  critical_findings: number;
  checklist: ChecklistItem[];
  summary: string;
  next_inspection_date: string | null;
  overdue?: boolean;
  days_until?: number;
}

interface GasTest {
  passed: boolean;
  failures: string[];
  valid: boolean;
  age_hours: number | null;
}

interface Permit {
  id: string;
  permit_number: string;
  permit_type: string;
  title: string;
  description: string;
  location: string;
  requested_by: string | null;
  approved_by: string | null;
  valid_from: string;
  valid_to: string;
  status: string;
  hazards: string[];
  precautions: string[];
  ppe_required: string[];
  workers: string[];
  contractor_name: string;
  isolation_required: boolean;
  gas_test_required: boolean;
  gas_test_result: {
    oxygen_percent: number;
    lel_percent: number;
    h2s_ppm: number;
    co_ppm: number;
    tested_at: string;
    passed?: boolean;
  } | null;
  rejection_reason: string;
  suspension_reason: string;
  closure_notes: string;
  time_state?: string;
  remaining_hours?: number;
  gas_test?: GasTest | null;
  coordination_warnings?: string[];
  overlapping_permits?: Array<{
    id: string;
    permit_number: string;
    permit_type: string;
    status: string;
    valid_from: string;
    valid_to: string;
  }>;
}

interface Conflicts {
  permit_number: string;
  time_state: string;
  conflicts: Array<{
    id: string;
    permit_number: string;
    permit_type: string;
    status: string;
    reason: string | null;
  }>;
}

type TabId = 'overview' | 'hazards' | 'incidents' | 'actions' | 'inspections' | 'permits';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'hazards', label: 'Hazards' },
  { id: 'incidents', label: 'Incidents' },
  { id: 'actions', label: 'Corrective Actions' },
  { id: 'inspections', label: 'Inspections' },
  { id: 'permits', label: 'Permits to Work' },
];

function pretty(value: string | null | undefined): string {
  return String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function number(value: number | string | null | undefined): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number(value) || 0);
}

function dateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function tone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'default' {
  if (['closed', 'verified', 'controlled', 'recovered', 'completed'].includes(status)) return 'success';
  if (['open', 'assessed', 'scheduled', 'requested', 'approved', 'in_progress'].includes(status)) {
    return 'warning';
  }
  if (['rejected', 'expired', 'cancelled', 'overdue', 'fatality', 'critical'].includes(status)) {
    return 'danger';
  }
  if (['active', 'monitored', 'investigating', 'action_pending', 'suspended'].includes(status)) return 'info';
  return 'default';
}

function riskTone(level: string): 'success' | 'warning' | 'danger' | 'info' | 'default' {
  if (level === 'critical') return 'danger';
  if (level === 'high') return 'warning';
  if (level === 'medium') return 'info';
  return 'success';
}

function matrixClass(level: string): string {
  if (level === 'critical') return 'bg-red-600 text-white';
  if (level === 'high') return 'bg-orange-400 text-slate-900';
  if (level === 'medium') return 'bg-amber-200 text-slate-900';
  return 'bg-emerald-100 text-emerald-900';
}

function nowLocalInput(): string {
  const now = new Date();
  const shifted = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
}

function laterLocalInput(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000 - new Date().getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function lines(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export default function EhsPage() {
  const [tab, setTab] = useState<TabId>('overview');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [hoursWorked, setHoursWorked] = useState('');
  const [appliedHours, setAppliedHours] = useState('');
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [hazards, setHazards] = useState<Hazard[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [actions, setActions] = useState<CorrectiveAction[]>([]);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [permits, setPermits] = useState<Permit[]>([]);

  const [hazardModal, setHazardModal] = useState(false);
  const [hazardForm, setHazardForm] = useState({
    title: '',
    description: '',
    category: 'physical',
    location: '',
    process_area: '',
    likelihood: '3',
    severity: '3',
    residual_likelihood: '',
    residual_severity: '',
    controls: '',
    ppe_required: '',
    next_review_date: '',
  });

  const [incidentModal, setIncidentModal] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    incident_type: 'injury',
    severity: 'minor',
    occurred_at: nowLocalInput(),
    location: '',
    description: '',
    persons_affected: '0',
    injuries: '0',
    lost_time_days: '0',
    restricted_days: '0',
    medical_treatment: false,
    witnesses: '',
    immediate_actions: '',
    regulatory_body: '',
    regulatory_reference: '',
  });
  const [investigationTarget, setInvestigationTarget] = useState<Incident | null>(null);
  const [investigationForm, setInvestigationForm] = useState({
    root_cause: '',
    investigation_notes: '',
    immediate_actions: '',
    investigation_status: 'in_progress',
  });
  const [reportTarget, setReportTarget] = useState<Incident | null>(null);
  const [reportForm, setReportForm] = useState({ regulatory_body: '', regulatory_reference: '' });

  const [actionModal, setActionModal] = useState(false);
  const [actionForm, setActionForm] = useState({
    title: '',
    description: '',
    source_type: 'manual',
    source_id: '',
    priority: 'medium',
    assigned_to: '',
    due_date: '',
  });
  const [completeTarget, setCompleteTarget] = useState<CorrectiveAction | null>(null);
  const [completeNotes, setCompleteNotes] = useState('');
  const [verifyTarget, setVerifyTarget] = useState<CorrectiveAction | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');

  const [inspectionModal, setInspectionModal] = useState(false);
  const [inspectionForm, setInspectionForm] = useState({
    inspection_type: 'routine',
    area: '',
    scheduled_date: new Date().toISOString().slice(0, 10),
    next_inspection_date: '',
    summary: '',
  });
  const [completeInspectionTarget, setCompleteInspectionTarget] = useState<Inspection | null>(null);
  const [completionChecklist, setCompletionChecklist] = useState<ChecklistItem[]>([]);
  const [completionSummary, setCompletionSummary] = useState('');

  const [permitModal, setPermitModal] = useState(false);
  const [permitForm, setPermitForm] = useState({
    permit_type: 'hot_work',
    title: '',
    description: '',
    location: '',
    valid_from: nowLocalInput(),
    valid_to: laterLocalInput(8),
    contractor_name: '',
    hazards: '',
    precautions: '',
    ppe_required: '',
    isolation_required: false,
    gas_test_required: true,
  });
  const [gasTarget, setGasTarget] = useState<Permit | null>(null);
  const [gasForm, setGasForm] = useState({
    oxygen_percent: '20.9',
    lel_percent: '0',
    h2s_ppm: '0',
    co_ppm: '0',
    notes: '',
  });
  const [conflictTarget, setConflictTarget] = useState<Conflicts | null>(null);

  const [reasonModal, setReasonModal] = useState<{
    title: string;
    label: string;
    placeholder: string;
    submitLabel: string;
    action: (text: string) => Promise<unknown>;
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [incidentActionsTarget, setIncidentActionsTarget] = useState<Incident | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = Number(appliedHours) > 0 ? `?hours_worked=${Number(appliedHours)}` : '';
      const [dash, hazardRows, incidentRows, actionRows, inspectionRows, permitRows] = await Promise.all([
        apiGet<Dashboard>(`${BASE}/dashboard${query}`),
        apiGet<Hazard[]>(`${BASE}/hazards`),
        apiGet<Incident[]>(`${BASE}/incidents`),
        apiGet<CorrectiveAction[]>(`${BASE}/actions`),
        apiGet<Inspection[]>(`${BASE}/inspections`),
        apiGet<Permit[]>(`${BASE}/permits`),
      ]);
      setDashboard(dash);
      setHazards(hazardRows);
      setIncidents(incidentRows);
      setActions(actionRows);
      setInspections(inspectionRows);
      setPermits(permitRows);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not load EHS data'));
    } finally {
      setLoading(false);
    }
  }, [appliedHours]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = useCallback(
    async (action: () => Promise<unknown>, message: string) => {
      setBusy(true);
      try {
        await action();
        toast.success(message);
        await load();
        return true;
      } catch (error) {
        toast.error(apiErrorMessage(error, 'Operation failed'));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  const summary = dashboard?.summary;
  const incidentNames = useMemo(
    () => new Map(incidents.map((incident) => [incident.id, incident])),
    [incidents],
  );
  const openActions = actions.filter((action) => ['open', 'in_progress'].includes(action.status));

  function createHazard() {
    if (!hazardForm.title.trim()) {
      toast.error('Hazard title is required');
      return;
    }
    const hasResidual =
      hazardForm.residual_likelihood !== '' && hazardForm.residual_severity !== '';
    void run(
      () =>
        apiPost(`${BASE}/hazards`, {
          ...hazardForm,
          likelihood: Number(hazardForm.likelihood) || 3,
          severity: Number(hazardForm.severity) || 3,
          residual_likelihood: hasResidual ? Number(hazardForm.residual_likelihood) : null,
          residual_severity: hasResidual ? Number(hazardForm.residual_severity) : null,
          ppe_required: lines(hazardForm.ppe_required),
          next_review_date: hazardForm.next_review_date || null,
        }),
      'Hazard added to the register',
    ).then((ok) => {
      if (ok) {
        setHazardModal(false);
        setHazardForm({
          title: '',
          description: '',
          category: 'physical',
          location: '',
          process_area: '',
          likelihood: '3',
          severity: '3',
          residual_likelihood: '',
          residual_severity: '',
          controls: '',
          ppe_required: '',
          next_review_date: '',
        });
      }
    });
  }

  function createIncident() {
    if (!incidentForm.description.trim() || incidentForm.description.trim().length < 10) {
      toast.error('Describe what happened in at least 10 characters');
      return;
    }
    const reportable =
      ['major', 'critical', 'fatality'].includes(incidentForm.severity) ||
      (['environmental', 'chemical_spill'].includes(incidentForm.incident_type) &&
        incidentForm.severity !== 'minor');
    if (reportable && !incidentForm.regulatory_body.trim()) {
      toast.error('Name the regulator that must be notified for this incident');
      return;
    }
    void run(
      () =>
        apiPost(`${BASE}/incidents`, {
          ...incidentForm,
          occurred_at: new Date(incidentForm.occurred_at).toISOString(),
          persons_affected: Number(incidentForm.persons_affected) || 0,
          injuries: Number(incidentForm.injuries) || 0,
          lost_time_days: Number(incidentForm.lost_time_days) || 0,
          restricted_days: Number(incidentForm.restricted_days) || 0,
          witnesses: lines(incidentForm.witnesses),
        }),
      'Incident reported',
    ).then((ok) => {
      if (ok) {
        setIncidentModal(false);
        setIncidentForm({
          incident_type: 'injury',
          severity: 'minor',
          occurred_at: nowLocalInput(),
          location: '',
          description: '',
          persons_affected: '0',
          injuries: '0',
          lost_time_days: '0',
          restricted_days: '0',
          medical_treatment: false,
          witnesses: '',
          immediate_actions: '',
          regulatory_body: '',
          regulatory_reference: '',
        });
      }
    });
  }

  function saveInvestigation() {
    if (!investigationTarget) return;
    void run(
      () =>
        apiPatch(`${BASE}/incidents/${investigationTarget.id}/investigation`, {
          ...investigationForm,
        }),
      'Investigation updated',
    ).then((ok) => {
      if (ok) setInvestigationTarget(null);
    });
  }

  function submitReport() {
    if (!reportTarget) return;
    void run(
      () => apiPost(`${BASE}/incidents/${reportTarget.id}/report`, reportForm),
      'Regulator notification recorded',
    ).then((ok) => {
      if (ok) {
        setReportTarget(null);
        setReportForm({ regulatory_body: '', regulatory_reference: '' });
      }
    });
  }

  function createAction() {
    if (!actionForm.title.trim() || !actionForm.due_date) {
      toast.error('Action title and due date are required');
      return;
    }
    void run(
      () =>
        apiPost(`${BASE}/actions`, {
          ...actionForm,
          source_id: actionForm.source_id || null,
          assigned_to: actionForm.assigned_to || null,
        }),
      'Corrective action created',
    ).then((ok) => {
      if (ok) {
        setActionModal(false);
        setActionForm({
          title: '',
          description: '',
          source_type: 'manual',
          source_id: '',
          priority: 'medium',
          assigned_to: '',
          due_date: '',
        });
      }
    });
  }

  function submitComplete() {
    if (!completeTarget) return;
    void run(
      () =>
        apiPost(`${BASE}/actions/${completeTarget.id}/complete`, {
          completion_notes: completeNotes,
        }),
      'Action completed',
    ).then((ok) => {
      if (ok) {
        setCompleteTarget(null);
        setCompleteNotes('');
      }
    });
  }

  function submitVerify() {
    if (!verifyTarget) return;
    void run(
      () =>
        apiPost(`${BASE}/actions/${verifyTarget.id}/verify`, {
          effectiveness_notes: verifyNotes,
        }),
      'Action verified',
    ).then((ok) => {
      if (ok) {
        setVerifyTarget(null);
        setVerifyNotes('');
      }
    });
  }

  function createInspection() {
    if (!inspectionForm.scheduled_date) {
      toast.error('Scheduled date is required');
      return;
    }
    void run(
      () => apiPost(`${BASE}/inspections`, inspectionForm),
      'Inspection scheduled',
    ).then((ok) => {
      if (ok) {
        setInspectionModal(false);
        setInspectionForm({
          inspection_type: 'routine',
          area: '',
          scheduled_date: new Date().toISOString().slice(0, 10),
          next_inspection_date: '',
          summary: '',
        });
      }
    });
  }

  function openCompletion(inspection: Inspection) {
    setCompleteInspectionTarget(inspection);
    setCompletionChecklist(
      inspection.checklist?.length
        ? inspection.checklist.map((item) => ({ ...item }))
        : [{ label: '', weight: 1, compliant: true, critical: false }],
    );
    setCompletionSummary(inspection.summary || '');
  }

  function submitInspectionCompletion() {
    if (!completeInspectionTarget) return;
    const checklist = completionChecklist.filter((item) => item.label.trim());
    if (!checklist.length) {
      toast.error('Add at least one checklist item');
      return;
    }
    void run(
      () =>
        apiPost(`${BASE}/inspections/${completeInspectionTarget.id}/complete`, {
          checklist,
          summary: completionSummary,
        }),
      'Inspection scored and findings raised',
    ).then((ok) => {
      if (ok) setCompleteInspectionTarget(null);
    });
  }

  function createPermit() {
    if (!permitForm.title.trim() || !permitForm.location.trim()) {
      toast.error('Permit title and location are required');
      return;
    }
    if (new Date(permitForm.valid_to) <= new Date(permitForm.valid_from)) {
      toast.error('Valid-to must be after valid-from');
      return;
    }
    void run(
      () =>
        apiPost(`${BASE}/permits`, {
          ...permitForm,
          valid_from: new Date(permitForm.valid_from).toISOString(),
          valid_to: new Date(permitForm.valid_to).toISOString(),
          hazards: lines(permitForm.hazards),
          precautions: lines(permitForm.precautions),
          ppe_required: lines(permitForm.ppe_required),
        }),
      'Permit drafted',
    ).then((ok) => {
      if (ok) {
        setPermitModal(false);
        setPermitForm({
          permit_type: 'hot_work',
          title: '',
          description: '',
          location: '',
          valid_from: nowLocalInput(),
          valid_to: laterLocalInput(8),
          contractor_name: '',
          hazards: '',
          precautions: '',
          ppe_required: '',
          isolation_required: false,
          gas_test_required: true,
        });
      }
    });
  }

  function requestPermit(permit: Permit) {
    if (!permit.precautions?.length) {
      toast.error('At least one precaution is required before requesting approval');
      return;
    }
    void run(
      () => apiPost(`${BASE}/permits/${permit.id}/request`, {}),
      'Permit submitted for approval',
    );
  }

  function submitGasTest() {    if (!gasTarget) return;
    void run(
      () =>
        apiPost(`${BASE}/permits/${gasTarget.id}/gas-test`, {
          ...gasForm,
          oxygen_percent: Number(gasForm.oxygen_percent),
          lel_percent: Number(gasForm.lel_percent),
          h2s_ppm: Number(gasForm.h2s_ppm),
          co_ppm: Number(gasForm.co_ppm),
        }),
      'Gas test recorded',
    ).then((ok) => {
      if (ok) setGasTarget(null);
    });
  }

  function askReason(config: {
    title: string;
    label: string;
    placeholder: string;
    submitLabel: string;
    action: (text: string) => Promise<unknown>;
  }) {
    setReasonText('');
    setReasonModal(config);
  }

  function submitReason() {
    if (!reasonModal) return;
    void run(() => reasonModal.action(reasonText), 'Decision recorded').then((ok) => {
      if (ok) setReasonModal(null);
    });
  }

  if (loading && !dashboard) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const tabs = TABS.map((entry) => ({
    ...entry,
    count:
      entry.id === 'hazards'
        ? hazards.filter((hazard) => hazard.status !== 'closed').length
        : entry.id === 'incidents'
          ? incidents.filter((incident) => incident.status !== 'closed').length
          : entry.id === 'actions'
            ? openActions.length
            : entry.id === 'inspections'
              ? inspections.filter((inspection) => ['scheduled', 'in_progress'].includes(inspection.status)).length
              : entry.id === 'permits'
                ? permits.filter((permit) => ['approved', 'active', 'suspended'].includes(permit.status)).length
                : undefined,
  }));

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Environment, Health &amp; Safety
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Hazard register, incidents, corrective actions, inspections and permit-to-work control.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void load()}
            disabled={busy}
          >
            Refresh
          </Button>
          <Button
            variant="outline"
            icon={<Siren className="h-4 w-4" />}
            onClick={() => setIncidentModal(true)}
          >
            Report incident
          </Button>
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setPermitModal(true)}>
            New permit
          </Button>
        </div>
      </div>

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Open hazards</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{summary?.open_hazards || 0}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {summary?.hazards_by_level?.critical || 0} critical ·{' '}
                    {summary?.hazards_review_due || 0} review overdue
                  </p>
                </div>
                <ShieldAlert className="h-8 w-8 text-amber-600" />
              </div>
            </Card>
            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Days since lost-time injury
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {summary?.days_since_last_lost_time ?? '—'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {summary?.lost_time_incidents || 0} LTI in trailing 12 months
                  </p>
                </div>
                <HardHat className="h-8 w-8 text-emerald-600" />
              </div>
            </Card>
            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Open corrective actions
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{summary?.open_actions || 0}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {summary?.overdue_actions || 0} overdue · {summary?.actions_awaiting_verification || 0} to verify
                  </p>
                </div>
                <ClipboardCheck className="h-8 w-8 text-blue-600" />
              </div>
            </Card>
            <Card>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Active permits
                  </p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{summary?.active_permits || 0}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {summary?.permits_expiring_24h || 0} expiring · {summary?.suspended_permits || 0} suspended
                  </p>
                </div>
                <Flame className="h-8 w-8 text-orange-600" />
              </div>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card padding={false}>
              <div className="border-b border-slate-100 p-5">
                <CardTitle>5 × 5 risk matrix</CardTitle>
              </div>
              <div className="p-5">
                <div className="grid grid-cols-6 gap-1 text-center text-[10px] text-slate-500">
                  <span />
                  {[1, 2, 3, 4, 5].map((severity) => (
                    <span key={severity} className="pb-1 font-semibold">
                      S{severity}
                    </span>
                  ))}
                  {[5, 4, 3, 2, 1].map((likelihood) => (
                    <React.Fragment key={likelihood}>
                      <span className="flex items-center justify-end pr-1 font-semibold">L{likelihood}</span>
                      {[1, 2, 3, 4, 5].map((severity) => {
                        const cell = dashboard?.risk_matrix.find(
                          (row) => row.likelihood === likelihood && row.severity === severity,
                        );
                        return (
                          <div
                            key={`${likelihood}-${severity}`}
                            className={`flex h-10 items-center justify-center rounded text-xs font-bold ${matrixClass(
                              cell?.risk_level || 'low',
                            )}`}
                            title={`${cell?.risk_level || 'low'} · score ${cell?.risk_score || 0}`}
                          >
                            {cell?.count || 0}
                          </div>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            </Card>

            <Card padding={false}>
              <div className="border-b border-slate-100 p-5">
                <CardTitle>Safety performance</CardTitle>
              </div>
              <div className="p-5">
                <div className="grid grid-cols-2 gap-3">
                  {[
                    ['LTIFR', summary?.safety_rates?.ltifr],
                    ['TRIR', summary?.safety_rates?.trir],
                    ['DART', summary?.safety_rates?.dart_rate],
                    ['Severity rate', summary?.safety_rates?.severity_rate],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded border border-slate-200 p-3">
                      <p className="text-xs text-slate-500">{label}</p>
                      <p className="mt-1 text-xl font-bold text-slate-900">
                        {value === null || value === undefined ? '—' : number(value)}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-end gap-2">
                  <Input
                    label="Exposure hours (trailing 12 months)"
                    type="number"
                    value={hoursWorked}
                    onChange={(event) => setHoursWorked(event.target.value)}
                    placeholder="e.g. 500000"
                  />
                  <Button variant="outline" onClick={() => setAppliedHours(hoursWorked)} disabled={busy}>
                    Apply
                  </Button>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Rates use the 200,000-hour OSHA base; they stay blank until exposure hours are supplied.
                </p>
              </div>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card padding={false}>
              <div className="border-b border-slate-100 p-5">
                <CardTitle>Incident trend (12 months)</CardTitle>
              </div>
              <div className="space-y-2 p-5">
                {(() => {
                  const data = dashboard?.incident_trend || [];
                  const max = Math.max(...data.map((row) => row.count), 1);
                  return data.map((row) => (
                    <div key={row.period} className="flex items-center gap-3">
                      <span className="w-16 text-xs text-slate-500">{row.period}</span>
                      <div className="h-3 flex-1 overflow-hidden rounded bg-slate-100">
                        <div
                          className="h-full rounded bg-slate-800"
                          style={{ width: `${Math.max(2, (row.count / max) * 100)}%` }}
                        />
                      </div>
                      <span className="w-6 text-right text-xs font-semibold text-slate-700">{row.count}</span>
                    </div>
                  ));
                })()}
              </div>
            </Card>

            <Card padding={false}>
              <div className="border-b border-slate-100 p-5">
                <CardTitle>Attention queue</CardTitle>
              </div>
              <div className="divide-y divide-slate-100">
                {(dashboard?.overdue_actions || []).slice(0, 4).map((action) => (
                  <div key={action.id} className="flex items-center justify-between p-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{action.title}</p>
                      <p className="text-xs text-slate-500">
                        {action.action_number} · {pretty(action.source_type)} · due {action.due_date}
                      </p>
                    </div>
                    <Badge variant={action.priority === 'critical' ? 'danger' : 'warning'}>
                      {action.days_overdue}d late
                    </Badge>
                  </div>
                ))}
                {(dashboard?.expiring_permits || []).slice(0, 3).map((permit) => (
                  <div key={permit.id} className="flex items-center justify-between p-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{permit.permit_number}</p>
                      <p className="text-xs text-slate-500">
                        {pretty(permit.permit_type)} · {permit.location}
                      </p>
                    </div>
                    <Badge variant={permit.remaining_hours <= 2 ? 'danger' : 'warning'}>
                      {permit.remaining_hours}h left
                    </Badge>
                  </div>
                ))}
                {(dashboard?.permit_coordination_warnings || []).slice(0, 2).map((warning, index) => (
                  <div key={`${warning.first}-${index}`} className="p-4">
                    <p className="text-sm font-semibold text-slate-900">Permit coordination review</p>
                    <p className="text-xs text-slate-500">
                      {warning.first} + {warning.second}: {warning.reason}
                    </p>
                  </div>
                ))}
                {(dashboard?.overdue_actions || []).length === 0 &&
                  (dashboard?.expiring_permits || []).length === 0 && (
                    <p className="p-5 text-sm text-slate-500">No overdue actions or expiring permits.</p>
                  )}
              </div>
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card padding={false}>
              <div className="border-b border-slate-100 p-5">
                <CardTitle>Hazard reviews due</CardTitle>
              </div>
              <div className="divide-y divide-slate-100">
                {(dashboard?.hazards_due_review || []).length === 0 ? (
                  <p className="p-5 text-sm text-slate-500">No hazard reviews are due.</p>
                ) : (
                  dashboard?.hazards_due_review.map((hazard) => (
                    <div key={hazard.id} className="flex items-center justify-between p-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{hazard.title}</p>
                        <p className="text-xs text-slate-500">
                          {hazard.hazard_code} · next review {hazard.next_review_date}
                        </p>
                      </div>
                      <Badge variant={riskTone(hazard.risk_level)}>{pretty(hazard.risk_level)}</Badge>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card padding={false}>
              <div className="border-b border-slate-100 p-5">
                <CardTitle>Upcoming inspections</CardTitle>
              </div>
              <div className="divide-y divide-slate-100">
                {(dashboard?.upcoming_inspections || []).length === 0 ? (
                  <p className="p-5 text-sm text-slate-500">No inspections scheduled.</p>
                ) : (
                  dashboard?.upcoming_inspections.map((inspection) => (
                    <div key={inspection.id} className="flex items-center justify-between p-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{inspection.inspection_number}</p>
                        <p className="text-xs text-slate-500">
                          {pretty(inspection.inspection_type)} · {inspection.area || 'Area not set'}
                        </p>
                      </div>
                      <Badge variant={inspection.days_until < 0 ? 'danger' : 'warning'}>
                        {inspection.scheduled_date}
                      </Badge>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'hazards' && (
        <Card padding={false}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-5">
            <CardTitle>Hazard register</CardTitle>
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setHazardModal(true)}>
              Add hazard
            </Button>
          </div>
          {hazards.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ShieldAlert className="h-8 w-8" />}
                title="No hazards identified"
                description="Record hazards, assess likelihood and severity, then track residual risk to closure."
                action={{ label: 'Add hazard', onClick: () => setHazardModal(true) }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Hazard</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Initial</th>
                    <th className="px-4 py-3">Residual</th>
                    <th className="px-4 py-3">Review</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {hazards.map((hazard) => (
                    <tr key={hazard.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{hazard.title}</p>
                        <p className="text-xs text-slate-500">{hazard.hazard_code}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{pretty(hazard.category)}</td>
                      <td className="px-4 py-3 text-slate-600">{hazard.location || '—'}</td>
                      <td className="px-4 py-3">
                        <Badge variant={riskTone(hazard.risk_level)}>
                          {hazard.risk_score} · {pretty(hazard.risk_level)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        {hazard.residual_level ? (
                          <Badge variant={riskTone(hazard.residual_level)}>
                            {hazard.residual_score} · {pretty(hazard.residual_level)}
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-400">Not assessed</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {hazard.next_review_date || '—'}
                        {hazard.review?.overdue && (
                          <p className="text-xs font-semibold text-red-600">overdue</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={tone(hazard.status)}>{pretty(hazard.status)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {hazard.status !== 'closed' && (
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () =>
                                    apiPost(`${BASE}/hazards/${hazard.id}/review`, { months: 3 }),
                                  'Hazard review recorded',
                                )
                              }
                            >
                              Review
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () => apiPost(`${BASE}/hazards/${hazard.id}/close`, {}),
                                  'Hazard closed',
                                )
                              }
                            >
                              Close
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'incidents' && (
        <Card padding={false}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-5">
            <CardTitle>Incident register</CardTitle>
            <Button size="sm" icon={<Siren className="h-4 w-4" />} onClick={() => setIncidentModal(true)}>
              Report incident
            </Button>
          </div>
          {incidents.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<AlertOctagon className="h-8 w-8" />}
                title="No incidents reported"
                description="Report injuries, near misses, environmental releases and property damage."
                action={{ label: 'Report incident', onClick: () => setIncidentModal(true) }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Incident</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Occurred</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3">Recordable</th>
                    <th className="px-4 py-3">Investigation</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {incidents.map((incident) => (
                    <tr key={incident.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{incident.incident_number}</p>
                        <p className="max-w-xs truncate text-xs text-slate-500">{incident.description}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{pretty(incident.incident_type)}</td>
                      <td className="px-4 py-3 text-slate-600">{dateTime(incident.occurred_at)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={tone(incident.severity)}>{pretty(incident.severity)}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          {incident.recordable && <Badge variant="warning">Recordable</Badge>}
                          {incident.reportable && (
                            <Badge variant={incident.regulatory_reported_at ? 'success' : 'danger'}>
                              {incident.regulatory_reported_at ? 'Reported' : 'Reportable'}
                            </Badge>
                          )}
                          {!incident.recordable && !incident.reportable && (
                            <span className="text-xs text-slate-400">No</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{pretty(incident.investigation_status)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={tone(incident.status)}>{pretty(incident.status)}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {incident.status === 'open' && (
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () => apiPost(`${BASE}/incidents/${incident.id}/start-investigation`, {}),
                                  'Investigation started',
                                )
                              }
                            >
                              Investigate
                            </Button>
                          )}
                          {incident.status === 'investigating' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setInvestigationTarget(incident);
                                setInvestigationForm({
                                  root_cause: incident.root_cause || '',
                                  investigation_notes: incident.investigation_notes || '',
                                  immediate_actions: incident.immediate_actions || '',
                                  investigation_status: incident.investigation_status || 'in_progress',
                                });
                              }}
                            >
                              Findings
                            </Button>
                          )}
                          {incident.reportable && !incident.regulatory_reported_at && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setReportTarget(incident);
                                setReportForm({
                                  regulatory_body: incident.regulatory_body || '',
                                  regulatory_reference: incident.regulatory_reference || '',
                                });
                              }}
                            >
                              Report
                            </Button>
                          )}
                          {incident.status !== 'closed' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () => apiPost(`${BASE}/incidents/${incident.id}/close`, {}),
                                  'Incident closed',
                                )
                              }
                            >
                              Close
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setIncidentActionsTarget(incident)}
                            >
                              Actions
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'actions' && (
        <Card padding={false}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-5">
            <CardTitle>Corrective &amp; preventive actions</CardTitle>
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setActionModal(true)}>
              New action
            </Button>
          </div>
          {actions.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ClipboardCheck className="h-8 w-8" />}
                title="No corrective actions"
                description="Actions can be raised manually or automatically from inspection findings."
                action={{ label: 'New action', onClick: () => setActionModal(true) }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Due</th>
                    <th className="px-4 py-3">State</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {actions.map((action) => (
                    <tr key={action.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{action.title}</p>
                        <p className="text-xs text-slate-500">{action.action_number}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{pretty(action.source_type)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={tone(action.priority)}>{pretty(action.priority)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{action.due_date}</td>
                      <td className="px-4 py-3">
                        {action.due?.state === 'overdue' ? (
                          <Badge variant="danger">{action.due.days_overdue}d overdue</Badge>
                        ) : action.due?.state === 'due_soon' ? (
                          <Badge variant="warning">Due soon</Badge>
                        ) : (
                          <span className="text-xs text-slate-500">{pretty(action.due?.state || 'scheduled')}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={tone(action.status)}>{pretty(action.status)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {['open', 'in_progress'].includes(action.status) && (
                            <>
                              <Button
                                size="sm"
                                onClick={() => {
                                  setCompleteTarget(action);
                                  setCompleteNotes('');
                                }}
                              >
                                Complete
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={() =>
                                  askReason({
                                    title: 'Cancel corrective action',
                                    label: 'Reason',
                                    placeholder: 'Why is this action no longer required?',
                                    submitLabel: 'Cancel action',
                                    action: (reason) =>
                                      apiPost(`${BASE}/actions/${action.id}/cancel`, { reason }),
                                  })
                                }
                              >
                                Cancel
                              </Button>
                            </>
                          )}
                          {action.status === 'completed' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setVerifyTarget(action);
                                setVerifyNotes('');
                              }}
                            >
                              Verify
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'inspections' && (
        <Card padding={false}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-5">
            <CardTitle>Inspections</CardTitle>
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setInspectionModal(true)}>
              Schedule inspection
            </Button>
          </div>
          {inspections.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ClipboardCheck className="h-8 w-8" />}
                title="No inspections scheduled"
                description="Use scored checklists; every failed item automatically raises a corrective action."
                action={{ label: 'Schedule inspection', onClick: () => setInspectionModal(true) }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Inspection</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Area</th>
                    <th className="px-4 py-3">Scheduled</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Findings</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inspections.map((inspection) => (
                    <tr key={inspection.id}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{inspection.inspection_number}</td>
                      <td className="px-4 py-3 text-slate-600">{pretty(inspection.inspection_type)}</td>
                      <td className="px-4 py-3 text-slate-600">{inspection.area || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {inspection.scheduled_date}
                        {inspection.overdue && <p className="text-xs font-semibold text-red-600">overdue</p>}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {inspection.score === null ? '—' : `${number(inspection.score)}%`}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {inspection.findings_count}
                        {inspection.critical_findings > 0 && (
                          <span className="ml-1 text-xs font-semibold text-red-600">
                            ({inspection.critical_findings} critical)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={tone(inspection.status)}>{pretty(inspection.status)}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {inspection.status === 'scheduled' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () => apiPost(`${BASE}/inspections/${inspection.id}/start`, {}),
                                'Inspection started',
                              )
                            }
                          >
                            Start
                          </Button>
                        )}
                        {['scheduled', 'in_progress'].includes(inspection.status) && (
                          <Button size="sm" onClick={() => openCompletion(inspection)}>
                            Complete
                          </Button>
                        )}
                        {inspection.status === 'completed' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () => apiPost(`${BASE}/inspections/${inspection.id}/close`, {}),
                                'Inspection closed',
                              )
                            }
                          >
                            Close
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'permits' && (
        <Card padding={false}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-5">
            <CardTitle>Permit-to-work register</CardTitle>
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setPermitModal(true)}>
              New permit
            </Button>
          </div>
          {permits.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Flame className="h-8 w-8" />}
                title="No permits issued"
                description="Hot work, confined space, height, electrical and isolation permits with gas-test gating."
                action={{ label: 'New permit', onClick: () => setPermitModal(true) }}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Permit</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Window</th>
                    <th className="px-4 py-3">Gas test</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {permits.map((permit) => (
                    <tr key={permit.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{permit.title}</p>
                        <p className="text-xs text-slate-500">{permit.permit_number}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{pretty(permit.permit_type)}</td>
                      <td className="px-4 py-3 text-slate-600">{permit.location || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {dateTime(permit.valid_from)}
                        <p className="text-xs text-slate-400">to {dateTime(permit.valid_to)}</p>
                      </td>
                      <td className="px-4 py-3">
                        {permit.gas_test_required ? (
                          permit.gas_test?.passed ? (
                            <Badge variant="success">Passed</Badge>
                          ) : (
                            <Badge variant="danger">Required</Badge>
                          )
                        ) : (
                          <span className="text-xs text-slate-400">Not required</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={tone(permit.status)}>{pretty(permit.status)}</Badge>
                        {permit.time_state === 'active' && permit.status === 'active' && (
                          <p className="mt-1 text-[10px] text-emerald-600">
                            {permit.remaining_hours || 0}h remaining
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1">
                          {permit.status === 'draft' && (
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => requestPermit(permit)}
                            >
                              Request
                            </Button>
                          )}
                          {permit.status === 'requested' && (
                            <>
                              <Button
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                  void run(
                                    () => apiPost(`${BASE}/permits/${permit.id}/approve`, {}),
                                    'Permit approved',
                                  )
                                }
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={() =>
                                  askReason({
                                    title: 'Reject permit',
                                    label: 'Rejection reason',
                                    placeholder: 'What must be corrected before approval?',
                                    submitLabel: 'Reject permit',
                                    action: (reason) =>
                                      apiPost(`${BASE}/permits/${permit.id}/reject`, { reason }),
                                  })
                                }
                              >
                                Reject
                              </Button>
                            </>
                          )}
                          {['draft', 'requested', 'approved', 'active', 'suspended'].includes(permit.status) && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setGasTarget(permit);
                                setGasForm({
                                  oxygen_percent: '20.9',
                                  lel_percent: '0',
                                  h2s_ppm: '0',
                                  co_ppm: '0',
                                  notes: '',
                                });
                              }}
                            >
                              Gas
                            </Button>
                          )}
                          {permit.status === 'approved' && (
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () => apiPost(`${BASE}/permits/${permit.id}/activate`, {}),
                                  'Permit activated',
                                )
                              }
                            >
                              Activate
                            </Button>
                          )}
                          {permit.status === 'active' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                askReason({
                                  title: 'Suspend permit',
                                  label: 'Suspension reason',
                                  placeholder: 'Why is work stopping?',
                                  submitLabel: 'Suspend permit',
                                  action: (reason) =>
                                    apiPost(`${BASE}/permits/${permit.id}/suspend`, { reason }),
                                })
                              }
                            >
                              Suspend
                            </Button>
                          )}
                          {permit.status === 'suspended' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () => apiPost(`${BASE}/permits/${permit.id}/resume`, {}),
                                  'Permit resumed',
                                )
                              }
                            >
                              Resume
                            </Button>
                          )}
                          {['approved', 'active', 'suspended'].includes(permit.status) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                askReason({
                                  title: 'Close permit',
                                  label: 'Closure notes',
                                  placeholder: 'Work completed, area handed back, isolation removed…',
                                  submitLabel: 'Close permit',
                                  action: (notes) =>
                                    apiPost(`${BASE}/permits/${permit.id}/close`, { closure_notes: notes }),
                                })
                              }
                            >
                              Close
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              void apiGet<Conflicts>(`${BASE}/permits/${permit.id}/conflicts`)
                                .then(setConflictTarget)
                                .catch((error) => toast.error(apiErrorMessage(error, 'Could not check conflicts')))
                            }
                          >
                            Conflicts
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Hazard create */}
      <Modal isOpen={hazardModal} onClose={() => setHazardModal(false)} title="Add hazard" size="xl">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Hazard title"
              value={hazardForm.title}
              onChange={(event) => setHazardForm({ ...hazardForm, title: event.target.value })}
            />
            <Select
              label="Category"
              value={hazardForm.category}
              onChange={(event) => setHazardForm({ ...hazardForm, category: event.target.value })}
              options={HAZARD_CATEGORIES.map((value) => ({ value, label: pretty(value) }))}
            />
            <Input
              label="Location"
              value={hazardForm.location}
              onChange={(event) => setHazardForm({ ...hazardForm, location: event.target.value })}
            />
            <Input
              label="Process area"
              value={hazardForm.process_area}
              onChange={(event) => setHazardForm({ ...hazardForm, process_area: event.target.value })}
            />
            <Select
              label="Likelihood (1–5)"
              value={hazardForm.likelihood}
              onChange={(event) => setHazardForm({ ...hazardForm, likelihood: event.target.value })}
              options={[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: String(value) }))}
            />
            <Select
              label="Severity (1–5)"
              value={hazardForm.severity}
              onChange={(event) => setHazardForm({ ...hazardForm, severity: event.target.value })}
              options={[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: String(value) }))}
            />
            <Select
              label="Residual likelihood"
              value={hazardForm.residual_likelihood}
              onChange={(event) =>
                setHazardForm({ ...hazardForm, residual_likelihood: event.target.value })
              }
              placeholder="Not assessed"
              options={[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: String(value) }))}
            />
            <Select
              label="Residual severity"
              value={hazardForm.residual_severity}
              onChange={(event) =>
                setHazardForm({ ...hazardForm, residual_severity: event.target.value })
              }
              placeholder="Not assessed"
              options={[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: String(value) }))}
            />
            <Input
              label="Next review"
              type="date"
              value={hazardForm.next_review_date}
              onChange={(event) => setHazardForm({ ...hazardForm, next_review_date: event.target.value })}
            />
          </div>
          <Textarea
            label="Description"
            value={hazardForm.description}
            onChange={(event) => setHazardForm({ ...hazardForm, description: event.target.value })}
            rows={3}
          />
          <Textarea
            label="Controls in place"
            value={hazardForm.controls}
            onChange={(event) => setHazardForm({ ...hazardForm, controls: event.target.value })}
            rows={3}
          />
          <Textarea
            label="PPE required (one per line)"
            value={hazardForm.ppe_required}
            onChange={(event) => setHazardForm({ ...hazardForm, ppe_required: event.target.value })}
            rows={2}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setHazardModal(false)}>
              Cancel
            </Button>
            <Button isLoading={busy} onClick={createHazard}>
              Add hazard
            </Button>
          </div>
        </div>
      </Modal>

      {/* Incident report */}
      <Modal isOpen={incidentModal} onClose={() => setIncidentModal(false)} title="Report incident" size="xl">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Incident type"
              value={incidentForm.incident_type}
              onChange={(event) => setIncidentForm({ ...incidentForm, incident_type: event.target.value })}
              options={INCIDENT_TYPES.map((value) => ({ value, label: pretty(value) }))}
            />
            <Select
              label="Severity"
              value={incidentForm.severity}
              onChange={(event) => setIncidentForm({ ...incidentForm, severity: event.target.value })}
              options={SEVERITIES.map((value) => ({ value, label: pretty(value) }))}
            />
            <Input
              label="Occurred at"
              type="datetime-local"
              value={incidentForm.occurred_at}
              onChange={(event) => setIncidentForm({ ...incidentForm, occurred_at: event.target.value })}
            />
            <Input
              label="Location"
              value={incidentForm.location}
              onChange={(event) => setIncidentForm({ ...incidentForm, location: event.target.value })}
            />
            <Input
              label="Persons affected"
              type="number"
              value={incidentForm.persons_affected}
              onChange={(event) => setIncidentForm({ ...incidentForm, persons_affected: event.target.value })}
            />
            <Input
              label="Injuries"
              type="number"
              value={incidentForm.injuries}
              onChange={(event) => setIncidentForm({ ...incidentForm, injuries: event.target.value })}
            />
            <Input
              label="Lost-time days"
              type="number"
              value={incidentForm.lost_time_days}
              onChange={(event) => setIncidentForm({ ...incidentForm, lost_time_days: event.target.value })}
            />
            <Input
              label="Restricted-duty days"
              type="number"
              value={incidentForm.restricted_days}
              onChange={(event) => setIncidentForm({ ...incidentForm, restricted_days: event.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={incidentForm.medical_treatment}
              onChange={(event) =>
                setIncidentForm({ ...incidentForm, medical_treatment: event.target.checked })
              }
            />
            Medical treatment beyond first aid
          </label>
          {(['major', 'critical', 'fatality'].includes(incidentForm.severity) ||
            (['environmental', 'chemical_spill'].includes(incidentForm.incident_type) &&
              incidentForm.severity !== 'minor')) && (
            <div className="grid gap-3 rounded border border-amber-200 bg-amber-50 p-3 sm:grid-cols-2">
              <Input
                label="Regulatory body (required)"
                value={incidentForm.regulatory_body}
                onChange={(event) =>
                  setIncidentForm({ ...incidentForm, regulatory_body: event.target.value })
                }
                placeholder="e.g. Directorate of Industrial Safety"
              />
              <Input
                label="Regulatory reference (optional)"
                value={incidentForm.regulatory_reference}
                onChange={(event) =>
                  setIncidentForm({ ...incidentForm, regulatory_reference: event.target.value })
                }
              />
              <p className="text-xs text-amber-800 sm:col-span-2">
                This incident is reportable. The regulator must be named now; record the actual
                notification from the incident row once it has been filed.
              </p>
            </div>
          )}
          <Textarea
            label="What happened?"
            value={incidentForm.description}
            onChange={(event) => setIncidentForm({ ...incidentForm, description: event.target.value })}
            rows={4}
          />
          <Textarea
            label="Immediate actions"
            value={incidentForm.immediate_actions}
            onChange={(event) => setIncidentForm({ ...incidentForm, immediate_actions: event.target.value })}
            rows={2}
          />
          <Textarea
            label="Witnesses (one per line)"
            value={incidentForm.witnesses}
            onChange={(event) => setIncidentForm({ ...incidentForm, witnesses: event.target.value })}
            rows={2}
          />
          <p className="text-xs text-slate-500">
            Major, critical, fatality, environmental and non-minor chemical incidents are automatically
            reportable and require a regulatory body.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIncidentModal(false)}>
              Cancel
            </Button>
            <Button isLoading={busy} onClick={createIncident}>
              Report incident
            </Button>
          </div>
        </div>
      </Modal>

      {/* Investigation */}
      <Modal
        isOpen={!!investigationTarget}
        onClose={() => setInvestigationTarget(null)}
        title="Incident investigation"
        size="lg"
      >
        {investigationTarget && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">{investigationTarget.incident_number}</p>
            <Textarea
              label="Root cause"
              value={investigationForm.root_cause}
              onChange={(event) =>
                setInvestigationForm({ ...investigationForm, root_cause: event.target.value })
              }
              rows={3}
            />
            <Textarea
              label="Investigation notes"
              value={investigationForm.investigation_notes}
              onChange={(event) =>
                setInvestigationForm({ ...investigationForm, investigation_notes: event.target.value })
              }
              rows={3}
            />
            <Textarea
              label="Immediate actions"
              value={investigationForm.immediate_actions}
              onChange={(event) =>
                setInvestigationForm({ ...investigationForm, immediate_actions: event.target.value })
              }
              rows={2}
            />
            <Select
              label="Investigation status"
              value={investigationForm.investigation_status}
              onChange={(event) =>
                setInvestigationForm({ ...investigationForm, investigation_status: event.target.value })
              }
              options={[
                { value: 'in_progress', label: 'In progress' },
                { value: 'completed', label: 'Completed' },
              ]}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setInvestigationTarget(null)}>
                Cancel
              </Button>
              <Button isLoading={busy} onClick={saveInvestigation}>
                Save investigation
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Regulatory report */}
      <Modal isOpen={!!reportTarget} onClose={() => setReportTarget(null)} title="Regulator notification" size="lg">
        {reportTarget && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">{reportTarget.incident_number}</p>
            <Input
              label="Regulatory body"
              value={reportForm.regulatory_body}
              onChange={(event) => setReportForm({ ...reportForm, regulatory_body: event.target.value })}
              placeholder="e.g. Directorate of Industrial Safety"
            />
            <Input
              label="Reference number"
              value={reportForm.regulatory_reference}
              onChange={(event) =>
                setReportForm({ ...reportForm, regulatory_reference: event.target.value })
              }
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReportTarget(null)}>
                Cancel
              </Button>
              <Button isLoading={busy} onClick={submitReport}>
                Record notification
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Action create */}
      <Modal isOpen={actionModal} onClose={() => setActionModal(false)} title="New corrective action" size="lg">
        <div className="space-y-3">
          <Input
            label="Action title"
            value={actionForm.title}
            onChange={(event) => setActionForm({ ...actionForm, title: event.target.value })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Source"
              value={actionForm.source_type}
              onChange={(event) => setActionForm({ ...actionForm, source_type: event.target.value })}
              options={['manual', 'incident', 'hazard', 'inspection', 'permit', 'audit'].map((value) => ({
                value,
                label: pretty(value),
              }))}
            />
            <Input
              label="Source ID (required for linked actions)"
              value={actionForm.source_id}
              onChange={(event) => setActionForm({ ...actionForm, source_id: event.target.value })}
            />
            <Select
              label="Priority"
              value={actionForm.priority}
              onChange={(event) => setActionForm({ ...actionForm, priority: event.target.value })}
              options={ACTION_PRIORITIES.map((value) => ({ value, label: pretty(value) }))}
            />
            <Input
              label="Due date"
              type="date"
              value={actionForm.due_date}
              onChange={(event) => setActionForm({ ...actionForm, due_date: event.target.value })}
            />
            <Input
              label="Assignee user ID (optional)"
              value={actionForm.assigned_to}
              onChange={(event) => setActionForm({ ...actionForm, assigned_to: event.target.value })}
            />
          </div>
          <Textarea
            label="Description"
            value={actionForm.description}
            onChange={(event) => setActionForm({ ...actionForm, description: event.target.value })}
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setActionModal(false)}>
              Cancel
            </Button>
            <Button isLoading={busy} onClick={createAction}>
              Create action
            </Button>
          </div>
        </div>
      </Modal>

      {/* Action complete */}
      <Modal
        isOpen={!!completeTarget}
        onClose={() => setCompleteTarget(null)}
        title="Complete corrective action"
        size="lg"
      >
        {completeTarget && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">{completeTarget.title}</p>
            <Textarea
              label="Completion notes"
              value={completeNotes}
              onChange={(event) => setCompleteNotes(event.target.value)}
              rows={4}
              placeholder="What was done, by whom, and when?"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCompleteTarget(null)}>
                Cancel
              </Button>
              <Button isLoading={busy} onClick={submitComplete}>
                Mark complete
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Action verify */}
      <Modal
        isOpen={!!verifyTarget}
        onClose={() => setVerifyTarget(null)}
        title="Verify action effectiveness"
        size="lg"
      >
        {verifyTarget && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">{verifyTarget.title}</p>
            <Textarea
              label="Effectiveness evidence"
              value={verifyNotes}
              onChange={(event) => setVerifyNotes(event.target.value)}
              rows={4}
              placeholder="Evidence that the control works and the risk is reduced."
            />
            <p className="text-xs text-slate-500">
              The person who completed the action cannot verify it — a second reviewer is required.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setVerifyTarget(null)}>
                Cancel
              </Button>
              <Button isLoading={busy} onClick={submitVerify}>
                Verify action
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Inspection schedule */}
      <Modal
        isOpen={inspectionModal}
        onClose={() => setInspectionModal(false)}
        title="Schedule inspection"
        size="lg"
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Inspection type"
              value={inspectionForm.inspection_type}
              onChange={(event) =>
                setInspectionForm({ ...inspectionForm, inspection_type: event.target.value })
              }
              options={INSPECTION_TYPES.map((value) => ({ value, label: pretty(value) }))}
            />
            <Input
              label="Area"
              value={inspectionForm.area}
              onChange={(event) => setInspectionForm({ ...inspectionForm, area: event.target.value })}
            />
            <Input
              label="Scheduled date"
              type="date"
              value={inspectionForm.scheduled_date}
              onChange={(event) =>
                setInspectionForm({ ...inspectionForm, scheduled_date: event.target.value })
              }
            />
            <Input
              label="Next inspection (optional)"
              type="date"
              value={inspectionForm.next_inspection_date}
              onChange={(event) =>
                setInspectionForm({ ...inspectionForm, next_inspection_date: event.target.value })
              }
            />
          </div>
          <Textarea
            label="Scope / summary"
            value={inspectionForm.summary}
            onChange={(event) => setInspectionForm({ ...inspectionForm, summary: event.target.value })}
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setInspectionModal(false)}>
              Cancel
            </Button>
            <Button isLoading={busy} onClick={createInspection}>
              Schedule
            </Button>
          </div>
        </div>
      </Modal>

      {/* Inspection completion checklist */}
      <Modal
        isOpen={!!completeInspectionTarget}
        onClose={() => setCompleteInspectionTarget(null)}
        title="Complete inspection"
        size="xl"
      >
        {completeInspectionTarget && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              {completeInspectionTarget.inspection_number} · {completeInspectionTarget.area || 'Area not set'}
            </p>
            <div className="space-y-2">
              {completionChecklist.map((item, index) => (
                <div key={index} className="grid gap-2 rounded border border-slate-200 p-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <Input
                      label={index === 0 ? 'Checklist item' : undefined}
                      value={item.label}
                      onChange={(event) => {
                        const next = [...completionChecklist];
                        next[index] = { ...next[index], label: event.target.value };
                        setCompletionChecklist(next);
                      }}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      label={index === 0 ? 'Weight' : undefined}
                      type="number"
                      value={item.weight}
                      onChange={(event) => {
                        const next = [...completionChecklist];
                        next[index] = { ...next[index], weight: Number(event.target.value) || 1 };
                        setCompletionChecklist(next);
                      }}
                    />
                  </div>
                  <label className="flex items-end gap-2 pb-2 text-xs text-slate-600 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={item.compliant}
                      onChange={(event) => {
                        const next = [...completionChecklist];
                        next[index] = { ...next[index], compliant: event.target.checked };
                        setCompletionChecklist(next);
                      }}
                    />
                    Compliant
                  </label>
                  <label className="flex items-end gap-2 pb-2 text-xs text-slate-600 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={item.critical === true}
                      onChange={(event) => {
                        const next = [...completionChecklist];
                        next[index] = { ...next[index], critical: event.target.checked };
                        setCompletionChecklist(next);
                      }}
                    />
                    Critical
                  </label>
                  <div className="flex items-end sm:col-span-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={completionChecklist.length === 1}
                      onClick={() =>
                        setCompletionChecklist(
                          completionChecklist.filter((_, position) => position !== index),
                        )
                      }
                    >
                      ×
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <Button
              size="sm"
              variant="outline"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                setCompletionChecklist([
                  ...completionChecklist,
                  { label: '', weight: 1, compliant: true, critical: false },
                ])
              }
            >
              Add item
            </Button>
            <Textarea
              label="Inspection summary"
              value={completionSummary}
              onChange={(event) => setCompletionSummary(event.target.value)}
              rows={3}
            />
            <p className="text-xs text-slate-500">
              Every failed line raises a corrective action; critical failures are due in 7 days.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCompleteInspectionTarget(null)}>
                Cancel
              </Button>
              <Button isLoading={busy} onClick={submitInspectionCompletion}>
                Score &amp; complete
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Permit create */}
      <Modal isOpen={permitModal} onClose={() => setPermitModal(false)} title="New permit to work" size="xl">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Permit type"
              value={permitForm.permit_type}
              onChange={(event) => {
                const type = event.target.value;
                setPermitForm({
                  ...permitForm,
                  permit_type: type,
                  gas_test_required: ['hot_work', 'confined_space'].includes(type),
                  isolation_required: ['electrical', 'lockout_tagout', 'confined_space'].includes(type),
                });
              }}
              options={PERMIT_TYPES.map((value) => ({ value, label: pretty(value) }))}
            />
            <Input
              label="Title"
              value={permitForm.title}
              onChange={(event) => setPermitForm({ ...permitForm, title: event.target.value })}
            />
            <Input
              label="Location"
              value={permitForm.location}
              onChange={(event) => setPermitForm({ ...permitForm, location: event.target.value })}
            />
            <Input
              label="Contractor"
              value={permitForm.contractor_name}
              onChange={(event) => setPermitForm({ ...permitForm, contractor_name: event.target.value })}
            />
            <Input
              label="Valid from"
              type="datetime-local"
              value={permitForm.valid_from}
              onChange={(event) => setPermitForm({ ...permitForm, valid_from: event.target.value })}
            />
            <Input
              label="Valid to"
              type="datetime-local"
              value={permitForm.valid_to}
              onChange={(event) => setPermitForm({ ...permitForm, valid_to: event.target.value })}
            />
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={permitForm.gas_test_required}
                onChange={(event) =>
                  setPermitForm({ ...permitForm, gas_test_required: event.target.checked })
                }
              />
              Gas test required before activation
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={permitForm.isolation_required}
                onChange={(event) =>
                  setPermitForm({ ...permitForm, isolation_required: event.target.checked })
                }
              />
              Isolation / LOTO required
            </label>
          </div>
          <Textarea
            label="Task description"
            value={permitForm.description}
            onChange={(event) => setPermitForm({ ...permitForm, description: event.target.value })}
            rows={2}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Textarea
              label="Hazards (one per line)"
              value={permitForm.hazards}
              onChange={(event) => setPermitForm({ ...permitForm, hazards: event.target.value })}
              rows={3}
            />
            <Textarea
              label="Precautions (one per line)"
              value={permitForm.precautions}
              onChange={(event) => setPermitForm({ ...permitForm, precautions: event.target.value })}
              rows={3}
            />
            <Textarea
              label="PPE (one per line)"
              value={permitForm.ppe_required}
              onChange={(event) => setPermitForm({ ...permitForm, ppe_required: event.target.value })}
              rows={3}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPermitModal(false)}>
              Cancel
            </Button>
            <Button isLoading={busy} onClick={createPermit}>
              Draft permit
            </Button>
          </div>
        </div>
      </Modal>

      {/* Gas test */}
      <Modal isOpen={!!gasTarget} onClose={() => setGasTarget(null)} title="Record gas test" size="lg">
        {gasTarget && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              {gasTarget.permit_number} · {gasTarget.location}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Oxygen (% vol) — 19.5 to 23.5"
                type="number"
                step="0.1"
                value={gasForm.oxygen_percent}
                onChange={(event) => setGasForm({ ...gasForm, oxygen_percent: event.target.value })}
              />
              <Input
                label="LEL (%) — below 10"
                type="number"
                step="0.1"
                value={gasForm.lel_percent}
                onChange={(event) => setGasForm({ ...gasForm, lel_percent: event.target.value })}
              />
              <Input
                label="H2S (ppm) — below 10"
                type="number"
                step="0.1"
                value={gasForm.h2s_ppm}
                onChange={(event) => setGasForm({ ...gasForm, h2s_ppm: event.target.value })}
              />
              <Input
                label="CO (ppm) — below 35"
                type="number"
                step="0.1"
                value={gasForm.co_ppm}
                onChange={(event) => setGasForm({ ...gasForm, co_ppm: event.target.value })}
              />
            </div>
            <Textarea
              label="Notes"
              value={gasForm.notes}
              onChange={(event) => setGasForm({ ...gasForm, notes: event.target.value })}
              rows={2}
            />
            <p className="text-xs text-slate-500">
              A failed test on an active permit suspends it immediately. Tests are valid for eight hours.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setGasTarget(null)}>
                Cancel
              </Button>
              <Button isLoading={busy} onClick={submitGasTest}>
                Record test
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Conflict view */}
      <Modal isOpen={!!conflictTarget} onClose={() => setConflictTarget(null)} title="Permit conflicts" size="lg">
        {conflictTarget && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-slate-900">{conflictTarget.permit_number}</span>
              <Badge variant={conflictTarget.time_state === 'active' ? 'success' : 'default'}>
                {pretty(conflictTarget.time_state)}
              </Badge>
            </div>
            {conflictTarget.conflicts.length === 0 ? (
              <p className="text-sm text-slate-500">No overlapping or incompatible permits found.</p>
            ) : (
              conflictTarget.conflicts.map((conflict) => (
                <div key={conflict.id} className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">
                  <p className="font-semibold text-slate-900">
                    {conflict.permit_number} · {pretty(conflict.permit_type)}
                  </p>
                  <p className="text-slate-600">{conflict.reason}</p>
                  <Badge variant={tone(conflict.status)}>{pretty(conflict.status)}</Badge>
                </div>
              ))
            )}
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setConflictTarget(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Linked incident actions */}
      <Modal
        isOpen={!!incidentActionsTarget}
        onClose={() => setIncidentActionsTarget(null)}
        title="Linked corrective actions"
        size="lg"
      >
        {incidentActionsTarget && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              {incidentActionsTarget.incident_number} · {pretty(incidentActionsTarget.incident_type)}
            </p>
            {(() => {
              const linked = actions.filter(
                (action) =>
                  action.source_type === 'incident' && action.source_id === incidentActionsTarget.id,
              );
              if (linked.length === 0) {
                return (
                  <p className="text-sm text-slate-500">
                    No corrective actions are linked to this incident yet. Raise one from the
                    Corrective Actions tab with source type Incident and this incident ID.
                  </p>
                );
              }
              return linked.map((action) => (
                <div
                  key={action.id}
                  className="flex items-center justify-between rounded border border-slate-200 p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{action.title}</p>
                    <p className="text-xs text-slate-500">
                      {action.action_number} · due {action.due_date}
                    </p>
                  </div>
                  <div className="text-right">
                    <Badge variant={tone(action.status)}>{pretty(action.status)}</Badge>
                    {action.due?.state === 'overdue' && (
                      <p className="mt-1 text-xs font-semibold text-red-600">
                        {action.due.days_overdue}d overdue
                      </p>
                    )}
                  </div>
                </div>
              ));
            })()}
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setIncidentActionsTarget(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Generic reason modal */}
      <Modal
        isOpen={!!reasonModal}
        onClose={() => setReasonModal(null)}
        title={reasonModal?.title || 'Record decision'}
        size="lg"
      >
        {reasonModal && (
          <div className="space-y-3">
            <Textarea
              label={reasonModal.label}
              value={reasonText}
              onChange={(event) => setReasonText(event.target.value)}
              placeholder={reasonModal.placeholder}
              rows={4}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReasonModal(null)}>
                Cancel
              </Button>
              <Button isLoading={busy} onClick={submitReason}>
                {reasonModal.submitLabel}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
