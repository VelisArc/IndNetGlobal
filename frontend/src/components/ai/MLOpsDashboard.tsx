'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { apiGet, apiPost } from '@/lib/api';
import {
  Cpu, Database, GitBranch, Rocket, Shield, Search, Filter, X, Plus, Minus,
  BarChart2, LineChart, PieChart, Activity, Zap, Brain, ChevronDown, ChevronUp,
  Link, Unlink, Eye, Download, Settings, RefreshCw, AlertTriangle, CheckCircle, XCircle, HelpCircle,
  TrendingUp, TrendingDown, Minus as MinusIcon, Clock, Play, Pause, CircleStop as Stop, Square, Terminal, FileText, Save,
  Layers, Network, Server, Monitor, Bug, FlaskConical, Beaker, GitCompare, ArrowRight, ArrowLeft,
  Package, Box, Tag, Flag, Bell, BellOff, Calendar, Clock as ClockIcon
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface ModelRegistry {
  id: string;
  name: string;
  description: string;
  model_type: string;
  tags: string[];
  latest_version?: string;
  production_version?: string;
  staging_version?: string;
  created_at: string;
  updated_at: string;
  owner_team?: string;
  labels: Record<string, string>;
}

interface ModelVersion {
  id: string;
  model_id: string;
  version: string;
  stage: 'none' | 'staging' | 'production' | 'archived' | 'deprecated';
  model_type: string;
  artifact_uri: string;
  run_id: string;
  experiment_id: string;
  metrics: Record<string, number>;
  params: Record<string, any>;
  tags: Record<string, string>;
  signature: any;
  flavor: any;
  size_bytes: number;
  checksum: string;
  created_at: string;
  updated_at: string;
  description?: string;
  aliases: string[];
  deployment_status?: DeploymentStatus;
}

interface DeploymentStatus {
  target: string;
  status: 'pending' | 'deploying' | 'running' | 'failed' | 'stopped';
  endpoint_url?: string;
  replica_count: number;
  auto_scaling: boolean;
  min_replicas: number;
  max_replicas: number;
  cpu_request?: string;
  memory_request?: string;
  last_deployed_at?: string;
  error_message?: string;
}

interface Experiment {
  id: string;
  name: string;
  description: string;
  artifact_location: string;
  tags: Record<string, string>;
  created_at: string;
  updated_at: string;
}

interface Run {
  id: string;
  experiment_id: string;
  name: string;
  status: 'running' | 'completed' | 'failed' | 'killed';
  start_time: string;
  end_time?: string;
  artifacts_uri: string;
  parameters: Record<string, any>;
  metrics: Record<string, number>;
  tags: Record<string, string>;
  user_id: string;
}

interface ModelDeployment {
  id: string;
  model_version_id: string;
  target: string;
  name: string;
  config: any;
  status: DeploymentStatus;
  created_at: string;
  updated_at: string;
}

interface ABTestConfig {
  id: string;
  name: string;
  description: string;
  model_a_version_id: string;
  model_b_version_id: string;
  traffic_split: number;
  start_time: string;
  end_time?: string;
  status: 'draft' | 'running' | 'completed' | 'stopped';
  success_metrics: string[];
  minimum_sample_size: number;
  confidence_level: number;
  created_by?: string;
  created_at: string;
}

interface ABTestResult {
  test_id: string;
  model_a_metrics: Record<string, number[]>;
  model_b_metrics: Record<string, number[]>;
  statistical_significance: Record<string, { p_value: number; significant: boolean }>;
  lift: Record<string, number>;
  recommendation: 'model_a' | 'model_b' | 'inconclusive';
  confidence_intervals: Record<string, [number, number]>;
}

interface MonitoringConfig {
  model_version_id: string;
  enabled: boolean;
  metrics: MonitoringMetric[];
  alerts: MonitoringAlert[];
  data_drift_config: DataDriftConfig;
  concept_drift_config: ConceptDriftConfig;
}

interface MonitoringMetric {
  name: string;
  type: 'latency' | 'throughput' | 'error_rate' | 'accuracy' | 'custom';
  query: string;
  interval_seconds: number;
  aggregation: string;
}

interface MonitoringAlert {
  name: string;
  metric: string;
  condition: 'gt' | 'lt' | 'eq' | 'gte' | 'lte';
  threshold: number;
  duration_minutes: number;
  severity: 'info' | 'warning' | 'critical';
  notification_channels: string[];
  cooldown_minutes: number;
}

interface DataDriftConfig {
  enabled: boolean;
  reference_dataset_id: string;
  features: string[];
  methods: string[];
  thresholds: Record<string, number>;
  check_interval_hours: number;
}

interface ConceptDriftConfig {
  enabled: boolean;
  detection_method: string;
  sensitivity: number;
  min_samples: number;
  check_interval_hours: number;
}

const modelTypeIcons: Record<string, React.ReactNode> = {
  sklearn: <FlaskConical className="h-4 w-4" />,
  xgboost: <TrendingUp className="h-4 w-4" />,
  lightgbm: <Beaker className="h-4 w-4" />,
  catboost: <Package className="h-4 w-4" />,
  pytorch: <Cpu className="h-4 w-4" />,
  tensorflow: <Brain className="h-4 w-4" />,
  onnx: <Box className="h-4 w-4" />,
  custom: <Settings className="h-4 w-4" />,
  gnn: <Network className="h-4 w-4" />,
  llm_finetuned: <FlaskConical className="h-4 w-4" />,
};

const stageColors: Record<string, string> = {
  none: 'bg-slate-100 text-slate-600',
  staging: 'bg-blue-100 text-blue-600',
  production: 'bg-emerald-100 text-emerald-600',
  archived: 'bg-amber-100 text-amber-700',
  deprecated: 'bg-red-100 text-red-600',
};

const statusColors: Record<string, string> = {
  running: 'bg-blue-100 text-blue-600',
  completed: 'bg-emerald-100 text-emerald-600',
  failed: 'bg-red-100 text-red-600',
  killed: 'bg-slate-100 text-slate-600',
  pending: 'bg-amber-100 text-amber-600',
  deploying: 'bg-blue-100 text-blue-600',
  stopped: 'bg-slate-100 text-slate-600',
};

const deploymentStatusColors: Record<string, string> = {
  pending: 'bg-slate-100 text-slate-600',
  deploying: 'bg-blue-100 text-blue-600',
  running: 'bg-emerald-100 text-emerald-600',
  failed: 'bg-red-100 text-red-600',
  stopped: 'bg-slate-100 text-slate-600',
};

const severityColors: Record<string, string> = {
  info: 'bg-blue-100 text-blue-600',
  warning: 'bg-amber-100 text-amber-700',
  critical: 'bg-red-100 text-red-600',
};

export function MLOpsDashboard() {
  const [activeTab, setActiveTab] = useState<'registry' | 'versions' | 'experiments' | 'deployments' | 'abtest' | 'monitoring' | 'lineage'>('registry');
  const [loading, setLoading] = useState(false);
  const [models, setModels] = useState<ModelRegistry[]>([]);
  const [versions, setVersions] = useState<ModelVersion[]>([]);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [deployments, setDeployments] = useState<ModelDeployment[]>([]);
  const [abTests, setABTests] = useState<ABTestConfig[]>([]);
  const [selectedModel, setSelectedModel] = useState<ModelRegistry | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<ModelVersion | null>(null);
  const [selectedExperiment, setSelectedExperiment] = useState<Experiment | null>(null);
  const [selectedRun, setSelectedRun] = useState<Run | null>(null);
  const [selectedDeployment, setSelectedDeployment] = useState<ModelDeployment | null>(null);
  const [selectedABTest, setSelectedABTest] = useState<ABTestConfig | null>(null);
  const [abTestResult, setABTestResult] = useState<ABTestResult | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStage, setFilterStage] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [showCreateExperiment, setShowCreateExperiment] = useState(false);
  const [experimentName, setExperimentName] = useState('');
  const [experimentDescription, setExperimentDescription] = useState('');

  const loadModels = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/mlops/models?organization_id=current&limit=50');
      setModels(res.items || []);
    } catch (error) {
      console.error('Failed to load models:', error);
      setModels(getMockModels());
    }
  }, []);

  const loadVersions = useCallback(async (modelId?: string) => {
    try {
      const url = modelId
        ? `/private/ai-ml/mlops/models/${modelId}/versions?organization_id=current&limit=50`
        : '/private/ai-ml/mlops/versions?organization_id=current&limit=50';
      const res = await apiGet(url);
      setVersions(res.items || []);
    } catch (error) {
      console.error('Failed to load versions:', error);
      setVersions(getMockVersions());
    }
  }, []);

  const loadExperiments = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/mlops/experiments?organization_id=current&limit=50');
      setExperiments(res.items || []);
    } catch (error) {
      console.error('Failed to load experiments:', error);
      setExperiments(getMockExperiments());
    }
  }, []);

  const createExperiment = async () => {
    if (!experimentName.trim()) return;
    setLoading(true);
    try {
      await apiPost('/private/ai-ml/mlops/experiments', {
        name: experimentName.trim(),
        description: experimentDescription.trim(),
      });
      setExperimentName('');
      setExperimentDescription('');
      setShowCreateExperiment(false);
      await loadExperiments();
    } catch (error) {
      console.error('Failed to create MLOps experiment:', error);
      alert('Failed to create experiment. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const loadRuns = useCallback(async (experimentId?: string) => {
    try {
      const url = experimentId
        ? `/private/ai-ml/mlops/experiments/${experimentId}/runs?limit=50`
        : '/private/ai-ml/mlops/runs?organization_id=current&limit=50';
      const res = await apiGet(url);
      setRuns(res.items || []);
    } catch (error) {
      console.error('Failed to load runs:', error);
      setRuns(getMockRuns());
    }
  }, []);

  const loadDeployments = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/mlops/deployments?organization_id=current&limit=50');
      setDeployments(res.items || []);
    } catch (error) {
      console.error('Failed to load deployments:', error);
      setDeployments(getMockDeployments());
    }
  }, []);

  const loadABTests = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/mlops/ab-tests?organization_id=current&limit=50');
      setABTests(res.items || []);
    } catch (error) {
      console.error('Failed to load A/B tests:', error);
      setABTests(getMockABTests());
    }
  }, []);

  useEffect(() => {
    loadModels();
    loadExperiments();
    loadDeployments();
    loadABTests();
  }, [loadModels, loadExperiments, loadDeployments, loadABTests]);

  useEffect(() => {
    if (selectedModel) loadVersions(selectedModel.id);
  }, [selectedModel, loadVersions]);

  useEffect(() => {
    if (selectedExperiment) loadRuns(selectedExperiment.id);
  }, [selectedExperiment, loadRuns]);

  const viewModel = (model: ModelRegistry) => {
    setSelectedModel(model);
    loadVersions(model.id);
  };

  const viewVersion = (version: ModelVersion) => {
    setSelectedVersion(version);
  };

  const viewExperiment = (experiment: Experiment) => {
    setSelectedExperiment(experiment);
    loadRuns(experiment.id);
  };

  const viewRun = (run: Run) => {
    setSelectedRun(run);
  };

  const viewDeployment = (deployment: ModelDeployment) => {
    setSelectedDeployment(deployment);
  };

  const viewABTest = (test: ABTestConfig) => {
    setSelectedABTest(test);
  };

  const transitionStage = async (versionId: string, stage: string) => {
    setLoading(true);
    try {
      await apiPost(`/private/ai-ml/mlops/versions/${versionId}/transition`, { stage });
      loadVersions(selectedModel?.id);
    } catch (error) {
      console.error('Failed to transition stage:', error);
    } finally {
      setLoading(false);
    }
  };

  const deployModel = async (versionId: string) => {
    setLoading(true);
    try {
      await apiPost('/private/ai-ml/mlops/deploy', { model_version_id: versionId, target: 'rest_api', name: 'Auto-deploy' });
      loadDeployments();
    } catch (error) {
      console.error('Failed to deploy:', error);
    } finally {
      setLoading(false);
    }
  };

  const startABTest = async (testId: string) => {
    setLoading(true);
    try {
      await apiPost(`/private/ai-ml/mlops/ab-tests/${testId}/start`);
      loadABTests();
    } catch (error) {
      console.error('Failed to start A/B test:', error);
    } finally {
      setLoading(false);
    }
  };

  const stopABTest = async (testId: string) => {
    setLoading(true);
    try {
      await apiPost(`/private/ai-ml/mlops/ab-tests/${testId}/stop`);
      loadABTests();
    } catch (error) {
      console.error('Failed to stop A/B test:', error);
    } finally {
      setLoading(false);
    }
  };

  const getABTestResults = async (testId: string) => {
    setLoading(true);
    try {
      const res = await apiGet(`/private/ai-ml/mlops/ab-tests/${testId}/results`);
      setABTestResult(res);
    } catch (error) {
      console.error('Failed to get A/B test results:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredModels = models.filter(m =>
    m.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
    (!filterStage || (m.production_version && 'production') || (m.staging_version && 'staging') || 'none' === filterStage)
  );

  const filteredVersions = versions.filter(v =>
    v.version.toLowerCase().includes(searchQuery.toLowerCase()) &&
    (!filterStage || v.stage === filterStage)
  );

  const filteredExperiments = experiments.filter(e =>
    e.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredRuns = runs.filter(r =>
    r.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
    (!filterStatus || r.status === filterStatus)
  );

  const filteredDeployments = deployments.filter(d =>
    d.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
    (!filterStatus || d.status.status === filterStatus)
  );

  const filteredABTests = abTests.filter(t =>
    t.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">MLOps Platform</h1>
          <p className="text-slate-500">Model lifecycle management, experiments & deployments</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => { loadModels(); loadExperiments(); loadDeployments(); loadABTests(); }} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => setActiveTab('registry')}>
            <Plus className="h-4 w-4 mr-2" /> New Model
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-7">
          <TabsTrigger value="registry"><Package className="h-4 w-4 mr-2" /> Registry</TabsTrigger>
          <TabsTrigger value="versions"><GitBranch className="h-4 w-4 mr-2" /> Versions</TabsTrigger>
          <TabsTrigger value="experiments"><FlaskConical className="h-4 w-4 mr-2" /> Experiments</TabsTrigger>
          <TabsTrigger value="deployments"><Rocket className="h-4 w-4 mr-2" /> Deployments</TabsTrigger>
          <TabsTrigger value="abtest"><GitCompare className="h-4 w-4 mr-2" /> A/B Tests</TabsTrigger>
          <TabsTrigger value="monitoring"><Monitor className="h-4 w-4 mr-2" /> Monitoring</TabsTrigger>
          <TabsTrigger value="lineage"><GitBranch className="h-4 w-4 mr-2" /> Lineage</TabsTrigger>
        </TabsList>

        {/* Registry Tab */}
        <TabsContent value="registry" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search models..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Button onClick={() => setSelectedModel(null)} variant="outline">
              <Plus className="h-4 w-4 mr-2" /> Register Model
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredModels.map(model => (
              <ModelRegistryCard key={model.id} model={model} onView={viewModel} />
            ))}
            {filteredModels.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-500">
                <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No models registered. Click "Register Model" to add one.</p>
              </div>
            )}
          </div>

          {selectedModel && (
            <ModelRegistryDetail model={selectedModel} onClose={() => setSelectedModel(null)} versions={versions} onViewVersion={viewVersion} onTransition={transitionStage} onDeploy={deployModel} />
          )}
        </TabsContent>

        {/* Versions Tab */}
        <TabsContent value="versions" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search versions..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Select value={filterStage} onValueChange={setFilterStage}>
              <SelectTrigger className="w-48"><SelectValue placeholder="All Stages" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All</SelectItem>
                <SelectItem value="production">Production</SelectItem>
                <SelectItem value="staging">Staging</SelectItem>
                <SelectItem value="archived">Archived</SelectItem>
                <SelectItem value="none">None</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Model</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Metrics</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredVersions.map(v => (
                  <ModelVersionRow key={v.id} version={v} onView={viewVersion} onTransition={transitionStage} onDeploy={deployModel} />
                ))}
              </TableBody>
            </Table>
          </div>

          {selectedVersion && (
            <ModelVersionDetail version={selectedVersion} onClose={() => setSelectedVersion(null)} onTransition={transitionStage} onDeploy={deployModel} />
          )}
        </TabsContent>

        {/* Experiments Tab */}
        <TabsContent value="experiments" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search experiments..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Button onClick={() => setShowCreateExperiment(value => !value)} variant="outline">
              <Plus className="h-4 w-4 mr-2" /> New Experiment
            </Button>
          </div>

          {showCreateExperiment && (
            <Card>
              <CardHeader><CardTitle>Create experiment</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Input value={experimentName} onChange={event => setExperimentName(event.target.value)} placeholder="Experiment name" maxLength={255} />
                <Textarea value={experimentDescription} onChange={event => setExperimentDescription(event.target.value)} placeholder="Description (optional)" rows={3} />
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setShowCreateExperiment(false)}>Cancel</Button>
                  <Button onClick={createExperiment} disabled={loading || !experimentName.trim()}>{loading ? 'Creating…' : 'Create Experiment'}</Button>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredExperiments.map(exp => (
              <ExperimentCard key={exp.id} experiment={exp} onView={viewExperiment} />
            ))}
            {filteredExperiments.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-500">
                <FlaskConical className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No experiments found. Click "New Experiment" to create one.</p>
              </div>
            )}
          </div>

          {selectedExperiment && (
            <ExperimentDetail experiment={selectedExperiment} onClose={() => setSelectedExperiment(null)} runs={runs} onViewRun={viewRun} />
          )}

          {selectedRun && (
            <RunDetail run={selectedRun} onClose={() => setSelectedRun(null)} />
          )}
        </TabsContent>

        {/* Deployments Tab */}
        <TabsContent value="deployments" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search deployments..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All</SelectItem>
                <SelectItem value="running">Running</SelectItem>
                <SelectItem value="deploying">Deploying</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="stopped">Stopped</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Model Version</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Replicas</TableHead>
                  <TableHead>Endpoint</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDeployments.map(d => (
                  <DeploymentRow key={d.id} deployment={d} onView={viewDeployment} />
                ))}
              </TableBody>
            </Table>
          </div>

          {selectedDeployment && (
            <DeploymentDetail deployment={selectedDeployment} onClose={() => setSelectedDeployment(null)} />
          )}
        </TabsContent>

        {/* A/B Tests Tab */}
        <TabsContent value="abtest" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search A/B tests..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Button onClick={() => setSelectedABTest(null)} variant="outline">
              <Plus className="h-4 w-4 mr-2" /> New A/B Test
            </Button>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Model A</TableHead>
                  <TableHead>Model B</TableHead>
                  <TableHead>Split</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Metrics</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredABTests.map(t => (
                  <ABTestRow key={t.id} test={t} onView={viewABTest} onStart={startABTest} onStop={stopABTest} onResults={getABTestResults} />
                ))}
              </TableBody>
            </Table>
          </div>

          {selectedABTest && (
            <ABTestDetail test={selectedABTest} onClose={() => setSelectedABTest(null)} result={abTestResult} onResults={getABTestResults} onStart={startABTest} onStop={stopABTest} />
          )}
        </TabsContent>

        {/* Monitoring Tab */}
        <TabsContent value="monitoring" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Model Monitoring</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Model Version</label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="Select model version" /></SelectTrigger>
                    <SelectContent>
                      {versions.map(v => (
                        <SelectItem key={v.id} value={v.id}>{v.version} ({v.stage})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium mb-1">Enable Monitoring</label>
                    <Select>
                      <SelectTrigger><SelectValue placeholder="Enabled" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="true">Enabled</SelectItem>
                        <SelectItem value="false">Disabled</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Metrics to Monitor</label>
                  <div className="space-y-2">
                    {['latency', 'throughput', 'error_rate', 'accuracy', 'drift_score'].map(m => (
                      <label key={m} className="flex items-center gap-2">
                        <input type="checkbox" className="rounded border-slate-300" defaultChecked />
                        <span className="capitalize">{m.replace('_', ' ')}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Data Drift Detection</label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="PSI" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="psi">Population Stability Index (PSI)</SelectItem>
                      <SelectItem value="ks">Kolmogorov-Smirnov</SelectItem>
                      <SelectItem value="chi2">Chi-Square</SelectItem>
                      <SelectItem value="wasserstein">Wasserstein Distance</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Concept Drift Detection</label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="ADWIN" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="adwin">ADWIN</SelectItem>
                      <SelectItem value="ddm">DDM</SelectItem>
                      <SelectItem value="eddm">EDDM</SelectItem>
                      <SelectItem value="page_hinkley">Page-Hinkley</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Button>
                  <Save className="h-4 w-4 mr-2" /> Save Configuration
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Active Alerts</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <AlertItem severity="critical" metric="latency_p99" message="P99 latency exceeded 500ms threshold" time="2 min ago" />
                  <AlertItem severity="warning" metric="error_rate" message="Error rate increased to 2.3%" time="15 min ago" />
                  <AlertItem severity="info" metric="data_drift" message="PSI drift detected in feature 'price'" time="1 hour ago" />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Lineage Tab */}
        <TabsContent value="lineage" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Model Lineage</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Select Model Version</label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="Select a model version" /></SelectTrigger>
                    <SelectContent>
                      {versions.map(v => (
                        <SelectItem key={v.id} value={v.id}>{v.model_id} - {v.version}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="p-4 bg-slate-50 rounded-lg text-center text-slate-500">
                  <GitBranch className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>Select a model version to view its lineage graph showing datasets, features, experiments, and downstream deployments.</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ModelRegistryCard({ model, onView }: { model: ModelRegistry; onView: (m: ModelRegistry) => void }) {
  const modelIcon = modelTypeIcons[model.model_type] || <Package className="h-4 w-4" />;

  return (
    <Card className="h-full hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">{modelIcon} {model.name}</CardTitle>
            <p className="text-sm text-slate-500">{model.model_type}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-slate-600 line-clamp-2">{model.description || 'No description'}</p>
        <div className="flex flex-wrap gap-1">
          {model.tags.slice(0, 4).map(tag => (
            <Badge key={tag} variant="outline" className="text-xs">{tag}</Badge>
          ))}
          {model.tags.length > 4 && <Badge variant="outline" className="text-xs">+{model.tags.length - 4}</Badge>}
        </div>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div><p className="text-slate-500">Latest</p><p className="font-bold">{model.latest_version || 'N/A'}</p></div>
          <div><p className="text-slate-500">Production</p><p className="font-bold">{model.production_version || 'N/A'}</p></div>
          <div><p className="text-slate-500">Staging</p><p className="font-bold">{model.staging_version || 'N/A'}</p></div>
        </div>
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={() => onView(model)}>View Details</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ModelRegistryDetail({ model, onClose, versions, onViewVersion, onTransition, onDeploy }: { model: ModelRegistry; onClose: () => void; versions: ModelVersion[]; onViewVersion: (v: ModelVersion) => void; onTransition: (id: string, stage: string) => void; onDeploy: (id: string) => void }) {
  const modelVersions = versions.filter(v => v.model_id === model.id);
  const productionVersion = modelVersions.find(v => v.stage === 'production');
  const stagingVersion = modelVersions.find(v => v.stage === 'staging');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle className="flex items-center gap-2"><Package className="h-5 w-5" /> {model.name}</CardTitle>
            <p className="text-sm text-slate-500">{model.model_type} • {modelVersions.length} versions</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="p-4 bg-emerald-50 rounded-lg text-center border border-emerald-200">
              <p className="text-sm text-emerald-600">Production</p>
              <p className="text-2xl font-bold text-emerald-600">{productionVersion?.version || 'None'}</p>
            </div>
            <div className="p-4 bg-blue-50 rounded-lg text-center border border-blue-200">
              <p className="text-sm text-blue-600">Staging</p>
              <p className="text-2xl font-bold text-blue-600">{stagingVersion?.version || 'None'}</p>
            </div>
            <div className="p-4 bg-violet-50 rounded-lg text-center border border-violet-200">
              <p className="text-sm text-violet-600">Latest</p>
              <p className="text-2xl font-bold text-violet-600">{model.latest_version || 'N/A'}</p>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">All Versions</h4>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Version</TableHead>
                    <TableHead>Stage</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Aliases</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {versions.filter(v => v.model_id === model.id).map(v => (
                    <TableRow key={v.id}>
                      <TableCell className="font-mono">{v.version}</TableCell>
                      <TableCell><Badge variant={stageColors[v.stage]}>{v.stage.toUpperCase()}</Badge></TableCell>
                      <TableCell>{v.model_type}</TableCell>
                      <TableCell>{format(new Date(v.created_at), 'MMM dd, yyyy')}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {v.aliases.map(a => <Badge key={a} variant="outline" className="text-xs">{a}</Badge>)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button variant="outline" size="sm" onClick={() => onTransition(v.id, 'staging')} disabled={v.stage === 'staging'}>Stage</Button>
                          <Button variant="outline" size="sm" onClick={() => onTransition(v.id, 'production')} disabled={v.stage === 'production'}>Promote</Button>
                          <Button variant="outline" size="sm" onClick={() => onTransition(v.id, 'archived')} disabled={v.stage === 'archived'}>Archive</Button>
                          <Button size="sm" onClick={() => {}} disabled={v.stage !== 'staging' && v.stage !== 'production'}>Deploy</Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ModelVersionRow({ version, onView, onTransition, onDeploy }: { version: ModelVersion; onView: (v: ModelVersion) => void; onTransition: (id: string, stage: string) => void; onDeploy: (id: string) => void }) {
  return (
    <TableRow>
      <TableCell className="font-medium max-w-xs truncate">{version.model_id}</TableCell>
      <TableCell className="font-mono">{version.version}</TableCell>
      <TableCell><Badge variant={stageColors[version.stage]}>{version.stage.toUpperCase()}</Badge></TableCell>
      <TableCell>{version.model_type}</TableCell>
      <TableCell className="text-right">
        <div className="flex flex-wrap gap-1">
          {Object.entries(version.metrics).slice(0, 3).map(([k, v]) => (
            <Badge key={k} variant="outline" className="text-xs">{k}: {v.toFixed(3)}</Badge>
          ))}
        </div>
      </TableCell>
      <TableCell>{format(new Date(version.created_at), 'MMM dd, yyyy')}</TableCell>
      <TableCell>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => onTransition(version.id, 'staging')} disabled={version.stage === 'staging'}>Stage</Button>
          <Button variant="outline" size="sm" onClick={() => onTransition(version.id, 'production')} disabled={version.stage === 'production'}>Promote</Button>
          <Button size="sm" onClick={() => onDeploy(version.id)} disabled={version.stage !== 'staging' && version.stage !== 'production'}>Deploy</Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

function ModelVersionDetail({ version, onClose, onTransition, onDeploy }: { version: ModelVersion; onClose: () => void; onTransition: (id: string, stage: string) => void; onDeploy: (id: string) => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle className="flex items-center gap-2"><GitBranch className="h-5 w-5" /> {version.version}</CardTitle>
            <p className="text-sm text-slate-500">{version.model_id} • {version.stage}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-emerald-50 rounded-lg text-center">
              <p className="text-sm text-emerald-600">Stage</p>
              <p className="text-2xl font-bold text-emerald-600">{version.stage.toUpperCase()}</p>
            </div>
            <div className="p-4 bg-blue-50 rounded-lg text-center">
              <p className="text-sm text-blue-600">Model Type</p>
              <p className="text-2xl font-bold text-blue-600">{version.model_type}</p>
            </div>
            <div className="p-4 bg-violet-50 rounded-lg text-center">
              <p className="text-sm text-violet-600">Size</p>
              <p className="text-2xl font-bold text-violet-600">{(version.size_bytes / 1024 / 1024).toFixed(1)} MB</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg text-center">
              <p className="text-sm text-amber-600">Created</p>
              <p className="text-2xl font-bold text-amber-600">{format(new Date(version.created_at), 'MMM dd, yyyy')}</p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="font-medium mb-3">Metrics</h4>
              <Table className="text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead>Metric</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(version.metrics).map(([k, v]) => (
                    <TableRow key={k}>
                      <TableCell className="font-medium">{k}</TableCell>
                      <TableCell className="text-right font-mono">{typeof v === 'number' ? v.toFixed(4) : v}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div>
              <h4 className="font-medium mb-3">Parameters</h4>
              <Table className="text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead>Parameter</TableHead>
                    <TableHead>Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(version.params).map(([k, v]) => (
                    <TableRow key={k}>
                      <TableCell className="font-medium">{k}</TableCell>
                      <TableCell>{JSON.stringify(v)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Artifact</h4>
            <p className="font-mono text-sm text-slate-600">{version.artifact_uri}</p>
            <p className="text-xs text-slate-500 mt-1">Checksum: {version.checksum}</p>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex flex-wrap gap-1">
              {version.aliases.map(a => <Badge key={a} variant="outline">{a}</Badge>)}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => onTransition(version.id, 'staging')} disabled={version.stage === 'staging'}>Move to Staging</Button>
              <Button variant="outline" size="sm" onClick={() => onTransition(version.id, 'production')} disabled={version.stage === 'production'}>Promote to Production</Button>
              <Button variant="outline" size="sm" onClick={() => onTransition(version.id, 'archived')} disabled={version.stage === 'archived'}>Archive</Button>
              <Button size="sm" onClick={() => onDeploy(version.id)} disabled={version.stage !== 'staging' && version.stage !== 'production'}>Deploy</Button>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ExperimentCard({ experiment, onView }: { experiment: Experiment; onView: (e: Experiment) => void }) {
  return (
    <Card className="h-full hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center gap-2"><FlaskConical className="h-4 w-4" /> {experiment.name}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-slate-600 line-clamp-2">{experiment.description || 'No description'}</p>
        <div className="flex flex-wrap gap-1">
          {Object.entries(experiment.tags).slice(0, 3).map(([k, v]) => (
            <Badge key={k} variant="outline" className="text-xs">{k}: {v}</Badge>
          ))}
        </div>
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={() => onView(experiment)}>View Runs</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ExperimentDetail({ experiment, onClose, runs, onViewRun }: { experiment: Experiment; onClose: () => void; runs: Run[]; onViewRun: (r: Run) => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle className="flex items-center gap-2"><FlaskConical className="h-5 w-5" /> {experiment.name}</CardTitle>
            <p className="text-sm text-slate-500">{runs.length} runs</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div>
            <h4 className="font-medium mb-3">Runs</h4>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Start Time</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Metrics</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map(r => (
                    <RunRow key={r.id} run={r} onView={onViewRun} />
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button variant="outline"><Plus className="h-4 w-4 mr-2" />New Run</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function RunRow({ run, onView }: { run: Run; onView: (r: Run) => void }) {
  const statusColor = statusColors[run.status] || 'bg-slate-100 text-slate-600';
  const startTime = new Date(run.start_time);
  const endTime = run.end_time ? new Date(run.end_time) : new Date();
  const duration = Math.round((endTime.getTime() - startTime.getTime()) / 1000 / 60);

  return (
    <TableRow>
      <TableCell className="font-medium max-w-xs truncate">{run.name}</TableCell>
      <TableCell><Badge variant={statusColors[run.status]}>{run.status}</Badge></TableCell>
      <TableCell>{format(startTime, 'MMM dd, HH:mm')}</TableCell>
      <TableCell>{duration} min</TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1">
          {Object.entries(run.metrics).slice(0, 3).map(([k, v]) => (
            <Badge key={k} variant="outline" className="text-xs">{k}: {v.toFixed(3)}</Badge>
          ))}
        </div>
      </TableCell>
      <TableCell>
        <Button variant="outline" size="sm" onClick={() => onView(run)}>View</Button>
      </TableCell>
    </TableRow>
  );
}

function RunDetail({ run, onClose }: { run: Run; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle className="flex items-center gap-2"><FlaskConical className="h-5 w-5" /> {run.name}</CardTitle>
            <p className="text-sm text-slate-500">{run.experiment_id} • {run.status}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="p-4 bg-slate-50 rounded-lg text-center">
              <p className="text-sm text-slate-500">Status</p>
              <p className="text-2xl font-bold"><Badge variant={statusColors[run.status]}>{run.status}</Badge></p>
            </div>
            <div className="p-4 bg-slate-50 rounded-lg text-center">
              <p className="text-sm text-slate-500">Start</p>
              <p className="text-xl font-bold">{format(new Date(run.start_time), 'MMM dd, HH:mm')}</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-lg text-center">
              <p className="text-sm text-slate-500">End</p>
              <p className="text-xl font-bold">{run.end_time ? format(new Date(run.end_time), 'MMM dd, HH:mm') : 'Running'}</p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="font-medium mb-3">Parameters</h4>
              <Table className="text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead>Parameter</TableHead>
                    <TableHead>Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(run.parameters).map(([k, v]) => (
                    <TableRow key={k}>
                      <TableCell className="font-medium">{k}</TableCell>
                      <TableCell>{JSON.stringify(v)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div>
              <h4 className="font-medium mb-3">Metrics</h4>
              <Table className="text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead>Metric</TableHead>
                    <TableHead className="text-right">Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(run.metrics).map(([k, v]) => (
                    <TableRow key={k}>
                      <TableCell className="font-medium">{k}</TableCell>
                      <TableCell className="text-right font-mono">{typeof v === 'number' ? v.toFixed(4) : v}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function DeploymentRow({ deployment, onView }: { deployment: ModelDeployment; onView: (d: ModelDeployment) => void }) {
  const statusColor = deploymentStatusColors[deployment.status.status] || 'bg-slate-100 text-slate-600';

  return (
    <TableRow>
      <TableCell className="font-medium max-w-xs truncate">{deployment.name}</TableCell>
      <TableCell className="font-mono">{deployment.model_version_id}</TableCell>
      <TableCell><Badge variant="outline">{deployment.target}</Badge></TableCell>
      <TableCell><Badge variant={deploymentStatusColors[deployment.status.status]}>{deployment.status.status}</Badge></TableCell>
      <TableCell className="text-right">{deployment.status.replica_count}/{deployment.status.max_replicas}</TableCell>
      <TableCell className="font-mono text-sm max-w-xs truncate">{deployment.status.endpoint_url || 'N/A'}</TableCell>
      <TableCell>{format(new Date(deployment.created_at), 'MMM dd, HH:mm')}</TableCell>
      <TableCell>
        <Button variant="outline" size="sm" onClick={() => onView(deployment)}>View</Button>
      </TableCell>
    </TableRow>
  );
}

function DeploymentDetail({ deployment, onClose }: { deployment: ModelDeployment; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>{deployment.name}</CardTitle>
            <p className="text-sm text-slate-500">{deployment.target} • {deployment.status.status}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-emerald-50 rounded-lg text-center">
              <p className="text-sm text-emerald-600">Status</p>
              <p className="text-2xl font-bold"><Badge variant={deploymentStatusColors[deployment.status.status]}>{deployment.status.status}</Badge></p>
            </div>
            <div className="p-4 bg-blue-50 rounded-lg text-center">
              <p className="text-sm text-blue-600">Replicas</p>
              <p className="text-2xl font-bold">{deployment.status.replica_count}/{deployment.status.max_replicas}</p>
            </div>
            <div className="p-4 bg-violet-50 rounded-lg text-center">
              <p className="text-sm text-violet-600">Auto-scaling</p>
              <p className="text-2xl font-bold">{deployment.status.auto_scaling ? 'On' : 'Off'}</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg text-center">
              <p className="text-sm text-amber-600">Endpoint</p>
              <p className="text-xl font-bold text-slate-900 truncate max-w-xs">{deployment.status.endpoint_url || 'N/A'}</p>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Configuration</h4>
            <div className="grid gap-4 md:grid-cols-2">
              <ConfigItem label="Min Replicas" value={deployment.config.min_replicas} />
              <ConfigItem label="Max Replicas" value={deployment.config.max_replicas} />
              <ConfigItem label="CPU Request" value={deployment.config.cpu_request} />
              <ConfigItem label="Memory Request" value={deployment.config.memory_request} />
              <ConfigItem label="GPU Request" value={deployment.config.gpu_request || 'None'} />
              <ConfigItem label="Health Check" value={deployment.config.health_check_path} />
              <ConfigItem label="Timeout" value={`${deployment.config.timeout_seconds}s`} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ABTestRow({ test, onView, onStart, onStop, onResults }: { test: ABTestConfig; onView: (t: ABTestConfig) => void; onStart: (id: string) => void; onStop: (id: string) => void; onResults: (id: string) => void }) {
  const statusColor = test.status === 'running' ? 'bg-blue-100 text-blue-600' :
    test.status === 'completed' ? 'bg-emerald-100 text-emerald-600' :
    test.status === 'stopped' ? 'bg-slate-100 text-slate-600' :
    'bg-amber-100 text-amber-600';

  return (
    <TableRow>
      <TableCell className="font-medium max-w-xs truncate">{test.name}</TableCell>
      <TableCell className="font-mono text-sm">{test.model_a_version_id.slice(0, 20)}...</TableCell>
      <TableCell className="font-mono text-sm">{test.model_b_version_id.slice(0, 20)}...</TableCell>
      <TableCell className="text-right">{test.traffic_split}% to B</TableCell>
      <TableCell><Badge variant={statusColor}>{test.status}</Badge></TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1">
          {test.success_metrics.map(m => <Badge key={m} variant="outline" className="text-xs">{m}</Badge>)}
        </div>
      </TableCell>
      <TableCell>{format(new Date(test.created_at), 'MMM dd, yyyy')}</TableCell>
      <TableCell>
        <div className="flex items-center gap-1">
          {test.status === 'draft' && <Button size="sm" onClick={() => onStart(test.id)}><Play className="h-3.5 w-3.5 mr-1" />Start</Button>}
          {test.status === 'running' && <Button size="sm" variant="outline" onClick={() => onStop(test.id)}><Stop className="h-3.5 w-3.5 mr-1" />Stop</Button>}
          {test.status === 'completed' && <Button size="sm" variant="outline" onClick={() => onResults(test.id)}><BarChart2 className="h-3.5 w-3.5 mr-1" />Results</Button>}
        </div>
      </TableCell>
    </TableRow>
  );
}

function ABTestDetail({ test, onClose, result, onResults, onStart, onStop }: { test: ABTestConfig; onClose: () => void; result: ABTestResult | null; onResults: (id: string) => void; onStart: (id: string) => void; onStop: (id: string) => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle className="flex items-center gap-2"><GitCompare className="h-5 w-5" /> {test.name}</CardTitle>
            <p className="text-sm text-slate-500">{test.status}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-emerald-50 rounded-lg text-center">
              <p className="text-sm text-emerald-600">Model A</p>
              <p className="text-xl font-bold text-emerald-600 truncate max-w-xs">{test.model_a_version_id}</p>
            </div>
            <div className="p-4 bg-blue-50 rounded-lg text-center">
              <p className="text-sm text-blue-600">Model B</p>
              <p className="text-xl font-bold text-blue-600 truncate max-w-xs">{test.model_b_version_id}</p>
            </div>
            <div className="p-4 bg-violet-50 rounded-lg text-center">
              <p className="text-sm text-violet-600">Traffic Split</p>
              <p className="text-xl font-bold text-violet-600">{test.traffic_split}% to B</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg text-center">
              <p className="text-sm text-amber-600">Status</p>
              <p className="text-xl font-bold">{test.status}</p>
            </div>
          </div>

          {result && (
            <div>
              <h4 className="font-medium mb-3">Results</h4>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="p-4 bg-emerald-50 rounded-lg text-center border border-emerald-200">
                  <p className="text-sm text-emerald-600">Recommendation</p>
                  <p className="text-2xl font-bold text-emerald-600">{result.recommendation === 'model_a' ? 'Model A' : result.recommendation === 'model_b' ? 'Model B' : 'Inconclusive'}</p>
                </div>
                <div className="p-4 bg-blue-50 rounded-lg text-center border border-blue-200">
                  <p className="text-sm text-blue-600">Confidence</p>
                  <p className="text-2xl font-bold text-blue-600">{(test.confidence_level * 100).toFixed(0)}%</p>
                </div>
              </div>

              <div>
                <h4 className="font-medium mb-3">Metric Comparison</h4>
                <Table className="text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Metric</TableHead>
                      <TableHead className="text-right">Model A</TableHead>
                      <TableHead className="text-right">Model B</TableHead>
                      <TableHead className="text-right">Lift</TableHead>
                      <TableHead className="text-right">p-value</TableHead>
                      <TableHead>Significant</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {Object.entries(result.lift).map(([metric, lift]) => (
                      <TableRow key={metric}>
                        <TableCell className="font-medium">{metric}</TableCell>
                        <TableCell className="text-right font-mono">{result.model_a_metrics[metric]?.[0]?.toFixed(4) || 'N/A'}</TableCell>
                        <TableCell className="text-right font-mono">{result.model_b_metrics[metric]?.[0]?.toFixed(4) || 'N/A'}</TableCell>
                        <TableCell className="text-right font-mono text-emerald-600">{(lift * 100).toFixed(1)}%</TableCell>
                        <TableCell className="text-right">{result.statistical_significance[metric]?.p_value?.toFixed(4) || 'N/A'}</TableCell>
                        <TableCell><Badge variant={result.statistical_significance[metric]?.significant ? 'default' : 'outline'}>{result.statistical_significance[metric]?.significant ? 'Yes' : 'No'}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
          {!result && test.status === 'completed' && (
            <div className="text-center py-8">
              <Button onClick={() => onResults(test.id)}><BarChart2 className="h-4 w-4 mr-2" />View Results</Button>
            </div>
          )}
          {!result && test.status !== 'completed' && (
            <div className="text-center py-8 text-slate-500">
              <GitCompare className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>A/B test results will appear here after the test completes.</p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
            {test.status === 'draft' && <Button onClick={() => onStart(test.id)}><Play className="h-4 w-4 mr-2" />Start Test</Button>}
            {test.status === 'running' && <Button variant="outline" onClick={() => onStop(test.id)}><Stop className="h-4 w-4 mr-2" />Stop Test</Button>}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function AlertItem({ severity, metric, message, time }: { severity: 'info' | 'warning' | 'critical'; metric: string; message: string; time: string }) {
  const severityIcon = severity === 'critical' ? <XCircle className="h-4 w-4" /> : severity === 'warning' ? <AlertTriangle className="h-4 w-4" /> : <HelpCircle className="h-4 w-4" />;
  const severityColor = severityColors[severity];

  return (
    <div className="p-3 bg-white rounded-lg border border-slate-200 flex items-start gap-3">
      <div className={cn('p-2 rounded-full', severityColor)}>{severityIcon}</div>
      <div className="flex-1">
        <div className="flex items-center justify-between">
          <span className="font-medium">{message}</span>
          <span className="text-xs text-slate-500">{time}</span>
        </div>
        <p className="text-sm text-slate-500 mt-1">Metric: <span className="font-mono">{metric}</span></p>
        <Badge variant={severityColor} className="mt-1">{severity.toUpperCase()}</Badge>
      </div>
    </div>
  );
}

function ConfigItem({ label, value }: { label: string; value: any }) {
  return (
    <div className="p-3 bg-slate-50 rounded-lg">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="font-mono text-sm">{value}</p>
    </div>
  );
}

function getMockModels(): ModelRegistry[] {
  return [
    {
      id: 'model_1',
      name: 'Supplier Risk Classifier',
      description: 'Predicts supplier risk level (low/medium/high/critical) using financial and operational features',
      model_type: 'xgboost',
      tags: ['supplier', 'risk', 'classification', 'procurement'],
      latest_version: 'v3',
      production_version: 'v2',
      staging_version: 'v3',
      created_at: '2026-01-10T10:00:00Z',
      updated_at: '2026-01-20T14:30:00Z',
      owner_team: 'ML Engineering',
      labels: { domain: 'procurement', criticality: 'high' },
    },
    {
      id: 'model_2',
      name: 'Demand Forecasting',
      description: 'Time series forecasting for product demand across warehouses',
      model_type: 'lightgbm',
      tags: ['demand', 'forecasting', 'inventory', 'regression'],
      latest_version: 'v5',
      production_version: 'v4',
      staging_version: 'v5',
      created_at: '2026-01-05T09:00:00Z',
      updated_at: '2026-01-18T11:00:00Z',
      owner_team: 'Data Science',
      labels: { domain: 'inventory', criticality: 'high' },
    },
    {
      id: 'model_3',
      name: 'Price Optimization',
      description: 'Recommends optimal pricing for procurement categories',
      model_type: 'pytorch',
      tags: ['pricing', 'optimization', 'procurement', 'regression'],
      latest_version: 'v2',
      production_version: 'v1',
      staging_version: 'v2',
      created_at: '2026-01-12T14:00:00Z',
      updated_at: '2026-01-19T16:00:00Z',
      owner_team: 'ML Engineering',
      labels: { domain: 'procurement', criticality: 'medium' },
    },
  ];
}

function getMockVersions(): ModelVersion[] {
  return [
    {
      id: 'mv_1',
      model_id: 'model_1',
      version: 'v1',
      stage: 'archived',
      model_type: 'xgboost',
      artifact_uri: 's3://mlops-artifacts/model_1/v1',
      run_id: 'run_1',
      experiment_id: 'exp_1',
      metrics: { f1_score: 0.89, precision: 0.91, recall: 0.87, accuracy: 0.92 },
      params: { n_estimators: 100, max_depth: 6, learning_rate: 0.1 },
      tags: { dataset: 'suppliers_v1' },
      signature: { inputs: [], outputs: [] },
      flavor: { framework: 'xgboost', framework_version: '2.0.0' },
      size_bytes: 5242880,
      checksum: 'sha256_abc123',
      created_at: '2026-01-10T10:00:00Z',
      updated_at: '2026-01-10T10:00:00Z',
      description: 'Initial baseline model',
      aliases: ['baseline'],
    },
    {
      id: 'mv_2',
      model_id: 'model_1',
      version: 'v2',
      stage: 'production',
      model_type: 'xgboost',
      artifact_uri: 's3://mlops-artifacts/model_1/v2',
      run_id: 'run_2',
      experiment_id: 'exp_1',
      metrics: { f1_score: 0.9234, precision: 0.94, recall: 0.91, accuracy: 0.95 },
      params: { n_estimators: 200, max_depth: 8, learning_rate: 0.1, subsample: 0.8 },
      tags: { dataset: 'suppliers_v2' },
      signature: { inputs: [], outputs: [] },
      flavor: { framework: 'xgboost', framework_version: '2.0.0' },
      size_bytes: 8388608,
      checksum: 'sha256_def456',
      created_at: '2026-01-15T10:00:00Z',
      updated_at: '2026-01-15T10:00:00Z',
      description: 'Tuned hyperparameters with feature engineering',
      aliases: ['production', 'v2_stable'],
    },
    {
      id: 'mv_3',
      model_id: 'model_1',
      version: 'v3',
      stage: 'staging',
      model_type: 'xgboost',
      artifact_uri: 's3://mlops-artifacts/model_1/v3',
      run_id: 'run_3',
      experiment_id: 'exp_2',
      metrics: { f1_score: 0.935, precision: 0.95, recall: 0.92, accuracy: 0.96 },
      params: { n_estimators: 300, max_depth: 10, learning_rate: 0.05, subsample: 0.9 },
      tags: { dataset: 'suppliers_v3' },
      signature: { inputs: [], outputs: [] },
      flavor: { framework: 'xgboost', framework_version: '2.0.0' },
      size_bytes: 12582912,
      checksum: 'sha256_ghi789',
      created_at: '2026-01-20T10:00:00Z',
      updated_at: '2026-01-20T10:00:00Z',
      description: 'Latest iteration with more trees and lower learning rate',
      aliases: ['staging', 'candidate'],
    },
  ];
}

function getMockExperiments(): Experiment[] {
  return [
    {
      id: 'exp_1',
      name: 'Supplier Risk Baseline',
      description: 'Baseline experiments for supplier risk classification',
      artifact_location: 's3://mlops-artifacts/exp_1',
      tags: { domain: 'procurement', team: 'ml-engineering' },
      created_at: '2026-01-10T09:00:00Z',
      updated_at: '2026-01-10T09:00:00Z',
    },
    {
      id: 'exp_2',
      name: 'Supplier Risk Tuning',
      description: 'Hyperparameter tuning for supplier risk model',
      artifact_location: 's3://mlops-artifacts/exp_2',
      tags: { domain: 'procurement', team: 'ml-engineering' },
      created_at: '2026-01-15T09:00:00Z',
      updated_at: '2026-01-20T10:00:00Z',
    },
    {
      id: 'exp_3',
      name: 'Demand Forecasting Experiments',
      description: 'Time series forecasting experiments for inventory planning',
      artifact_location: 's3://mlops-artifacts/exp_3',
      tags: { domain: 'inventory', team: 'data-science' },
      created_at: '2026-01-05T09:00:00Z',
      updated_at: '2026-01-18T11:00:00Z',
    },
  ];
}

function getMockRuns(): Run[] {
  return [
    {
      id: 'run_1',
      experiment_id: 'exp_1',
      name: 'Baseline XGBoost',
      status: 'completed',
      start_time: '2026-01-10T10:00:00Z',
      end_time: '2026-01-10T10:45:00Z',
      artifacts_uri: 's3://mlops-artifacts/exp_1/run_1',
      parameters: { n_estimators: 100, max_depth: 6, learning_rate: 0.1 },
      metrics: { f1_score: 0.89, precision: 0.91, recall: 0.87, accuracy: 0.92 },
      tags: { dataset: 'suppliers_v1' },
      user_id: 'user_1',
    },
    {
      id: 'run_2',
      experiment_id: 'exp_1',
      name: 'Tuned XGBoost v2',
      status: 'completed',
      start_time: '2026-01-15T10:00:00Z',
      end_time: '2026-01-15T11:30:00Z',
      artifacts_uri: 's3://mlops-artifacts/exp_1/run_2',
      parameters: { n_estimators: 200, max_depth: 8, learning_rate: 0.1, subsample: 0.8 },
      metrics: { f1_score: 0.9234, precision: 0.94, recall: 0.91, accuracy: 0.95 },
      tags: { dataset: 'suppliers_v2' },
      user_id: 'user_1',
    },
    {
      id: 'run_3',
      experiment_id: 'exp_2',
      name: 'Feature Engineering Experiment',
      status: 'completed',
      start_time: '2026-01-20T10:00:00Z',
      end_time: '2026-01-20T12:00:00Z',
      artifacts_uri: 's3://mlops-artifacts/exp_2/run_3',
      parameters: { n_estimators: 300, max_depth: 10, learning_rate: 0.05, subsample: 0.9 },
      metrics: { f1_score: 0.935, precision: 0.95, recall: 0.92, accuracy: 0.96 },
      tags: { dataset: 'suppliers_v3' },
      user_id: 'user_1',
    },
  ];
}

function getMockDeployments(): ModelDeployment[] {
  return [
    {
      id: 'deploy_1',
      model_version_id: 'mv_2',
      target: 'rest_api',
      name: 'Supplier Risk API v2',
      config: { replica_count: 3, auto_scaling: true, min_replicas: 2, max_replicas: 10, cpu_request: '500m', memory_request: '1Gi', gpu_request: 0, health_check_path: '/health', health_check_interval_seconds: 30, timeout_seconds: 30 },
      status: { target: 'rest_api', status: 'running', endpoint_url: 'https://api.indnetglobal.com/ml/supplier-risk', replica_count: 3, auto_scaling: true, min_replicas: 2, max_replicas: 10, cpu_request: '500m', memory_request: '1Gi', last_deployed_at: '2026-01-15T12:00:00Z' },
      created_at: '2026-01-15T12:00:00Z',
      updated_at: '2026-01-15T12:00:00Z',
    },
    {
      id: 'deploy_2',
      model_version_id: 'mv_4',
      target: 'rest_api',
      name: 'Demand Forecast API v4',
      config: { replica_count: 2, auto_scaling: true, min_replicas: 1, max_replicas: 5, cpu_request: '1000m', memory_request: '2Gi', gpu_request: 0, health_check_path: '/health', health_check_interval_seconds: 30, timeout_seconds: 60 },
      status: { target: 'rest_api', status: 'running', endpoint_url: 'https://api.indnetglobal.com/ml/demand-forecast', replica_count: 2, auto_scaling: true, min_replicas: 1, max_replicas: 5, cpu_request: '1000m', memory_request: '2Gi', last_deployed_at: '2026-01-18T14:00:00Z' },
      created_at: '2026-01-18T14:00:00Z',
      updated_at: '2026-01-18T14:00:00Z',
    },
  ];
}

function getMockABTests(): ABTestConfig[] {
  return [
    {
      id: 'ab_1',
      name: 'Supplier Risk v2 vs v3',
      description: 'Compare production v2 with staging v3 for supplier risk classification',
      model_a_version_id: 'mv_2',
      model_b_version_id: 'mv_3',
      traffic_split: 10,
      start_time: '2026-01-20T10:00:00Z',
      end_time: '2026-02-03T10:00:00Z',
      status: 'running',
      success_metrics: ['f1_score', 'precision', 'recall', 'latency_p99'],
      minimum_sample_size: 10000,
      confidence_level: 0.95,
      created_by: 'user_1',
      created_at: '2026-01-20T10:00:00Z',
    },
    {
      id: 'ab_2',
      name: 'Demand Forecast v4 vs v5',
      description: 'Compare LightGBM v4 with new v5 for demand forecasting',
      model_a_version_id: 'mv_4',
      model_b_version_id: 'mv_5',
      traffic_split: 20,
      start_time: '2026-01-18T14:00:00Z',
      end_time: '2026-02-01T14:00:00Z',
      status: 'draft',
      success_metrics: ['rmse', 'mape', 'latency_p99'],
      minimum_sample_size: 5000,
      confidence_level: 0.95,
      created_by: 'user_1',
      created_at: '2026-01-18T14:00:00Z',
    },
  ];
}
