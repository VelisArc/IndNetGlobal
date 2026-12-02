'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Brain,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Database,
  Download,
  Edit,
  ExternalLink,
  Filter,
  Loader2,
  Maximize2,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Shield,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  TrendingDown,
  Users,
  Zap,
  FileText,
  LineChart,
  PieChart,
  Table,
  Gauge,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiPut, apiDelete, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const BASE = '/private/analytics-engine';
const orgId = () => (typeof window !== 'undefined' ? localStorage.getItem('organization_id') ?? '' : '');

type TabId = 'dashboards' | 'metrics' | 'alerts' | 'reports' | 'queries' | 'lineage' | 'anomalies' | 'ml-models' | 'exports';

interface DataSource {
  id: string;
  name: string;
  description?: string;
  type: string;
  status: string;
  syncIntervalMinutes: number;
  lastSyncedAt?: string;
  nextSyncAt?: string;
  createdAt: string;
}

interface Metric {
  id: string;
  name: string;
  description?: string;
  type: string;
  unit: string;
  isActive: boolean;
  isSystem: boolean;
  dataSourceId?: string;
  createdAt: string;
}

interface AlertRule {
  id: string;
  name: string;
  description?: string;
  severity: string;
  conditionType: string;
  status: string;
  metricId: string;
  triggerCount: number;
  lastEvaluatedAt?: string;
  lastTriggeredAt?: string;
  createdAt: string;
}

interface Alert {
  id: string;
  ruleId: string;
  metricId: string;
  severity: string;
  status: string;
  title: string;
  message?: string;
  currentValue: number;
  thresholdValue?: number;
  acknowledgedById?: string;
  acknowledgedAt?: string;
  resolvedById?: string;
  resolvedAt?: string;
  createdAt: string;
}

interface Dashboard {
  id: string;
  name: string;
  description?: string;
  status: string;
  layout: Record<string, any>;
  viewCount: number;
  lastViewedAt?: string;
  createdAt: string;
  widgets?: DashboardWidget[];
}

interface DashboardWidget {
  id: string;
  title: string;
  type: string;
  configuration: Record<string, any>;
  order: number;
}

interface Report {
  id: string;
  name: string;
  description?: string;
  status: string;
  definition: Record<string, any>;
  schedule?: string;
  lastGeneratedAt?: string;
  nextGenerationAt?: string;
  generationCount: number;
  createdAt: string;
}

interface Query {
  id: string;
  name: string;
  query: string;
  status: string;
  executionTimeMs: number;
  rowsReturned: number;
  createdAt: string;
}

interface Anomaly {
  id: string;
  metricId: string;
  detectedAt: string;
  expectedValue: number;
  actualValue: number;
  deviationScore: number;
  type: string;
  createdAt: string;
}

interface MLModel {
  id: string;
  name: string;
  description?: string;
  type: string;
  status: string;
  version?: string;
  metrics?: Record<string, any>;
  trainedAt?: string;
  createdAt: string;
}

interface Export {
  id: string;
  name: string;
  format: string;
  status: string;
  rowsExported: number;
  fileSizeBytes: number;
  fileUrl?: string;
  expiresAt?: string;
  createdAt: string;
}

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  inactive: 'bg-slate-100 text-slate-600 border border-slate-200',
  error: 'bg-rose-50 text-rose-700 border border-rose-200',
  syncing: 'bg-blue-50 text-blue-700 border border-blue-200',
  draft: 'bg-amber-50 text-amber-700 border border-amber-200',
  published: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  archived: 'bg-slate-100 text-slate-600 border border-slate-200',
  paused: 'bg-amber-50 text-amber-700 border border-amber-200',
  running: 'bg-blue-50 text-blue-700 border border-blue-200',
  completed: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  failed: 'bg-rose-50 text-rose-700 border border-rose-200',
  pending: 'bg-sky-50 text-sky-700 border border-sky-200',
  cancelled: 'bg-slate-100 text-slate-600 border border-slate-200',
  acknowledged: 'bg-blue-50 text-blue-700 border border-blue-200',
  resolved: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  suppressed: 'bg-amber-50 text-amber-700 border border-amber-200',
  trained: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  training: 'bg-blue-50 text-blue-700 border border-blue-200',
  deployed: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  expired: 'bg-slate-100 text-slate-600 border border-slate-200',
};

const SEVERITY_STYLES: Record<string, string> = {
  critical: 'bg-rose-50 text-rose-700 border border-rose-200',
  emergency: 'bg-rose-50 text-rose-700 border border-rose-200',
  high: 'bg-orange-50 text-orange-700 border border-orange-200',
  warning: 'bg-amber-50 text-amber-700 border border-amber-200',
  medium: 'bg-amber-50 text-amber-700 border border-amber-200',
  low: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  info: 'bg-sky-50 text-sky-700 border border-sky-200',
};

const humanize = (v?: string) => v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';
const formatDate = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(); };
const formatDateTime = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(); };
const money = (v?: number) => `$${(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const percent = (v?: number) => `${(v ?? 0).toFixed(1)}%`;

function StatusBadge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLES[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{humanize(value)}</span>;
}

function SeverityBadge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${SEVERITY_STYLES[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{humanize(value)}</span>;
}

function KPICard({ title, value, change, icon: Icon, trend }: { title: string; value: string | number; change?: { value: number; label: string }; icon: React.ComponentType<{ className?: string }>; trend?: 'up' | 'down' | 'neutral' }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">{title}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
            {change && (
              <div className="mt-2 flex items-center gap-1">
                <span className={`text-sm font-medium ${trend === 'up' ? 'text-emerald-600' : trend === 'down' ? 'text-rose-600' : 'text-slate-500'}`}>
                  {trend === 'up' ? <TrendingUp className="h-3.5 w-3.5" /> : trend === 'down' ? <TrendingDown className="h-3.5 w-3.5" /> : <Activity className="h-3.5 w-3.5" />}
                  {change.value >= 0 ? '+' : ''}{change.value.toFixed(1)}% {change.label}
                </span>
              </div>
            )}
          </div>
          <div className="p-2 rounded-lg bg-slate-100"><Icon className="h-5 w-5 text-slate-600" /></div>
        </div>
      </CardContent>
    </Card>
  );
}

function WidgetIcon({ type }: { type: string }) {
  const icons: Record<string, React.ComponentType<{ className?: string }>> = {
    line_chart: LineChart,
    bar_chart: BarChart3,
    area_chart: Activity,
    pie_chart: PieChart,
    donut_chart: PieChart,
    gauge: Gauge,
    kpi: Target,
    table: Table,
    heatmap: Activity,
    scatter_plot: Activity,
    funnel: Activity,
    sankey: Activity,
    treemap: Activity,
    geo_map: Activity,
    text: FileText,
    markdown: FileText,
    iframe: ExternalLink,
  };
  const Icon = icons[type] || Activity;
  return <Icon className="h-4 w-4" />;
}

export default function AnalyticsEnginePage() {
  const [tab, setTab] = useState<TabId>('dashboards');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Data
  const [dataSources, setDataSources] = useState<DataSource[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [alertRules, setAlertRules] = useState<AlertRule[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [queries, setQueries] = useState<Query[]>([]);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [mlModels, setMLModels] = useState<MLModel[]>([]);
  const [exports, setExports] = useState<Export[]>([]);

  // Filters
  const [dsFilters, setDsFilters] = useState({ status: '', type: '' });
  const [metricFilters, setMetricFilters] = useState({ status: '', type: '' });
  const [alertFilters, setAlertFilters] = useState({ status: '', severity: '' });
  const [dashboardFilters, setDashboardFilters] = useState({ status: '' });
  const [reportFilters, setReportFilters] = useState({ status: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        apiGet(`${BASE}/data-sources`),
        apiGet(`${BASE}/metrics`),
        apiGet(`${BASE}/alert-rules`),
        apiGet(`${BASE}/alerts`),
        apiGet(`${BASE}/dashboards`),
        apiGet(`${BASE}/reports`),
        apiGet(`${BASE}/queries`),
        apiGet(`${BASE}/anomalies`),
        apiGet(`${BASE}/ml-models`),
        apiGet(`${BASE}/exports`),
      ]);
      
      const pick = <T,>(i: number, fallback: T): T => results[i].status === 'fulfilled' ? (results[i] as PromiseFulfilledResult<T>).value : fallback;
      
      setDataSources(pick(0, []));
      setMetrics(pick(1, []));
      setAlertRules(pick(2, []));
      setAlerts(pick(3, []));
      setDashboards(pick(4, []));
      setReports(pick(5, []));
      setQueries(pick(6, []));
      setAnomalies(pick(7, []));
      setMLModels(pick(8, []));
      setExports(pick(9, []));
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load analytics engine workspace.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const runAction = async (id: string, work: () => Promise<unknown>, success: string) => {
    try {
      await work();
      toast.success(success);
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Action failed'));
    }
  };

  const filteredDataSources = dataSources.filter(d => 
    (!dsFilters.status || d.status === dsFilters.status) &&
    (!dsFilters.type || d.type === dsFilters.type)
  );

  const filteredMetrics = metrics.filter(m => 
    (!metricFilters.status || (m.isActive ? 'active' : 'inactive') === metricFilters.status) &&
    (!metricFilters.type || m.type === metricFilters.type)
  );

  const filteredAlerts = alerts.filter(a => 
    (!alertFilters.status || a.status === alertFilters.status) &&
    (!alertFilters.severity || a.severity === alertFilters.severity)
  );

  const filteredDashboards = dashboards.filter(d => 
    !dashboardFilters.status || d.status === dashboardFilters.status
  );

  const filteredReports = reports.filter(r => 
    !reportFilters.status || r.status === reportFilters.status
  );

  const activeAlerts = alerts.filter(a => a.status === 'active').length;
  const criticalAlerts = alerts.filter(a => a.severity === 'critical' || a.severity === 'emergency').length;

  const tabs = useMemo(() => [
    { id: 'dashboards', label: 'Dashboards', count: dashboards.length, icon: BarChart3 },
    { id: 'metrics', label: 'Metrics', count: metrics.length, icon: Activity },
    { id: 'alerts', label: 'Alerts', count: activeAlerts, icon: AlertCircle },
    { id: 'reports', label: 'Reports', count: reports.length, icon: FileText },
    { id: 'queries', label: 'Query Runner', count: queries.length, icon: Database },
    { id: 'lineage', label: 'Data Lineage', icon: Share2 },
    { id: 'anomalies', label: 'Anomalies', count: anomalies.length, icon: Zap },
    { id: 'ml-models', label: 'ML Models', count: mlModels.length, icon: Brain },
    { id: 'exports', label: 'Exports', count: exports.length, icon: Download },
  ], [dashboards.length, metrics.length, activeAlerts, reports.length, queries.length, anomalies.length, mlModels.length, exports.length]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Real-Time Analytics Engine</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Unified platform for real-time metrics, dashboards, alerting, anomaly detection, and ML-powered analytics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>Refresh</Button>
        </div>
      </header>
      {error && <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</div>}

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {loading ? <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((n) => <Skeleton key={n} variant="card" />)}</div> : (
        <>
          {tab === 'dashboards' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  <Select value={dashboardFilters.status} onValueChange={v => setDashboardFilters({...dashboardFilters, status: v})} placeholder="Status" options={[{value:'',label:'All'}, {value:'draft',label:'Draft'}, {value:'published',label:'Published'}, {value:'archived',label:'Archived'}]} />
                </div>
                <Dialog>
                  <DialogTrigger asChild>
                    <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Dashboard</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Create Dashboard</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3 p-4">
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-slate-500">Name</span>
                        <Input placeholder="Dashboard name" />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-slate-500">Description</span>
                        <textarea className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-slate-400 h-24" placeholder="Optional description" />
                      </label>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
              {filteredDashboards.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <BarChart3 className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No dashboards yet. Create one to visualize your metrics.</p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredDashboards.map(d => (
                    <Card key={d.id}>
                      <CardHeader className="p-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900">{d.name}</h3>
                            <p className="mt-1 text-xs text-slate-500">{d.description || 'No description'}</p>
                          </div>
                          <StatusBadge value={d.status} />
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-0 space-y-2">
                        <div className="flex flex-wrap gap-2">
                          {(d.widgets || []).slice(0, 4).map(w => (
                            <div key={w.id} className="flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] text-slate-600">
                              <WidgetIcon type={w.type} />
                              {w.title}
                            </div>
                          ))}
                          {(d.widgets || []).length > 4 && <span className="text-[10px] text-slate-400">+{(d.widgets || []).length - 4} more</span>}
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>Views: {d.viewCount}</span>
                          <span>{d.lastViewedAt ? `Last viewed: ${formatDateTime(d.lastViewedAt)}` : 'Never viewed'}</span>
                        </div>
                        <div className="flex gap-2 pt-2">
                          <Button size="sm" variant="outline" className="flex-1">View</Button>
                          <Button size="sm" variant="outline" className="flex-1">Edit</Button>
                          <Button size="sm" variant="outline" className="flex-1">Clone</Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'metrics' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  <Select value={metricFilters.status} onValueChange={v => setMetricFilters({...metricFilters, status: v})} placeholder="Status" options={[{value:'',label:'All'}, {value:'active',label:'Active'}, {value:'inactive',label:'Inactive'}]} />
                  <Select value={metricFilters.type} onValueChange={v => setMetricFilters({...metricFilters, type: v})} placeholder="Type" options={[{value:'',label:'All'}, {value:'counter',label:'Counter'}, {value:'gauge',label:'Gauge'}, {value:'histogram',label:'Histogram'}, {value:'summary',label:'Summary'}, {value:'rate',label:'Rate'}, {value:'percentage',label:'Percentage'}]} />
                </div>
                <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Metric</Button>
              </div>
              {filteredMetrics.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No metrics defined.</div>
              ) : (
                <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {filteredMetrics.map(m => (
                    <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2"><StatusBadge value={m.isActive ? 'active' : 'inactive'} /><Badge variant="outline">{humanize(m.type)}</Badge>{m.isSystem && <Badge variant="secondary">System</Badge>}</div>
                        <h4 className="mt-1 text-sm font-semibold text-slate-900">{m.name}</h4>
                        <p className="mt-1 text-xs text-slate-500">{m.description || 'No description'} · Unit: {m.unit}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline">Explore</Button>
                        <Button size="sm" variant="outline">Alert</Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'alerts' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  <Select value={alertFilters.status} onValueChange={v => setAlertFilters({...alertFilters, status: v})} placeholder="Status" options={[{value:'',label:'All'}, {value:'active',label:'Active'}, {value:'acknowledged',label:'Acknowledged'}, {value:'resolved',label:'Resolved'}, {value:'suppressed',label:'Suppressed'}]} />
                  <Select value={alertFilters.severity} onValueChange={v => setAlertFilters({...alertFilters, severity: v})} placeholder="Severity" options={[{value:'',label:'All'}, {value:'critical',label:'Critical'}, {value:'emergency',label:'Emergency'}, {value:'high',label:'High'}, {value:'warning',label:'Warning'}, {value:'medium',label:'Medium'}, {value:'low',label:'Low'}, {value:'info',label:'Info'}]} />
                </div>
                <div className="flex gap-2 text-sm text-slate-600">
                  <span className="flex items-center gap-1"><AlertCircle className="h-3.5 w-3.5 text-rose-500" /> Active: {activeAlerts}</span>
                  <span className="flex items-center gap-1"><Shield className="h-3.5 w-3.5 text-rose-500" /> Critical: {criticalAlerts}</span>
                </div>
              </div>
              {filteredAlerts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No alerts.</div>
              ) : (
                <div className="space-y-3">
                  {filteredAlerts.map(a => (
                    <Card key={a.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><SeverityBadge value={a.severity} /><StatusBadge value={a.status} /><span className="text-xs text-slate-400">{formatDateTime(a.createdAt)}</span></div>
                            <h3 className="mt-2 text-base font-semibold text-slate-900">{a.title}</h3>
                            {a.message && <p className="mt-1 text-sm text-slate-600">{a.message}</p>}
                            <div className="mt-2 flex gap-4 text-xs text-slate-500">
                              <span>Current: <span className="font-mono font-medium">{a.currentValue}</span></span>
                              {a.thresholdValue !== undefined && <span>Threshold: <span className="font-mono font-medium">{a.thresholdValue}</span></span>}
                              {a.acknowledgedAt && <span>Acknowledged: <span className="font-medium">{formatDateTime(a.acknowledgedAt)}</span></span>}
                              {a.resolvedAt && <span>Resolved: <span className="font-medium">{formatDateTime(a.resolvedAt)}</span></span>}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            {a.status === 'active' && (
                              <Button size="sm" variant="outline" onClick={() => runAction(`ack-${a.id}`, () => apiPut(`${BASE}/alerts/${a.id}/acknowledge`), 'Alert acknowledged')}>Acknowledge</Button>
                            )}
                            {(a.status === 'active' || a.status === 'acknowledged') && (
                              <Button size="sm" variant="outline" onClick={() => runAction(`res-${a.id}`, () => apiPut(`${BASE}/alerts/${a.id}/resolve`), 'Alert resolved')}>Resolve</Button>
                            )}
                            <Button size="sm" variant="outline" onClick={() => runAction(`sup-${a.id}`, () => apiPut(`${BASE}/alerts/${a.id}/suppress`), 'Alert suppressed')}>Suppress</Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Select value={reportFilters.status} onValueChange={v => setReportFilters({...reportFilters, status: v})} placeholder="Status" options={[{value:'',label:'All'}, {value:'draft',label:'Draft'}, {value:'active',label:'Active'}, {value:'paused',label:'Paused'}, {value:'archived',label:'Archived'}]} />
                <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Report</Button>
              </div>
              {filteredReports.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No reports configured.</div>
              ) : (
                <div className="space-y-3">
                  {filteredReports.map(r => (
                    <Card key={r.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><StatusBadge value={r.status} /></div>
                            <h3 className="mt-2 text-base font-semibold text-slate-900">{r.name}</h3>
                            <p className="mt-1 text-sm text-slate-500">{r.description || 'No description'}</p>
                            <div className="mt-2 flex gap-4 text-xs text-slate-500">
                              {r.schedule && <span>Schedule: <span className="font-medium">{r.schedule}</span></span>}
                              <span>Generated: <span className="font-medium">{r.generationCount}x</span></span>
                              {r.lastGeneratedAt && <span>Last: <span className="font-medium">{formatDateTime(r.lastGeneratedAt)}</span></span>}
                              {r.nextGenerationAt && <span>Next: <span className="font-medium">{formatDateTime(r.nextGenerationAt)}</span></span>}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline">Run Now</Button>
                            <Button size="sm" variant="outline">View History</Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'queries' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Query</Button>
              </div>
              {queries.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No queries saved.</div>
              ) : (
                <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {queries.map(q => (
                    <div key={q.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2"><StatusBadge value={q.status} /></div>
                        <h4 className="mt-1 text-sm font-semibold text-slate-900">{q.name}</h4>
                        <p className="mt-1 text-xs text-slate-500 font-mono max-w-2xl truncate">{q.query}</p>
                        <div className="mt-2 flex gap-4 text-xs text-slate-500">
                          <span>Time: <span className="font-mono">{q.executionTimeMs}ms</span></span>
                          <span>Rows: <span className="font-mono">{q.rowsReturned}</span></span>
                          <span>{formatDateTime(q.createdAt)}</span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline">Run</Button>
                        <Button size="sm" variant="outline">Edit</Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'lineage' && (
            <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
              <Share2 className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">Data Lineage Explorer</p><p className="mt-1">Visualize data flow from sources through transformations to dashboards and reports.</p>
              <Button className="mt-4" leftIcon={<Plus className="h-3.5 w-3.5" />}>Add Lineage</Button>
            </div>
          )}

          {tab === 'anomalies' && (
            <div className="space-y-4">
              {anomalies.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No anomalies detected.</div>
              ) : (
                <div className="space-y-3">
                  {anomalies.slice(0, 50).map(a => (
                    <Card key={a.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{humanize(a.type)}</Badge><span className="text-xs text-slate-400">{formatDateTime(a.detectedAt)}</span></div>
                            <div className="mt-2 flex gap-4 text-sm">
                              <div className="flex items-center gap-1"><ArrowUpRight className="h-3.5 w-3.5" /> Expected: <span className="font-mono">{a.expectedValue.toLocaleString()}</span></div>
                              <div className="flex items-center gap-1"><ArrowUpRight className="h-3.5 w-3.5" /> Actual: <span className="font-mono">{a.actualValue.toLocaleString()}</span></div>
                              <div className="flex items-center gap-1"><Target className="h-3.5 w-3.5" /> Deviation: <span className="font-mono">{a.deviationScore.toFixed(2)}σ</span></div>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'ml-models' && (
            <div className="space-y-4">
              {mlModels.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No ML models trained.</div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {mlModels.map(m => (
                    <Card key={m.id}>
                      <CardHeader className="p-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900">{m.name}</h3>
                            <p className="mt-1 text-xs text-slate-500">{m.description || 'No description'}</p>
                          </div>
                          <StatusBadge value={m.status} />
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-0 space-y-2">
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="outline">{humanize(m.type)}</Badge>
                          {m.version && <Badge variant="secondary">v{m.version}</Badge>}
                        </div>
                        <div className="flex gap-4 text-xs text-slate-500">
                          {m.trainedAt && <span>Trained: <span className="font-medium">{formatDate(m.trainedAt)}</span></span>}
                        </div>
                        {m.metrics && Object.keys(m.metrics).length > 0 && (
                          <div className="space-y-1">
                            {Object.entries(m.metrics).map(([k, v]) => (
                              <div key={k} className="flex justify-between text-xs">
                                <span className="text-slate-500">{humanize(k)}</span>
                                <span className="font-mono text-slate-700">{typeof v === 'number' ? v.toFixed(4) : v}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="flex gap-2 pt-2">
                          <Button size="sm" variant="outline" className="flex-1">Details</Button>
                          {m.status === 'trained' && <Button size="sm" variant="outline" className="flex-1">Deploy</Button>}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'exports' && (
            <div className="space-y-4">
              {exports.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No exports.</div>
              ) : (
                <div className="space-y-3">
                  {exports.map(e => (
                    <Card key={e.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><StatusBadge value={e.status} /><Badge variant="outline">{e.format.toUpperCase()}</Badge><span className="text-xs text-slate-400">{formatDateTime(e.createdAt)}</span></div>
                            <h3 className="mt-2 text-base font-semibold text-slate-900">{e.name}</h3>
                            <div className="mt-2 flex gap-4 text-xs text-slate-500">
                              <span>Rows: <span className="font-mono">{e.rowsExported.toLocaleString()}</span></span>
                              <span>Size: <span className="font-mono">{(e.fileSizeBytes / 1024).toFixed(1)} KB</span></span>
                              {e.expiresAt && <span>Expires: <span className="font-medium">{formatDateTime(e.expiresAt)}</span></span>}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            {e.status === 'completed' && e.fileUrl && (
                              <Button size="sm" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={() => window.open(e.fileUrl!, '_blank')}>Download</Button>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

        </>
      )}
    </div>
  );
}