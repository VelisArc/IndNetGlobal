'use client';

import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Plus,
  BarChart3,
  TrendingUp,
} from '@/components/icons/lucide-fallback';
import {
  apiGet,
  apiPost,
  apiErrorMessage,
} from '@/lib/api';
import * as occ from '@/lib/operations-command-center';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore } from '@/stores/auth-store';
import { toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

function severityVariant(severity: string) {
  switch (severity) {
    case 'critical': return 'danger';
    case 'high': return 'warning';
    case 'medium': return 'info';
    case 'low': return 'default';
    default: return 'default';
  }
}

function statusVariant(status: string) {
  switch (status) {
    case 'open': return 'warning';
    case 'acknowledged': return 'info';
    case 'resolved': return 'success';
    case 'dismissed': return 'default';
    default: return 'default';
  }
}

export default function OperationsCommandCenterPage() {
  const [orgId] = useState(() => {
    if (typeof window !== 'undefined') return localStorage.getItem('organization_id') || '';
    return '';
  });
  const [dashboard, setDashboard] = useState<occ.OperationsDashboard | null>(null);
  const [widgets, setWidgets] = useState<occ.CommandCenterWidget[]>([]);
  const [alerts, setAlerts] = useState<occ.OperationalAlert[]>([]);
  const [metrics, setMetrics] = useState<occ.MetricSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [openCreateWidget, setOpenCreateWidget] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const widgetForm = {
    name: '',
    widget_type: 'kpi' as const,
    module: '',
    config: '{}',
    position_x: '0',
    position_y: '0',
    position_w: '4',
    position_h: '3',
    is_active: true,
    refresh_interval_seconds: '300',
  };

  const load = async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const [d, w, a] = await Promise.all([
        occ.occGetDashboard(orgId),
        occ.occListWidgets(orgId, { page: 1, limit: 100 }),
        occ.occListAlerts(orgId, { status: 'open', page: 1, limit: 50 }),
      ]);
      setDashboard(d);
      setWidgets(w.data);
      setAlerts(a.data);
      // Latest metrics
      const m = await occ.occListMetrics(orgId, { page: 1, limit: 50 });
      setMetrics(m.data);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load command center'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [orgId]);

  const handleRefreshMetrics = async () => {
    if (!orgId) return;
    setRefreshing(true);
    try {
      const res = await occ.occRefreshMetrics(orgId);
      toast.success(`Refreshed: ${res.recorded} metrics recorded, ${res.skipped} skipped`);
      load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Metric refresh failed'));
    } finally {
      setRefreshing(false);
    }
  };

  const handleCreateWidget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    let config: Record<string, any> = {};
    try { config = widgetForm.config ? JSON.parse(widgetForm.config) : {}; } catch { toast.error('Config must be valid JSON'); return; }
    try {
      await occ.occCreateWidget(orgId, {
        name: widgetForm.name,
        widget_type: widgetForm.widget_type,
        module: widgetForm.module || undefined,
        config,
        position: {
          x: Number(widgetForm.position_x) || 0,
          y: Number(widgetForm.position_y) || 0,
          w: Number(widgetForm.position_w) || 4,
          h: Number(widgetForm.position_h) || 3,
        },
        is_active: widgetForm.is_active,
        refresh_interval_seconds: Number(widgetForm.refresh_interval_seconds) || 300,
      });
      setOpenCreateWidget(false);
      toast.success('Widget created');
      load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to create widget'));
    }
  };

  const handleAcknowledge = async (id: string) => {
    if (!orgId) return;
    try {
      await occ.occAcknowledgeAlert(orgId, id);
      toast.success('Alert acknowledged');
      load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Acknowledge failed'));
    }
  };

  const handleResolve = async (id: string) => {
    if (!orgId) return;
    try {
      await occ.occResolveAlert(orgId, id, { note: '' });
      toast.success('Alert resolved');
      load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Resolve failed'));
    }
  };

  const WIDGET_MODULES = ['procurement', 'inventory', 'quality', 'shipment', 'finance', 'contract-renewal', 'returns', 'sales', 'production', 'platform'];

  if (!orgId) return <div className="p-6">No organization context.</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Operations Command Center</h1>
          <p className="text-text-muted">Cross-module KPIs, operational alerts, and metric snapshots for real-time operational oversight.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={handleRefreshMetrics} disabled={refreshing} size="sm">
            {refreshing ? 'Refreshing…' : <><RefreshCw className="mr-2 h-4 w-4" />Refresh Metrics</>}
          </Button>
          <Button onClick={() => setOpenCreateWidget(true)} size="sm">
            <Plus className="mr-2 h-4 w-4" /> Add Widget
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary-50 rounded-lg"><BarChart3 className="h-5 w-5 text-primary-700" /></div>
            <div>
              <div className="text-text-muted text-xs">Open Alerts</div>
              <div className="text-2xl font-bold">{dashboard?.open_alert_count ?? 0}</div>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-danger-50 rounded-lg"><AlertTriangle className="h-5 w-5 text-danger-700" /></div>
            <div>
              <div className="text-text-muted text-xs">Critical Alerts</div>
              <div className="text-2xl font-bold text-danger-700">{dashboard?.critical_alert_count ?? 0}</div>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary-50 rounded-lg"><LayoutDashboard className="h-5 w-5 text-primary-700" /></div>
            <div>
              <div className="text-text-muted text-xs">Active Widgets</div>
              <div className="text-2xl font-bold">{widgets.filter((w) => w.is_active).length}</div>
            </div>
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-success-50 rounded-lg"><TrendingUp className="h-5 w-5 text-success-700" /></div>
            <div>
              <div className="text-text-muted text-xs">Metric Snapshots</div>
              <div className="text-2xl font-bold">{metrics.length}</div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Widgets */}
        <div className="lg:col-span-2">
          <Card>
            <div className="flex items-center gap-2 border-b pb-3 mb-4">
              <LayoutDashboard className="h-4 w-4" />
              <h2 className="text-lg font-semibold">Dashboard Widgets</h2>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>Name</TableHeaderCell>
                    <TableHeaderCell>Type</TableHeaderCell>
                    <TableHeaderCell>Module</TableHeaderCell>
                    <TableHeaderCell>Active</TableHeaderCell>
                    <TableHeaderCell className="text-right">Refresh (s)</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8">Loading…</TableCell></TableRow>
                  ) : widgets.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8">No widgets configured.</TableCell></TableRow>
                  ) : (
                    widgets.map((w) => (
                      <TableRow key={w.id}>
                        <TableCell className="font-medium">{w.name}</TableCell>
                        <TableCell>{w.widget_type}</TableCell>
                        <TableCell>{w.module || '—'}</TableCell>
                        <TableCell><Badge variant={w.is_active ? 'success' : 'default'}>{w.is_active ? 'Active' : 'Inactive'}</Badge></TableCell>
                        <TableCell className="text-right">{w.refresh_interval_seconds}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>

          {/* Latest metrics */}
          <Card>
            <div className="flex items-center gap-2 border-b pb-3 mb-4">
              <TrendingUp className="h-4 w-4" />
              <h2 className="text-lg font-semibold">Latest Metrics</h2>
            </div>
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {metrics.length === 0 ? (
                <div className="text-text-muted text-sm text-center py-4">No metrics yet. Click Refresh Metrics to seed.</div>
              ) : (
                metrics.map((m) => (
                  <div key={m.id} className="p-3 border rounded-lg bg-surface-muted/50">
                    <div className="flex justify-between">
                      <div className="flex-1">
                        <div className="font-medium text-sm">{m.metric_name}</div>
                        <div className="text-xs text-text-muted">{m.module || 'operations'} · {m.granularity}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-sm font-bold">{Number(m.value).toLocaleString()}{m.unit ? ` ${m.unit}` : ''}</div>
                        <div className="text-xs text-text-muted">{new Date(m.recorded_at).toLocaleString()}</div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        <div className="lg:col-span-1 space-y-6">
          {/* Alerts */}
          <Card>
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="h-5 w-5" />
              <h2 className="text-lg font-semibold">Open Alerts</h2>
            </div>
            <div className="space-y-2 max-h-[340px] overflow-y-auto">
              {alerts.length === 0 ? (
                <div className="text-text-muted text-sm text-center py-4">No open alerts.</div>
              ) : (
                alerts.map((a) => (
                  <div key={a.id} className="p-3 border rounded-lg bg-surface-muted/50">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex gap-1 text-xs">
                          <Badge variant={severityVariant(a.severity)}>{a.severity}</Badge>
                          <Badge variant="default">{a.alert_type.replace(/_/g, ' ')}</Badge>
                        </div>
                        <div className="font-medium text-sm">{a.title}</div>
                        <div className="text-xs text-text-muted">{a.message}</div>
                      </div>
                      <div className="flex gap-1">
                        <Button variant="outline" size="sm" onClick={() => handleAcknowledge(a.id)} disabled={loading}>Ack</Button>
                        <Button variant="outline" size="sm" onClick={() => handleResolve(a.id)} disabled={loading}>Resolve</Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Create widget */}
          <Card>
            <Dialog open={openCreateWidget} onOpenChange={setOpenCreateWidget}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add Dashboard Widget</DialogTitle>
                  <DialogDescription>Configure a widget to display on the command center.</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreateWidget} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-text-muted">Widget Name</label>
                    <Input value={widgetForm.name} onChange={(e) => { widgetForm.name = e.target.value; }} required />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-text-muted">Type</label>
                      <Select value={widgetForm.widget_type} onValueChange={(v) => { widgetForm.widget_type = v; }}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="kpi">KPI</SelectItem>
                          <SelectItem value="chart">Chart</SelectItem>
                          <SelectItem value="list">List</SelectItem>
                          <SelectItem value="alerts">Alerts</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-medium text-text-muted">Module</label>
                      <Select value={widgetForm.module} onValueChange={(v) => { widgetForm.module = v; }}>
                        <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="">None</SelectItem>
                          {WIDGET_MODULES.map((mod) => <SelectItem key={mod} value={mod}>{mod}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-text-muted">Config (JSON)</label>
                    <Textarea value={widgetForm.config} onChange={(e) => { widgetForm.config = e.target.value; }} placeholder='{"query": "SELECT ..."}' />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setOpenCreateWidget(false)}>Cancel</Button>
                    <Button type="submit" disabled={loading}>Create Widget</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </Card>
        </div>
      </div>
    </div>
  );
}

function TableHeaderCell({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <th className={`text-left text-xs font-medium text-text-muted ${className}`}>{children}</th>;
}
