'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  List,
  Settings,
  Watch,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiDelete, apiPatch, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { PageHeader } from '@/components/ui/page-header';
import { SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';

const TEMPLATE_CATEGORIES = [
  { value: '', label: 'All categories' },
  { value: 'finance', label: 'Finance' },
  { value: 'operations', label: 'Operations' },
  { value: 'supply-chain', label: 'Supply Chain' },
  { value: 'quality', label: 'Quality' },
  { value: 'procurement', label: 'Procurement' },
];

type Tab = 'templates' | 'dashboards' | 'data-sources' | 'scheduled-reports' | 'alerts';

interface DashboardTemplate {
  id: string;
  name: string;
  category?: string;
  description?: string;
  is_default?: boolean;
}

interface Dashboard {
  id: string;
  name: string;
  description?: string;
  template_id?: string;
  favorite?: boolean;
  created_at?: string;
}

interface DataSource {
  id: string;
  name: string;
  type: string;
  status?: string;
  created_at?: string;
}

interface ScheduledReport {
  id: string;
  name: string;
  status?: string;
  created_at?: string;
}

interface Alert {
  id: string;
  title: string;
  severity?: string;
  status?: string;
  created_at?: string;
}

function STATUS_VARIANT(status: string) {
  switch (status) {
    case 'active': return 'success';
    case 'paused': return 'default';
    case 'error': return 'destructive';
    default: return 'outline';
  }
}

function SEVERITY_VARIANT(severity: string) {
  switch (severity) {
    case 'critical': return 'destructive';
    case 'high': return 'warning';
    case 'medium': return 'default';
    case 'low': return 'secondary';
    default: return 'outline';
  }
}

export default function AnalyticsDashboardPage() {
  const [tab, setTab] = useState<Tab>('dashboards');
  const [templates, setTemplates] = useState<DashboardTemplate[]>([]);
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [dataSources, setDataSources] = useState<DataSource[]>([]);
  const [scheduledReports, setScheduledReports] = useState<ScheduledReport[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateCategory, setNewTemplateCategory] = useState('');

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: DashboardTemplate[] } | DashboardTemplate[]>(
        '/private/analytics-dashboard/templates',
      );
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setTemplates(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load templates'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDashboards = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Dashboard[] } | Dashboard[]>(
        '/private/analytics-dashboard/dashboards',
      );
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setDashboards(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load dashboards'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDataSources = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: DataSource[] } | DataSource[]>(
        '/private/analytics-dashboard/data-sources',
      );
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setDataSources(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load data sources'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadScheduledReports = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: ScheduledReport[] } | ScheduledReport[]>(
        '/private/analytics-dashboard/scheduled-reports',
      );
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setScheduledReports(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load scheduled reports'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Alert[] } | Alert[]>(
        '/private/analytics-dashboard/alerts',
      );
      const arr = Array.isArray(data) ? data : data.data ?? [];
      setAlerts(arr);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load alerts'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'templates') loadTemplates();
    if (tab === 'dashboards') loadDashboards();
    if (tab === 'data-sources') loadDataSources();
    if (tab === 'scheduled-reports') loadScheduledReports();
    if (tab === 'alerts') loadAlerts();
  }, [tab, loadTemplates, loadDashboards, loadDataSources, loadScheduledReports, loadAlerts]);

  const createTemplate = async () => {
    if (!newTemplateName.trim()) return;
    setLoading(true);
    try {
      await apiPost('/private/analytics-dashboard/templates', {
        name: newTemplateName.trim(),
        category: newTemplateCategory || undefined,
      });
      setNewTemplateName('');
      setNewTemplateCategory('');
      await loadTemplates();
      toast.success('Template created');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create template'));
    } finally {
      setLoading(false);
    }
  };

  const deleteDashboard = async (id: string) => {
    if (!window.confirm('Delete this dashboard?')) return;
    setLoading(true);
    try {
      await apiDelete(`/private/analytics-dashboard/dashboards/${id}`);
      await loadDashboards();
      toast.success('Dashboard deleted');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to delete dashboard'));
    } finally {
      setLoading(false);
    }
  };

  const acknowledgeAlert = async (id: string) => {
    try {
      await apiPatch(`/private/analytics-dashboard/alerts/${id}/acknowledge`);
      await loadAlerts();
      toast.success('Alert acknowledged');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to acknowledge alert'));
    }
  };

  const openAlerts = alerts.filter(a => a.status !== 'resolved' && a.status !== 'closed');
  const criticalCount = alerts.filter(a => a.severity === 'critical' || a.severity === 'high').length;

  return (
    <div className="space-y-6">
      <Toaster />
      <PageHeader
        title="Advanced Analytics Dashboard"
        description="Dashboard templates, custom dashboards, data sources, scheduled reports and analytics alerts"
        actions={
          <Button variant="outline" size="sm" onClick={() => setTab('dashboards')}>
            Dashboards
          </Button>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Templates</p>
              <h2 className="text-2xl font-bold text-slate-900">{templates.length}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Watch size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Dashboards</p>
              <h2 className="text-2xl font-bold text-slate-900">{dashboards.length}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
              <BarChart3 size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Data Sources</p>
              <h2 className="text-2xl font-bold text-slate-900">{dataSources.length}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-green-50 flex items-center justify-center text-green-600">
              <Settings size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Open Alerts</p>
              <h2 className="text-2xl font-bold text-slate-900">{openAlerts.length}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <AlertTriangle size={20} />
            </div>
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 mb-4">
        {(['templates', 'dashboards', 'data-sources', 'scheduled-reports', 'alerts'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              tab === t
                ? 'border-b-2 border-indigo-600 text-indigo-600'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t === 'templates' ? 'Templates' : t === 'dashboards' ? 'Dashboards' : t === 'data-sources' ? 'Data Sources' : t === 'scheduled-reports' ? 'Scheduled Reports' : 'Alerts'}
          </button>
        ))}
      </div>

      {/* Templates Tab */}
      {tab === 'templates' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Select value={newTemplateCategory} onValueChange={(v) => setNewTemplateCategory(v as string)}>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  {TEMPLATE_CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="Template name"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
              />
              <Button onClick={createTemplate} loading={loading}>Create</Button>
            </div>
            <Button variant="outline" size="sm" onClick={() => setTab('dashboards')}>
              View Dashboards
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.length === 0 ? (
              <EmptyState
                icon={<Watch className="h-8 w-8" />}
                title="No templates yet"
                description="Create an analytics dashboard template to standardize metrics across your organization."
              />
            ) : (
              templates.map((t) => (
                <Card key={t.id} className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-slate-900">{t.name}</h3>
                      <p className="text-sm text-slate-500">{t.description || 'Analytics template'}</p>
                    </div>
                    <Badge variant="secondary">{t.category || 'uncategorized'}</Badge>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {/* Dashboards Tab */}
      {tab === 'dashboards' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Input placeholder="Search dashboards" />
              <Button variant="outline" size="sm" onClick={() => setTab('templates')}>
                Browse Templates
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {dashboards.length === 0 ? (
              <EmptyState
                icon={<BarChart3 className="h-8 w-8" />}
                title="No dashboards yet"
                description="Create a custom dashboard from a template or build one from scratch."
              />
            ) : (
              dashboards.map((d) => (
                <Card key={d.id} className="p-4 cursor-pointer hover:border-slate-300 transition-colors">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-slate-900">{d.name}</h3>
                      <p className="text-sm text-slate-500">{d.description || 'Custom dashboard'}</p>
                    </div>
                    <Badge variant={d.favorite ? 'success' : 'secondary'}>{d.favorite ? 'Favorite' : 'Standard'}</Badge>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                    <List className="h-4 w-4" /> Linked to template {d.template_id || 'none'}
                  </div>
                  <div className="mt-3 flex gap-1">
                    <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); deleteDashboard(d.id); }}>
                      Delete
                    </Button>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      )}

      {/* Data Sources Tab */}
      {tab === 'data-sources' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Data Sources</h3>
            <Button variant="outline" size="sm" onClick={() => setTab('dashboards')}>
              Back to Dashboards
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Name</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Type</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                </tr>
              </thead>
              <tbody>
                {dataSources.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<Settings className="h-6 w-6" />} title="No data sources" description="Connect a data source to power your analytics dashboards." />
                    </td>
                  </tr>
                ) : (
                  dataSources.map((ds) => (
                    <tr key={ds.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{ds.name}</td>
                      <td className="p-3 text-xs text-slate-600">{ds.type}</td>
                      <td className="p-3 text-xs">
                        <Badge variant={STATUS_VARIANT(ds.status || 'active')}>{ds.status || 'active'}</Badge>
                      </td>
                      <td className="p-3 text-xs text-slate-500">{ds.created_at ? new Date(ds.created_at).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Scheduled Reports Tab */}
      {tab === 'scheduled-reports' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Scheduled Reports</h3>
            <Button variant="outline" size="sm" onClick={() => setTab('dashboards')}>
              Back to Dashboards
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Report Name</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                </tr>
              </thead>
              <tbody>
                {scheduledReports.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<Clock className="h-6 w-6" />} title="No scheduled reports" description="Schedule automated report delivery to stakeholders." />
                    </td>
                  </tr>
                ) : (
                  scheduledReports.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{r.name}</td>
                      <td className="p-3 text-xs">
                        <Badge variant={STATUS_VARIANT(r.status || 'active')}>{r.status || 'active'}</Badge>
                      </td>
                      <td className="p-3 text-xs text-slate-500">{r.created_at ? new Date(r.created_at).toLocaleDateString() : '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Alerts Tab */}
      {tab === 'alerts' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Analytics Alerts</h3>
            <Button variant="outline" size="sm" onClick={() => setTab('dashboards')}>
              Back to Dashboards
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Title</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Severity</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                  <th className="p-3 text-right text-xs font-semibold text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody>
                {alerts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<AlertTriangle className="h-6 w-6" />} title="No alerts" description="Analytics alerts notify you when metrics cross thresholds." />
                    </td>
                  </tr>
                ) : (
                  alerts.map((a) => (
                    <tr key={a.id} className="border-b border-slate-100">
                      <td className="p-3 text-xs text-slate-800">{a.title}</td>
                      <td className="p-3 text-xs">
                        <Badge variant={SEVERITY_VARIANT(a.severity || 'medium')}>{a.severity || 'medium'}</Badge>
                      </td>
                      <td className="p-3 text-xs">
                        <Badge variant="secondary">{a.status || 'open'}</Badge>
                      </td>
                      <td className="p-3 text-xs text-slate-500">{a.created_at ? new Date(a.created_at).toLocaleDateString() : '-'}</td>
                      <td className="p-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => acknowledgeAlert(a.id)}>Acknowledge</Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4">
            <Button variant="outline" size="sm" onClick={() => {
              const rows = [['Title', 'Severity', 'Status', 'Created'], ...alerts.map((a) => [a.title, a.severity || '', a.status || '', a.created_at || ''])];
              // exportCsv import removed; using inline fallback
              const csv = rows.map(r => r.map(v => `"${String(v ?? '').replaceAll('"','""')}"`).join(',')).join('\r\n');
              const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv' }));
              const link = document.createElement('a'); link.href = url; link.download = 'analytics-alerts.csv'; link.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}>Export CSV</Button>
          </div>
        </div>
      )}
    </div>
  );
}
