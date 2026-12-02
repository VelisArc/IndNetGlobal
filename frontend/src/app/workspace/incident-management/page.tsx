'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart2,
  Bell,
  CheckCircle,
  ChevronDown,
  Clock,
  Flame,
  Gauge,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Target,
  Timer,
  TrendingUp,
  Users,
  XCircle,
  Zap,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal, ModalContent, ModalHeader, ModalTitle, ModalFooter } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { Toaster, toast } from 'sonner';

const SEVERITY_STYLES: Record<string, string> = {
  sev1_critical: 'bg-red-600 text-white',
  sev2_major: 'bg-orange-500 text-white',
  sev3_minor: 'bg-amber-400 text-amber-950',
  sev4_low: 'bg-slate-200 text-slate-700',
};
const STATUS_STYLES: Record<string, string> = {
  detected: 'bg-red-100 text-red-700',
  triaged: 'bg-orange-100 text-orange-700',
  investigating: 'bg-amber-100 text-amber-700',
  identified: 'bg-yellow-100 text-yellow-800',
  mitigating: 'bg-blue-100 text-blue-700',
  monitoring: 'bg-indigo-100 text-indigo-700',
  resolved: 'bg-green-100 text-green-700',
  post_mortem: 'bg-purple-100 text-purple-700',
  closed: 'bg-slate-100 text-slate-600',
};
const NEXT_STATUS: Record<string, string> = {
  detected: 'triaged', triaged: 'investigating', investigating: 'identified',
  identified: 'mitigating', mitigating: 'monitoring', monitoring: 'resolved',
  resolved: 'post_mortem', post_mortem: 'closed',
};

interface Incident {
  id: string; incidentNumber: string; title: string; severity: string; status: string;
  serviceName?: string; createdAt: string; resolvedAt?: string; metrics?: any;
}
interface Slo {
  id: string; name: string; key: string; serviceName: string; status: string; errorBudget: any;
}

const API = '/api/v1/incidents';

export default function IncidentManagementPage() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [slos, setSlos] = useState<Slo[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('incidents');
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Incident | null>(null);
  const [form, setForm] = useState({ title: '', description: '', severity: 'sev3_minor', serviceName: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [inc, s, m] = await Promise.allSettled([
        apiGet<{ incidents: Incident[] }>(`${API}?limit=100${search ? `&search=${encodeURIComponent(search)}` : ''}`),
        apiGet<Slo[]>(`${API}/slo`),
        apiGet<any>(`${API}/metrics?days=30`),
      ]);
      if (inc.status === 'fulfilled') setIncidents(inc.value.incidents || []);
      if (s.status === 'fulfilled') setSlos(s.value || []);
      if (m.status === 'fulfilled') setMetrics(m.value);
    } catch (e: any) {
      toast.error('Failed to load incidents', { description: e?.message });
    } finally { setLoading(false); }
  }, [search]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const createIncident = async () => {
    if (!form.title.trim()) { toast.error('Title is required'); return; }
    try {
      await apiPost(`${API}`, { ...form, source: 'user_report', impact: { affectedSystems: [], businessImpact: 'minor' } });
      toast.success('Incident created');
      setCreateOpen(false);
      setForm({ title: '', description: '', severity: 'sev3_minor', serviceName: '' });
      load();
    } catch (e: any) { toast.error('Failed to create incident', { description: e?.message }); }
  };

  const advance = async (inc: Incident) => {
    const next = NEXT_STATUS[inc.status];
    if (!next) { toast.info('Incident is in a terminal state'); return; }
    try {
      await apiPut(`${API}/${inc.id}/status`, { status: next });
      toast.success(`Advanced to ${next}`);
      load();
    } catch (e: any) { toast.error('Failed to advance incident', { description: e?.message }); }
  };

  const openIncident = async (inc: Incident) => {
    try {
      const full = await apiGet<Incident>(`${API}/${inc.id}`);
      setSelected(full);
    } catch (e: any) { toast.error('Failed to load incident', { description: e?.message }); }
  };

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Flame className="h-6 w-6 text-red-500" /> Incident Management
          </h1>
          <p className="text-muted-foreground">Detect, triage, resolve incidents and track error budgets</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
          <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4 mr-2" />New Incident</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total (30d)', value: metrics?.totalIncidents ?? '—', icon: Activity, color: 'text-blue-500' },
          { label: 'Open', value: metrics?.openCount ?? '—', icon: AlertTriangle, color: 'text-orange-500' },
          { label: 'MTTR (min)', value: metrics?.mttrMinutes ?? '—', icon: Timer, color: 'text-purple-500' },
          { label: 'Breached SLOs', value: metrics?.breachedSLOs ?? '—', icon: Shield, color: 'text-red-500' },
        ].map((k) => (
          <Card key={k.label}>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div><div className="text-2xl font-bold">{k.value}</div><div className="text-xs text-muted-foreground">{k.label}</div></div>
                <k.icon className={`h-8 w-8 ${k.color} opacity-70`} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="incidents">Incidents</TabsTrigger>
          <TabsTrigger value="slos">SLOs & Error Budgets</TabsTrigger>
        </TabsList>
        <TabsContent value="incidents" className="space-y-4">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search incidents..." className="max-w-sm" />
          </div>
          <Card>
            {loading ? (
              <div className="p-4 space-y-2">{[1,2,3,4].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
            ) : incidents.length === 0 ? (
              <EmptyState title="No incidents" description="Create an incident to start tracking" />
            ) : (
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Number</TableHead><TableHead>Title</TableHead><TableHead>Severity</TableHead>
                  <TableHead>Status</TableHead><TableHead>Service</TableHead><TableHead>Created</TableHead><TableHead />
                </TableRow></TableHeader>
                <TableBody>
                  {incidents.map((i) => (
                    <TableRow key={i.id} className="cursor-pointer" onClick={() => openIncident(i)}>
                      <TableCell className="font-mono text-xs">{i.incidentNumber}</TableCell>
                      <TableCell className="font-medium max-w-md truncate">{i.title}</TableCell>
                      <TableCell><Badge className={SEVERITY_STYLES[i.severity] || ''}>{i.severity}</Badge></TableCell>
                      <TableCell><Badge variant="outline" className={STATUS_STYLES[i.status] || ''}>{i.status}</Badge></TableCell>
                      <TableCell>{i.serviceName || '—'}</TableCell>
                      <TableCell className="text-xs">{i.createdAt ? new Date(i.createdAt).toLocaleString() : '—'}</TableCell>
                      <TableCell>
                        <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); advance(i); }}>
                          Advance <ArrowRight className="h-3 w-3 ml-1" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </TabsContent>
        <TabsContent value="slos" className="space-y-4">
          {slos.length === 0 ? (
            <EmptyState title="No SLOs defined" description="Service level objectives will appear here" />
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {slos.map((s) => (
                <Card key={s.id}>
                  <CardHeader><CardTitle className="text-base flex items-center justify-between">
                    <span className="flex items-center gap-2"><Gauge className="h-4 w-4" />{s.name}</span>
                    <Badge variant={s.status === 'breached' ? 'destructive' : 'default'}>{s.status}</Badge>
                  </CardTitle><CardDescription>{s.serviceName} · {s.key}</CardDescription></CardHeader>
                  <CardContent>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between"><span className="text-muted-foreground">Budget remaining</span><span className="font-medium">{s.errorBudget?.remainingPercentage?.toFixed(1) ?? '—'}%</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Burn rate</span><span className="font-medium">{s.errorBudget?.burnRate?.toFixed(2) ?? '—'}x</span></div>
                      <div className="w-full bg-slate-200 rounded-full h-2">
                        <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${Math.min(100, s.errorBudget?.remainingPercentage ?? 0)}%` }} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Modal open={createOpen} onOpenChange={setCreateOpen}>
        <ModalContent>
          <ModalHeader><ModalTitle>Create Incident</ModalTitle></ModalHeader>
          <div className="space-y-4 py-4">
            <div><label className="text-sm font-medium">Title</label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. API elevated error rate" /></div>
            <div><label className="text-sm font-medium">Service</label><Input value={form.serviceName} onChange={(e) => setForm({ ...form, serviceName: e.target.value })} placeholder="e.g. checkout-api" /></div>
            <div><label className="text-sm font-medium">Severity</label>
              <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} className="w-full rounded-md border bg-background p-2 text-sm">
                <option value="sev1_critical">SEV1 - Critical</option><option value="sev2_major">SEV2 - Major</option>
                <option value="sev3_minor">SEV3 - Minor</option><option value="sev4_low">SEV4 - Low</option>
              </select>
            </div>
            <div><label className="text-sm font-medium">Description</label><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What happened?" /></div>
          </div>
          <ModalFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={createIncident}>Create</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {selected && (
        <Modal open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
          <ModalContent>
            <ModalHeader><ModalTitle>{selected.incidentNumber}</ModalTitle></ModalHeader>
            <div className="space-y-2 py-2 text-sm">
              <div className="font-medium">{selected.title}</div>
              <div className="flex gap-2"><Badge className={SEVERITY_STYLES[selected.severity]}>{selected.severity}</Badge><Badge variant="outline">{selected.status}</Badge></div>
              <div className="text-muted-foreground">Created {selected.createdAt ? new Date(selected.createdAt).toLocaleString() : '—'}</div>
              {selected.metrics && <div className="grid grid-cols-3 gap-2 pt-2">
                <div className="rounded-md bg-muted p-2"><div className="text-lg font-bold">{selected.metrics.timeToDetectMinutes ?? '—'}</div><div className="text-xs text-muted-foreground">Detect (min)</div></div>
                <div className="rounded-md bg-muted p-2"><div className="text-lg font-bold">{selected.metrics.timeToResolveMinutes ?? '—'}</div><div className="text-xs text-muted-foreground">Resolve (min)</div></div>
                <div className="rounded-md bg-muted p-2"><div className="text-lg font-bold">{selected.metrics.errorBudgetBurned ?? '—'}</div><div className="text-xs text-muted-foreground">Budget burned</div></div>
              </div>}
            </div>
            <ModalFooter><Button variant="outline" onClick={() => setSelected(null)}>Close</Button></ModalFooter>
          </ModalContent>
        </Modal>
      )}
    </div>
  );
}
