'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, AlertTriangle, CheckCircle2, XCircle, Clock, Calendar, FileText, Search, Filter, ChevronLeft, ChevronRight, Monitor, Wifi, Database, Server, Globe, AlertCircle, Info } from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { formatDate } from '@/lib/utils';

const BASE = '/private/status-page';

const INCIDENT_STATUSES = [
  { value: 'investigating', label: 'Investigating' },
  { value: 'identified', label: 'Identified' },
  { value: 'monitoring', label: 'Monitoring' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'postmortem', label: 'Postmortem' },
] as const;

const SEVERITIES = [
  { value: 'minor', label: 'Minor' },
  { value: 'major', label: 'Major' },
  { value: 'critical', label: 'Critical' },
] as const;

const COMPONENT_STATUSES = [
  { value: 'operational', label: 'Operational' },
  { value: 'degraded_performance', label: 'Degraded Performance' },
  { value: 'partial_outage', label: 'Partial Outage' },
  { value: 'major_outage', label: 'Major Outage' },
] as const;

const STATUS_COLORS: Record<string, 'default' | 'secondary' | 'outline' | 'destructive' | 'success'> = {
  investigating: 'default',
  identified: 'secondary',
  monitoring: 'secondary',
  resolved: 'success',
  postmortem: 'outline',
};

const SEVERITY_COLORS: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  minor: 'outline',
  major: 'default',
  critical: 'destructive',
};

const COMPONENT_STATUS_COLORS: Record<string, 'default' | 'secondary' | 'outline' | 'destructive' | 'success'> = {
  operational: 'success',
  degraded_performance: 'secondary',
  partial_outage: 'default',
  major_outage: 'destructive',
};

const COMPONENT_ICONS: Record<string, any> = {
  operational: CheckCircle2,
  degraded_performance: AlertTriangle,
  partial_outage: AlertCircle,
  major_outage: XCircle,
};

export default function StatusPage() {
  const [incidents, setIncidents] = useState<any[]>([]);
  const [components, setComponents] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [publicPage, setPublicPage] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [createIncidentOpen, setCreateIncidentOpen] = useState(false);
  const [createComponentOpen, setCreateComponentOpen] = useState(false);
  const [updateOpen, setUpdateOpen] = useState<{ open: boolean; incidentId?: string }>({ open: false });
  const [postmortemOpen, setPostmortemOpen] = useState<{ open: boolean; incidentId?: string }>({ open: false });
  const [creating, setCreating] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    name: '',
    description: '',
    severity: 'minor',
    affected_components: '',
    started_at: '',
  });
  const [componentForm, setComponentForm] = useState({
    name: '',
    description: '',
    group_name: '',
    sort_order: 0,
    visible_on_page: true,
  });
  const [updateForm, setUpdateForm] = useState({ status: 'investigating', message: '' });
  const [postmortemForm, setPostmortemForm] = useState({ url: '', summary: '' });

  const loadIncidents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '50' });
      if (statusFilter) params.set('status', statusFilter);
      if (severityFilter) params.set('severity', severityFilter);
      const res = await apiGet(`${BASE}/incidents?${params.toString()}`);
      setIncidents(res.data.incidents || []);
      setTotalRecords(res.data.total || 0);
      setTotalPages(res.data.totalPages || 1);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load incidents'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, severityFilter]);

  const loadComponents = useCallback(async () => {
    try {
      const res = await apiGet(`${BASE}/components`);
      setComponents(res.data || []);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load components'));
    }
  }, []);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const res = await apiGet(`${BASE}/summary`);
      setSummary(res.data);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load summary'));
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadPublicPage = useCallback(async () => {
    try {
      const res = await apiGet(`${BASE}/public`);
      setPublicPage(res.data);
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to load public page'));
    }
  }, []);

  useEffect(() => {
    loadIncidents();
    loadComponents();
    loadSummary();
    loadPublicPage();
  }, [loadIncidents, loadComponents, loadSummary, loadPublicPage]);

  const handleCreateIncident = async () => {
    if (!incidentForm.name || !incidentForm.description || !incidentForm.severity) {
      toast.error('Please fill required fields');
      return;
    }
    setCreating(true);
    try {
      const affected = incidentForm.affected_components
        ? incidentForm.affected_components.split(',').map(s => s.trim()).map(id => ({ component_id: id }))
        : [];
      await apiPost(`${BASE}/incidents`, {
        name: incidentForm.name,
        description: incidentForm.description,
        severity: incidentForm.severity,
        affected_components: affected,
        started_at: incidentForm.started_at || new Date().toISOString(),
      });
      toast.success('Incident created');
      setCreateIncidentOpen(false);
      setIncidentForm({ name: '', description: '', severity: 'minor', affected_components: '', started_at: '' });
      loadIncidents();
      loadSummary();
      loadComponents();
      loadPublicPage();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to create incident'));
    } finally {
      setCreating(false);
    }
  };

  const handleCreateComponent = async () => {
    if (!componentForm.name) {
      toast.error('Component name required');
      return;
    }
    try {
      await apiPost(`${BASE}/components`, {
        name: componentForm.name,
        description: componentForm.description,
        group_name: componentForm.group_name,
        sort_order: componentForm.sort_order,
        visible_on_page: componentForm.visible_on_page,
      });
      toast.success('Component created');
      setCreateComponentOpen(false);
      setComponentForm({ name: '', description: '', group_name: '', sort_order: 0, visible_on_page: true });
      loadComponents();
      loadSummary();
      loadPublicPage();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to create component'));
    }
  };

  const handleAddUpdate = async () => {
    if (!updateForm.message || !updateOpen.incidentId) return;
    try {
      await apiPost(`${BASE}/incidents/${updateOpen.incidentId}/updates`, {
        status: updateForm.status,
        message: updateForm.message,
      });
      toast.success('Update added');
      setUpdateOpen({ open: false });
      setUpdateForm({ status: 'investigating', message: '' });
      loadIncidents();
      loadSummary();
      loadComponents();
      loadPublicPage();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add update'));
    }
  };

  const handleAddPostmortem = async () => {
    if (!postmortemOpen.incidentId) return;
    try {
      await apiPost(`${BASE}/incidents/${postmortemOpen.incidentId}/postmortem`, {
        url: postmortemForm.url,
        summary: postmortemForm.summary,
      });
      toast.success('Postmortem added');
      setPostmortemOpen({ open: false });
      setPostmortemForm({ url: '', summary: '' });
      loadIncidents();
      loadSummary();
      loadPublicPage();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to add postmortem'));
    }
  };

  const handleUpdateComponent = async (id: string, body: any) => {
    try {
      await apiPost(`${BASE}/components/${id}`, body);
      toast.success('Component updated');
      loadComponents();
      loadSummary();
      loadPublicPage();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Failed to update component'));
    }
  };

  const kpiData = summary ? [
    { title: 'Total Components', value: String(summary.total_components), icon: Monitor, accent: 'blue' },
    { title: 'Operational', value: String(summary.operational), icon: CheckCircle2, accent: 'emerald' },
    { title: 'Degraded', value: String(summary.degraded), icon: AlertTriangle, accent: 'amber' },
    { title: 'Partial Outage', value: String(summary.partial_outage), icon: AlertCircle, accent: 'orange' },
    { title: 'Major Outage', value: String(summary.major_outage), icon: XCircle, accent: 'rose' },
    { title: 'Open Incidents', value: String(summary.open_incidents), icon: FileText, accent: 'violet' },
    { title: 'Overall Status', value: summary.overall_status?.replace('_', ' ') || 'Unknown', icon: Globe, accent: summary.overall_status === 'operational' ? 'emerald' : 'rose' },
  ] : [];

  return (
    <div className="space-y-6 p-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Status Page</h1>
          <p className="text-muted-foreground">Incident communication and system status management.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setCreateIncidentOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New Incident
          </Button>
          <Button onClick={() => setCreateComponentOpen(true)} variant="outline" leftIcon={<Plus className="h-4 w-4" />}>
            New Component
          </Button>
        </div>
      </div>

      {!summaryLoading && kpiData.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-7">
          {kpiData.map((kpi, idx) => (
            <Card key={idx}>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <kpi.icon className={`h-4 w-4 text-${kpi.accent}-600`} />
                  {kpi.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <p className="text-2xl font-bold text-foreground">{kpi.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Tabs defaultValue="incidents" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="incidents">Incidents</TabsTrigger>
          <TabsTrigger value="components">Components</TabsTrigger>
          <TabsTrigger value="public">Public View</TabsTrigger>
          <TabsTrigger value="summary">Summary</TabsTrigger>
        </TabsList>

        <TabsContent value="incidents" className="space-y-4">
          <Card>
            <CardContent className="p-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <Select value={statusFilter} onValueChange={setStatusFilter} placeholder="All Statuses" options={INCIDENT_STATUSES} />
                <Select value={severityFilter} onValueChange={setSeverityFilter} placeholder="All Severities" options={SEVERITIES} />
                <div className="sm:col-span-2" />
              </div>
            </CardContent>
          </Card>

          {loading ? (
            <div className="h-64"><Skeleton className="h-full w-full" /></div>
          ) : incidents.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>No incidents found.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {incidents.map((inc) => (
                <Card key={inc.id}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={SEVERITY_COLORS[inc.severity] as any}>{inc.severity}</Badge>
                          <Badge variant={STATUS_COLORS[inc.status] as any}>{inc.status}</Badge>
                          <span className="text-xs text-slate-400">{inc.incident_number} · v{inc.version}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{inc.name}</h3>
                        <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{inc.description}</p>
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                          <span>Started: <span className="font-semibold">{formatDate(inc.started_at)}</span></span>
                          {inc.resolved_at && <span>Resolved: <span className="font-semibold">{formatDate(inc.resolved_at)}</span></span>}
                          {inc.affected_components?.length > 0 && (
                            <span>Affected: <span className="font-semibold">{inc.affected_components.map((c: any) => c.component_name).join(', ')}</span></span>
                          )}
                        </div>
                        {inc.updates && inc.updates.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {inc.updates.slice(-3).map((u: any, i: number) => (
                              <div key={i} className="text-xs text-slate-600 bg-slate-50 p-2 rounded">
                                <span className="font-semibold">[{formatDate(u.timestamp)}] </span>
                                <Badge variant={STATUS_COLORS[u.status] as any} className="mr-1">{u.status}</Badge>
                                <span>{u.message}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {['investigating', 'identified', 'monitoring'].includes(inc.status) && (
                          <Button size="sm" variant="outline" onClick={() => setUpdateOpen({ open: true, incidentId: inc.id })}>Add Update</Button>
                        )}
                        {inc.status === 'resolved' && (
                          <Button size="sm" variant="outline" onClick={() => setPostmortemOpen({ open: true, incidentId: inc.id })}>Add Postmortem</Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Page {page} of {totalPages} · {totalRecords} records</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}><ChevronLeft className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}><ChevronRight className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="components" className="space-y-4">
          <div className="space-y-3">
            {components.map((comp) => {
              const Icon = COMPONENT_ICONS[comp.status] || Monitor;
              return (
                <Card key={comp.id}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={COMPONENT_STATUS_COLORS[comp.status] as any}>{comp.status.replace('_', ' ')}</Badge>
                          {comp.group_name && <Badge variant="outline">{comp.group_name}</Badge>}
                          <span className="text-xs text-slate-400">v{comp.version}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-semibold text-slate-900 flex items-center gap-1">
                          <Icon className={`h-4 w-4 text-${COMPONENT_STATUS_COLORS[comp.status] === 'success' ? 'emerald' : COMPONENT_STATUS_COLORS[comp.status] === 'destructive' ? 'rose' : COMPONENT_STATUS_COLORS[comp.status] === 'default' ? 'blue' : 'amber'}-600`} />
                          {comp.name}
                        </h3>
                        {comp.description && <p className="mt-0.5 text-xs text-slate-500">{comp.description}</p>}
                        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                          {comp.last_incident_at && <span>Last Incident: <span className="font-semibold">{formatDate(comp.last_incident_at)}</span></span>}
                          <span>Visible: <span className="font-semibold">{comp.visible_on_page ? 'Yes' : 'No'}</span></span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Select
                          value={comp.status}
                          onValueChange={(v: string) => handleUpdateComponent(comp.id, { status: v })}
                          options={COMPONENT_STATUSES}
                          className="w-auto"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            {components.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                <Monitor className="h-12 w-12 mx-auto mb-4 opacity-30" />
                <p>No components defined.</p>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="public" className="space-y-4">
          {!publicPage ? (
            <div className="text-center py-12 text-muted-foreground">Loading public view...</div>
          ) : (
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Globe className="h-5 w-5" />
                    Public Status Page Preview
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-3 mb-4">
                    <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                      publicPage.overall_status === 'operational'
                        ? 'bg-emerald-100 text-emerald-800'
                        : publicPage.overall_status === 'degraded_performance'
                        ? 'bg-amber-100 text-amber-800'
                        : publicPage.overall_status === 'partial_outage'
                        ? 'bg-orange-100 text-orange-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}>
                      {publicPage.overall_status.replace('_', ' ')}
                    </span>
                    <span className="text-sm text-slate-500">Last updated: {formatDate(publicPage.generated_at)}</span>
                  </div>
                  <div className="space-y-4">
                    {publicPage.components?.map((comp: any) => (
                      <div key={comp.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${
                            comp.status === 'operational' ? 'bg-emerald-500' :
                            comp.status === 'degraded_performance' ? 'bg-amber-500' :
                            comp.status === 'partial_outage' ? 'bg-orange-500' : 'bg-rose-500'
                          }`} />
                          <span className="font-medium">{comp.name}</span>
                          {comp.group_name && <span className="text-xs text-slate-500">({comp.group_name})</span>}
                        </div>
                        <Badge variant={
                          comp.status === 'operational' ? 'success' :
                          comp.status === 'degraded_performance' ? 'secondary' :
                          comp.status === 'partial_outage' ? 'default' : 'destructive'
                        }>
                          {comp.status.replace('_', ' ')}
                        </Badge>
                      </div>
                    ))}
                  </div>
                  {publicPage.incidents?.length > 0 && (
                    <div className="mt-6 space-y-2">
                      <h4 className="font-semibold text-sm">Recent Incidents</h4>
                      {publicPage.incidents.slice(0, 5).map((inc: any) => (
                        <div key={inc.id} className="p-3 bg-slate-50 rounded-lg text-sm">
                          <div className="flex items-center justify-between">
                            <span className="font-medium">{inc.name}</span>
                            <Badge variant={SEVERITY_COLORS[inc.severity] as any}>{inc.severity}</Badge>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">{inc.incident_number} · {formatDate(inc.started_at)} · {inc.status}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        <TabsContent value="summary" className="space-y-4">
          {!summary ? (
            <div className="text-center py-12 text-muted-foreground">Loading...</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-sm">Resolved This Month</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-2">
                  <p className="text-2xl font-bold text-emerald-600">{summary.resolved_this_month}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-sm">Total Incidents</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-2">
                  <p className="text-2xl font-bold text-slate-900">{summary.total_incidents}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-sm">Total Components</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-2">
                  <p className="text-2xl font-bold text-slate-900">{summary.total_components}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-sm">Open Incidents</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-2">
                  <p className="text-2xl font-bold text-rose-600">{summary.open_incidents}</p>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Create Incident Dialog */}
      <Dialog open={createIncidentOpen} onOpenChange={setCreateIncidentOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Incident</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Name *</Label>
                <Input value={incidentForm.name} onChange={(e) => setIncidentForm({ ...incidentForm, name: e.target.value })} placeholder="e.g. API Latency Spike" />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Description *</Label>
                <Input value={incidentForm.description} onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })} placeholder="Detailed description of the issue" />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Severity *</Label>
                <Select value={incidentForm.severity} onValueChange={(v: string) => setIncidentForm({ ...incidentForm, severity: v })} options={SEVERITIES} />
              </label>
              <label className="flex flex-col gap-1">
                <Label className="text-xs">Started At</Label>
                <Input type="datetime-local" value={incidentForm.started_at} onChange={(e) => setIncidentForm({ ...incidentForm, started_at: e.target.value })} />
              </label>
              <label className="flex flex-col gap-1 sm:col-span-2">
                <Label className="text-xs">Affected Component IDs (comma-separated)</Label>
                <Input value={incidentForm.affected_components} onChange={(e) => setIncidentForm({ ...incidentForm, affected_components: e.target.value })} placeholder="comp-uuid-1, comp-uuid-2" />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateIncidentOpen(false)}>Cancel</Button>
              <Button disabled={creating} leftIcon={creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : undefined} onClick={handleCreateIncident}>Create Incident</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Component Dialog */}
      <Dialog open={createComponentOpen} onOpenChange={setCreateComponentOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Component</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Name *</Label>
              <Input value={componentForm.name} onChange={(e) => setComponentForm({ ...componentForm, name: e.target.value })} placeholder="e.g. API Gateway" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Description</Label>
              <Input value={componentForm.description} onChange={(e) => setComponentForm({ ...componentForm, description: e.target.value })} placeholder="What this component does" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Group Name</Label>
              <Input value={componentForm.group_name} onChange={(e) => setComponentForm({ ...componentForm, group_name: e.target.value })} placeholder="e.g. Core Services" />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Sort Order</Label>
              <Input type="number" value={componentForm.sort_order} onChange={(e) => setComponentForm({ ...componentForm, sort_order: Number(e.target.value) })} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={componentForm.visible_on_page} onChange={(e) => setComponentForm({ ...componentForm, visible_on_page: e.target.checked })} />
              Visible on Public Page
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCreateComponentOpen(false)}>Cancel</Button>
              <Button onClick={handleCreateComponent}>Create Component</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Update Dialog */}
      <Dialog open={updateOpen.open} onOpenChange={() => setUpdateOpen({ open: false })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Incident Update</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Status *</Label>
              <Select value={updateForm.status} onValueChange={(v: string) => setUpdateForm({ ...updateForm, status: v })} options={INCIDENT_STATUSES} />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Message *</Label>
              <Input value={updateForm.message} onChange={(e) => setUpdateForm({ ...updateForm, message: e.target.value })} placeholder="What happened, what's being done" />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setUpdateOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddUpdate}>Add Update</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Postmortem Dialog */}
      <Dialog open={postmortemOpen.open} onOpenChange={() => setPostmortemOpen({ open: false })}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Add Postmortem</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 p-4">
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Postmortem URL</Label>
              <Input value={postmortemForm.url} onChange={(e) => setPostmortemForm({ ...postmortemForm, url: e.target.value })} placeholder="https://..." />
            </label>
            <label className="flex flex-col gap-1">
              <Label className="text-xs">Summary</Label>
              <Input value={postmortemForm.summary} onChange={(e) => setPostmortemForm({ ...postmortemForm, summary: e.target.value })} placeholder="Root cause, impact, action items" />
            </label>
            <p className="text-xs text-slate-500">Postmortem can only be added to resolved incidents.</p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPostmortemOpen({ open: false })}>Cancel</Button>
              <Button onClick={handleAddPostmortem}>Add Postmortem</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <p className="pt-2 text-xs text-slate-400">
        Incident lifecycle: Investigating → Identified → Monitoring → Resolved → Postmortem.
        Creating an incident automatically sets affected components to degraded/outage based on severity.
        Resolving restores components to operational.
      </p>
    </div>
  );
}
