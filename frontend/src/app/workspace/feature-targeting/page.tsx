'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Archive,
  ArrowUpRight,
  Brain,
  Calendar,
  CheckCircle,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Filter,
  Loader2,
  Lock,
  Maximize2,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  TrendingDown,
  Unlock,
  UserCheck,
  XCircle,
  Users,
  Zap,
  Eye,
  EyeOff,
  Edit,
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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';

const BASE = '/private/feature-targeting';
const orgId = () => (typeof window !== 'undefined' ? localStorage.getItem('organization_id') ?? '' : '');

type TabId = 'flags' | 'segments' | 'rules' | 'evaluations';

interface FeatureFlag {
  id: string;
  organizationId: string;
  key: string;
  name: string;
  description?: string;
  enabled: boolean;
  defaultVariant: 'on' | 'off';
  rolloutPercentage: number;
  status: 'draft' | 'active' | 'archived';
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

interface AudienceSegment {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  criteria: Record<string, any>;
  userCount: number;
  createdAt: string;
}

interface TargetingRule {
  id: string;
  organizationId: string;
  flagId: string;
  segmentId?: string;
  variant: 'on' | 'off';
  priority: number;
  createdAt: string;
}

interface FlagEvaluation {
  id: string;
  organizationId: string;
  flagId: string;
  userId: string;
  segmentId?: string;
  variant: 'on' | 'off';
  matchedRuleId?: string;
  evaluatedAt: string;
}

const STATUS_STYLES: Record<string, string> = {
  draft: 'bg-amber-50 text-amber-700 border border-amber-200',
  active: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  archived: 'bg-slate-100 text-slate-600 border border-slate-200',
  on: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  off: 'bg-slate-100 text-slate-600 border border-slate-200',
};

const humanize = (v?: string) => v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';
const formatDate = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(); };
const formatDateTime = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(); };
const money = (v?: number) => `$${(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const percent = (v?: number) => `${(v ?? 0).toFixed(1)}%`;

function StatusBadge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLES[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{humanize(value)}</span>;
}

function VariantBadge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLES[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{humanize(value)}</span>;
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

export default function FeatureTargetingPage() {
  const [tab, setTab] = useState<TabId>('flags');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Data
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [segments, setSegments] = useState<AudienceSegment[]>([]);
  const [rules, setRules] = useState<TargetingRule[]>([]);
  const [evaluations, setEvaluations] = useState<FlagEvaluation[]>([]);

  // Forms
  const [createFlagOpen, setCreateFlagOpen] = useState(false);
  const [flagForm, setFlagForm] = useState({ key: '', name: '', description: '', defaultVariant: 'off' as 'on' | 'off', rolloutPercentage: 0 });
  const [editFlag, setEditFlag] = useState<FeatureFlag | null>(null);
  const [editFlagForm, setEditFlagForm] = useState({ name: '', description: '', enabled: false, defaultVariant: 'off' as 'on' | 'off', rolloutPercentage: 0, status: 'draft' as 'draft' | 'active' | 'archived' });

  const [createSegmentOpen, setCreateSegmentOpen] = useState(false);
  const [segmentForm, setSegmentForm] = useState({ name: '', description: '', criteria: {} });
  const [editSegment, setEditSegment] = useState<AudienceSegment | null>(null);
  const [editSegmentForm, setEditSegmentForm] = useState({ name: '', description: '', criteria: {} });

  const [createRuleOpen, setCreateRuleOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({ flagId: '', segmentId: '', variant: 'on' as 'on' | 'off', priority: 0 });

  const [evaluateOpen, setEvaluateOpen] = useState(false);
  const [evaluateForm, setEvaluateForm] = useState({ flagKey: '', userId: '', attributes: '' });
  const [evaluationResult, setEvaluationResult] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        apiGet(`${BASE}/flags`),
        apiGet(`${BASE}/segments`),
        apiGet(`${BASE}/rules`),
        apiGet(`${BASE}/evaluations?limit=100`),
      ]);
      
      const pick = <T,>(i: number, fallback: T): T => results[i].status === 'fulfilled' ? (results[i] as PromiseFulfilledResult<T>).value : fallback;
      
      setFlags(pick(0, []));
      setSegments(pick(1, []));
      setRules(pick(2, []));
      setEvaluations(pick(3, []));
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load feature targeting workspace.'));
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

  const handleCreateFlag = async () => {
    await runAction('create-flag', () => apiPost(`${BASE}/flags`, flagForm), 'Feature flag created');
    setCreateFlagOpen(false);
    setFlagForm({ key: '', name: '', description: '', defaultVariant: 'off', rolloutPercentage: 0 });
  };

  const handleUpdateFlag = async () => {
    if (!editFlag) return;
    await runAction(`update-flag-${editFlag.id}`, () => apiPut(`${BASE}/flags/${editFlag.id}`, editFlagForm), 'Feature flag updated');
    setEditFlag(null);
  };

  const handleDeleteFlag = (flagId: string) => {
    if (confirm('Delete this feature flag?')) {
      runAction(`delete-flag-${flagId}`, () => apiDelete(`${BASE}/flags/${flagId}`), 'Feature flag deleted');
    }
  };

  const handleToggleFlag = (flag: FeatureFlag) => {
    runAction(`toggle-flag-${flag.id}`, () => apiPut(`${BASE}/flags/${flag.id}`, { enabled: !flag.enabled }), `Flag ${!flag.enabled ? 'enabled' : 'disabled'}`);
  };

  const handleCreateSegment = async () => {
    await runAction('create-segment', () => apiPost(`${BASE}/segments`, segmentForm), 'Audience segment created');
    setCreateSegmentOpen(false);
    setSegmentForm({ name: '', description: '', criteria: {} });
  };

  const handleUpdateSegment = async () => {
    if (!editSegment) return;
    await runAction(`update-segment-${editSegment.id}`, () => apiPut(`${BASE}/segments/${editSegment.id}`, editSegmentForm), 'Segment updated');
    setEditSegment(null);
  };

  const handleDeleteSegment = (segmentId: string) => {
    if (confirm('Delete this audience segment?')) {
      runAction(`delete-segment-${segmentId}`, () => apiDelete(`${BASE}/segments/${segmentId}`), 'Segment deleted');
    }
  };

  const handleCreateRule = async () => {
    await runAction('create-rule', () => apiPost(`${BASE}/rules`, ruleForm), 'Targeting rule created');
    setCreateRuleOpen(false);
    setRuleForm({ flagId: '', segmentId: '', variant: 'on', priority: 0 });
  };

  const handleDeleteRule = (ruleId: string) => {
    if (confirm('Delete this targeting rule?')) {
      runAction(`delete-rule-${ruleId}`, () => apiDelete(`${BASE}/rules/${ruleId}`), 'Rule deleted');
    }
  };

  const handleEvaluate = async () => {
    try {
      const result = await apiPost(`${BASE}/evaluate`, evaluateForm);
      setEvaluationResult(result);
      toast.success('Evaluation complete');
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Evaluation failed'));
    }
  };

  const activeFlags = flags.filter(f => f.enabled && f.status === 'active').length;
  const draftFlags = flags.filter(f => f.status === 'draft').length;
  const archivedFlags = flags.filter(f => f.status === 'archived').length;

  const rulesByFlag = useMemo(() => {
    const groups: Record<string, TargetingRule[]> = {};
    rules.forEach(r => { (groups[r.flagId] ||= []).push(r); });
    return groups;
  }, [rules]);

  const tabs = useMemo(() => [
    { id: 'flags', label: 'Feature Flags', count: flags.length, icon: Zap },
    { id: 'segments', label: 'Audience Segments', count: segments.length, icon: Users },
    { id: 'rules', label: 'Targeting Rules', count: rules.length, icon: Target },
    { id: 'evaluations', label: 'Evaluations', count: evaluations.length, icon: Activity },
  ], [flags.length, segments.length, rules.length, evaluations.length]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Feature Targeting & Rollouts</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Manage feature flags, audience segments, targeting rules, and gradual rollouts with A/B testing support.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>Refresh</Button>
          {tab === 'flags' && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Flag</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create Feature Flag</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Key (unique)</span><Input value={flagForm.key} onChange={e => setFlagForm({...flagForm, key: e.target.value})} placeholder="new_feature" maxLength={120} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Name</span><Input value={flagForm.name} onChange={e => setFlagForm({...flagForm, name: e.target.value})} placeholder="New Feature" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Description</span><Textarea value={flagForm.description} onChange={e => setFlagForm({...flagForm, description: e.target.value})} placeholder="What does this flag control?" rows={3} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Default Variant</span><Select value={flagForm.defaultVariant} onValueChange={v => setFlagForm({...flagForm, defaultVariant: v as 'on' | 'off'})} options={[{value:'off',label:'Off'}, {value:'on',label:'On'}]} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Rollout %</span><Input type="number" min="0" max="100" step="0.1" value={flagForm.rolloutPercentage} onChange={e => setFlagForm({...flagForm, rolloutPercentage: parseFloat(e.target.value)})} placeholder="0" /></label>
              </div>
            </DialogContent>
          </Dialog>}
          {tab === 'segments' && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Segment</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create Audience Segment</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Name</span><Input value={segmentForm.name} onChange={e => setSegmentForm({...segmentForm, name: e.target.value})} placeholder="Enterprise Customers" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Description</span><Textarea value={segmentForm.description} onChange={e => setSegmentForm({...segmentForm, description: e.target.value})} placeholder="Users with enterprise plan" rows={3} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Criteria (JSON)</span><Textarea value={JSON.stringify(segmentForm.criteria, null, 2)} onChange={e => { try { setSegmentForm({...segmentForm, criteria: JSON.parse(e.target.value)}); } catch {} }} placeholder='{"plan": "enterprise", "region": ["US", "EU"]}' rows={5} className="font-mono text-xs" /></label>
              </div>
            </DialogContent>
          </Dialog>}
          {tab === 'rules' && flags.length > 0 && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Rule</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create Targeting Rule</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Feature Flag</span><Select value={ruleForm.flagId} onValueChange={v => setRuleForm({...ruleForm, flagId: v})} options={flags.map(f => ({value: f.id, label: f.name}))} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Audience Segment (optional)</span><Select value={ruleForm.segmentId} onValueChange={v => setRuleForm({...ruleForm, segmentId: v})} options={[{value:'',label:'All Users (no segment)'}, ...segments.map(s => ({value: s.id, label: s.name}))]} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Variant</span><Select value={ruleForm.variant} onValueChange={v => setRuleForm({...ruleForm, variant: v as 'on' | 'off'})} options={[{value:'on',label:'On'}, {value:'off',label:'Off'}]} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Priority</span><Input type="number" min="0" value={ruleForm.priority} onChange={e => setRuleForm({...ruleForm, priority: parseInt(e.target.value)})} placeholder="0" /></label>
              </div>
            </DialogContent>
          </Dialog>}
          {tab === 'evaluations' && flags.length > 0 && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>Evaluate Flag</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Evaluate Feature Flag</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Flag Key</span><Select value={evaluateForm.flagKey} onValueChange={v => setEvaluateForm({...evaluateForm, flagKey: v})} options={flags.map(f => ({value: f.key, label: f.name}))} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">User ID</span><Input value={evaluateForm.userId} onChange={e => setEvaluateForm({...evaluateForm, userId: e.target.value})} placeholder="user_123" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">User Attributes (JSON)</span><Textarea value={evaluateForm.attributes} onChange={e => setEvaluateForm({...evaluateForm, attributes: e.target.value})} placeholder='{"plan": "enterprise", "region": "US"}' rows={4} className="font-mono text-xs" /></label>
              </div>
            </DialogContent>
          </Dialog>}
        </div>
      </header>
      {error && <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</div>}

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {loading ? <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((n) => <Skeleton key={n} variant="card" />)}</div> : (
        <>
          {tab === 'flags' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KPICard title="Total Flags" value={flags.length} icon={Zap} />
                <KPICard title="Active" value={activeFlags} icon={CheckCircle} change={{ value: flags.length > 0 ? (activeFlags / flags.length) * 100 : 0, label: 'of total' }} trend="up" />
                <KPICard title="Draft" value={draftFlags} icon={Activity} />
                <KPICard title="Archived" value={archivedFlags} icon={Archive} />
              </div>

              {flags.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Zap className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No feature flags. Create one to get started.</p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {flags.map(flag => {
                    const flagRules = rulesByFlag[flag.id] || [];
                    return (
                      <Card key={flag.id}>
                        <CardHeader className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2"><StatusBadge value={flag.status} /><VariantBadge value={flag.defaultVariant} /></div>
                              <h3 className="mt-2 text-sm font-semibold text-slate-900">{flag.name}</h3>
                              <p className="mt-1 text-xs text-slate-500 font-mono">{flag.key}</p>
                              {flag.description && <p className="mt-1 text-xs text-slate-500 line-clamp-2">{flag.description}</p>}
                            </div>
                            <div className="flex items-center gap-2">
                              <Switch checked={flag.enabled} onCheckedChange={v => handleToggleFlag(flag)} />
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="p-4 pt-0 space-y-2">
                          <div className="flex items-center gap-4 text-xs text-slate-500">
                            <span>Rollout: <span className="font-mono">{percent(flag.rolloutPercentage)}</span></span>
                            <span>Rules: <span className="font-medium">{flagRules.length}</span></span>
                          </div>
                          <Progress value={flag.rolloutPercentage} className="h-2" />
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" className="flex-1" onClick={() => { setEditFlag(flag); setEditFlagForm({ name: flag.name, description: flag.description || '', enabled: flag.enabled, defaultVariant: flag.defaultVariant, rolloutPercentage: flag.rolloutPercentage, status: flag.status }); }}>Edit</Button>
                            <Button size="sm" variant="outline" className="flex-1" onClick={() => handleDeleteFlag(flag.id)}>Delete</Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'segments' && (
            <div className="space-y-4">
              {segments.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Users className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No audience segments. Create one to target specific user groups.</p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {segments.map(segment => (
                    <Card key={segment.id}>
                      <CardHeader className="p-4">
                        <h3 className="text-sm font-semibold text-slate-900">{segment.name}</h3>
                        <p className="mt-1 text-xs text-slate-500">{segment.description || 'No description'}</p>
                      </CardHeader>
                      <CardContent className="p-4 pt-0 space-y-2">
                        <div className="flex items-center gap-4 text-xs text-slate-500">
                          <span>Users: <span className="font-mono">{segment.userCount.toLocaleString()}</span></span>
                        </div>
                        <div className="rounded border border-slate-200 bg-slate-50 p-2 max-h-32 overflow-auto">
                          <pre className="text-[10px] font-mono text-slate-700">{JSON.stringify(segment.criteria, null, 2)}</pre>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" className="flex-1" onClick={() => { setEditSegment(segment); setEditSegmentForm({ name: segment.name, description: segment.description || '', criteria: segment.criteria }); }}>Edit</Button>
                          <Button size="sm" variant="outline" className="flex-1" onClick={() => handleDeleteSegment(segment.id)}>Delete</Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'rules' && (
            <div className="space-y-4">
              {rules.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Target className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No targeting rules. Create rules to control which users see which variants.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {flags.map(flag => {
                    const flagRules = rulesByFlag[flag.id] || [];
                    if (flagRules.length === 0) return null;
                    return (
                      <Card key={flag.id}>
                        <CardHeader className="p-4">
                          <h3 className="text-sm font-semibold text-slate-900">{flag.name} <span className="text-slate-500 font-normal">({flag.key})</span></h3>
                        </CardHeader>
                        <CardContent className="p-4 pt-0">
                          <div className="divide-y divide-slate-100">
                            {flagRules.sort((a, b) => b.priority - a.priority).map(rule => (
                              <div key={rule.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                <div className="flex-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2"><VariantBadge value={rule.variant} /><Badge variant="outline">Priority: {rule.priority}</Badge></div>
                                  {rule.segmentId && (
                                    <p className="mt-1 text-sm text-slate-600">
                                      Segment: <span className="font-medium">{segments.find(s => s.id === rule.segmentId)?.name || rule.segmentId}</span>
                                    </p>
                                  )}
                                  {!rule.segmentId && <p className="mt-1 text-sm text-slate-600">Applies to: <span className="font-medium">All Users</span></p>}
                                </div>
                                <Button size="sm" variant="outline" onClick={() => handleDeleteRule(rule.id)} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Delete</Button>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'evaluations' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {evaluationResult && (
                  <Card className="flex-1">
                    <CardHeader className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">Evaluation Result</h3>
                          <p className="mt-1 text-xs text-slate-500">Flag: {evaluationResult.flagKey} · User: {evaluationResult.userId}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <VariantBadge value={evaluationResult.variant} />
                          <span className="text-sm font-mono text-slate-700">{evaluationResult.matchedRuleId ? `Matched rule: ${evaluationResult.matchedRuleId.slice(0, 8)}...` : 'Default variant'}</span>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      <pre className="text-[10px] font-mono text-slate-700 rounded border border-slate-200 bg-slate-50 p-3 max-h-64 overflow-auto">{JSON.stringify(evaluationResult, null, 2)}</pre>
                    </CardContent>
                  </Card>
                )}
              </div>

              {evaluations.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Activity className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No evaluations yet. Use "Evaluate Flag" to test flag targeting.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {evaluations.slice(0, 50).map(eval => (
                    <Card key={eval.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><VariantBadge value={eval.variant} /><span className="text-xs text-slate-400">{formatDateTime(eval.evaluatedAt)}</span></div>
                            <h3 className="mt-1 text-sm font-semibold text-slate-900">{eval.flagId.slice(0, 8)}...</h3>
                            <p className="mt-1 text-xs text-slate-500">User: {eval.userId} · {eval.matchedRuleId ? `Rule: ${eval.matchedRuleId.slice(0, 8)}...` : 'Default'}</p>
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
