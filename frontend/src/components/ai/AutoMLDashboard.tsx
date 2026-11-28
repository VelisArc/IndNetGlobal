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
  Brain, Play, Pause, CircleStop as Stop, RefreshCw, Download, Upload, Settings, ChevronDown, ChevronUp,
  BarChart2, LineChart, PieChart, Activity, Zap, Shield, Search, Filter, X, Plus, Minus,
  ArrowUpRight, ArrowDownRight, Target, GitBranch, Layers, Network, Database, Cpu, MemoryStick
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface AutoMLExperiment {
  id: string;
  name: string;
  description: string;
  task_type: 'classification' | 'regression' | 'time_series' | 'clustering' | 'anomaly_detection';
  target_column: string;
  dataset_id: string;
  metric: string;
  status: 'pending' | 'preprocessing' | 'feature_engineering' | 'model_search' | 'hyperparameter_tuning' | 'ensemble_building' | 'validation' | 'completed' | 'failed';
  progress: number;
  current_step: string;
  best_score?: number;
  leaderboard: ModelLeaderboardEntry[];
  created_at: string;
  started_at?: string;
  completed_at?: string;
  time_budget_seconds: number;
  max_models: number;
}

interface ModelLeaderboardEntry {
  rank: number;
  model_id: string;
  algorithm: string;
  hyperparameters: Record<string, any>;
  cv_scores: Record<string, number[]>;
  mean_score: number;
  std_score: number;
  training_time_seconds: number;
  prediction_time_ms: number;
  model_size_mb: number;
  feature_importance?: Record<string, number>;
  status: 'completed' | 'running' | 'failed' | 'pruned';
  error_message?: string;
}

interface DatasetProfile {
  id: string;
  name: string;
  description?: string;
  rows: number;
  columns: number;
  column_names?: string[];
  memory_mb: number;
  column_profiles?: ColumnProfile[];
  missing_values_pct?: number;
  duplicate_rows_pct?: number;
  correlations?: CorrelationPair[];
  target_analysis?: TargetAnalysis;
  recommended_task_type?: string;
  recommended_metric?: string;
  data_quality_score?: number;
  warnings?: string[];
}

interface ColumnProfile {
  name: string;
  dtype: 'numeric' | 'categorical' | 'datetime' | 'text' | 'boolean' | 'mixed';
  missing_pct: number;
  unique_count: number;
  unique_pct: number;
  cardinality: 'low' | 'medium' | 'high' | 'very_high';
  statistics?: any;
  outliers_pct?: number;
  skewness?: number;
  kurtosis?: number;
  recommended_encoding?: string;
  is_target?: boolean;
  is_id?: boolean;
  is_leakage?: boolean;
}

interface CorrelationPair {
  column1: string;
  column2: string;
  correlation: number;
  p_value: number;
  type: 'pearson' | 'spearman' | 'kendall' | 'cramers_v';
}

interface TargetAnalysis {
  type: 'binary' | 'multiclass' | 'regression' | 'multilabel';
  class_distribution?: Record<string, number>;
  imbalance_ratio?: number;
  target_statistics?: any;
  recommended_metric: string;
  baseline_score: number;
}

interface ModelExplanation {
  model_id: string;
  global_explanation: FeatureImportanceResult;
  local_explanations: LocalExplanation[];
  shap_values?: number[][];
  interaction_effects?: InteractionEffect[];
  partial_dependence?: PartialDependence[];
  ice_curves?: ICECurve[];
}

interface FeatureImportanceResult {
  features: FeatureImportance[];
  method: 'permutation' | 'shap' | 'builtin' | 'gain' | 'split';
  aggregation: 'mean' | 'median' | 'max';
}

interface FeatureImportance {
  feature: string;
  importance: number;
  std?: number;
  rank: number;
  category: 'original' | 'engineered' | 'interaction' | 'polynomial' | 'datetime' | 'text';
}

interface LocalExplanation {
  instance_id: string;
  prediction: number;
  features: Array<{ feature: string; value: any; contribution: number }>;
  base_value: number;
}

interface InteractionEffect {
  feature1: string;
  feature2: string;
  interaction_strength: number;
  type: 'synergistic' | 'antagonistic' | 'independent';
}

interface PartialDependence {
  feature: string;
  values: number[];
  predictions: number[];
  std?: number[];
}

interface ICECurve {
  feature: string;
  instance_indices: number[];
  values: number[][];
  predictions: number[][];
}

interface PredictionRequest {
  experiment_id: string;
  model_id?: string;
  data: Record<string, any>[];
  return_probabilities: boolean;
  return_explanations: boolean;
  explanation_method?: 'shap' | 'lime' | 'integrated_gradients';
}

interface PredictionResponse {
  predictions: AutoMLPrediction[];
  model_id: string;
  model_version: string;
  latency_ms: number;
}

interface AutoMLPrediction {
  index: number;
  prediction: any;
  probability?: Record<string, number>;
  confidence?: number;
  explanation?: LocalExplanation;
}

const taskIcons: Record<string, React.ReactNode> = {
  classification: <Target className="h-4 w-4" />,
  regression: <LineChart className="h-4 w-4" />,
  time_series: <Activity className="h-4 w-4" />,
  clustering: <Layers className="h-4 w-4" />,
  anomaly_detection: <Shield className="h-4 w-4" />,
};

const taskLabels: Record<string, string> = {
  classification: 'Classification',
  regression: 'Regression',
  time_series: 'Time Series',
  clustering: 'Clustering',
  anomaly_detection: 'Anomaly Detection',
};

const statusColors: Record<string, string> = {
  pending: 'bg-slate-100 text-slate-600',
  preprocessing: 'bg-blue-100 text-blue-600',
  feature_engineering: 'bg-violet-100 text-violet-600',
  model_search: 'bg-indigo-100 text-indigo-600',
  hyperparameter_tuning: 'bg-purple-100 text-purple-600',
  ensemble_building: 'bg-pink-100 text-pink-600',
  validation: 'bg-amber-100 text-amber-600',
  completed: 'bg-emerald-100 text-emerald-600',
  failed: 'bg-red-100 text-red-600',
};

export function AutoMLDashboard() {
  const [activeTab, setActiveTab] = useState<'experiments' | 'datasets' | 'models' | 'predict' | 'explain'>('experiments');
  const [loading, setLoading] = useState(false);
  const [experiments, setExperiments] = useState<AutoMLExperiment[]>([]);
  const [datasets, setDatasets] = useState<DatasetProfile[]>([]);
  const [selectedExperiment, setSelectedExperiment] = useState<AutoMLExperiment | null>(null);
  const [selectedDataset, setSelectedDataset] = useState<DatasetProfile | null>(null);
  const [selectedModel, setSelectedModel] = useState<ModelLeaderboardEntry | null>(null);
  const [modelExplanation, setModelExplanation] = useState<ModelExplanation | null>(null);
  const [predictionData, setPredictionData] = useState<PredictionResponse | null>(null);
  const [predictionInput, setPredictionInput] = useState('');
  const [predictionError, setPredictionError] = useState('');
  const [showCreateExperiment, setShowCreateExperiment] = useState(false);
  const [newExperiment, setNewExperiment] = useState({ name: '', dataset_id: '', target_column: '', task_type: 'classification' as AutoMLExperiment['task_type'] });
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('');

  const loadExperiments = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/automl/experiments?limit=50');
      setExperiments(res.items || []);
    } catch (error) {
      console.error('Failed to load experiments:', error);
      setExperiments([]);
    }
  }, []);

  const loadDatasets = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/automl/datasets?limit=50');
      setDatasets((res.items || []).map((dataset: any) => ({
        ...dataset,
        rows: Number(dataset.rows) || 0,
        columns: Number(dataset.columns) || 0,
        column_names: dataset.column_names || [],
        memory_mb: Number(dataset.memory_mb) || 0,
      })));
    } catch (error) {
      console.error('Failed to load datasets:', error);
      setDatasets([]);
    }
  }, []);

  useEffect(() => {
    loadExperiments();
    loadDatasets();
  }, [loadExperiments, loadDatasets]);

  const startExperiment = async (experimentId: string) => {
    setLoading(true);
    try {
      await apiPost(`/private/ai-ml/automl/experiments/${experimentId}/start`, {});
      await loadExperiments();
    } catch (error) {
      console.error('Failed to start experiment:', error);
      alert(error instanceof Error ? error.message : 'AutoML training could not start.');
    } finally {
      setLoading(false);
    }
  };

  const viewExperiment = async (experiment: AutoMLExperiment) => {
    setSelectedExperiment(experiment);
    try {
      const res = await apiGet(`/private/ai-ml/automl/experiments/${experiment.id}`);
      setSelectedExperiment(res);
    } catch (error) {
      console.error('Failed to load experiment details:', error);
    }
  };

  const explainModel = async (experimentId: string, modelId: string) => {
    setLoading(true);
    try {
      const res = await apiPost('/private/ai-ml/automl/explain', { experiment_id: experimentId, model_id: modelId });
      setModelExplanation(res);
    } catch (error) {
      console.error('Failed to explain model:', error);
      alert(error instanceof Error ? error.message : 'Model explanation is unavailable.');
    } finally {
      setLoading(false);
    }
  };

  const makePrediction = async (experimentId: string, data: Record<string, any>[]) => {
    setLoading(true);
    try {
      const res = await apiPost('/private/ai-ml/automl/predict', {
        experiment_id: experimentId,
        data,
        return_probabilities: true,
        return_explanations: true,
      });
      setPredictionData(res);
    } catch (error) {
      console.error('Failed to make prediction:', error);
      alert(error instanceof Error ? error.message : 'Prediction is unavailable.');
    } finally {
      setLoading(false);
    }
  };

  const createExperiment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newExperiment.name.trim() || !newExperiment.dataset_id || !newExperiment.target_column) return;
    setLoading(true);
    try {
      const created = await apiPost('/private/ai-ml/automl/experiments', {
        ...newExperiment,
        metric: newExperiment.task_type === 'regression' ? 'rmse' : 'f1_score',
        time_budget_seconds: 3600,
        max_models: 30,
      });
      setShowCreateExperiment(false);
      setNewExperiment({ name: '', dataset_id: '', target_column: '', task_type: 'classification' });
      await loadExperiments();
      if (created?.id) setActiveTab('experiments');
    } catch (error) {
      console.error('Failed to create AutoML experiment:', error);
      alert(error instanceof Error ? error.message : 'AutoML experiment could not be created.');
    } finally {
      setLoading(false);
    }
  };

  const submitPrediction = () => {
    if (!selectedExperiment) return;
    try {
      const rows = JSON.parse(predictionInput);
      if (!Array.isArray(rows) || rows.some((row) => !row || typeof row !== 'object' || Array.isArray(row))) {
        throw new Error('Enter a JSON array of feature objects.');
      }
      setPredictionError('');
      makePrediction(selectedExperiment.id, rows);
    } catch (error) {
      setPredictionError(error instanceof Error ? error.message : 'Invalid JSON input.');
    }
  };

  const profileDataset = async (dataset: DatasetProfile) => {
    setLoading(true);
    try {
      const profile = await apiPost('/private/ai-ml/automl/datasets/profile', {
        dataset_id: dataset.id,
      });
      setSelectedDataset(profile);
    } catch (error) {
      console.error('Failed to profile dataset:', error);
      alert(error instanceof Error ? error.message : 'Dataset profiling failed.');
    } finally {
      setLoading(false);
    }
  };

  const filteredExperiments = experiments.filter(exp =>
    exp.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
    (!filterStatus || exp.status === filterStatus)
  );

  const filteredDatasets = datasets.filter(ds =>
    ds.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">AutoML Platform</h1>
          <p className="text-slate-500">Automated machine learning for procurement & supply chain</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => { loadExperiments(); loadDatasets(); }} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => setShowCreateExperiment(true)}>
            <Plus className="h-4 w-4 mr-2" /> New Experiment
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-5">
          <TabsTrigger value="experiments"><Brain className="h-4 w-4 mr-2" /> Experiments</TabsTrigger>
          <TabsTrigger value="datasets"><Database className="h-4 w-4 mr-2" /> Datasets</TabsTrigger>
          <TabsTrigger value="models"><Cpu className="h-4 w-4 mr-2" /> Models</TabsTrigger>
          <TabsTrigger value="predict"><Zap className="h-4 w-4 mr-2" /> Predict</TabsTrigger>
          <TabsTrigger value="explain"><GitBranch className="h-4 w-4 mr-2" /> Explain</TabsTrigger>
        </TabsList>

        {/* Experiments Tab */}
        <TabsContent value="experiments" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search experiments..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="preprocessing">Preprocessing</SelectItem>
                <SelectItem value="feature_engineering">Feature Engineering</SelectItem>
                <SelectItem value="model_search">Model Search</SelectItem>
                <SelectItem value="hyperparameter_tuning">Hyperparameter Tuning</SelectItem>
                <SelectItem value="ensemble_building">Ensemble Building</SelectItem>
                <SelectItem value="validation">Validation</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading && activeTab === 'experiments' ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map(i => (
                <Card key={i} className="animate-pulse">
                  <CardHeader><div className="h-4 w-3/4 bg-slate-200 rounded" /></CardHeader>
                  <CardContent><div className="h-48 bg-slate-100 rounded" /></CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredExperiments.map(exp => (
                <ExperimentCard key={exp.id} experiment={exp} onView={viewExperiment} onStart={startExperiment} />
              ))}
              {filteredExperiments.length === 0 && (
                <div className="col-span-full text-center py-12 text-slate-500">
                  <Brain className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No experiments found. Click "New Experiment" to create one.</p>
                </div>
              )}
            </div>
          )}

          {selectedExperiment && (
            <ExperimentDetail experiment={selectedExperiment} onClose={() => setSelectedExperiment(null)} onExplain={explainModel} />
          )}
        </TabsContent>

        {/* Datasets Tab */}
        <TabsContent value="datasets" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search datasets..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredDatasets.map(ds => (
              <DatasetCard key={ds.id} dataset={ds} onView={() => setSelectedDataset(ds)} onProfile={() => { void profileDataset(ds); }} />
            ))}
            {filteredDatasets.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-500">
                <Database className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No datasets available.</p>
              </div>
            )}
          </div>

          {selectedDataset && (
            <DatasetDetail dataset={selectedDataset} onClose={() => setSelectedDataset(null)} />
          )}
        </TabsContent>

        {/* Models Tab */}
        <TabsContent value="models" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search models..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
          </div>

          {selectedExperiment && (
            <div className="space-y-4">
              <h3 className="font-medium">Leaderboard for: {selectedExperiment.name}</h3>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rank</TableHead>
                      <TableHead>Algorithm</TableHead>
                      <TableHead>Score</TableHead>
                      <TableHead>Std</TableHead>
                      <TableHead>Train Time</TableHead>
                      <TableHead>Pred Time</TableHead>
                      <TableHead>Size</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedExperiment.leaderboard.map(model => (
                      <ModelRow key={model.model_id} model={model} onExplain={() => explainModel(selectedExperiment.id, model.model_id)} />
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {modelExplanation && (
            <ModelExplanationPanel explanation={modelExplanation} onClose={() => setModelExplanation(null)} />
          )}
        </TabsContent>

        {/* Predict Tab */}
        <TabsContent value="predict" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Make Predictions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium mb-1">Select Experiment</label>
                  <Select value={selectedExperiment?.id || ''} onValueChange={id => { const exp = experiments.find(e => e.id === id); setSelectedExperiment(exp || null); }}>
                    <SelectTrigger><SelectValue placeholder="Choose experiment" /></SelectTrigger>
                    <SelectContent>
                      {experiments.filter(e => e.status === 'completed').map(exp => (
                        <SelectItem key={exp.id} value={exp.id}>{exp.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Prediction Method</label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="Auto (Best Model)" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Auto (Best Model)</SelectItem>
                      <SelectItem value="ensemble">Ensemble</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Input Data (JSON Array)</label>
                <Textarea
                  placeholder='[{"feature1": 1.0, "feature2": "category_a", "feature3": 100}, {"feature1": 2.5, "feature2": "category_b", "feature3": 200}]'
                  rows={6}
                  className="font-mono text-sm"
                  value={predictionInput}
                  onChange={e => { setPredictionInput(e.target.value); setPredictionError(''); }}
                />
              </div>

              {predictionError && <p className="text-sm text-red-600">{predictionError}</p>}
              <Button onClick={submitPrediction} disabled={!selectedExperiment || loading || !predictionInput.trim()}>
                <Zap className="h-4 w-4 mr-2" /> Predict
              </Button>

              {predictionData && predictionData.predictions.length > 0 && (
                <PredictionResults predictions={predictionData.predictions} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Explain Tab */}
        <TabsContent value="explain" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Model Explanations</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-slate-500 mb-4">Select an experiment and model from the Models tab to view detailed explanations.</p>
              {modelExplanation && (
                <ModelExplanationPanel explanation={modelExplanation} onClose={() => setModelExplanation(null)} />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {showCreateExperiment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-lg">
            <CardHeader><CardTitle>Create AutoML Experiment</CardTitle></CardHeader>
            <CardContent>
              <form className="space-y-4" onSubmit={createExperiment}>
                <div>
                  <label className="mb-1 block text-sm font-medium">Experiment name</label>
                  <Input required value={newExperiment.name} onChange={e => setNewExperiment({ ...newExperiment, name: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium">Dataset</label>
                  <Select value={newExperiment.dataset_id} onValueChange={dataset_id => setNewExperiment({ ...newExperiment, dataset_id, target_column: '' })}>
                    <SelectTrigger><SelectValue placeholder="Select dataset" /></SelectTrigger>
                    <SelectContent>{datasets.map(dataset => <SelectItem key={dataset.id} value={dataset.id}>{dataset.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium">Target column</label>
                  <Select value={newExperiment.target_column} onValueChange={target_column => setNewExperiment({ ...newExperiment, target_column })}>
                    <SelectTrigger><SelectValue placeholder="Select target column" /></SelectTrigger>
                    <SelectContent>{(datasets.find(dataset => dataset.id === newExperiment.dataset_id)?.column_names || []).map(column => <SelectItem key={column} value={column}>{column}</SelectItem>)}</SelectContent>
                  </Select>
                  {(datasets.find(dataset => dataset.id === newExperiment.dataset_id)?.column_names || []).length === 0 && <Input className="mt-2" placeholder="Enter target column" value={newExperiment.target_column} onChange={e => setNewExperiment({ ...newExperiment, target_column: e.target.value })} />}
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium">Task type</label>
                  <Select value={newExperiment.task_type} onValueChange={value => setNewExperiment({ ...newExperiment, task_type: value as AutoMLExperiment['task_type'] })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="classification">Classification</SelectItem>
                      <SelectItem value="regression">Regression</SelectItem>
                      <SelectItem value="time_series">Time series</SelectItem>
                      <SelectItem value="clustering">Clustering</SelectItem>
                      <SelectItem value="anomaly_detection">Anomaly detection</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button type="button" variant="outline" onClick={() => setShowCreateExperiment(false)}>Cancel</Button>
                  <Button type="submit" disabled={loading || !datasets.length}>Create</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function ExperimentCard({ experiment, onView, onStart }: { experiment: AutoMLExperiment; onView: (exp: AutoMLExperiment) => void; onStart: (id: string) => void }) {
  const statusColor = statusColors[experiment.status] || 'bg-slate-100 text-slate-600';
  const taskIcon = taskIcons[experiment.task_type] || <Brain className="h-4 w-4" />;

  return (
    <Card className="h-full hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">{taskIcon} {experiment.name}</CardTitle>
            <p className="text-sm text-slate-500">{experiment.task_type} • Target: {experiment.target_column}</p>
          </div>
          <Badge className={cn('text-xs', statusColor)}>{experiment.status.replace('_', ' ')}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div><p className="text-slate-500">Best Score</p><p className="font-bold">{experiment.best_score?.toFixed(4) || 'N/A'}</p></div>
          <div><p className="text-slate-500">Models Tested</p><p className="font-bold">{experiment.leaderboard.length}/{experiment.max_models}</p></div>
        </div>
        <Progress value={experiment.progress} className="h-2" />
        <p className="text-xs text-slate-500">{experiment.current_step} • {experiment.progress}%</p>
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={() => onView(experiment)}>View Details</Button>
          {experiment.status === 'pending' && (
            <Button size="sm" onClick={() => onStart(experiment.id)}><Play className="h-3.5 w-3.5 mr-1" />Start</Button>
          )}
          {!['pending', 'completed', 'failed'].includes(experiment.status) && (
            <span className="rounded border border-blue-200 px-2 py-1 text-xs text-blue-700">Running</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function ExperimentDetail({ experiment, onClose, onExplain }: { experiment: AutoMLExperiment; onClose: () => void; onExplain: (expId: string, modelId: string) => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>{experiment.name}</CardTitle>
            <p className="text-sm text-slate-500">{experiment.task_type} • {experiment.leaderboard.length} models</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-slate-50 rounded-lg text-center">
              <p className="text-sm text-slate-500">Best Score</p>
              <p className="text-3xl font-bold text-slate-900">{experiment.best_score?.toFixed(4) || 'N/A'}</p>
            </div>
            <div className="p-4 bg-violet-50 rounded-lg text-center">
              <p className="text-sm text-violet-600">Metric</p>
              <p className="text-3xl font-bold text-violet-800">{experiment.metric}</p>
            </div>
            <div className="p-4 bg-emerald-50 rounded-lg text-center">
              <p className="text-sm text-emerald-600">Time Budget</p>
              <p className="text-3xl font-bold text-emerald-800">{(experiment.time_budget_seconds / 60).toFixed(0)} min</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg text-center">
              <p className="text-sm text-amber-600">Max Models</p>
              <p className="text-3xl font-bold text-amber-800">{experiment.max_models}</p>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Leaderboard</h4>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rank</TableHead>
                    <TableHead>Algorithm</TableHead>
                    <TableHead>CV Score</TableHead>
                    <TableHead>Std</TableHead>
                    <TableHead>Train Time</TableHead>
                    <TableHead>Pred Time</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {experiment.leaderboard.map(model => (
                    <ModelRow key={model.model_id} model={model} onExplain={() => onExplain(experiment.id, model.model_id)} />
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button variant={experiment.status === 'completed' ? 'outline' : 'default'} onClick={() => {}}>Deploy Best</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ModelRow({ model, onExplain }: { model: ModelLeaderboardEntry; onExplain: () => void }) {
  const statusColor = model.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
    model.status === 'running' ? 'bg-blue-100 text-blue-700' :
    model.status === 'failed' ? 'bg-red-100 text-red-700' :
    'bg-slate-100 text-slate-700';

  return (
    <TableRow>
      <TableCell className="font-bold">#{model.rank}</TableCell>
      <TableCell className="font-medium">{model.algorithm}</TableCell>
      <TableCell className="text-right font-mono">{model.mean_score.toFixed(4)}</TableCell>
      <TableCell className="text-right font-mono">±{model.std_score.toFixed(4)}</TableCell>
      <TableCell className="text-right">{model.training_time_seconds}s</TableCell>
      <TableCell className="text-right">{model.prediction_time_ms}ms</TableCell>
      <TableCell className="text-right">{model.model_size_mb}MB</TableCell>
      <TableCell><Badge className={statusColor}>{model.status}</Badge></TableCell>
      <TableCell>
        <Button variant="outline" size="sm" onClick={onExplain} disabled={model.status !== 'completed'}>
          <GitBranch className="h-3.5 w-3.5 mr-1" />Explain
        </Button>
      </TableCell>
    </TableRow>
  );
}

function DatasetCard({ dataset, onView, onProfile }: { dataset: DatasetProfile; onView: () => void; onProfile: () => void }) {
  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">{dataset.name}</CardTitle>
        <p className="text-sm text-slate-500">{dataset.rows.toLocaleString()} rows × {dataset.columns} cols</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div><p className="text-slate-500">Memory</p><p className="font-bold">{dataset.memory_mb.toFixed(1)} MB</p></div>
          <div><p className="text-slate-500">Missing</p><p className="font-bold">{dataset.missing_values_pct?.toFixed(1) ?? '—'}{dataset.missing_values_pct !== undefined ? '%' : ''}</p></div>
          <div><p className="text-slate-500">Duplicates</p><p className="font-bold">{dataset.duplicate_rows_pct?.toFixed(1) ?? '—'}{dataset.duplicate_rows_pct !== undefined ? '%' : ''}</p></div>
          <div><p className="text-slate-500">Quality</p><p className="font-bold">{dataset.data_quality_score?.toFixed(0) ?? '—'}{dataset.data_quality_score !== undefined ? '/100' : ''}</p></div>
        </div>
        {dataset.data_quality_score !== undefined && <Progress value={dataset.data_quality_score} className="h-2" />}
        {dataset.recommended_task_type && <p className="text-xs text-slate-500">Recommended: {dataset.recommended_task_type}{dataset.recommended_metric ? ` with ${dataset.recommended_metric}` : ''}</p>}
        {(dataset.warnings || []).length > 0 && (
          <div className="p-2 bg-amber-50 rounded border border-amber-200">
            <p className="text-xs text-amber-700">{dataset.warnings?.[0]}</p>
          </div>
        )}
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={onView}>View Details</Button>
          <Button size="sm" onClick={onProfile}><BarChart2 className="h-3.5 w-3.5 mr-1" />Profile</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function DatasetDetail({ dataset, onClose }: { dataset: DatasetProfile; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>{dataset.name}</CardTitle>
            <p className="text-sm text-slate-500">{dataset.rows.toLocaleString()} rows × {dataset.columns} columns</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-slate-50 rounded-lg text-center">
              <p className="text-sm text-slate-500">Rows</p>
              <p className="text-3xl font-bold">{dataset.rows.toLocaleString()}</p>
            </div>
            <div className="p-4 bg-violet-50 rounded-lg text-center">
              <p className="text-sm text-violet-600">Columns</p>
              <p className="text-3xl font-bold">{dataset.columns}</p>
            </div>
            <div className="p-4 bg-emerald-50 rounded-lg text-center">
              <p className="text-sm text-emerald-600">Quality</p>
              <p className="text-3xl font-bold">{dataset.data_quality_score?.toFixed(0) ?? '—'}{dataset.data_quality_score !== undefined ? '/100' : ''}</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg text-center">
              <p className="text-sm text-amber-600">Missing</p>
              <p className="text-3xl font-bold">{dataset.missing_values_pct?.toFixed(1) ?? '—'}{dataset.missing_values_pct !== undefined ? '%' : ''}</p>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Column Profiles</h4>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Column</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Missing %</TableHead>
                    <TableHead>Unique %</TableHead>
                    <TableHead>Cardinality</TableHead>
                    <TableHead>Outliers %</TableHead>
                    <TableHead>Encoding</TableHead>
                    <TableHead>Flags</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(dataset.column_profiles || []).map((col, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{col.name}</TableCell>
                      <TableCell><Badge variant="outline">{col.dtype}</Badge></TableCell>
                      <TableCell className="text-right">{col.missing_pct.toFixed(1)}%</TableCell>
                      <TableCell className="text-right">{col.unique_pct.toFixed(1)}%</TableCell>
                      <TableCell><Badge variant={col.cardinality === 'very_high' ? 'destructive' : col.cardinality === 'high' ? 'secondary' : 'outline'}>{col.cardinality}</Badge></TableCell>
                      <TableCell className="text-right">{col.outliers_pct?.toFixed(1) || 'N/A'}%</TableCell>
                      <TableCell>{col.recommended_encoding || 'N/A'}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          {col.is_target && <Badge variant="default" className="text-xs">Target</Badge>}
                          {col.is_id && <Badge variant="secondary" className="text-xs">ID</Badge>}
                          {col.is_leakage && <Badge variant="destructive" className="text-xs">Leakage</Badge>}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          {dataset.target_analysis && (
            <div>
              <h4 className="font-medium mb-3">Target Analysis</h4>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="p-4 bg-slate-50 rounded-lg">
                  <p className="text-sm text-slate-500">Type</p>
                  <p className="font-bold capitalize">{dataset.target_analysis.type}</p>
                </div>
                <div className="p-4 bg-violet-50 rounded-lg">
                  <p className="text-sm text-violet-600">Recommended Metric</p>
                  <p className="font-bold">{dataset.target_analysis.recommended_metric}</p>
                </div>
                <div className="p-4 bg-emerald-50 rounded-lg">
                  <p className="text-sm text-emerald-600">Baseline Score</p>
                  <p className="font-bold">{dataset.target_analysis.baseline_score?.toFixed(4) || 'N/A'}</p>
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button>Create Experiment</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ModelExplanationPanel({ explanation, onClose }: { explanation: ModelExplanation; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-5xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>Model Explanation</CardTitle>
            <p className="text-sm text-slate-500">Model: {explanation.model_id}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div>
            <h4 className="font-medium mb-3">Global Feature Importance ({explanation.global_explanation.method})</h4>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rank</TableHead>
                    <TableHead>Feature</TableHead>
                    <TableHead>Importance</TableHead>
                    <TableHead>Std</TableHead>
                    <TableHead>Category</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {explanation.global_explanation.features.slice(0, 20).map((feat, i) => (
                    <TableRow key={feat.feature}>
                      <TableCell className="font-bold">{feat.rank}</TableCell>
                      <TableCell className="font-medium">{feat.feature}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div className="h-full bg-violet-500" style={{ width: `${Math.min(feat.importance * 100, 100)}%` }} />
                          </div>
                          <span className="font-mono text-sm">{feat.importance.toFixed(4)}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">{feat.std?.toFixed(4) || 'N/A'}</TableCell>
                      <TableCell><Badge variant="outline">{feat.category}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          {explanation.interaction_effects && explanation.interaction_effects.length > 0 && (
            <div>
              <h4 className="font-medium mb-3">Feature Interactions</h4>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Feature 1</TableHead>
                    <TableHead>Feature 2</TableHead>
                    <TableHead>Strength</TableHead>
                    <TableHead>Type</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {explanation.interaction_effects.slice(0, 10).map((interaction, i) => (
                    <TableRow key={i}>
                      <TableCell>{interaction.feature1}</TableCell>
                      <TableCell>{interaction.feature2}</TableCell>
                      <TableCell className="text-right font-mono">{interaction.interaction_strength.toFixed(4)}</TableCell>
                      <TableCell><Badge variant={interaction.type === 'synergistic' ? 'default' : interaction.type === 'antagonistic' ? 'destructive' : 'secondary'}>{interaction.type}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function PredictionResults({ predictions }: { predictions: AutoMLPrediction[] }) {
  return (
    <div className="space-y-4">
      <h4 className="font-medium">Predictions</h4>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Index</TableHead>
              <TableHead>Prediction</TableHead>
              <TableHead>Confidence</TableHead>
              <TableHead>Probabilities</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {predictions.map((pred, i) => (
              <TableRow key={i}>
                <TableCell>{pred.index}</TableCell>
                <TableCell className="font-mono">{JSON.stringify(pred.prediction)}</TableCell>
                <TableCell>
                  <Progress value={(pred.confidence || 0) * 100} className="h-2 w-24" />
                  <span className="text-sm ml-2">{(pred.confidence || 0).toFixed(1)}%</span>
                </TableCell>
                <TableCell>
                  {pred.probability && (
                    <div className="flex gap-2">
                      {Object.entries(pred.probability).map(([cls, prob]) => (
                        <Badge key={cls} variant="outline" className="text-xs">{cls}: {(prob * 100).toFixed(1)}%</Badge>
                      ))}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

// Mock data generators
function getMockExperiments(): AutoMLExperiment[] {
  return [
    {
      id: 'exp_1',
      name: 'Supplier Risk Classification',
      description: 'Predict supplier risk level (low/medium/high/critical)',
      task_type: 'classification',
      target_column: 'risk_level',
      dataset_id: 'ds_suppliers',
      metric: 'f1_score',
      status: 'completed',
      progress: 100,
      current_step: 'completed',
      best_score: 0.9234,
      leaderboard: [
        { rank: 1, model_id: 'model_xgb_1', algorithm: 'XGBoost', hyperparameters: { n_estimators: 200, max_depth: 8 }, cv_scores: { f1_score: [0.91, 0.92, 0.93, 0.92, 0.93] }, mean_score: 0.922, std_score: 0.008, training_time_seconds: 45, prediction_time_ms: 12, model_size_mb: 15, status: 'completed' },
        { rank: 2, model_id: 'model_lgbm_1', algorithm: 'LightGBM', hyperparameters: { n_estimators: 150, num_leaves: 64 }, cv_scores: { f1_score: [0.90, 0.91, 0.92, 0.91, 0.91] }, mean_score: 0.910, std_score: 0.007, training_time_seconds: 32, prediction_time_ms: 8, model_size_mb: 12, status: 'completed' },
        { rank: 3, model_id: 'model_rf_1', algorithm: 'Random Forest', hyperparameters: { n_estimators: 300, max_depth: 12 }, cv_scores: { f1_score: [0.88, 0.89, 0.89, 0.88, 0.89] }, mean_score: 0.886, std_score: 0.005, training_time_seconds: 67, prediction_time_ms: 25, model_size_mb: 45, status: 'completed' },
      ],
      created_at: '2026-01-15T10:30:00Z',
      started_at: '2026-01-15T10:30:00Z',
      completed_at: '2026-01-15T11:15:00Z',
      time_budget_seconds: 3600,
      max_models: 20,
    },
    {
      id: 'exp_2',
      name: 'Demand Forecast Regression',
      description: 'Predict next 30-day demand for products',
      task_type: 'regression',
      target_column: 'demand_30d',
      dataset_id: 'ds_products',
      metric: 'rmse',
      status: 'hyperparameter_tuning',
      progress: 65,
      current_step: 'Optimizing XGBoost hyperparameters',
      best_score: 12.4,
      leaderboard: [
        { rank: 1, model_id: 'model_xgb_2', algorithm: 'XGBoost', hyperparameters: {}, cv_scores: { rmse: [13.2, 12.8, 12.5, 12.3, 12.6] }, mean_score: 12.68, std_score: 0.34, training_time_seconds: 38, prediction_time_ms: 10, model_size_mb: 14, status: 'completed' },
        { rank: 2, model_id: 'model_nn_1', algorithm: 'Neural Network', hyperparameters: {}, cv_scores: { rmse: [14.1, 13.9, 13.5, 13.7, 13.8] }, mean_score: 13.8, std_score: 0.23, training_time_seconds: 120, prediction_time_ms: 5, model_size_mb: 8, status: 'completed' },
      ],
      created_at: '2026-01-20T09:00:00Z',
      started_at: '2026-01-20T09:00:00Z',
      time_budget_seconds: 7200,
      max_models: 30,
    },
  ];
}

function getMockDatasets(): DatasetProfile[] {
  return [
    {
      id: 'ds_suppliers',
      name: 'Supplier Master Data',
      rows: 15420,
      columns: 45,
      memory_mb: 12.4,
      column_profiles: [
        { name: 'supplier_id', dtype: 'categorical', missing_pct: 0, unique_count: 15420, unique_pct: 100, cardinality: 'very_high', is_id: true, recommended_encoding: 'none' },
        { name: 'company_name', dtype: 'text', missing_pct: 0.1, unique_count: 15200, unique_pct: 98.5, cardinality: 'very_high' },
        { name: 'country', dtype: 'categorical', missing_pct: 0, unique_count: 42, unique_pct: 0.27, cardinality: 'low', recommended_encoding: 'target' },
        { name: 'annual_revenue', dtype: 'numeric', missing_pct: 12.5, unique_count: 8900, unique_pct: 57.7, cardinality: 'high', statistics: { mean: 5.2e7, std: 1.1e8, min: 1e5, max: 2.5e9, median: 1.2e7, q25: 3.4e6, q75: 4.8e7 }, outliers_pct: 3.2, skewness: 4.5 },
        { name: 'employee_count', dtype: 'numeric', missing_pct: 8.2, unique_count: 3400, unique_pct: 22, cardinality: 'medium', statistics: { mean: 245, std: 1200, min: 1, max: 50000, median: 45, q25: 12, q75: 180 }, outliers_pct: 5.1, skewness: 8.2 },
        { name: 'certifications', dtype: 'text', missing_pct: 15.3, unique_count: 2800, unique_pct: 18, cardinality: 'medium' },
        { name: 'risk_level', dtype: 'categorical', missing_pct: 0, unique_count: 4, unique_pct: 0.026, cardinality: 'low', is_target: true, recommended_encoding: 'label' },
      ],
      missing_values_pct: 6.2,
      duplicate_rows_pct: 0.1,
      correlations: [
        { column1: 'annual_revenue', column2: 'employee_count', correlation: 0.72, p_value: 1e-15, type: 'pearson' },
        { column1: 'annual_revenue', column2: 'certifications', correlation: 0.34, p_value: 0.001, type: 'spearman' },
      ],
      target_analysis: { type: 'multiclass', class_distribution: { low: 5200, medium: 6100, high: 3200, critical: 920 }, imbalance_ratio: 5.6, recommended_metric: 'f1_score', baseline_score: 0.395 },
      recommended_task_type: 'classification',
      recommended_metric: 'f1_score',
      data_quality_score: 78,
      warnings: ['12.5% missing values in annual_revenue', 'High cardinality in company_name', 'Class imbalance in risk_level (5.6:1)'],
    },
    {
      id: 'ds_products',
      name: 'Product Demand History',
      rows: 89500,
      columns: 28,
      memory_mb: 45.2,
      column_profiles: [
        { name: 'product_id', dtype: 'categorical', missing_pct: 0, unique_count: 12500, unique_pct: 14, cardinality: 'high', is_id: true },
        { name: 'date', dtype: 'datetime', missing_pct: 0, unique_count: 1095, unique_pct: 1.2, cardinality: 'medium' },
        { name: 'demand', dtype: 'numeric', missing_pct: 0, unique_count: 45000, unique_pct: 50, cardinality: 'high', statistics: { mean: 85, std: 120, min: 0, max: 5000, median: 42, q25: 15, q75: 110 }, outliers_pct: 2.1, skewness: 3.8 },
        { name: 'price', dtype: 'numeric', missing_pct: 0.5, unique_count: 8900, unique_pct: 10, cardinality: 'high', statistics: { mean: 1250, std: 3400, min: 10, max: 50000, median: 450, q25: 180, q75: 1200 } },
        { name: 'category', dtype: 'categorical', missing_pct: 0, unique_count: 85, unique_pct: 0.09, cardinality: 'low' },
        { name: 'warehouse_id', dtype: 'categorical', missing_pct: 0, unique_count: 42, unique_pct: 0.05, cardinality: 'low' },
      ],
      missing_values_pct: 0.1,
      duplicate_rows_pct: 0.02,
      correlations: [
        { column1: 'price', column2: 'demand', correlation: -0.42, p_value: 1e-10, type: 'pearson' },
      ],
      target_analysis: { type: 'regression', target_statistics: { mean: 85, std: 120, min: 0, max: 5000, median: 42, q25: 15, q75: 110 }, recommended_metric: 'rmse', baseline_score: 120 },
      recommended_task_type: 'regression',
      recommended_metric: 'rmse',
      data_quality_score: 92,
      warnings: [],
    },
  ];
}
