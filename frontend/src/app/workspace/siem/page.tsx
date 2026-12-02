'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Database,
  FileSearch,
  Fingerprint,
  Lock,
  Plus,
  RefreshCw,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Target,
  Trash2,
  X,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import {
  apiDelete,
  apiGet,
  apiPost,
  apiPut,
  apiErrorMessage,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';

const BASE = '/private/siem';

type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical' | 'emergency';
type EventStatus = 'new' | 'in_progress' | 'investigating' | 'resolved' | 'closed' | 'false_positive';
type AlertStatus = 'open' | 'acknowledged' | 'investigating' | 'suppressed' | 'resolved' | 'closed';
type RuleStatus = 'active' | 'inactive' | 'draft' | 'disabled';
type CaseStatus = 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed';
type IncidentStatus = 'open' | 'investigating' | 'contained' | 'eradicated' | 'recovered' | 'closed';
type VulnerabilityStatus = 'open' | 'in_progress' | 'remediated' | 'accepted_risk' | 'false_positive';
type TabId = 'overview' | 'events' | 'alerts' | 'rules' | 'assets' | 'vulnerabilities' | 'cases' | 'incidents' | 'intel' | 'compliance';

interface SecurityEvent {
  id: string;
  organizationId: string;
  eventType: string;
  severity: Severity;
  status: EventStatus;
  timestamp: string;
  sourceIp?: string;
  destinationIp?: string;
  userId?: string;
  sessionId?: string;
  resourceId?: string;
  action?: string;
  riskScore: number;
  metadata?: Record<string, unknown>;
}

interface Alert {
  id: string;
  organizationId: string;
  eventId: string;
  alertType: string;
  severity: Severity;
  status: AlertStatus;
  title: string;
  description?: string;
  riskScore: number;
  eventCount: number;
  firstEventAt: string;
  lastEventAt: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  notes?: Array<{ id: string; note: string; createdAt: string }>;
}

interface DetectionRule {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  ruleType: string;
  severity: Severity;
  status: RuleStatus;
  condition: Record<string, unknown>;
  actions?: Record<string, unknown>;
  executionCount?: number;
  lastExecutedAt?: string;
}

interface Asset {
  id: string;
  organizationId: string;
  assetType: string;
  criticality: string;
  identifier: string;
  name?: string;
  ipAddress?: string;
  hostname?: string;
  isActive: boolean;
  riskScore: number;
  lastSeenAt?: string;
}

interface Vulnerability {
  id: string;
  organizationId: string;
  assetId: string;
  cveId?: string;
  title: string;
  severity: Severity;
  status: VulnerabilityStatus;
  cvssScore?: number;
  discoveredAt: string;
  remediatedAt?: string;
}

interface CaseRecord {
  id: string;
  organizationId: string;
  caseNumber: string;
  title: string;
  description?: string;
  status: CaseStatus;
  priority: string;
  assigneeId?: string;
  createdAt: string;
  activities?: Array<{ id: string; action: string; details: string; createdAt: string }>;
  evidence?: Array<{ id: string; name: string; type: string; createdAt: string }>;
}

interface Incident {
  id: string;
  organizationId: string;
  incidentNumber: string;
  title: string;
  description?: string;
  severity: Severity;
  status: IncidentStatus;
  detectedAt: string;
  affectedAssets?: string[];
}

interface ThreatIndicator {
  id: string;
  organizationId: string;
  type: string;
  value: string;
  source: string;
  confidence: number;
  isActive: boolean;
  expiresAt?: string;
}

interface ComplianceFramework {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  controls?: Array<{ id: string; controlId: string; name: string; status: string }>;
}

interface DashboardStats {
  summary: {
    events24h: number;
    events7d: number;
    alertsOpen: number;
    alertsCritical: number;
    casesOpen: number;
    incidentsOpen: number;
    vulnsCritical: number;
    vulnsHigh: number;
    assetsAtRisk: number;
  };
  topEventTypes: Array<{ type: string; count: number }>;
  topSourceIps: Array<{ ip: string; count: number }>;
}

const BADGE: Record<string, string> = {
  info: 'bg-sky-50 text-sky-700 border border-sky-200',
  low: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  medium: 'bg-amber-50 text-amber-700 border border-amber-200',
  high: 'bg-orange-50 text-orange-700 border border-orange-200',
  critical: 'bg-rose-50 text-rose-700 border border-rose-200',
  emergency: 'bg-red-100 text-red-800 border border-red-300',
  new: 'bg-sky-50 text-sky-700 border border-sky-200',
  in_progress: 'bg-blue-50 text-blue-700 border border-blue-200',
  investigating: 'bg-violet-50 text-violet-700 border border-violet-200',
  open: 'bg-orange-50 text-orange-700 border border-orange-200',
  acknowledged: 'bg-blue-50 text-blue-700 border border-blue-200',
  suppressed: 'bg-slate-100 text-slate-600 border border-slate-200',
  resolved: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  closed: 'bg-slate-100 text-slate-600 border border-slate-200',
  false_positive: 'bg-slate-100 text-slate-600 border border-slate-200',
  active: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  inactive: 'bg-slate-100 text-slate-600 border border-slate-200',
  draft: 'bg-amber-50 text-amber-700 border border-amber-200',
  disabled: 'bg-slate-100 text-slate-600 border border-slate-200',
  pending: 'bg-amber-50 text-amber-700 border border-amber-200',
  contained: 'bg-blue-50 text-blue-700 border border-blue-200',
  eradicated: 'bg-violet-50 text-violet-700 border border-violet-200',
  recovered: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  in_progress_status: 'bg-blue-50 text-blue-700 border border-blue-200',
  remediated: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  accepted_risk: 'bg-amber-50 text-amber-700 border border-amber-200',
};

const EVENT_TYPES = [
  'login_success', 'login_failure', 'logout', 'password_change', 'mfa_failure',
  'permission_change', 'data_access', 'data_export', 'configuration_change',
  'malware_detected', 'intrusion_detection', 'suspicious_activity',
  'privilege_escalation', 'brute_force', 'ddos', 'policy_violation',
  'file_upload', 'api_abuse', 'anomaly', 'other',
];
const SEVERITIES: Severity[] = ['info', 'low', 'medium', 'high', 'critical', 'emergency'];
const EVENT_STATUSES: EventStatus[] = ['new', 'in_progress', 'investigating', 'resolved', 'closed', 'false_positive'];
const ALERT_STATUSES: AlertStatus[] = ['open', 'acknowledged', 'investigating', 'suppressed', 'resolved', 'closed'];
const INCIDENT_STATUSES: IncidentStatus[] = ['open', 'investigating', 'contained', 'eradicated', 'recovered', 'closed'];
const VULN_STATUSES: VulnerabilityStatus[] = ['open', 'in_progress', 'remediated', 'accepted_risk', 'false_positive'];
const RULE_TYPES = ['threshold', 'frequency', 'correlation', 'anomaly', 'signature', 'ml', 'custom'];

const formatDate = (value?: string) => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
};

const humanize = (value?: string) =>
  value ? value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';

function Badge({ value }: { value?: string }) {
  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 text-[10px] font-medium ${BADGE[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>
      {humanize(value)}
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      {children}
    </label>
  );
}

const inputClass = 'w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-slate-400';

function Dialog({
  title,
  onClose,
  onSubmit,
  busy,
  children,
}: {
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  busy: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          <button type="button" className="text-slate-400 hover:text-slate-700" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-3 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <Button size="sm" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button size="sm" onClick={onSubmit} disabled={busy}>
            {busy ? <RefreshCw className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function SiemPage() {
  const [tab, setTab] = useState<TabId>('overview');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [rules, setRules] = useState<DetectionRule[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [vulns, setVulns] = useState<Vulnerability[]>([]);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [intel, setIntel] = useState<ThreatIndicator[]>([]);
  const [frameworks, setFrameworks] = useState<ComplianceFramework[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [noteText, setNoteText] = useState('');
  const [batchText, setBatchText] = useState('');

  const [eventForm, setEventForm] = useState({ eventType: EVENT_TYPES[0], severity: 'medium', sourceIp: '', action: '', riskNote: '' });
  const [ruleForm, setRuleForm] = useState({ name: '', description: '', ruleType: RULE_TYPES[0], severity: 'high', condition: '{}' });
  const [assetForm, setAssetForm] = useState({ assetType: 'server', criticality: 'high', identifier: '', name: '', ipAddress: '' });
  const [vulnForm, setVulnForm] = useState({ assetId: '', title: '', severity: 'high', cveId: '', cvssScore: '' });
  const [caseForm, setCaseForm] = useState({ title: '', description: '', priority: 'medium' });
  const [incidentForm, setIncidentForm] = useState({ title: '', description: '', severity: 'critical' });
  const [intelForm, setIntelForm] = useState({ type: 'IP_REPUTATION', value: '', source: 'manual', confidence: '80' });
  const [frameworkForm, setFrameworkForm] = useState({ name: '', description: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: '1', limit: '50' });
      if (severityFilter !== 'all') params.set('severity', severityFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const [statsRes, eventsRes, alertsRes, rulesRes, assetsRes, vulnsRes, casesRes, incidentsRes, intelRes, frameworksRes] =
        await Promise.allSettled([
          apiGet<DashboardStats>(`${BASE}/dashboard`),
          apiGet<{ data: SecurityEvent[] }>(`${BASE}/events?${params}`),
          apiGet<{ data: Alert[] }>(`${BASE}/alerts?${params}`),
          apiGet<DetectionRule[]>(`${BASE}/rules`),
          apiGet<Asset[]>(`${BASE}/assets`),
          apiGet<{ data: Vulnerability[] }>(`${BASE}/vulnerabilities`),
          apiGet<{ data: CaseRecord[] }>(`${BASE}/cases`),
          apiGet<{ data: Incident[] }>(`${BASE}/incidents`),
          apiGet<ThreatIndicator[]>(`${BASE}/threat-intel`),
          apiGet<ComplianceFramework[]>(`${BASE}/compliance/frameworks`),
        ]);
      const value = <T,>(r: PromiseSettledResult<T>): T | null => (r.status === 'fulfilled' ? r.value : null);
      setStats(value(statsRes));
      setEvents(value(eventsRes)?.data ?? []);
      setAlerts(value(alertsRes)?.data ?? []);
      setRules(value(rulesRes) ?? []);
      setAssets(value(assetsRes) ?? []);
      setVulns(value(vulnsRes)?.data ?? []);
      setCases(value(casesRes)?.data ?? []);
      setIncidents(value(incidentsRes)?.data ?? []);
      setIntel(value(intelRes) ?? []);
      setFrameworks(value(frameworksRes) ?? []);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load the security workspace.'));
    } finally {
      setLoading(false);
    }
  }, [severityFilter, statusFilter]);

  useEffect(() => { void load(); }, [load]);

  const runAction = async (id: string, work: () => Promise<unknown>, success: string) => {
    setBusyId(id);
    try {
      await work();
      toast.success(success);
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Action failed'));
    } finally {
      setBusyId(null);
    }
  };

  const submitCreate = async () => {
    setCreateBusy(true);
    try {
      if (tab === 'events') {
        await apiPost(`${BASE}/events`, {
          eventType: eventForm.eventType,
          severity: eventForm.severity,
          timestamp: new Date().toISOString(),
          sourceIp: eventForm.sourceIp || undefined,
          action: eventForm.action || undefined,
          metadata: eventForm.riskNote ? { note: eventForm.riskNote } : undefined,
        });
      } else if (tab === 'rules') {
        await apiPost(`${BASE}/rules`, {
          name: ruleForm.name,
          description: ruleForm.description || undefined,
          ruleType: ruleForm.ruleType,
          severity: ruleForm.severity,
          condition: JSON.parse(ruleForm.condition),
        });
      } else if (tab === 'assets') {
        await apiPost(`${BASE}/assets`, {
          assetType: assetForm.assetType,
          criticality: assetForm.criticality,
          identifier: assetForm.identifier,
          name: assetForm.name || undefined,
          ipAddress: assetForm.ipAddress || undefined,
        });
      } else if (tab === 'vulnerabilities') {
        await apiPost(`${BASE}/vulnerabilities`, {
          assetId: vulnForm.assetId,
          title: vulnForm.title,
          severity: vulnForm.severity,
          cveId: vulnForm.cveId || undefined,
          cvssScore: vulnForm.cvssScore ? Number(vulnForm.cvssScore) : undefined,
        });
      } else if (tab === 'cases') {
        await apiPost(`${BASE}/cases`, {
          title: caseForm.title,
          description: caseForm.description || undefined,
          priority: caseForm.priority,
        });
      } else if (tab === 'incidents') {
        await apiPost(`${BASE}/incidents`, {
          title: incidentForm.title,
          description: incidentForm.description || undefined,
          severity: incidentForm.severity,
        });
      } else if (tab === 'intel') {
        await apiPost(`${BASE}/threat-intel`, {
          type: intelForm.type,
          value: intelForm.value,
          source: intelForm.source,
          confidence: Number(intelForm.confidence),
        });
      } else if (tab === 'compliance') {
        await apiPost(`${BASE}/compliance/frameworks`, {
          name: frameworkForm.name,
          description: frameworkForm.description || undefined,
        });
      }
      toast.success('Created successfully');
      setCreateOpen(false);
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not save record'));
    } finally {
      setCreateBusy(false);
    }
  };

  const tabs = useMemo(() => [
    { id: 'overview', label: 'Overview' },
    { id: 'events', label: 'Events', count: events.length },
    { id: 'alerts', label: 'Alerts', count: alerts.length },
    { id: 'rules', label: 'Detection Rules', count: rules.length },
    { id: 'assets', label: 'Assets', count: assets.length },
    { id: 'vulnerabilities', label: 'Vulnerabilities', count: vulns.length },
    { id: 'cases', label: 'Cases', count: cases.length },
    { id: 'incidents', label: 'Incidents', count: incidents.length },
    { id: 'intel', label: 'Threat Intel', count: intel.length },
    { id: 'compliance', label: 'Compliance', count: frameworks.length },
  ], [events.length, alerts.length, rules.length, assets.length, vulns.length, cases.length, incidents.length, intel.length, frameworks.length]);

  const canCreate = ['events', 'rules', 'assets', 'vulnerabilities', 'cases', 'incidents', 'intel', 'compliance'].includes(tab);

  const empty = (message: string) => (
    <div className="rounded-lg border border-dashed border-slate-200 bg-white px-4 py-12 text-center">
      <ShieldCheck className="mx-auto h-8 w-8 text-slate-300" />
      <p className="mt-3 text-sm font-medium text-slate-700">{message}</p>
      <p className="mt-1 text-xs text-slate-400">Try a different filter, refresh, or create a new record.</p>
      {canCreate && (
        <Button size="sm" className="mt-4" onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>
          Create
        </Button>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Security Operations Center</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Ingest and correlate security events, triage alerts with detection rules,
            investigate cases and incidents, track assets and vulnerabilities, and
            prove compliance coverage.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
          {canCreate && (
            <Button size="sm" onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>
              New {tab === 'vulnerabilities' ? 'Vulnerability' : tab === 'intel' ? 'Indicator' : tab.replace(/s$/, '')}
            </Button>
          )}
        </div>
      </header>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((n) => <Skeleton key={n} variant="card" />)}
        </div>
      ) : (
        <>
          {tab === 'overview' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Events (24h)', value: stats?.summary.events24h ?? 0, icon: Activity, tone: 'text-sky-600' },
                  { label: 'Events (7d)', value: stats?.summary.events7d ?? 0, icon: Clock, tone: 'text-slate-600' },
                  { label: 'Open alerts', value: stats?.summary.alertsOpen ?? 0, icon: AlertTriangle, tone: 'text-orange-600' },
                  { label: 'Critical alerts', value: stats?.summary.alertsCritical ?? 0, icon: ShieldAlert, tone: 'text-rose-600' },
                  { label: 'Open cases', value: stats?.summary.casesOpen ?? 0, icon: ClipboardList, tone: 'text-violet-600' },
                  { label: 'Open incidents', value: stats?.summary.incidentsOpen ?? 0, icon: Fingerprint, tone: 'text-red-600' },
                  { label: 'Critical vulns', value: stats?.summary.vulnsCritical ?? 0, icon: Lock, tone: 'text-rose-600' },
                  { label: 'Assets at risk', value: stats?.summary.assetsAtRisk ?? 0, icon: Server, tone: 'text-amber-600' },
                ].map((s) => (
                  <Card key={s.label}>
                    <CardContent className="flex items-center justify-between p-4">
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{s.label}</p>
                        <p className="mt-1 text-2xl font-semibold text-slate-900">{s.value}</p>
                      </div>
                      <s.icon className={`h-6 w-6 ${s.tone}`} />
                    </CardContent>
                  </Card>
                ))}
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                <Card>
                  <CardHeader className="p-4"><CardTitle className="text-sm">Top event types (24h)</CardTitle></CardHeader>
                  <CardContent className="p-4 pt-0">
                    {(stats?.topEventTypes ?? []).length === 0 ? <p className="text-xs text-slate-400">No events recorded in the last 24 hours.</p> : (
                      <div className="space-y-2">
                        {(stats?.topEventTypes ?? []).map((row) => (
                          <div key={row.type} className="flex items-center justify-between text-xs">
                            <span className="text-slate-600">{humanize(row.type)}</span>
                            <span className="font-semibold text-slate-900">{row.count}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="p-4"><CardTitle className="text-sm">Top source IPs (24h)</CardTitle></CardHeader>
                  <CardContent className="p-4 pt-0">
                    {(stats?.topSourceIps ?? []).length === 0 ? <p className="text-xs text-slate-400">No source IP data available.</p> : (
                      <div className="space-y-2">
                        {(stats?.topSourceIps ?? []).map((row) => (
                          <div key={row.ip} className="flex items-center justify-between font-mono text-xs">
                            <span className="text-slate-600">{row.ip}</span>
                            <span className="font-semibold text-slate-900">{row.count}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {(tab === 'events' || tab === 'alerts') && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <select className={inputClass + ' w-auto'} value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
                  <option value="all">All severities</option>
                  {SEVERITIES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                </select>
                <select className={inputClass + ' w-auto'} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">All statuses</option>
                  {(tab === 'events' ? EVENT_STATUSES : ALERT_STATUSES).map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                </select>
                {tab === 'events' && (
                  <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>Ingest event</Button>
                )}
              </div>

              {tab === 'events' ? (
                events.length === 0 ? empty('No security events match these filters.') : (
                  <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {events.map((event) => (
                      <article key={event.id} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-slate-50">
                        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelected(event)}>
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <Badge value={event.severity} /><Badge value={event.status} />
                            <span className="text-[10px] text-slate-400">Risk {event.riskScore}</span>
                          </div>
                          <h3 className="text-sm font-semibold text-slate-900">{humanize(event.eventType)}</h3>
                          <p className="mt-1 text-xs text-slate-500">
                            {event.sourceIp || 'unknown source'} {event.action ? `· ${event.action}` : ''} · {formatDate(event.timestamp)}
                          </p>
                        </button>
                        <div className="flex items-center gap-2">
                          {EVENT_STATUSES.filter((s) => s !== event.status).slice(0, 3).map((s) => (
                            <Button key={s} size="sm" variant="outline" disabled={busyId === event.id}
                              onClick={() => void runAction(event.id, () => apiPut(`${BASE}/events/${event.id}/status`, { status: s }), `Event marked ${humanize(s)}`)}>
                              {humanize(s)}
                            </Button>
                          ))}
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        </div>
                      </article>
                    ))}
                  </div>
                )
              ) : alerts.length === 0 ? empty('No alerts match these filters.') : (
                <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {alerts.map((alert) => (
                    <article key={alert.id} className="p-4 hover:bg-slate-50">
                      <button type="button" className="flex w-full flex-wrap items-start justify-between gap-3 text-left" onClick={() => setSelected(alert)}>
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <Badge value={alert.severity} /><Badge value={alert.status} />
                            <span className="text-[10px] text-slate-400">{alert.eventCount} events</span>
                          </div>
                          <h3 className="text-sm font-semibold text-slate-900">{alert.title}</h3>
                          <p className="mt-1 text-xs text-slate-500">{alert.description || humanize(alert.alertType)} · {formatDate(alert.lastEventAt)}</p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </button>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {ALERT_STATUSES.filter((s) => s !== alert.status).map((s) => (
                          <Button key={s} size="sm" variant="outline" disabled={busyId === alert.id}
                            onClick={() => void runAction(alert.id, () => apiPut(`${BASE}/alerts/${alert.id}/status`, { status: s }), `Alert ${humanize(s)}`)}>
                            {humanize(s)}
                          </Button>
                        ))}
                        <Button size="sm" variant="outline" disabled={busyId === alert.id}
                          onClick={() => { setSelected(alert); setNoteText(''); }} leftIcon={<FileSearch className="h-3.5 w-3.5" />}>
                          Investigate
                        </Button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'rules' && (
            rules.length === 0 ? empty('No detection rules yet.') : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {rules.map((rule) => (
                  <article key={rule.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelected(rule)}>
                      <div className="mb-1 flex flex-wrap items-center gap-2"><Badge value={rule.status} /><Badge value={rule.severity} /><span className="text-[10px] text-slate-400">{humanize(rule.ruleType)}</span></div>
                      <h3 className="text-sm font-semibold text-slate-900">{rule.name}</h3>
                      <p className="mt-1 text-xs text-slate-500">{rule.description || 'No description'}</p>
                    </button>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-400">{rule.executionCount ?? 0} runs</span>
                      <Button size="sm" variant="outline" disabled={busyId === rule.id}
                        onClick={() => void runAction(rule.id, () => apiPut(`${BASE}/rules/${rule.id}`, { status: rule.status === 'active' ? 'inactive' : 'active' }), 'Rule toggled')}>
                        {rule.status === 'active' ? 'Disable' : 'Enable'}
                      </Button>
                      <Button size="sm" variant="outline" disabled={busyId === rule.id}
                        onClick={() => void runAction(rule.id, () => apiDelete(`${BASE}/rules/${rule.id}`), 'Rule deleted')}
                        leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Delete</Button>
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {tab === 'assets' && (
            assets.length === 0 ? empty('No assets registered yet.') : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {assets.map((asset) => (
                  <article key={asset.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelected(asset)}>
                      <div className="mb-1 flex flex-wrap items-center gap-2"><Badge value={asset.criticality} /><span className="text-[10px] text-slate-400">{humanize(asset.assetType)}</span></div>
                      <h3 className="text-sm font-semibold text-slate-900">{asset.identifier}</h3>
                      <p className="mt-1 text-xs text-slate-500">{asset.name || asset.hostname || asset.ipAddress || 'No details'} · last seen {formatDate(asset.lastSeenAt)}</p>
                    </button>
                    <div className="flex items-center gap-3">
                      <span className={`text-xs font-semibold ${asset.riskScore >= 50 ? 'text-rose-600' : 'text-emerald-600'}`}>Risk {asset.riskScore}</span>
                      <Button size="sm" variant="outline" disabled={busyId === asset.id}
                        onClick={() => void runAction(asset.id, () => apiPost(`${BASE}/assets`, { ...asset, id: undefined }), 'Asset refreshed').catch(() => undefined)}>
                        Refresh
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {tab === 'vulnerabilities' && (
            vulns.length === 0 ? empty('No vulnerabilities recorded yet.') : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {vulns.map((vuln) => (
                  <article key={vuln.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelected(vuln)}>
                      <div className="mb-1 flex flex-wrap items-center gap-2"><Badge value={vuln.severity} /><Badge value={vuln.status} />{vuln.cveId && <span className="font-mono text-[10px] text-slate-400">{vuln.cveId}</span>}</div>
                      <h3 className="text-sm font-semibold text-slate-900">{vuln.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">Discovered {formatDate(vuln.discoveredAt)} · asset {vuln.assetId.slice(0, 8)}</p>
                    </button>
                    <div className="flex flex-wrap gap-2">
                      {VULN_STATUSES.filter((s) => s !== vuln.status).map((s) => (
                        <Button key={s} size="sm" variant="outline" disabled={busyId === vuln.id}
                          onClick={() => void runAction(vuln.id, () => apiPut(`${BASE}/vulnerabilities/${vuln.id}/status`, { status: s }), `Vulnerability ${humanize(s)}`)}>
                          {humanize(s)}
                        </Button>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {tab === 'cases' && (
            cases.length === 0 ? empty('No investigation cases yet.') : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {cases.map((item) => (
                  <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelected(item)}>
                      <div className="mb-1 flex flex-wrap items-center gap-2"><Badge value={item.status} /><span className="text-[10px] text-slate-400">{humanize(item.priority)} priority</span></div>
                      <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">{item.caseNumber} · {formatDate(item.createdAt)}</p>
                    </button>
                    <div className="flex flex-wrap gap-2">
                      {(['in_progress', 'resolved', 'closed'] as const).filter((s) => s !== item.status).map((s) => (
                        <Button key={s} size="sm" variant="outline" disabled={busyId === item.id}
                          onClick={() => void runAction(item.id, () => apiPut(`${BASE}/cases/${item.id}`, { status: s }), `Case ${humanize(s)}`)}>
                          {humanize(s)}
                        </Button>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {tab === 'incidents' && (
            incidents.length === 0 ? empty('No security incidents yet.') : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {incidents.map((incident) => (
                  <article key={incident.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelected(incident)}>
                      <div className="mb-1 flex flex-wrap items-center gap-2"><Badge value={incident.severity} /><Badge value={incident.status} /></div>
                      <h3 className="text-sm font-semibold text-slate-900">{incident.title}</h3>
                      <p className="mt-1 text-xs text-slate-500">{incident.incidentNumber} · detected {formatDate(incident.detectedAt)}</p>
                    </button>
                    <div className="flex flex-wrap gap-2">
                      {INCIDENT_STATUSES.filter((s) => s !== incident.status).map((s) => (
                        <Button key={s} size="sm" variant="outline" disabled={busyId === incident.id}
                          onClick={() => void runAction(incident.id, () => apiPut(`${BASE}/incidents/${incident.id}/status`, { status: s }), `Incident ${humanize(s)}`)}>
                          {humanize(s)}
                        </Button>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {tab === 'intel' && (
            intel.length === 0 ? empty('No threat indicators yet.') : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {intel.map((item) => (
                  <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-2"><Badge value={item.isActive ? 'active' : 'inactive'} /><span className="text-[10px] text-slate-400">{humanize(item.type)}</span></div>
                      <h3 className="break-all font-mono text-sm font-semibold text-slate-900">{item.value}</h3>
                      <p className="mt-1 text-xs text-slate-500">Source {humanize(item.source)} · confidence {item.confidence}% · expires {formatDate(item.expiresAt)}</p>
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {tab === 'compliance' && (
            frameworks.length === 0 ? empty('No compliance frameworks yet.') : (
              <div className="grid gap-3 lg:grid-cols-2">
                {frameworks.map((framework) => (
                  <Card key={framework.id}>
                    <CardHeader className="p-4"><CardTitle className="text-sm">{framework.name}</CardTitle></CardHeader>
                    <CardContent className="p-4 pt-0">
                      <p className="text-xs text-slate-500">{framework.description || 'No description'}</p>
                      <p className="mt-2 text-[11px] text-slate-400">{framework.controls?.length ?? 0} controls mapped</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )
          )}
        </>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/40 backdrop-blur-sm" onClick={() => setSelected(null)}>
          <div className="h-full w-full max-w-lg overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Record detail</p>
                <h2 className="mt-1 text-base font-semibold text-slate-900">{selected.title || selected.name || selected.identifier || humanize(selected.eventType) || selected.value || 'Details'}</h2>
              </div>
              <button type="button" className="text-slate-400 hover:text-slate-700" onClick={() => setSelected(null)} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
              {Object.entries(selected)
                .filter(([key, value]) => !key.startsWith('_') && value !== null && typeof value !== 'object')
                .map(([key, value]) => (
                  <div key={key} className="flex flex-wrap justify-between gap-2 border-b border-slate-200 py-1 text-xs last:border-0">
                    <span className="text-slate-500">{humanize(key)}</span>
                    <span className="max-w-[60%] break-all font-medium text-slate-800">{String(value)}</span>
                  </div>
                ))}
            </div>

            {Array.isArray(selected.notes) && (
              <div className="mt-4">
                <h3 className="text-xs font-semibold text-slate-700">Investigation notes</h3>
                <div className="mt-2 space-y-2">
                  {selected.notes.map((note: any) => (
                    <div key={note.id} className="rounded border border-slate-200 p-2 text-xs">
                      <p className="text-slate-700">{note.note}</p>
                      <p className="mt-1 text-[10px] text-slate-400">{formatDate(note.createdAt)}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <input className={inputClass} placeholder="Add an investigation note" value={noteText} onChange={(e) => setNoteText(e.target.value)} />
                  <Button size="sm" disabled={!noteText.trim() || busyId === selected.id}
                    onClick={() => void runAction(selected.id, () => apiPost(`${BASE}/alerts/${selected.id}/notes`, { note: noteText }), 'Note added').then(() => setNoteText(''))}>
                    Add
                  </Button>
                </div>
              </div>
            )}

            {Array.isArray(selected.activities) && (
              <div className="mt-4">
                <h3 className="text-xs font-semibold text-slate-700">Case activity</h3>
                <div className="mt-2 space-y-2">
                  {selected.activities.map((activity: any) => (
                    <div key={activity.id} className="rounded border border-slate-200 p-2 text-xs">
                      <p className="font-medium text-slate-700">{humanize(activity.action)}</p>
                      <p className="mt-1 text-slate-500">{activity.details}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {createOpen && (
        <Dialog title={`New ${tab.replace(/s$/, '')}`} onClose={() => setCreateOpen(false)} onSubmit={() => void submitCreate()} busy={createBusy}>
          {tab === 'events' && (
            <>
              <Field label="Event type"><select className={inputClass} value={eventForm.eventType} onChange={(e) => setEventForm({ ...eventForm, eventType: e.target.value })}>{EVENT_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
              <Field label="Severity"><select className={inputClass} value={eventForm.severity} onChange={(e) => setEventForm({ ...eventForm, severity: e.target.value })}>{SEVERITIES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</select></Field>
              <Field label="Source IP"><input className={inputClass} placeholder="203.0.113.10" value={eventForm.sourceIp} onChange={(e) => setEventForm({ ...eventForm, sourceIp: e.target.value })} /></Field>
              <Field label="Action"><input className={inputClass} placeholder="login, export, update…" value={eventForm.action} onChange={(e) => setEventForm({ ...eventForm, action: e.target.value })} /></Field>
              <Field label="Note"><input className={inputClass} value={eventForm.riskNote} onChange={(e) => setEventForm({ ...eventForm, riskNote: e.target.value })} /></Field>
            </>
          )}
          {tab === 'rules' && (
            <>
              <Field label="Rule name"><input className={inputClass} value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} /></Field>
              <Field label="Description"><input className={inputClass} value={ruleForm.description} onChange={(e) => setRuleForm({ ...ruleForm, description: e.target.value })} /></Field>
              <Field label="Rule type"><select className={inputClass} value={ruleForm.ruleType} onChange={(e) => setRuleForm({ ...ruleForm, ruleType: e.target.value })}>{RULE_TYPES.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
              <Field label="Severity"><select className={inputClass} value={ruleForm.severity} onChange={(e) => setRuleForm({ ...ruleForm, severity: e.target.value })}>{SEVERITIES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</select></Field>
              <Field label="Condition (JSON)"><textarea className={inputClass + ' h-24 font-mono text-xs'} value={ruleForm.condition} onChange={(e) => setRuleForm({ ...ruleForm, condition: e.target.value })} /></Field>
            </>
          )}
          {tab === 'assets' && (
            <>
              <Field label="Identifier"><input className={inputClass} value={assetForm.identifier} onChange={(e) => setAssetForm({ ...assetForm, identifier: e.target.value })} /></Field>
              <Field label="Name"><input className={inputClass} value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} /></Field>
              <Field label="Asset type"><select className={inputClass} value={assetForm.assetType} onChange={(e) => setAssetForm({ ...assetForm, assetType: e.target.value })}>{['server', 'workstation', 'mobile', 'network_device', 'cloud_instance', 'database', 'application', 'iot_device', 'other'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
              <Field label="Criticality"><select className={inputClass} value={assetForm.criticality} onChange={(e) => setAssetForm({ ...assetForm, criticality: e.target.value })}>{['low', 'medium', 'high', 'critical'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
              <Field label="IP address"><input className={inputClass} value={assetForm.ipAddress} onChange={(e) => setAssetForm({ ...assetForm, ipAddress: e.target.value })} /></Field>
            </>
          )}
          {tab === 'vulnerabilities' && (
            <>
              <Field label="Asset ID"><select className={inputClass} value={vulnForm.assetId} onChange={(e) => setVulnForm({ ...vulnForm, assetId: e.target.value })}><option value="">Select an asset</option>{assets.map((a) => <option key={a.id} value={a.id}>{a.identifier}</option>)}</select></Field>
              <Field label="Title"><input className={inputClass} value={vulnForm.title} onChange={(e) => setVulnForm({ ...vulnForm, title: e.target.value })} /></Field>
              <Field label="Severity"><select className={inputClass} value={vulnForm.severity} onChange={(e) => setVulnForm({ ...vulnForm, severity: e.target.value })}>{SEVERITIES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</select></Field>
              <Field label="CVE ID"><input className={inputClass} placeholder="CVE-2026-0001" value={vulnForm.cveId} onChange={(e) => setVulnForm({ ...vulnForm, cveId: e.target.value })} /></Field>
              <Field label="CVSS score"><input className={inputClass} type="number" step="0.1" min="0" max="10" value={vulnForm.cvssScore} onChange={(e) => setVulnForm({ ...vulnForm, cvssScore: e.target.value })} /></Field>
            </>
          )}
          {tab === 'cases' && (
            <>
              <Field label="Title"><input className={inputClass} value={caseForm.title} onChange={(e) => setCaseForm({ ...caseForm, title: e.target.value })} /></Field>
              <Field label="Description"><textarea className={inputClass + ' h-24'} value={caseForm.description} onChange={(e) => setCaseForm({ ...caseForm, description: e.target.value })} /></Field>
              <Field label="Priority"><select className={inputClass} value={caseForm.priority} onChange={(e) => setCaseForm({ ...caseForm, priority: e.target.value })}>{['low', 'medium', 'high', 'critical'].map((p) => <option key={p} value={p}>{humanize(p)}</option>)}</select></Field>
            </>
          )}
          {tab === 'incidents' && (
            <>
              <Field label="Title"><input className={inputClass} value={incidentForm.title} onChange={(e) => setIncidentForm({ ...incidentForm, title: e.target.value })} /></Field>
              <Field label="Description"><textarea className={inputClass + ' h-24'} value={incidentForm.description} onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })} /></Field>
              <Field label="Severity"><select className={inputClass} value={incidentForm.severity} onChange={(e) => setIncidentForm({ ...incidentForm, severity: e.target.value })}>{SEVERITIES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</select></Field>
            </>
          )}
          {tab === 'intel' && (
            <>
              <Field label="Indicator type"><select className={inputClass} value={intelForm.type} onChange={(e) => setIntelForm({ ...intelForm, type: e.target.value })}>{['IP_REPUTATION', 'DOMAIN_REPUTATION', 'FILE_HASH', 'URL_REPUTATION', 'MALWARE_FAMILY', 'ACTOR_GROUP', 'CAMPAIGN'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
              <Field label="Value"><input className={inputClass} value={intelForm.value} onChange={(e) => setIntelForm({ ...intelForm, value: e.target.value })} /></Field>
              <Field label="Source"><input className={inputClass} value={intelForm.source} onChange={(e) => setIntelForm({ ...intelForm, source: e.target.value })} /></Field>
              <Field label="Confidence"><input className={inputClass} type="number" min="0" max="100" value={intelForm.confidence} onChange={(e) => setIntelForm({ ...intelForm, confidence: e.target.value })} /></Field>
            </>
          )}
          {tab === 'compliance' && (
            <>
              <Field label="Framework name"><input className={inputClass} value={frameworkForm.name} onChange={(e) => setFrameworkForm({ ...frameworkForm, name: e.target.value })} /></Field>
              <Field label="Description"><input className={inputClass} value={frameworkForm.description} onChange={(e) => setFrameworkForm({ ...frameworkForm, description: e.target.value })} /></Field>
            </>
          )}
          {tab === 'events' && (
            <Field label="Batch ingest (JSON array of events)">
              <textarea className={inputClass + ' h-28 font-mono text-xs'} placeholder='[{"eventType":"login_failure","timestamp":"2026-01-01T00:00:00Z"}]' value={batchText} onChange={(e) => setBatchText(e.target.value)} />
            </Field>
          )}
          {tab === 'events' && batchText.trim() && (
            <Button size="sm" variant="outline" disabled={createBusy}
              onClick={() => void runAction('batch', async () => {
                const events = JSON.parse(batchText) as unknown[];
                await apiPost(`${BASE}/events/batch`, { events });
                setBatchText('');
                setCreateOpen(false);
              }, `${JSON.parse(batchText).length} events ingested`)}>
              Ingest batch
            </Button>
          )}
        </Dialog>
      )}

      <p className="text-[11px] text-slate-400">
        Detection rules evaluate each ingested event in real time. Alerts group repeated events from the
        same rule, and investigations preserve a timeline of every status transition and analyst note.
      </p>
    </div>
  );
}
