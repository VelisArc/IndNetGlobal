'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle,
  Clock,
  List,
  ShieldCheck,
  Users,
  Watch,
} from '@/components/icons/lucide-fallback';
import { apiDelete, apiErrorMessage, apiGet, apiPatch, apiPost, apiPut } from '@/lib/api';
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
import { ModalHeader, ModalTitle, ModalContent } from '@/components/ui/modal';

const SEVERITY_OPTIONS = [
  { value: 'info', label: 'Info' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

const ALERT_STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

type Tab = 'dashboards' | 'alerts' | 'insights';

interface Dashboard {
  id: string;
  name: string;
  description?: string;
  is_public?: boolean;
  sharing_level?: string;
  created_at?: string;
}

interface Widget {
  id: string;
  type: string;
  title: string;
  position_x: number;
  position_y: number;
  width?: number;
  height?: number;
  data_source?: any;
}

interface Alert {
  id: string;
  alert_key?: string;
  title: string;
  description?: string;
  severity: string;
  status?: string;
  category?: string;
  product_id?: string;
  product_sku?: string;
  supplier_id?: string;
  location_id?: string;
  current_value?: number;
  threshold_value?: number;
  created_at?: string;
}

interface Insight {
  id: string;
  title: string;
  description?: string;
  category?: string;
  impact?: string;
  confidence?: number;
  created_at?: string;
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

export default function QualityOperationsCenterPage() {
  const [tab, setTab] = useState<Tab>('dashboards');
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [widgets, setWidgets] = useState<Widget[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDashboard, setSelectedDashboard] = useState<string | null>(null);
  const [newDashboard, setNewDashboard] = useState<string>('');
  const [newAlert, setNewAlert] = useState<{
    alert_key: string;
    title: string;
    description: string;
    severity: string;
    category?: string;
  }>({ alert_key: '', title: '', description: '', severity: 'medium', category: '' });

  const loadDashboards = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Dashboard[] }>(
        '/private/quality-operations-center/dashboards',
      );
      setDashboards(data.data ?? []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load dashboards'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ data: Alert[] }>(
        '/private/quality-operations-center/alerts',
      );
      setAlerts(data.data ?? []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load alerts'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadInsights = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<any>(
        '/private/quality-operations-center/insights',
      );
      setInsights(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load insights'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'dashboards') loadDashboards();
    if (tab === 'alerts') loadAlerts();
    if (tab === 'insights') loadInsights();
  }, [tab, loadDashboards, loadAlerts, loadInsights]);

  const createDashboard = async () => {
    if (!newDashboard.trim()) return;
    setLoading(true);
    try {
      await apiPost('/private/quality-operations-center/dashboards', {
        name: newDashboard.trim(),
      });
      setNewDashboard('');
      await loadDashboards();
      toast.success('Dashboard created');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create dashboard'));
    } finally {
      setLoading(false);
    }
  };

  const deleteDashboard = async (id: string) => {
    if (!window.confirm('Delete this dashboard?')) return;
    setLoading(true);
    try {
      await apiDelete(`/private/quality-operations-center/dashboards/${id}`);
      await loadDashboards();
      toast.success('Dashboard deleted');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to delete dashboard'));
    } finally {
      setLoading(false);
    }
  };

  const createAlert = async () => {
    setLoading(true);
    try {
      await apiPost('/private/quality-operations-center/alerts', newAlert);
      setNewAlert({ alert_key: '', title: '', description: '', severity: 'medium', category: '' });
      await loadAlerts();
      toast.success('Alert created');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create alert'));
    } finally {
      setLoading(false);
    }
  };

  const acknowledgeAlert = async (id: string) => {
    try {
      await apiPut(`/private/quality-operations-center/alerts/${id}/acknowledge`);
      await loadAlerts();
      toast.success('Alert acknowledged');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to acknowledge alert'));
    }
  };

  const resolveAlert = async (id: string) => {
    try {
      await apiPut(`/private/quality-operations-center/alerts/${id}/resolve`);
      await loadAlerts();
      toast.success('Alert resolved');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to resolve alert'));
    }
  };

  const openDashboard = (id: string) => setSelectedDashboard(id);
  const closeDashboard = () => setSelectedDashboard(null);

  const openAlerts = alerts.filter(a => a.status !== 'resolved' && a.status !== 'closed');
  const criticalCount = alerts.filter(a => a.severity === 'critical').length;
  const highCount = alerts.filter(a => a.severity === 'high').length;

  return (
    <div className="space-y-6">
      <Toaster />
      <PageHeader
        title="Quality Operations Center"
        description="Quality dashboards, advanced alerts, and cross-module quality insights"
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
              <p className="text-sm font-medium text-slate-500">Dashboards</p>
              <h2 className="text-2xl font-bold text-slate-900">{dashboards.length}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Watch size={20} />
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
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">Critical</p>
              <h2 className="text-2xl font-bold text-destructive">{criticalCount}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center text-red-600">
              <ShieldCheck size={20} />
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-500">High</p>
              <h2 className="text-2xl font-bold text-slate-900">{highCount}</h2>
            </div>
            <div className="w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center text-orange-600">
              <Clock size={20} />
            </div>
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 mb-4">
        {(['dashboards', 'alerts', 'insights'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              tab === t
                ? 'border-b-2 border-indigo-600 text-indigo-600'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            {t === 'dashboards' ? 'Quality Dashboards' : t === 'alerts' ? 'Advanced Alerts' : 'Quality Insights'}
          </button>
        ))}
      </div>

      {/* Dashboards Tab */}
      {tab === 'dashboards' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Input
                placeholder="New dashboard name"
                value={newDashboard}
                onChange={(e) => setNewDashboard(e.target.value)}
              />
              <Button onClick={createDashboard} loading={loading}>Create</Button>
            </div>
            <Button variant="outline" size="sm" onClick={() => setTab('alerts')}>
              View Alerts
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {dashboards.length === 0 ? (
              <EmptyState
                icon={<Watch className="h-8 w-8" />}
                title="No dashboards yet"
                description="Create your first quality dashboard to track metrics, widgets and alerts."
              />
            ) : (
              dashboards.map((d) => (
                <Card key={d.id} className="p-4 cursor-pointer hover:border-slate-300 transition-colors" onClick={() => openDashboard(d.id)}>
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-slate-900">{d.name}</h3>
                      <p className="text-sm text-slate-500">{d.description || 'Quality dashboard'}</p>
                    </div>
                    <Badge variant="secondary">{d.sharing_level || 'organization'}</Badge>
                  </div>
                </Card>
              ))
            )}
          </div>

          {selectedDashboard && (
            <Modal isOpen open={!!selectedDashboard} onClose={closeDashboard} size="lg">
              <ModalHeader>
                <ModalTitle>Dashboard Widgets</ModalTitle>
              </ModalHeader>
              <ModalContent className="p-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium text-slate-900">Add Widget</h4>
                    <Button variant="outline" size="sm" onClick={closeDashboard}>Close</Button>
                  </div>
                  <EmptyState
                    icon={<List className="h-6 w-6" />}
                    title="Widget builder coming soon"
                    description="Drag-and-drop widget configuration will be available in the next release."
                  />
                </div>
              </ModalContent>
            </Modal>
          )}
        </div>
      )}

      {/* Alerts Tab */}
      {tab === 'alerts' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Input
                placeholder="Alert key (e.g. QA-SPC-001)"
                value={newAlert.alert_key}
                onChange={(e) => setNewAlert({ ...newAlert, alert_key: e.target.value })}
              />
              <Input
                placeholder="Title"
                value={newAlert.title}
                onChange={(e) => setNewAlert({ ...newAlert, title: e.target.value })}
              />
            </div>
            <Button onClick={createAlert} loading={loading}>Create Alert</Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Alert Key</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Title</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Severity</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Status</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Category</th>
                  <th className="p-3 text-left text-xs font-semibold text-slate-500">Created</th>
                  <th className="p-3 text-right text-xs font-semibold text-slate-500">Actions</th>
                </tr>
              </thead>
              <tbody>
                {alerts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-500">
                      <EmptyState icon={<ShieldCheck className="h-6 w-6" />} title="No alerts" description="Create an advanced quality alert to monitor quality conditions." />
                    </td>
                  </tr>
                ) : (
                  alerts.map((a) => (
                    <tr key={a.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="p-3 text-xs font-mono text-slate-600">{a.alert_key || '-'}</td>
                      <td className="p-3 text-xs text-slate-800">{a.title}</td>
                      <td className="p-3 text-xs">
                        <Badge variant={SEVERITY_VARIANT(a.severity)}>{a.severity}</Badge>
                      </td>
                      <td className="p-3 text-xs">
                        <Badge variant="secondary">{a.status || 'open'}</Badge>
                      </td>
                      <td className="p-3 text-xs text-slate-600">{a.category || '-'}</td>
                      <td className="p-3 text-xs text-slate-500">{a.created_at ? new Date(a.created_at).toLocaleDateString() : '-'}</td>
                      <td className="p-3 text-right">
                        <div className="flex justify-end gap-1">
                          {(a.status === 'open') && (
                            <Button size="sm" variant="outline" onClick={() => acknowledgeAlert(a.id)}>Acknowledge</Button>
                          )}
                          {(a.status !== 'resolved' && a.status !== 'closed') && (
                            <Button size="sm" variant="destructive" onClick={() => resolveAlert(a.id)}>Resolve</Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <Button variant="outline" size="sm" onClick={() => {
              const rows = [
                ['Alert Key', 'Title', 'Severity', 'Status', 'Category', 'Created'],
                ...alerts.map((a) => [a.alert_key || '', a.title, a.severity, a.status || '', a.category || '', a.created_at || '']),
              ];
              const csv = rows.map(r => r.map(v => `"${String(v ?? '').replaceAll('"','""')}"`).join(',')).join('\r\n');
              const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv' }));
              const link = document.createElement('a'); link.href = url; link.download = 'quality-alerts.csv'; link.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}>Export CSV</Button>
          </div>
        </div>
      )}

      {/* Insights Tab */}
      {tab === 'insights' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {insights.length === 0 ? (
              <EmptyState
                icon={<Users className="h-8 w-8" />}
                title="No insights yet"
                description="Quality insights are generated automatically from cross-module quality signals."
              />
            ) : (
              insights.map((i) => (
                <Card key={i.id} className="p-4">
                  <h3 className="font-semibold text-slate-900">{i.title}</h3>
                  <p className="text-sm text-slate-600 mt-1">{i.description || ''}</p>
                  <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                    <Badge variant="secondary">{i.category || 'quality'}</Badge>
                    {i.confidence != null && <span>{Math.round(i.confidence * 100)}% confidence</span>}
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
