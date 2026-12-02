'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Brain,
  Calendar,
  CheckCircle,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Database,
  Filter,
  FlaskConical,
  Globe,
  GitBranch,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Menu,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Server,
  Settings,
  Shield,
  Sparkles,
  Target,
  Terminal,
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

const BASE = '/private/mlops-platform';
const orgId = () => (typeof window !== 'undefined' ? localStorage.getItem('organization_id') ?? '' : '');

type TabId = 'models' | 'experiments' | 'runs' | 'deployments' | 'pipelines' | 'feature-store' | 'monitoring' | 'ab-tests' | 'registry' | 'compute';

interface MLModel {
  id: string;
  name: string;
  version: string;
  description?: string;
  model_type: string;
  framework: string;
  framework_version?: string;
  status: string;
  metrics?: Record<string, any>;
  deployed_at?: string;
  created_at: string;
  tags?: string[];
}

interface MLExperiment {
  id: string;
  name: string;
  description?: string;
  status: string;
  config?: Record<string, any>;
  best_run?: Record<string, any>;
  created_at: string;
}

interface MLRun {
  id: string;
  experiment_id?: string;
  model_id?: string;
  name: string;
  parameters: Record<string, any>;
  metrics?: Record<string, any>;
  status: string;
  started_at?: string;
  completed_at?: string;
  duration_seconds?: number;
}

interface MLDeployment {
  id: string;
  model_id: string;
  name: string;
  target: string;
  status: string;
  endpoint?: Record<string, any>;
  health_status?: Record<string, any>;
  performance_metrics?: Record<string, any>;
  total_requests: number;
  deployed_at?: string;
}

interface MLPipeline {
  id: string;
  name: string;
  description?: string;
  definition: Record<string, any>;
  status: string;
  last_run_at?: string;
  next_run_at?: string;
}

interface MLPipelineRun {
  id: string;
  pipeline_id: string;
  name: string;
  trigger_type: string;
  status: string;
  started_at?: string;
  completed_at?: string;
}

interface MLFeatureStore {
  id: string;
  name: string;
  version: string;
  description?: string;
  entity_type: string;
  features: any[];
  feature_groups?: any[];
  is_active: boolean;
  last_materialized_at?: string;
}

interface MLMonitoring {
  id: string;
  model_id: string;
  timestamp: string;
  predictions: Record<string, any>;
  data_drift?: Record<string, any>;
  concept_drift?: Record<string, any>;
  performance?: Record<string, any>;
  alerts?: any[];
}

interface MLABTest {
  id: string;
  name: string;
  model_a_id: string;
  model_b_id: string;
  config: Record<string, any>;
  status: string;
  results?: Record<string, any>;
  started_at?: string;
  completed_at?: string;
}

interface MLRegistry {
  id: string;
  model_id: string;
  stage: string;
  metadata?: Record<string, any>;
  entered_stage_at?: string;
}

interface MLComputeResource {
  id: string;
  name: string;
  type: string;
  config: Record<string, any>;
  status: string;
  current_usage?: Record<string, any>;
  quotas?: Record<string, any>;
}

const STATUS_STYLES: Record<string, string> = {
  draft: 'bg-amber-50 text-amber-700 border border-amber-200',
  active: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  running: 'bg-blue-50 text-blue-700 border border-blue-200',
  training: 'bg-blue-50 text-blue-700 border border-blue-200',
  validating: 'bg-amber-50 text-amber-700 border border-amber-200',
  staging: 'bg-sky-50 text-sky-700 border border-sky-200',
  production: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  archived: 'bg-slate-100 text-slate-600 border border-slate-200',
  failed: 'bg-rose-50 text-rose-700 border border-rose-200',
  deprecated: 'bg-slate-100 text-slate-600 border border-slate-200',
  completed: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  stopped: 'bg-amber-50 text-amber-700 border border-amber-200',
  killed: 'bg-rose-50 text-rose-700 border border-rose-200',
  pending: 'bg-sky-50 text-sky-700 border border-sky-200',
  deploying: 'bg-blue-50 text-blue-700 border border-blue-200',
  healthy: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  degraded: 'bg-amber-50 text-amber-700 border border-amber-200',
  unhealthy: 'bg-rose-50 text-rose-700 border border-rose-200',
  available: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  provisioning: 'bg-blue-50 text-blue-700 border border-blue-200',
  maintenance: 'bg-amber-50 text-amber-700 border border-amber-200',
  inconclusive: 'bg-slate-100 text-slate-600 border border-slate-200',
};

const humanize = (v?: string) => v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';
const formatDate = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(); };
const formatDateTime = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(); };
const money = (v?: number) => `$${(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const percent = (v?: number) => `${(v ?? 0).toFixed(1)}%`;

function StatusBadge({ value }: { value?: string }) {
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

export default function MLOpsPlatformPage() {
  const [tab, setTab] = useState<TabId>('models');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Data
  const [models, setModels] = useState<MLModel[]>([]);
  const [experiments, setExperiments] = useState<MLExperiment[]>([]);
  const [runs, setRuns] = useState<MLRun[]>([]);
  const [deployments, setDeployments] = useState<MLDeployment[]>([]);
  const [pipelines, setPipelines] = useState<MLPipeline[]>([]);
  const [pipelineRuns, setPipelineRuns] = useState<MLPipelineRun[]>([]);
  const [featureStores, setFeatureStores] = useState<MLFeatureStore[]>([]);
  const [monitoring, setMonitoring] = useState<MLMonitoring[]>([]);
  const [abTests, setABTests] = useState<MLABTest[]>([]);
  const [registry, setRegistry] = useState<MLRegistry[]>([]);
  const [computeResources, setComputeResources] = useState<MLComputeResource[]>([]);

  // Forms
  const [createModelOpen, setCreateModelOpen] = useState(false);
  const [modelForm, setModelForm] = useState({ name: '', version: '1.0.0', description: '', model_type: 'classification', framework: 'scikit_learn' });
  const [editModel, setEditModel] = useState<MLModel | null>(null);

  const [createExperimentOpen, setCreateExperimentOpen] = useState(false);
  const [experimentForm, setExperimentForm] = useState({ name: '', description: '', model_type: 'classification', framework: 'scikit_learn' });

  const [createPipelineOpen, setCreatePipelineOpen] = useState(false);
  const [pipelineForm, setPipelineForm] = useState({ name: '', description: '' });

  const [createFeatureStoreOpen, setCreateFeatureStoreOpen] = useState(false);
  const [featureStoreForm, setFeatureStoreForm] = useState({ name: '', version: '1.0.0', entity_type: '', description: '' });

  const [createABTestOpen, setCreateABTestOpen] = useState(false);
  const [abTestForm, setAbTestForm] = useState({ name: '', model_a_id: '', model_b_id: '', traffic_split: 50 });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        apiGet(`${BASE}/models`),
        apiGet(`${BASE}/experiments`),
        apiGet(`${BASE}/runs`),
        apiGet(`${BASE}/deployments`),
        apiGet(`${BASE}/pipelines`),
        apiGet(`${BASE}/pipeline-runs`),
        apiGet(`${BASE}/feature-store`),
        apiGet(`${BASE}/monitoring?limit=100`),
        apiGet(`${BASE}/ab-tests`),
        apiGet(`${BASE}/registry`),
        apiGet(`${BASE}/compute`),
      ]);
      
      const pick = <T,>(i: number, fallback: T): T => results[i].status === 'fulfilled' ? (results[i] as PromiseFulfilledResult<T>).value : fallback;
      
      setModels(pick(0, []));
      setExperiments(pick(1, []));
      setRuns(pick(2, []));
      setDeployments(pick(3, []));
      setPipelines(pick(4, []));
      setPipelineRuns(pick(5, []));
      setFeatureStores(pick(6, []));
      setMonitoring(pick(7, []));
      setABTests(pick(8, []));
      setRegistry(pick(9, []));
      setComputeResources(pick(10, []));
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load MLOps platform workspace.'));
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

  const handleCreateModel = async () => {
    await runAction('create-model', () => apiPost(`${BASE}/models`, modelForm), 'Model created');
    setCreateModelOpen(false);
    setModelForm({ name: '', version: '1.0.0', description: '', model_type: 'classification', framework: 'scikit_learn' });
  };

  const handleCreateExperiment = async () => {
    await runAction('create-experiment', () => apiPost(`${BASE}/experiments`, experimentForm), 'Experiment created');
    setCreateExperimentOpen(false);
    setExperimentForm({ name: '', description: '', model_type: 'classification', framework: 'scikit_learn' });
  };

  const handleCreatePipeline = async () => {
    await runAction('create-pipeline', () => apiPost(`${BASE}/pipelines`, pipelineForm), 'Pipeline created');
    setCreatePipelineOpen(false);
    setPipelineForm({ name: '', description: '' });
  };

  const handleCreateFeatureStore = async () => {
    await runAction('create-feature-store', () => apiPost(`${BASE}/feature-store`, featureStoreForm), 'Feature store created');
    setCreateFeatureStoreOpen(false);
    setFeatureStoreForm({ name: '', version: '1.0.0', entity_type: '', description: '' });
  };

  const handleCreateABTest = async () => {
    await runAction('create-ab-test', () => apiPost(`${BASE}/ab-tests`, abTestForm), 'A/B test created');
    setCreateABTestOpen(false);
    setAbTestForm({ name: '', model_a_id: '', model_b_id: '', traffic_split: 50 });
  };

  const productionModels = models.filter(m => m.status === 'production').length;
  const trainingModels = models.filter(m => m.status === 'training').length;
  const stagingModels = models.filter(m => m.status === 'staging').length;
  const runningDeployments = deployments.filter(d => d.status === 'running').length;

  const tabs = useMemo(() => [
    { id: 'models', label: 'Models', count: models.length, icon: Brain },
    { id: 'experiments', label: 'Experiments', count: experiments.length, icon: FlaskConical },
    { id: 'runs', label: 'Runs', count: runs.length, icon: Activity },
    { id: 'deployments', label: 'Deployments', count: deployments.length, icon: Rocket },
    { id: 'pipelines', label: 'Pipelines', count: pipelines.length, icon: Layers },
    { id: 'feature-store', label: 'Feature Store', count: featureStores.length, icon: Database },
    { id: 'monitoring', label: 'Monitoring', count: monitoring.length, icon: Activity },
    { id: 'ab-tests', label: 'A/B Tests', count: abTests.length, icon: Zap },
    { id: 'registry', label: 'Model Registry', count: registry.length, icon: BookOpen },
    { id: 'compute', label: 'Compute Resources', count: computeResources.length, icon: Server },
  ], [models.length, experiments.length, runs.length, deployments.length, pipelines.length, featureStores.length, monitoring.length, abTests.length, registry.length, computeResources.length]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">MLOps Platform</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            End-to-end ML lifecycle: experiments, training, deployment, monitoring, feature store, and model registry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>Refresh</Button>
          {tab === 'models' && models.length > 0 && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>Register Model</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Register New Model</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Name</span><Input value={modelForm.name} onChange={e => setModelForm({...modelForm, name: e.target.value})} placeholder="customer_churn_predictor" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Version</span><Input value={modelForm.version} onChange={e => setModelForm({...modelForm, version: e.target.value})} placeholder="1.0.0" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Description</span><Textarea value={modelForm.description} onChange={e => setModelForm({...modelForm, description: e.target.value})} placeholder="Model description" rows={3} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Model Type</span><Select value={modelForm.model_type} onValueChange={v => setModelForm({...modelForm, model_type: v})} options={[{value:'classification',label:'Classification'}, {value:'regression',label:'Regression'}, {value:'clustering',label:'Clustering'}, {value:'anomaly_detection',label:'Anomaly Detection'}, {value:'forecasting',label:'Forecasting'}, {value:'nlp',label:'NLP'}, {value:'computer_vision',label:'Computer Vision'}]} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Framework</span><Select value={modelForm.framework} onValueChange={v => setModelForm({...modelForm, framework: v})} options={[{value:'scikit_learn',label:'Scikit-Learn'}, {value:'tensorflow',label:'TensorFlow'}, {value:'pytorch',label:'PyTorch'}, {value:'xgboost',label:'XGBoost'}, {value:'lightgbm',label:'LightGBM'}, {value:'prophet',label:'Prophet'}]} /></label>
              </div>
            </DialogContent>
          </Dialog>}
          {tab === 'experiments' && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Experiment</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create Experiment</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Name</span><Input value={experimentForm.name} onChange={e => setExperimentForm({...experimentForm, name: e.target.value})} placeholder="churn_prediction_v1" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Description</span><Textarea value={experimentForm.description} onChange={e => setExperimentForm({...experimentForm, description: e.target.value})} placeholder="Experiment description" rows={3} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Model Type</span><Select value={experimentForm.model_type} onValueChange={v => setExperimentForm({...experimentForm, model_type: v})} options={[{value:'classification',label:'Classification'}, {value:'regression',label:'Regression'}, {value:'forecasting',label:'Forecasting'}]} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Framework</span><Select value={experimentForm.framework} onValueChange={v => setExperimentForm({...experimentForm, framework: v})} options={[{value:'scikit_learn',label:'Scikit-Learn'}, {value:'tensorflow',label:'TensorFlow'}, {value:'pytorch',label:'PyTorch'}, {value:'xgboost',label:'XGBoost'}]} /></label>
              </div>
            </DialogContent>
          </Dialog>}
          {tab === 'pipelines' && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Pipeline</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create Pipeline</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Name</span><Input value={pipelineForm.name} onChange={e => setPipelineForm({...pipelineForm, name: e.target.value})} placeholder="daily_retraining_pipeline" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Description</span><Textarea value={pipelineForm.description} onChange={e => setPipelineForm({...pipelineForm, description: e.target.value})} placeholder="Pipeline description" rows={3} /></label>
              </div>
            </DialogContent>
          </Dialog>}
          {tab === 'feature-store' && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New Feature Store</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create Feature Store</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Name</span><Input value={featureStoreForm.name} onChange={e => setFeatureStoreForm({...featureStoreForm, name: e.target.value})} placeholder="customer_features" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Version</span><Input value={featureStoreForm.version} onChange={e => setFeatureStoreForm({...featureStoreForm, version: e.target.value})} placeholder="1.0.0" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Entity Type</span><Input value={featureStoreForm.entity_type} onChange={e => setFeatureStoreForm({...featureStoreForm, entity_type: e.target.value})} placeholder="customer" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Description</span><Textarea value={featureStoreForm.description} onChange={e => setFeatureStoreForm({...featureStoreForm, description: e.target.value})} placeholder="Feature store description" rows={3} /></label>
              </div>
            </DialogContent>
          </Dialog>}
          {tab === 'ab-tests' && models.length >= 2 && <Dialog>
            <DialogTrigger asChild>
              <Button leftIcon={<Plus className="h-3.5 w-3.5" />}>New A/B Test</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create A/B Test</DialogTitle></DialogHeader>
              <div className="space-y-3 p-4">
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Name</span><Input value={abTestForm.name} onChange={e => setAbTestForm({...abTestForm, name: e.target.value})} placeholder="churn_model_ab_test" /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Model A (Control)</span><Select value={abTestForm.model_a_id} onValueChange={v => setAbTestForm({...abTestForm, model_a_id: v})} options={models.filter(m => m.status === 'production' || m.status === 'staging').map(m => ({value: m.id, label: `${m.name} v${m.version} (${m.status})`}))} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Model B (Treatment)</span><Select value={abTestForm.model_b_id} onValueChange={v => setAbTestForm({...abTestForm, model_b_id: v})} options={models.filter(m => m.status === 'production' || m.status === 'staging').map(m => ({value: m.id, label: `${m.name} v${m.version} (${m.status})`}))} /></label>
                <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-500">Traffic Split % (Model B)</span><Input type="number" min="1" max="99" value={abTestForm.traffic_split} onChange={e => setAbTestForm({...abTestForm, traffic_split: parseInt(e.target.value)})} placeholder="50" /></label>
              </div>
            </DialogContent>
          </Dialog>}
        </div>
      </header>
      {error && <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</div>}

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {loading ? <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((n) => <Skeleton key={n} variant="card" />)}</div> : (
        <>
          {tab === 'models' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KPICard title="Total Models" value={models.length} icon={Brain} />
                <KPICard title="Production" value={productionModels} icon={Rocket} change={{ value: models.length > 0 ? (productionModels / models.length) * 100 : 0, label: 'of total' }} trend="up" />
                <KPICard title="Staging" value={stagingModels} icon={GitBranch} />
                <KPICard title="Training" value={trainingModels} icon={Activity} />
              </div>

              {models.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Brain className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No models registered. Click "Register Model" to start.</p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {models.map(model => (
                    <Card key={model.id}>
                      <CardHeader className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2"><StatusBadge value={model.status} /></div>
                            <h3 className="mt-2 text-sm font-semibold text-slate-900">{model.name}</h3>
                            <p className="mt-1 text-xs text-slate-500 font-mono">v{model.version} · {humanize(model.model_type)} · {model.framework}</p>
                            {model.description && <p className="mt-1 text-xs text-slate-500 line-clamp-2">{model.description}</p>}
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-0 space-y-2">
                        {model.metrics?.test && (
                          <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                            {Object.entries(model.metrics.test).slice(0, 3).map(([k, v]) => (
                              <span key={k}><span className="font-medium">{humanize(k)}:</span> <span className="font-mono">{typeof v === 'number' ? v.toFixed(4) : String(v ?? '')}</span></span>
                            ))}
                          </div>
                        )}
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          {model.deployed_at && <span>Deployed: <span className="font-medium">{formatDateTime(model.deployed_at)}</span></span>}
                          {model.tags?.length && <span>Tags: {model.tags.join(', ')}</span>}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" className="flex-1">View Details</Button>
                          {model.status !== 'production' && model.status !== 'archived' && (
                            <Button size="sm" className="flex-1" leftIcon={<Rocket className="h-3.5 w-3.5" />}>Deploy</Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'experiments' && (
            <div className="space-y-4">
              {experiments.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <FlaskConical className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No experiments. Create one to track model training runs.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {experiments.map(exp => (
                    <Card key={exp.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><StatusBadge value={exp.status} /></div>
                            <h3 className="mt-1 text-sm font-semibold text-slate-900">{exp.name}</h3>
                            <p className="mt-1 text-xs text-slate-500">{exp.description || 'No description'}</p>
                            {exp.best_run?.metrics && (
                              <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                                {Object.entries(exp.best_run.metrics).slice(0, 3).map(([k, v]) => (
                                  <span key={k}><span className="font-medium">{humanize(k)}:</span> <span className="font-mono">{typeof v === 'number' ? v.toFixed(4) : String(v ?? '')}</span></span>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline">View Runs</Button>
                            <Button size="sm" variant="outline">Create Run</Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'runs' && (
            <div className="space-y-4">
              {runs.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Activity className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No training runs.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {runs.slice(0, 50).map(run => (
                    <div key={run.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2"><StatusBadge value={run.status} /></div>
                        <h4 className="mt-1 text-sm font-semibold text-slate-900">{run.name}</h4>
                        {run.experiment_id && <p className="mt-1 text-xs text-slate-500">Experiment: {run.experiment_id.slice(0, 8)}...</p>}
                        <div className="mt-1 flex gap-4 text-xs text-slate-500">
                          {run.duration_seconds && <span>Duration: <span className="font-mono">{run.duration_seconds}s</span></span>}
                          {run.started_at && <span>Started: <span className="font-mono">{formatDateTime(run.started_at)}</span></span>}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                        {run.metrics && Object.entries(run.metrics).slice(0, 3).map(([k, v]) => (
                          <span key={k}><span className="font-medium">{humanize(k)}:</span> <span className="font-mono">{typeof v === 'number' ? v.toFixed(4) : v}</span></span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'deployments' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-4">
                <KPICard title="Total Deployments" value={deployments.length} icon={Rocket} />
                <KPICard title="Running" value={runningDeployments} icon={Server} change={{ value: deployments.length > 0 ? (runningDeployments / deployments.length) * 100 : 0, label: 'of total' }} trend="up" />
                <KPICard title="Total Requests" value={deployments.reduce((sum, d) => sum + d.total_requests, 0).toLocaleString()} icon={Activity} />
              </div>

              {deployments.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Rocket className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No deployments. Deploy a model from the Models tab.</p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {deployments.map(dep => (
                    <Card key={dep.id}>
                      <CardHeader className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2"><StatusBadge value={dep.status} /><Badge variant="outline">{humanize(dep.target)}</Badge></div>
                            <h3 className="mt-2 text-sm font-semibold text-slate-900">{dep.name}</h3>
                            <p className="mt-1 text-xs text-slate-500">Model: {dep.model_id.slice(0, 8)}...</p>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-0 space-y-2">
                        {dep.endpoint?.url && (
                          <div className="flex items-center gap-2 text-xs">
                            <Globe className="h-3.5 w-3.5 text-slate-400" />
                            <span className="font-mono truncate max-w-xs">{dep.endpoint.url}</span>
                          </div>
                        )}
                        {dep.health_status && (
                          <div className="flex items-center gap-2">
                            <StatusBadge value={dep.health_status.status} />
                            <span className="text-xs text-slate-500">Uptime: {dep.health_status.uptime_percentage?.toFixed(2) ?? '—'}%</span>
                          </div>
                        )}
                        {dep.performance_metrics && (
                          <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                            {dep.performance_metrics.avg_latency_ms && <span>Avg Latency: <span className="font-mono">{dep.performance_metrics.avg_latency_ms}ms</span></span>}
                            {dep.performance_metrics.error_rate && <span>Error Rate: <span className="font-mono">{dep.performance_metrics.error_rate.toFixed(4)}%</span></span>}
                            {dep.performance_metrics.requests_per_second && <span>RPS: <span className="font-mono">{dep.performance_metrics.requests_per_second}</span></span>}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 pt-2">
                          <Button size="sm" variant="outline" className="flex-1">View Metrics</Button>
                          {dep.status === 'running' && <Button size="sm" variant="outline" className="flex-1" leftIcon={<Terminal className="h-3.5 w-3.5" />}>Logs</Button>}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'pipelines' && (
            <div className="space-y-4">
              {pipelines.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Layers className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No pipelines. Create one to orchestrate ML workflows.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pipelines.map(pipeline => (
                    <Card key={pipeline.id}>
                      <CardHeader className="p-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2"><StatusBadge value={pipeline.status} /></div>
                          <h3 className="text-sm font-semibold text-slate-900">{pipeline.name}</h3>
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-0 space-y-2">
                        <p className="text-xs text-slate-500">{pipeline.description || 'No description'}</p>
                        <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                          {pipeline.definition?.nodes && <span>Nodes: <span className="font-medium">{pipeline.definition.nodes.length}</span></span>}
                          {pipeline.last_run_at && <span>Last Run: <span className="font-medium">{formatDateTime(pipeline.last_run_at)}</span></span>}
                          {pipeline.next_run_at && <span>Next Run: <span className="font-medium">{formatDateTime(pipeline.next_run_at)}</span></span>}
                        </div>
                        <div className="flex flex-wrap gap-2 pt-2">
                          <Button size="sm" variant="outline" className="flex-1" leftIcon={<Play className="h-3.5 w-3.5" />}>Run Now</Button>
                          <Button size="sm" variant="outline" className="flex-1">View Runs</Button>
                          <Button size="sm" variant="outline" className="flex-1">Edit</Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'feature-store' && (
            <div className="space-y-4">
              {featureStores.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Database className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No feature stores. Create one to manage ML features.</p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {featureStores.map(fs => (
                    <Card key={fs.id}>
                      <CardHeader className="p-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="flex items-center gap-2"><StatusBadge value={fs.is_active ? 'active' : 'inactive'} /></div>
                            <h3 className="mt-2 text-sm font-semibold text-slate-900">{fs.name}</h3>
                            <p className="mt-1 text-xs text-slate-500">v{fs.version} · Entity: {fs.entity_type}</p>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-0 space-y-2">
                        <p className="text-xs text-slate-500">{fs.description || 'No description'}</p>
                        <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                          <span>Features: <span className="font-medium">{fs.features?.length ?? 0}</span></span>
                          <span>Groups: <span className="font-medium">{fs.feature_groups?.length ?? 0}</span></span>
                        </div>
                        {fs.last_materialized_at && (
                          <div className="text-xs text-slate-400">Last materialized: {formatDateTime(fs.last_materialized_at)}</div>
                        )}
                        <div className="flex flex-wrap gap-2 pt-2">
                          <Button size="sm" variant="outline" className="flex-1">View Features</Button>
                          <Button size="sm" variant="outline" className="flex-1">Materialize</Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'monitoring' && (
            <div className="space-y-4">
              {monitoring.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Activity className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No monitoring data. Deploy models to start monitoring.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {monitoring.slice(0, 20).map(mon => (
                    <Card key={mon.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-400">{formatDateTime(mon.timestamp)}</span></div>
                            <h3 className="mt-1 text-sm font-semibold text-slate-900">Model: {mon.model_id.slice(0, 8)}...</h3>
                            <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
                              <span>Predictions: <span className="font-mono">{mon.predictions.count.toLocaleString()}</span></span>
                              <span>P95 Latency: <span className="font-mono">{mon.predictions.latency_p95_ms}ms</span></span>
                              <span>Error Rate: <span className="font-mono">{mon.predictions.error_rate.toFixed(4)}%</span></span>
                            </div>
                            {mon.data_drift?.drift_detected && (
                              <div className="mt-2 flex items-center gap-2">
                                <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                                <span className="text-xs text-amber-600">Data drift detected! Overall PSI: {mon.data_drift.overall_psi.toFixed(3)}</span>
                              </div>
                            )}
                            {mon.concept_drift?.detected && (
                              <div className="mt-1 flex items-center gap-2">
                                <AlertCircle className="h-3.5 w-3.5 text-rose-500" />
                                <span className="text-xs text-rose-600">Concept drift detected! Score: {mon.concept_drift.score.toFixed(3)}</span>
                              </div>
                            )}
                          </div>
                          {mon.alerts?.length && (
                            <div className="flex flex-wrap gap-1">
                              {mon.alerts.slice(0, 3).map((alert, idx) => (
                                <Badge key={idx} variant={alert.severity === 'critical' ? 'destructive' : alert.severity === 'warning' ? 'outline' : 'secondary'} className="text-[10px]">
                                  {alert.type}: {alert.metric}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'ab-tests' && (
            <div className="space-y-4">
              {abTests.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Zap className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No A/B tests. Create one to compare model variants.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {abTests.map(test => (
                    <Card key={test.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><StatusBadge value={test.status} /></div>
                            <h3 className="mt-1 text-sm font-semibold text-slate-900">{test.name}</h3>
                            <p className="mt-1 text-xs text-slate-500">A: {test.model_a_id.slice(0, 8)}... vs B: {test.model_b_id.slice(0, 8)}...</p>
                            <div className="mt-2 flex gap-4 text-xs text-slate-500">
                              <span>Split: <span className="font-mono">{test.config.traffic_split}% / {100 - test.config.traffic_split}%</span></span>
                              {test.started_at && <span>Started: <span className="font-medium">{formatDate(test.started_at)}</span></span>}
                              {test.completed_at && <span>Completed: <span className="font-medium">{formatDate(test.completed_at)}</span></span>}
                            </div>
                            {test.results?.winner && (
                              <div className="mt-2 flex items-center gap-2">
                                <span className="text-xs font-medium text-emerald-600">Winner: Model {test.results.winner}</span>
                                {test.results.recommendation && <span className="text-xs text-slate-500">{test.results.recommendation}</span>}
                              </div>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline">View Details</Button>
                            {test.status === 'running' && <Button size="sm" variant="outline">Stop</Button>}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'registry' && (
            <div className="space-y-4">
              {registry.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <BookOpen className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No models in registry. Promote models from staging to production.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {registry.map(reg => (
                    <div key={reg.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-slate-100"><BookOpen className="h-5 w-5 text-slate-600" /></div>
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">Model: {reg.model_id.slice(0, 8)}...</h4>
                          <p className="text-xs text-slate-500">Stage: <span className="font-medium">{reg.stage}</span></p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge value={reg.stage} />
                        {reg.entered_stage_at && <span className="text-xs text-slate-400">Since: {formatDate(reg.entered_stage_at)}</span>}
                        {reg.metadata?.business_owner && <span className="text-xs text-slate-400">Owner: {reg.metadata.business_owner}</span>}
                        <Button size="sm" variant="outline">Promote</Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'compute' && (
            <div className="space-y-4">
              {computeResources.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                  <Server className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">No compute resources configured.</p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {computeResources.map(cr => (
                    <Card key={cr.id}>
                      <CardHeader className="p-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="flex items-center gap-2"><StatusBadge value={cr.status} /><Badge variant="outline">{humanize(cr.type)}</Badge></div>
                            <h3 className="mt-2 text-sm font-semibold text-slate-900">{cr.name}</h3>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="p-4 pt-0 space-y-2">
                        {cr.current_usage && (
                          <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                            <span>CPU: <span className="font-mono">{cr.current_usage.cpu_cores} cores</span></span>
                            <span>Memory: <span className="font-mono">{cr.current_usage.memory_gb} GB</span></span>
                            {cr.current_usage.gpu_count && <span>GPU: <span className="font-mono">{cr.current_usage.gpu_count}</span></span>}
                          </div>
                        )}
                        {cr.quotas?.max_cpu_cores && (
                          <div className="text-xs text-slate-400">Quota: {cr.quotas.max_cpu_cores} CPU / {cr.quotas.max_memory_gb} GB / {cr.quotas.max_gpu_count ?? 0} GPU</div>
                        )}
                        <div className="flex flex-wrap gap-2 pt-2">
                          <Button size="sm" variant="outline" className="flex-1">Details</Button>
                          <Button size="sm" variant="outline" className="flex-1">Scale</Button>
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

