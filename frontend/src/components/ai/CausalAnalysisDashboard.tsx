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
  GitBranch, Network, ArrowRight, ArrowLeft, ArrowUpRight, ArrowDownRight, Target, Shield, Search, Filter, X, Plus, Minus, Key, Play,
  BarChart2, LineChart, PieChart, Activity, Zap, Brain, ChevronDown, ChevronUp, Link, Unlink, Eye, Download, Settings, RefreshCw,
  AlertTriangle, CheckCircle, XCircle, HelpCircle, TrendingUp, TrendingDown, Minus as MinusIcon
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface CausalAnalysis {
  id: string;
  request?: Record<string, any>;
  name: string;
  description: string;
  treatment_variable: string;
  outcome_variable: string;
  covariates: string[];
  dataset_id: string;
  method: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  causal_effect?: CausalEffect;
  diagnostics?: CausalDiagnostics;
  sensitivity?: SensitivityAnalysis;
  causal_graph?: CausalGraph;
  mediation_analysis?: MediationAnalysis;
  time_series_analysis?: TimeSeriesCausalAnalysis;
  created_at: string;
  completed_at?: string;
  error_message?: string;
}

interface CausalEffect {
  ate: number;
  atc?: number;
  atc_ci_lower?: number;
  atc_ci_upper?: number;
  ate_ci_lower: number;
  ate_ci_upper: number;
  ate_p_value: number;
  att?: number;
  att_ci_lower?: number;
  att_ci_upper?: number;
  cate: ConditionalAverageTreatmentEffect[];
  method: string;
  assumptions_satisfied: boolean;
  sensitivity: SensitivityAnalysis;
  diagnostics: CausalDiagnostics;
}

interface ConditionalAverageTreatmentEffect {
  subgroup: string;
  conditions: Record<string, any>;
  cate: number;
  cate_ci_lower: number;
  cate_ci_upper: number;
  sample_size: number;
  p_value: number;
}

interface SensitivityAnalysis {
  e_value: number;
  rosenbaum_bounds: { gamma: number; p_value: number }[];
  contour_plot_data?: { gamma: number; delta: number; p_value: number }[];
  conclusion: 'robust' | 'sensitive' | 'highly_sensitive';
}

interface CausalDiagnostics {
  balance_diagnostics: BalanceDiagnostics;
  overlap_diagnostics: OverlapDiagnostics;
  model_diagnostics: ModelDiagnostics;
  placebo_tests: PlaceboTest[];
  falsification_tests: FalsificationTest[];
}

interface BalanceDiagnostics {
  standardized_mean_differences: Record<string, number>;
  variance_ratios: Record<string, number>;
  ks_statistics: Record<string, number>;
  love_plot_data: { variable: string; smd_before: number; smd_after: number }[];
  max_smd: number;
  balanced: boolean;
}

interface OverlapDiagnostics {
  propensity_score_histogram: { treated: number[]; control: number[] };
  common_support_region: { min: number; max: number };
  units_dropped: number;
  trimmed: boolean;
}

interface ModelDiagnostics {
  propensity_score_model: {
    auc: number;
    calibration_plot: { predicted: number[]; observed: number[] }[];
    hosmer_lemeshow_p: number;
  };
  outcome_model?: {
    r2: number;
    mse: number;
    residual_plot: { predicted: number[]; residual: number[] }[];
  };
}

interface PlaceboTest {
  name: string;
  null_hypothesis: string;
  test_statistic: number;
  p_value: number;
  conclusion: 'pass' | 'fail';
}

interface FalsificationTest {
  name: string;
  description: string;
  effect_estimate: number;
  ci_lower: number;
  ci_upper: number;
  p_value: number;
  conclusion: 'pass' | 'fail';
}

interface MediationAnalysis {
  direct_effect: number;
  direct_effect_ci: [number, number];
  indirect_effect: number;
  indirect_effect_ci: [number, number];
  total_effect: number;
  proportion_mediated: number;
  mediators: MediatorResult[];
}

interface MediatorResult {
  mediator: string;
  indirect_effect: number;
  indirect_effect_ci: [number, number];
  proportion: number;
  p_value: number;
}

interface TimeSeriesCausalAnalysis {
  granger_causality: GrangerResult[];
  transfer_entropy: TransferEntropyResult[];
  convergent_cross_mapping: CCMResult[];
  instantaneous_effects: InstantaneousEffect[];
}

interface GrangerResult {
  cause: string;
  effect: string;
  f_statistic: number;
  p_value: number;
  optimal_lag: number;
  causality: boolean;
}

interface TransferEntropyResult {
  source: string;
  target: string;
  transfer_entropy: number;
  p_value: number;
  significant: boolean;
}

interface CCMResult {
  variable1: string;
  variable2: string;
  cross_map_skill: number;
  p_value: number;
  causal_direction: '1->2' | '2->1' | 'bidirectional' | 'none';
}

interface InstantaneousEffect {
  variable1: string;
  variable2: string;
  correlation: number;
  partial_correlation: number;
}

interface CausalGraph {
  nodes: CausalNode[];
  edges: CausalEdge[];
  adjacency_matrix: number[][];
  graph_type: string;
  score: number;
}

interface CausalNode {
  id: string;
  name: string;
  type: 'treatment' | 'outcome' | 'covariate' | 'instrument' | 'mediator' | 'collider' | 'confounder';
  position?: { x: number; y: number };
}

interface CausalEdge {
  source: string;
  target: string;
  weight: number;
  confidence: number;
  type: 'directed' | 'undirected' | 'bidirectional';
  p_value?: number;
}

interface CounterfactualPrediction {
  instance_id: string;
  factual_outcome: number;
  counterfactual_outcome: number;
  individual_treatment_effect: number;
  confidence_interval: [number, number];
}

const methodIcons: Record<string, React.ReactNode> = {
  'ipw': <Shield className="h-4 w-4" />,
  'double_robust': <CheckCircle className="h-4 w-4" />,
  'matching': <Link className="h-4 w-4" />,
  'causal_forest': <Brain className="h-4 w-4" />,
  't_learner': <Target className="h-4 w-4" />,
  's_learner': <Target className="h-4 w-4" />,
  'x_learner': <Target className="h-4 w-4" />,
  'r_learner': <Target className="h-4 w-4" />,
  'dr_learner': <Target className="h-4 w-4" />,
  'iv': <Key className="h-4 w-4" />,
  'did': <ArrowRight className="h-4 w-4" />,
  'synthetic_control': <BarChart2 className="h-4 w-4" />,
  'rd': <LineChart className="h-4 w-4" />,
  'pc_algorithm': <GitBranch className="h-4 w-4" />,
  'ges': <GitBranch className="h-4 w-4" />,
  'lingam': <GitBranch className="h-4 w-4" />,
  'notears': <GitBranch className="h-4 w-4" />,
  'granger': <Activity className="h-4 w-4" />,
  'transfer_entropy': <Activity className="h-4 w-4" />,
  'ccm': <Activity className="h-4 w-4" />,
};

const methodLabels: Record<string, string> = {
  'ipw': 'Inverse Propensity Weighting',
  'double_robust': 'Double Robust',
  'matching': 'Propensity Score Matching',
  'causal_forest': 'Causal Forest',
  't_learner': 'T-Learner',
  's_learner': 'S-Learner',
  'x_learner': 'X-Learner',
  'r_learner': 'R-Learner',
  'dr_learner': 'DR-Learner',
  'iv': 'Instrumental Variables',
  'did': 'Difference-in-Differences',
  'synthetic_control': 'Synthetic Control',
  'rd': 'Regression Discontinuity',
  'pc_algorithm': 'PC Algorithm',
  'ges': 'GES',
  'lingam': 'LiNGAM',
  'notears': 'NOTEARS',
  'granger': 'Granger Causality',
  'transfer_entropy': 'Transfer Entropy',
  'ccm': 'Convergent Cross Mapping',
};

const statusColors: Record<string, string> = {
  pending: 'bg-slate-100 text-slate-600',
  running: 'bg-blue-100 text-blue-600',
  completed: 'bg-emerald-100 text-emerald-600',
  failed: 'bg-red-100 text-red-600',
};

const sensitivityColors: Record<string, string> = {
  robust: 'bg-emerald-100 text-emerald-700',
  sensitive: 'bg-amber-100 text-amber-700',
  highly_sensitive: 'bg-red-100 text-red-700',
};


export function CausalAnalysisDashboard() {
  const [activeTab, setActiveTab] = useState<'analyses' | 'discovery' | 'effects' | 'mediation' | 'timeseries' | 'counterfactual'>('analyses');
  const [loading, setLoading] = useState(false);
  const [analyses, setAnalyses] = useState<CausalAnalysis[]>([]);
  const [datasets, setDatasets] = useState<Array<{ id: string; name: string; columns: string[] }>>([]);
  const [selectedAnalysis, setSelectedAnalysis] = useState<CausalAnalysis | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMethod, setFilterMethod] = useState<string>('');
  const [discovery, setDiscovery] = useState({ dataset_id: '', variables: '', method: 'pc_algorithm', significance_level: '0.05' });
  const [discoveryGraph, setDiscoveryGraph] = useState<CausalGraph | null>(null);
  const [showCreateAnalysis, setShowCreateAnalysis] = useState(false);
  const [newAnalysis, setNewAnalysis] = useState({ name: '', description: '', dataset_id: '', treatment_variable: '', outcome_variable: '', covariates: '', method: 'double_robust' });
  const [assumptions, setAssumptions] = useState({ no_unmeasured_confounders: false, positivity: false, consistency: false, suta: false });

  const loadAnalyses = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/causal/analyses?limit=50');
      setAnalyses(res.items || []);
    } catch (error) {
      console.error('Failed to load analyses:', error);
      setAnalyses([]);
    }
  }, []);

  const loadDatasets = useCallback(async () => {
    try {
      const res = await apiGet('/bi/datasets?page=1&limit=100');
      const records = Array.isArray(res.data) ? res.data : Array.isArray(res.items) ? res.items : [];
      setDatasets(records.map((dataset: any) => ({
        id: dataset.id,
        name: dataset.name,
        columns: Array.isArray(dataset.columns)
          ? dataset.columns.map((column: any) => typeof column === 'string' ? column : column?.name).filter(Boolean)
          : Array.isArray(dataset.column_names) ? dataset.column_names.filter(Boolean) : [],
      })));
    } catch (error) {
      console.error('Failed to load datasets:', error);
      setDatasets([]);
    }
  }, []);

  useEffect(() => {
    loadAnalyses();
    loadDatasets();
  }, [loadAnalyses, loadDatasets]);

  const runAnalysis = async (analysisId: string) => {
    const analysis = analyses.find((item) => item.id === analysisId);
    if (!analysis?.request) return;
    setLoading(true);
    try {
      const result = await apiPost('/private/ai-ml/causal/analyze', analysis.request);
      setSelectedAnalysis(result);
      await loadAnalyses();
    } catch (error) {
      console.error('Failed to run analysis:', error);
    } finally {
      setLoading(false);
    }
  };

  const viewAnalysis = async (analysis: CausalAnalysis) => {
    setSelectedAnalysis(analysis);
    try {
      const res = await apiGet(`/private/ai-ml/causal/analyses/${analysis.id}`);
      setSelectedAnalysis(res);
    } catch (error) {
      console.error('Failed to load analysis details:', error);
    }
  };

  const createAnalysis = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newAnalysis.name.trim() || !newAnalysis.dataset_id || !newAnalysis.treatment_variable || !newAnalysis.outcome_variable) return;
    setLoading(true);
    try {
      const request = {
        name: newAnalysis.name.trim(),
        description: newAnalysis.description.trim() || undefined,
        dataset_id: newAnalysis.dataset_id,
        treatment_variable: newAnalysis.treatment_variable,
        outcome_variable: newAnalysis.outcome_variable,
        covariates: newAnalysis.covariates.split(',').map((item) => item.trim()).filter(Boolean),
        method: newAnalysis.method,
        assumptions,
        sensitivity_analysis: true,
        confidence_level: 0.95,
      };
      const result = await apiPost('/private/ai-ml/causal/analyze', request);
      setShowCreateAnalysis(false);
      setNewAnalysis({ name: '', description: '', dataset_id: '', treatment_variable: '', outcome_variable: '', covariates: '', method: 'double_robust' });
      setSelectedAnalysis(result);
      await loadAnalyses();
    } catch (error) {
      console.error('Failed to run causal analysis:', error);
    } finally {
      setLoading(false);
    }
  };

  const runDiscovery = async () => {
    const variables = discovery.variables.split(',').map((item) => item.trim()).filter(Boolean);
    if (!discovery.dataset_id || variables.length < 2) {
      alert('Select a dataset and enter at least two comma-separated variables.');
      return;
    }
    setLoading(true);
    try {
      const result = await apiPost('/private/ai-ml/causal/discover', {
        dataset_id: discovery.dataset_id,
        variables,
        method: discovery.method,
        significance_level: Number(discovery.significance_level),
      });
      setDiscoveryGraph(result);
    } catch (error) {
      console.error('Failed to discover causal structure:', error);
      alert('Causal discovery failed. Check the selected dataset and variable names.');
    } finally {
      setLoading(false);
    }
  };

  const filteredAnalyses = analyses.filter(a =>
    a.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
    (!filterMethod || a.method === filterMethod)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Causal Analysis</h1>
          <p className="text-slate-500">Root cause analysis, treatment effects & counterfactual reasoning</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={loadAnalyses} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => { setActiveTab('analyses'); setShowCreateAnalysis(true); }}>
            <Plus className="h-4 w-4 mr-2" /> New Analysis
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-6">
          <TabsTrigger value="analyses"><GitBranch className="h-4 w-4 mr-2" /> Analyses</TabsTrigger>
          <TabsTrigger value="discovery"><Network className="h-4 w-4 mr-2" /> Discovery</TabsTrigger>
          <TabsTrigger value="effects"><Target className="h-4 w-4 mr-2" /> Effects</TabsTrigger>
          <TabsTrigger value="mediation"><ArrowRight className="h-4 w-4 mr-2" /> Mediation</TabsTrigger>
          <TabsTrigger value="timeseries"><Activity className="h-4 w-4 mr-2" /> Time Series</TabsTrigger>
          <TabsTrigger value="counterfactual"><Brain className="h-4 w-4 mr-2" /> Counterfactuals</TabsTrigger>
        </TabsList>

        {/* Analyses Tab */}
        <TabsContent value="analyses" className="space-y-4">
          {showCreateAnalysis && (
            <Card>
              <CardHeader><CardTitle>Run a Causal Analysis</CardTitle></CardHeader>
              <CardContent>
                <form className="space-y-4" onSubmit={createAnalysis}>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-medium">Analysis name</label>
                      <Input required value={newAnalysis.name} onChange={e => setNewAnalysis({ ...newAnalysis, name: e.target.value })} />
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium">Dataset</label>
                      <Select value={newAnalysis.dataset_id} onValueChange={dataset_id => setNewAnalysis({ ...newAnalysis, dataset_id, treatment_variable: '', outcome_variable: '' })}>
                        <SelectTrigger><SelectValue placeholder="Select dataset" /></SelectTrigger>
                        <SelectContent>{datasets.map(dataset => <SelectItem key={dataset.id} value={dataset.id}>{dataset.name}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium">Treatment variable</label>
                      <Select value={newAnalysis.treatment_variable} onValueChange={treatment_variable => setNewAnalysis({ ...newAnalysis, treatment_variable })}>
                        <SelectTrigger><SelectValue placeholder="Select treatment column" /></SelectTrigger>
                        <SelectContent>{(datasets.find(dataset => dataset.id === newAnalysis.dataset_id)?.columns || []).map(column => <SelectItem key={column} value={column}>{column}</SelectItem>)}</SelectContent>
                      </Select>
                      {(datasets.find(dataset => dataset.id === newAnalysis.dataset_id)?.columns || []).length === 0 && <Input className="mt-2" placeholder="Enter treatment column" value={newAnalysis.treatment_variable} onChange={e => setNewAnalysis({ ...newAnalysis, treatment_variable: e.target.value })} />}
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium">Outcome variable</label>
                      <Select value={newAnalysis.outcome_variable} onValueChange={outcome_variable => setNewAnalysis({ ...newAnalysis, outcome_variable })}>
                        <SelectTrigger><SelectValue placeholder="Select outcome column" /></SelectTrigger>
                        <SelectContent>{(datasets.find(dataset => dataset.id === newAnalysis.dataset_id)?.columns || []).map(column => <SelectItem key={column} value={column}>{column}</SelectItem>)}</SelectContent>
                      </Select>
                      {(datasets.find(dataset => dataset.id === newAnalysis.dataset_id)?.columns || []).length === 0 && <Input className="mt-2" placeholder="Enter outcome column" value={newAnalysis.outcome_variable} onChange={e => setNewAnalysis({ ...newAnalysis, outcome_variable: e.target.value })} />}
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium">Covariates (comma separated)</label>
                      <Input value={newAnalysis.covariates} onChange={e => setNewAnalysis({ ...newAnalysis, covariates: e.target.value })} placeholder="price, season, region" />
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium">Estimation method</label>
                      <Select value={newAnalysis.method} onValueChange={method => setNewAnalysis({ ...newAnalysis, method })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ipw">Inverse propensity weighting</SelectItem>
                          <SelectItem value="double_robust">Double robust</SelectItem>
                          <SelectItem value="matching">Matching</SelectItem>
                          <SelectItem value="causal_forest" disabled>Causal forest (model runtime unavailable)</SelectItem>
                          <SelectItem value="t_learner">T learner</SelectItem>
                          <SelectItem value="s_learner">S learner</SelectItem>
                          <SelectItem value="x_learner">X learner</SelectItem>
                          <SelectItem value="iv">Instrumental variables</SelectItem>
                          <SelectItem value="did">Difference in differences</SelectItem>
                          <SelectItem value="synthetic_control">Synthetic control</SelectItem>
                          <SelectItem value="rd">Regression discontinuity</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="md:col-span-2">
                      <label className="mb-1 block text-sm font-medium">Description</label>
                      <Textarea rows={2} value={newAnalysis.description} onChange={e => setNewAnalysis({ ...newAnalysis, description: e.target.value })} />
                    </div>
                  </div>
                  <div className="space-y-2 rounded border p-3">
                    <p className="text-sm font-medium">Assumptions used by this analysis</p>
                    {([
                      ['no_unmeasured_confounders', 'No unmeasured confounders'],
                      ['positivity', 'Treatment positivity'],
                      ['consistency', 'Consistency'],
                      ['suta', 'Stable unit treatment value (SUTVA)'],
                    ] as const).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={assumptions[key]} onChange={e => setAssumptions({ ...assumptions, [key]: e.target.checked })} />
                        {label}
                      </label>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2 border-t pt-4">
                    <Button type="button" variant="outline" onClick={() => setShowCreateAnalysis(false)}>Cancel</Button>
                    <Button type="submit" disabled={loading || !datasets.length}>{loading ? 'Running…' : 'Run analysis'}</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search analyses..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Select value={filterMethod || 'all'} onValueChange={value => setFilterMethod(value === 'all' ? '' : value)}>
              <SelectTrigger className="w-48"><SelectValue placeholder="All Methods" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="ipw">IPW</SelectItem>
                <SelectItem value="double_robust">Double Robust</SelectItem>
                <SelectItem value="matching">Matching</SelectItem>
                <SelectItem value="causal_forest">Causal Forest</SelectItem>
                <SelectItem value="t_learner">T-Learner</SelectItem>
                <SelectItem value="iv">Instrumental Variables</SelectItem>
                <SelectItem value="pc_algorithm">PC Algorithm</SelectItem>
                <SelectItem value="granger">Granger</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading && activeTab === 'analyses' ? (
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
              {filteredAnalyses.map(analysis => (
                <AnalysisCard key={analysis.id} analysis={analysis} onView={viewAnalysis} onRun={runAnalysis} />
              ))}
              {filteredAnalyses.length === 0 && (
                <div className="col-span-full text-center py-12 text-slate-500">
                  <GitBranch className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No causal analyses found. Click "New Analysis" to create one.</p>
                </div>
              )}
            </div>
          )}

          {selectedAnalysis && (
            <AnalysisDetail analysis={selectedAnalysis} onClose={() => setSelectedAnalysis(null)} />
          )}
        </TabsContent>

        {/* Discovery Tab */}
        <TabsContent value="discovery" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Causal Structure Discovery</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Dataset</label>
                  <Select value={discovery.dataset_id} onValueChange={dataset_id => setDiscovery({ ...discovery, dataset_id })}>
                    <SelectTrigger><SelectValue placeholder="Select dataset" /></SelectTrigger>
                    <SelectContent>
                      {datasets.map(dataset => <SelectItem key={dataset.id} value={dataset.id}>{dataset.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Variables</label>
                  <Input
                    value={discovery.variables}
                    onChange={event => setDiscovery({ ...discovery, variables: event.target.value })}
                    placeholder="Comma-separated numeric column names"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Method</label>
                  <Select value={discovery.method} onValueChange={method => setDiscovery({ ...discovery, method })}>
                    <SelectTrigger><SelectValue placeholder="PC Algorithm" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pc_algorithm">PC Algorithm</SelectItem>
                      <SelectItem value="ges">GES</SelectItem>
                      <SelectItem value="lingam">LiNGAM</SelectItem>
                      <SelectItem value="notears">NOTEARS</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Significance Level</label>
                  <Select value={discovery.significance_level} onValueChange={significance_level => setDiscovery({ ...discovery, significance_level })}>
                    <SelectTrigger><SelectValue placeholder="0.05" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0.01">0.01</SelectItem>
                      <SelectItem value="0.05">0.05</SelectItem>
                      <SelectItem value="0.1">0.10</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button onClick={runDiscovery} disabled={loading || !discovery.dataset_id}>
                <Play className="h-4 w-4 mr-2" /> {loading ? 'Discovering…' : 'Discover Causal Structure'}
              </Button>

              {discoveryGraph && (
                <CausalGraphVisualization graph={discoveryGraph} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Effects Tab */}
        <TabsContent value="effects" className="space-y-4">
          {selectedAnalysis?.causal_effect && (
            <CausalEffectPanel effect={selectedAnalysis.causal_effect} />
          )}
          {selectedAnalysis?.diagnostics && (
            <DiagnosticsPanel diagnostics={selectedAnalysis.diagnostics} />
          )}
          {selectedAnalysis?.sensitivity && (
            <SensitivityPanel sensitivity={selectedAnalysis.sensitivity} />
          )}
          {!selectedAnalysis && (
            <div className="text-center py-12 text-slate-500">
              <Target className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>Select an analysis from the Analyses tab to view causal effects.</p>
            </div>
          )}
        </TabsContent>

        {/* Mediation Tab */}
        <TabsContent value="mediation" className="space-y-4">
          {selectedAnalysis?.mediation_analysis && (
            <MediationPanel mediation={selectedAnalysis.mediation_analysis} />
          )}
          {!selectedAnalysis && (
            <div className="text-center py-12 text-slate-500">
              <ArrowRight className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>Select an analysis with mediation results to view mediation analysis.</p>
            </div>
          )}
        </TabsContent>

        {/* Time Series Tab */}
        <TabsContent value="timeseries" className="space-y-4">
          {selectedAnalysis?.time_series_analysis && (
            <TimeSeriesCausalPanel ts={selectedAnalysis.time_series_analysis} />
          )}
          {!selectedAnalysis && (
            <div className="text-center py-12 text-slate-500">
              <Activity className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>Select an analysis with time series results to view temporal causality.</p>
            </div>
          )}
        </TabsContent>

        {/* Counterfactuals Tab */}
        <TabsContent value="counterfactual" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Counterfactual Predictions</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-slate-600">
                Counterfactual predictions are unavailable until tenant-scoped trained-model inference is configured.
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AnalysisCard({ analysis, onView, onRun }: { analysis: CausalAnalysis; onView: (a: CausalAnalysis) => void; onRun: (id: string) => void }) {
  const statusColor = statusColors[analysis.status] || 'bg-slate-100 text-slate-600';
  const methodIcon = methodIcons[analysis.method] || <GitBranch className="h-4 w-4" />;

  return (
    <Card className="h-full hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">{methodIcon} {analysis.name}</CardTitle>
            <p className="text-sm text-slate-500">{methodLabels[analysis.method] || analysis.method}</p>
          </div>
          <Badge className={cn('text-xs', statusColor)}>{analysis.status}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div><p className="text-slate-500">Treatment</p><p className="font-bold">{analysis.treatment_variable}</p></div>
          <div><p className="text-slate-500">Outcome</p><p className="font-bold">{analysis.outcome_variable}</p></div>
        </div>
        <div className="text-sm text-slate-500">
          Covariates: {analysis.covariates.slice(0, 3).join(', ')}{analysis.covariates.length > 3 ? ` +${analysis.covariates.length - 3} more` : ''}
        </div>
        {analysis.causal_effect && (() => {
            const sensitivity = analysis.causal_effect.sensitivity.conclusion;
            const variant = sensitivity === 'robust' ? 'default' : sensitivity === 'sensitive' ? 'secondary' : 'destructive';
            return (
              <div className="p-3 bg-emerald-50 rounded border border-emerald-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-emerald-700">ATE: {analysis.causal_effect.ate.toFixed(4)}</p>
                    <p className="text-xs text-emerald-600">95% CI: [{analysis.causal_effect.ate_ci_lower.toFixed(4)}, {analysis.causal_effect.ate_ci_upper.toFixed(4)}]</p>
                  </div>
                  <Badge variant={variant}>
                    {analysis.causal_effect.sensitivity.conclusion}
                  </Badge>
                </div>
              </div>
            );
          })()}
        {analysis.mediation_analysis && (
          <div className="p-3 bg-amber-50 rounded border border-amber-200">
            <p className="text-sm text-amber-700">Mediation: {analysis.mediation_analysis.proportion_mediated.toFixed(1)}% mediated</p>
          </div>
        )}
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={() => onView(analysis)}>View Details</Button>
          {analysis.status === 'pending' && (
            <Button size="sm" onClick={() => onRun(analysis.id)}><Play className="h-3.5 w-3.5 mr-1" />Run</Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function AnalysisDetail({ analysis, onClose }: { analysis: CausalAnalysis; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-5xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>{analysis.name}</CardTitle>
            <p className="text-sm text-slate-500">{methodLabels[analysis.method] || analysis.method} • {analysis.status}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-slate-50 rounded-lg text-center">
              <p className="text-sm text-slate-500">Treatment</p>
              <p className="font-bold text-blue-600">{analysis.treatment_variable}</p>
            </div>
            <div className="p-4 bg-emerald-50 rounded-lg text-center">
              <p className="text-sm text-emerald-600">Outcome</p>
              <p className="font-bold">{analysis.outcome_variable}</p>
            </div>
            <div className="p-4 bg-violet-50 rounded-lg text-center">
              <p className="text-sm text-violet-600">Method</p>
              <p className="font-bold">{methodLabels[analysis.method] || analysis.method}</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg text-center">
              <p className="text-sm text-amber-600">Covariates</p>
              <p className="font-bold">{analysis.covariates.length}</p>
            </div>
          </div>

          {analysis.causal_effect && (
            <CausalEffectPanel effect={analysis.causal_effect} compact />
          )}

          {analysis.causal_graph && (
            <CausalGraphVisualization graph={analysis.causal_graph} compact />
          )}

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function CausalEffectPanel({ effect, compact }: { effect: CausalEffect; compact?: boolean }) {
  if (compact) {
    return (
      <div className="p-4 bg-emerald-50 rounded-lg border border-emerald-200">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-medium text-emerald-800">Average Treatment Effect (ATE)</h4>
            <p className="text-3xl font-bold text-emerald-600">{effect.ate.toFixed(4)}</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-emerald-700">95% CI: [{effect.ate_ci_lower.toFixed(4)}, {effect.ate_ci_upper.toFixed(4)}]</p>
            <p className="text-sm text-emerald-700">p-value: {effect.ate_p_value.toFixed(4)}</p>
            <Badge variant={effect.sensitivity.conclusion === 'robust' ? 'default' : effect.sensitivity.conclusion === 'sensitive' ? 'secondary' : 'destructive'}>
              {effect.sensitivity.conclusion}
            </Badge>
          </div>
        </div>
        {effect.att !== undefined && (
          <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div className="p-3 bg-white rounded border">
              <p className="text-amber-600">ATT</p>
              <p className="font-bold">{effect.att!.toFixed(4)}</p>
              <p className="text-xs">[{effect.att_ci_lower!.toFixed(4)}, {effect.att_ci_upper!.toFixed(4)}]</p>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Target className="h-5 w-5" /> Causal Effect Estimation</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="p-4 bg-emerald-50 rounded-lg text-center border border-emerald-200">
            <p className="text-sm text-emerald-600">ATE</p>
            <p className="text-3xl font-bold text-emerald-600">{effect.ate.toFixed(4)}</p>
            <p className="text-xs text-emerald-500">95% CI: [{effect.ate_ci_lower.toFixed(4)}, {effect.ate_ci_upper.toFixed(4)}]</p>
            <p className="text-xs text-emerald-500">p = {effect.ate_p_value.toFixed(4)}</p>
          </div>
          {effect.att !== undefined && (
            <div className="p-4 bg-amber-50 rounded-lg text-center border border-amber-200">
              <p className="text-sm text-amber-600">ATT</p>
              <p className="text-3xl font-bold text-amber-600">{effect.att!.toFixed(4)}</p>
              <p className="text-xs text-amber-500">95% CI: [{effect.att_ci_lower!.toFixed(4)}, {effect.att_ci_upper!.toFixed(4)}]</p>
            </div>
          )}
          {effect.atc !== undefined && (
            <div className="p-4 bg-violet-50 rounded-lg text-center border border-violet-200">
              <p className="text-sm text-violet-600">ATC</p>
              <p className="text-3xl font-bold text-violet-600">{effect.atc!.toFixed(4)}</p>
              <p className="text-xs text-violet-500">95% CI: [{effect.atc_ci_lower!.toFixed(4)}, {effect.atc_ci_upper!.toFixed(4)}]</p>
            </div>
          )}
        </div>

        <div>
          <h4 className="font-medium mb-3">Conditional Average Treatment Effects (CATE)</h4>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Subgroup</TableHead>
                <TableHead>Conditions</TableHead>
                <TableHead className="text-right">CATE</TableHead>
                <TableHead className="text-right">95% CI</TableHead>
                <TableHead className="text-right">Sample Size</TableHead>
                <TableHead className="text-right">p-value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {effect.cate.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center text-sm text-slate-500">Heterogeneous effects are unavailable until a CATE model is configured.</TableCell></TableRow>
              )}
              {effect.cate.map((cate, i) => (
                <TableRow key={i}>
                  <TableCell className="font-medium">{cate.subgroup}</TableCell>
                  <TableCell className="text-sm max-w-xs truncate">{JSON.stringify(cate.conditions)}</TableCell>
                  <TableCell className="text-right font-mono">{cate.cate.toFixed(4)}</TableCell>
                  <TableCell className="text-right font-mono">[{cate.cate_ci_lower.toFixed(4)}, {cate.cate_ci_upper.toFixed(4)}]</TableCell>
                  <TableCell className="text-right">{cate.sample_size}</TableCell>
                  <TableCell className="text-right">{cate.p_value.toFixed(4)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="flex items-center justify-between">
          <h4 className="font-medium">Sensitivity Analysis</h4>
          <Badge variant={effect.sensitivity.conclusion === 'robust' ? 'default' : effect.sensitivity.conclusion === 'sensitive' ? 'secondary' : 'destructive'}>
            {effect.sensitivity.conclusion.toUpperCase()}
          </Badge>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="p-4 bg-slate-50 rounded-lg text-center">
            <p className="text-sm text-slate-500">E-Value</p>
            <p className="text-3xl font-bold text-slate-900">{effect.sensitivity.e_value.toFixed(2)}</p>
            <p className="text-xs text-slate-500">Min unmeasured confounding to explain away</p>
          </div>
          <div className="p-4 bg-white rounded-lg border">
            <p className="text-sm text-slate-500 mb-2">Rosenbaum Bounds</p>
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Γ (Gamma)</TableHead>
                  <TableHead className="text-right">p-value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {effect.sensitivity.rosenbaum_bounds.slice(0, 5).map((b, i) => (
                  <TableRow key={i}>
                    <TableCell>{b.gamma}</TableCell>
                    <TableCell className="text-right">{b.p_value.toFixed(4)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        <div>
          <h4 className="font-medium mb-3">Diagnostics</h4>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="p-4 bg-emerald-50 rounded-lg">
              <h5 className="font-medium text-emerald-800 mb-2">Balance Diagnostics</h5>
              <p className="text-sm">Max SMD: {effect.diagnostics.balance_diagnostics.max_smd.toFixed(4)}</p>
              <p className="text-sm">Balanced: {effect.diagnostics.balance_diagnostics.balanced ? 'Yes' : 'No'}</p>
              <div className="mt-2 space-y-1">
                {effect.diagnostics.balance_diagnostics.love_plot_data.slice(0, 5).map((d, i) => (
                  <div key={i} className="flex justify-between text-xs">
                    <span>{d.variable}</span>
                    <span className={d.smd_after < 0.1 ? 'text-emerald-600' : 'text-amber-600'}>
                      Before: {d.smd_before.toFixed(3)} → After: {d.smd_after.toFixed(3)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-4 bg-blue-50 rounded-lg">
              <h5 className="font-medium text-blue-800 mb-2">Propensity Score Model</h5>
              <p className="text-sm">AUC: {effect.diagnostics.model_diagnostics.propensity_score_model.auc.toFixed(3)}</p>
              <p className="text-sm">Hosmer-Lemeshow p: {effect.diagnostics.model_diagnostics.propensity_score_model.hosmer_lemeshow_p.toFixed(3)}</p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function DiagnosticsPanel({ diagnostics }: { diagnostics: CausalDiagnostics }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5" /> Diagnostics</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="p-4 bg-emerald-50 rounded-lg">
            <h4 className="font-medium text-emerald-800 mb-2">Placebo Tests</h4>
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Test</TableHead>
                  <TableHead>Statistic</TableHead>
                  <TableHead className="text-right">p-value</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {diagnostics.placebo_tests.map((t, i) => (
                  <TableRow key={i}>
                    <TableCell>{t.name}</TableCell>
                    <TableCell className="font-mono">{t.test_statistic.toFixed(3)}</TableCell>
                    <TableCell className="text-right">{t.p_value.toFixed(4)}</TableCell>
                    <TableCell><Badge variant={t.conclusion === 'pass' ? 'default' : 'destructive'}>{t.conclusion}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="p-4 bg-blue-50 rounded-lg">
            <h4 className="font-medium text-blue-800 mb-2">Falsification Tests</h4>
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Test</TableHead>
                  <TableHead>Effect</TableHead>
                  <TableHead>CI</TableHead>
                  <TableHead className="text-right">p-value</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {diagnostics.falsification_tests.map((t, i) => (
                  <TableRow key={i}>
                    <TableCell>{t.name}</TableCell>
                    <TableCell className="font-mono">{t.effect_estimate.toFixed(4)}</TableCell>
                    <TableCell className="font-mono">[{t.ci_lower.toFixed(4)}, {t.ci_upper.toFixed(4)}]</TableCell>
                    <TableCell className="text-right">{t.p_value.toFixed(4)}</TableCell>
                    <TableCell><Badge variant={t.conclusion === 'pass' ? 'default' : 'destructive'}>{t.conclusion}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function SensitivityPanel({ sensitivity }: { sensitivity: SensitivityAnalysis }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5" /> Sensitivity Analysis</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-medium">Overall Conclusion</h4>
            <Badge variant={sensitivity.conclusion === 'robust' ? 'default' : sensitivity.conclusion === 'sensitive' ? 'secondary' : 'destructive'}>
              {sensitivity.conclusion.toUpperCase()}
            </Badge>
          </div>
          <div className="text-right">
            <p className="text-3xl font-bold text-slate-900">{sensitivity.e_value.toFixed(2)}</p>
            <p className="text-sm text-slate-500">E-Value</p>
          </div>
        </div>

        <div>
          <h4 className="font-medium mb-2">Rosenbaum Bounds</h4>
          <Table className="text-sm">
            <TableHeader>
              <TableRow>
                <TableHead>Γ (Gamma)</TableHead>
                <TableHead className="text-right">p-value</TableHead>
                <TableHead>Interpretation</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sensitivity.rosenbaum_bounds.map((b, i) => (
                <TableRow key={i}>
                  <TableCell className="font-medium">{b.gamma}</TableCell>
                  <TableCell className="text-right">{b.p_value.toFixed(4)}</TableCell>
                  <TableCell>{b.p_value > 0.05 ? 'Not significant at α=0.05' : 'Significant at α=0.05'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {sensitivity.contour_plot_data && (
          <div>
            <h4 className="font-medium mb-2">Contour Plot Data</h4>
            <p className="text-sm text-slate-500">Shows combinations of confounding parameters that would change the conclusion.</p>
            <div className="grid grid-cols-4 gap-2">
              {sensitivity.contour_plot_data.slice(0, 8).map((d, i) => (
                <div key={i} className="p-2 bg-slate-50 rounded text-center text-sm">
                  <p>Γ={d.gamma}, Δ={d.delta}</p>
                  <p className="font-mono">{d.p_value.toFixed(4)}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function MediationPanel({ mediation }: { mediation: MediationAnalysis }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><ArrowRight className="h-5 w-5" /> Mediation Analysis</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          <div className="p-4 bg-emerald-50 rounded-lg text-center border border-emerald-200">
            <p className="text-sm text-emerald-600">Total Effect</p>
            <p className="text-2xl font-bold text-emerald-600">{mediation.total_effect.toFixed(4)}</p>
          </div>
          <div className="p-4 bg-blue-50 rounded-lg text-center border border-blue-200">
            <p className="text-sm text-blue-600">Direct Effect</p>
            <p className="text-2xl font-bold text-blue-600">{mediation.direct_effect.toFixed(4)}</p>
            <p className="text-xs">[{mediation.direct_effect_ci[0].toFixed(4)}, {mediation.direct_effect_ci[1].toFixed(4)}]</p>
          </div>
          <div className="p-4 bg-amber-50 rounded-lg text-center border border-amber-200">
            <p className="text-sm text-amber-600">Indirect Effect</p>
            <p className="text-2xl font-bold text-amber-600">{mediation.indirect_effect.toFixed(4)}</p>
            <p className="text-xs">[{mediation.indirect_effect_ci[0].toFixed(4)}, {mediation.indirect_effect_ci[1].toFixed(4)}]</p>
          </div>
          <div className="p-4 bg-violet-50 rounded-lg text-center border border-violet-200">
            <p className="text-sm text-violet-600">Proportion Mediated</p>
            <p className="text-2xl font-bold text-violet-600">{(mediation.proportion_mediated * 100).toFixed(1)}%</p>
          </div>
        </div>

        <div>
          <h4 className="font-medium mb-3">Mediators</h4>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mediator</TableHead>
                <TableHead className="text-right">Indirect Effect</TableHead>
                <TableHead className="text-right">95% CI</TableHead>
                <TableHead className="text-right">Proportion</TableHead>
                <TableHead className="text-right">p-value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mediation.mediators.map((m, i) => (
                <TableRow key={i}>
                  <TableCell className="font-medium">{m.mediator}</TableCell>
                  <TableCell className="text-right font-mono">{m.indirect_effect.toFixed(4)}</TableCell>
                  <TableCell className="text-right font-mono">[{m.indirect_effect_ci[0].toFixed(4)}, {m.indirect_effect_ci[1].toFixed(4)}]</TableCell>
                  <TableCell className="text-right">{(m.proportion * 100).toFixed(1)}%</TableCell>
                  <TableCell className="text-right">{m.p_value.toFixed(4)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function TimeSeriesCausalPanel({ ts }: { ts: TimeSeriesCausalAnalysis }) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5" /> Granger Causality</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cause</TableHead>
                <TableHead>Effect</TableHead>
                <TableHead className="text-right">F-statistic</TableHead>
                <TableHead className="text-right">p-value</TableHead>
                <TableHead className="text-right">Optimal Lag</TableHead>
                <TableHead>Causality</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ts.granger_causality.map((g, i) => (
                <TableRow key={i} className={g.causality ? 'bg-emerald-50' : ''}>
                  <TableCell className="font-medium">{g.cause}</TableCell>
                  <TableCell className="font-medium">{g.effect}</TableCell>
                  <TableCell className="text-right font-mono">{g.f_statistic.toFixed(2)}</TableCell>
                  <TableCell className="text-right">{g.p_value.toFixed(4)}</TableCell>
                  <TableCell className="text-right">{g.optimal_lag}</TableCell>
                  <TableCell><Badge variant={g.causality ? 'default' : 'outline'}>{g.causality ? 'Yes' : 'No'}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Zap className="h-5 w-5" /> Transfer Entropy</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Source</TableHead>
                <TableHead>Target</TableHead>
                <TableHead className="text-right">Transfer Entropy</TableHead>
                <TableHead className="text-right">p-value</TableHead>
                <TableHead>Significant</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ts.transfer_entropy.map((t, i) => (
                <TableRow key={i} className={t.significant ? 'bg-emerald-50' : ''}>
                  <TableCell className="font-medium">{t.source}</TableCell>
                  <TableCell className="font-medium">{t.target}</TableCell>
                  <TableCell className="text-right font-mono">{t.transfer_entropy.toFixed(4)}</TableCell>
                  <TableCell className="text-right">{t.p_value.toFixed(4)}</TableCell>
                  <TableCell><Badge variant={t.significant ? 'default' : 'outline'}>{t.significant ? 'Yes' : 'No'}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><GitBranch className="h-5 w-5" /> Convergent Cross Mapping</CardTitle>
        </CardHeader>
        <CardContent>
          {ts.convergent_cross_mapping.length === 0 && (
            <p className="mb-3 text-sm text-slate-500">Cross mapping results are unavailable until a convergence estimator is configured.</p>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Variable 1</TableHead>
                <TableHead>Variable 2</TableHead>
                <TableHead className="text-right">Cross-map Skill</TableHead>
                <TableHead className="text-right">p-value</TableHead>
                <TableHead>Direction</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ts.convergent_cross_mapping.map((c, i) => (
                <TableRow key={i}>
                  <TableCell className="font-medium">{c.variable1}</TableCell>
                  <TableCell className="font-medium">{c.variable2}</TableCell>
                  <TableCell className="text-right font-mono">{c.cross_map_skill.toFixed(4)}</TableCell>
                  <TableCell className="text-right">{c.p_value.toFixed(4)}</TableCell>
                  <TableCell><Badge variant={c.causal_direction === 'bidirectional' ? 'default' : c.causal_direction === 'none' ? 'outline' : 'secondary'}>{c.causal_direction}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><MinusIcon className="h-5 w-5" /> Instantaneous Effects</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Variable 1</TableHead>
                <TableHead>Variable 2</TableHead>
                <TableHead className="text-right">Correlation</TableHead>
                <TableHead className="text-right">Partial Correlation</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ts.instantaneous_effects.map((i, idx) => (
                <TableRow key={idx}>
                  <TableCell className="font-medium">{i.variable1}</TableCell>
                  <TableCell className="font-medium">{i.variable2}</TableCell>
                  <TableCell className="text-right font-mono">{i.correlation.toFixed(4)}</TableCell>
                  <TableCell className="text-right font-mono">{i.partial_correlation.toFixed(4)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function CausalGraphVisualization({ graph, compact }: { graph: CausalGraph; compact?: boolean }) {
  const nodeTypeColor = nodeTypeColors;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><GitBranch className="h-5 w-5" /> Causal Graph</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {graph.nodes.map(node => (
              <Badge key={node.id} variant="outline" className={cn(nodeTypeColor[node.type], 'gap-1')}>
                {node.name} ({node.type})
              </Badge>
            ))}
          </div>

          <div className="overflow-x-auto">
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Weight</TableHead>
                  <TableHead className="text-right">Confidence</TableHead>
                  <TableHead className="text-right">p-value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {graph.edges.slice(0, 20).map((edge, i) => (
                  <TableRow key={i}>
                    <TableCell>{edge.source}</TableCell>
                    <TableCell>{edge.target}</TableCell>
                    <TableCell><Badge variant={edge.type === 'directed' ? 'default' : edge.type === 'bidirectional' ? 'secondary' : 'outline'}>{edge.type}</Badge></TableCell>
                    <TableCell className="text-right font-mono">{edge.weight.toFixed(3)}</TableCell>
                    <TableCell className="text-right">{edge.confidence.toFixed(2)}</TableCell>
                    <TableCell className="text-right">{edge.p_value?.toFixed(4) || 'N/A'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CounterfactualResults({ results }: { results: CounterfactualPrediction[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Brain className="h-5 w-5" /> Counterfactual Results</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Instance</TableHead>
              <TableHead className="text-right">Factual Outcome</TableHead>
              <TableHead className="text-right">Counterfactual</TableHead>
              <TableHead className="text-right">ITE</TableHead>
              <TableHead className="text-right">95% CI</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {results.map((r, i) => (
              <TableRow key={i}>
                <TableCell className="font-mono">{r.instance_id}</TableCell>
                <TableCell className="text-right font-mono">{r.factual_outcome.toFixed(4)}</TableCell>
                <TableCell className="text-right font-mono">{r.counterfactual_outcome.toFixed(4)}</TableCell>
                <TableCell className="text-right font-mono text-emerald-600">{r.individual_treatment_effect.toFixed(4)}</TableCell>
                <TableCell className="text-right font-mono">[{r.confidence_interval[0].toFixed(4)}, {r.confidence_interval[1].toFixed(4)}]</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function getMockAnalyses(): CausalAnalysis[] {
  return [
    {
      id: 'ca_1',
      name: 'Marketing Spend Effect on Sales',
      description: 'Estimate causal effect of marketing spend on product sales',
      treatment_variable: 'marketing_spend',
      outcome_variable: 'sales',
      covariates: ['seasonality', 'price', 'competitor_activity', 'economic_indicator'],
      dataset_id: 'ds_transactions',
      method: 'double_robust',
      status: 'completed',
      progress: 100,
      causal_effect: {
        ate: 2.34,
        ate_ci_lower: 1.87,
        ate_ci_upper: 2.81,
        ate_p_value: 0.0001,
        att: 2.45,
        att_ci_lower: 1.92,
        att_ci_upper: 2.98,
        cate: [
          { subgroup: 'high_season', conditions: { season: 'holiday' }, cate: 3.12, cate_ci_lower: 2.45, cate_ci_upper: 3.79, sample_size: 1200, p_value: 0.0001 },
          { subgroup: 'low_season', conditions: { season: 'regular' }, cate: 1.89, cate_ci_lower: 1.34, cate_ci_upper: 2.44, sample_size: 2800, p_value: 0.001 },
          { subgroup: 'high_price', conditions: { price_quartile: 'Q4' }, cate: 1.23, cate_ci_lower: 0.56, cate_ci_upper: 1.90, sample_size: 950, p_value: 0.02 },
        ],
        method: 'double_robust',
        assumptions_satisfied: true,
        sensitivity: {
          e_value: 4.2,
          rosenbaum_bounds: [{ gamma: 1, p_value: 0.0001 }, { gamma: 1.5, p_value: 0.002 }, { gamma: 2, p_value: 0.015 }, { gamma: 2.5, p_value: 0.045 }, { gamma: 3, p_value: 0.08 }],
          conclusion: 'robust',
        },
        diagnostics: {
          balance_diagnostics: {
            standardized_mean_differences: { seasonality: 0.02, price: 0.05, competitor_activity: 0.08, economic_indicator: 0.03 },
            variance_ratios: { seasonality: 1.01, price: 1.02, competitor_activity: 0.98, economic_indicator: 1.00 },
            ks_statistics: {},
            love_plot_data: [
              { variable: 'seasonality', smd_before: 0.34, smd_after: 0.02 },
              { variable: 'price', smd_before: 0.28, smd_after: 0.05 },
              { variable: 'competitor_activity', smd_before: 0.41, smd_after: 0.08 },
              { variable: 'economic_indicator', smd_before: 0.19, smd_after: 0.03 },
            ],
            max_smd: 0.08,
            balanced: true,
          },
          overlap_diagnostics: {
            propensity_score_histogram: { treated: [], control: [] },
            common_support_region: { min: 0.15, max: 0.85 },
            units_dropped: 45,
            trimmed: true,
          },
          model_diagnostics: {
            propensity_score_model: { auc: 0.82, calibration_plot: [], hosmer_lemeshow_p: 0.34 },
          },
          placebo_tests: [
            { name: 'Pre-treatment sales', null_hypothesis: 'No effect on pre-treatment sales', test_statistic: 0.03, p_value: 0.72, conclusion: 'pass' },
            { name: 'Future treatment', null_hypothesis: 'Future treatment does not affect current outcome', test_statistic: -0.01, p_value: 0.89, conclusion: 'pass' },
          ],
          falsification_tests: [
            { name: 'Negative control outcome (returns)', description: 'Effect on product returns', effect_estimate: 0.02, ci_lower: -0.15, ci_upper: 0.19, p_value: 0.82, conclusion: 'pass' },
          ],
        },
      },
      causal_graph: {
        nodes: [
          { id: 'marketing_spend', name: 'Marketing Spend', type: 'treatment' },
          { id: 'sales', name: 'Sales', type: 'outcome' },
          { id: 'seasonality', name: 'Seasonality', type: 'confounder' },
          { id: 'price', name: 'Price', type: 'confounder' },
          { id: 'competitor_activity', name: 'Competitor Activity', type: 'confounder' },
          { id: 'economic_indicator', name: 'Economic Indicator', type: 'confounder' },
        ],
        edges: [
          { source: 'seasonality', target: 'marketing_spend', weight: 0.6, confidence: 0.85, type: 'directed' },
          { source: 'seasonality', target: 'sales', weight: 0.7, confidence: 0.9, type: 'directed' },
          { source: 'price', target: 'marketing_spend', weight: 0.3, confidence: 0.7, type: 'directed' },
          { source: 'price', target: 'sales', weight: -0.5, confidence: 0.8, type: 'directed' },
          { source: 'marketing_spend', target: 'sales', weight: 2.34, confidence: 0.95, type: 'directed' },
        ],
        adjacency_matrix: [],
        graph_type: 'dag',
        score: 0.92,
      },
      mediation_analysis: {
        direct_effect: 1.89,
        direct_effect_ci: [1.34, 2.44],
        indirect_effect: 0.45,
        indirect_effect_ci: [0.12, 0.78],
        total_effect: 2.34,
        proportion_mediated: 0.19,
        mediators: [
          { mediator: 'brand_awareness', indirect_effect: 0.28, indirect_effect_ci: [0.08, 0.48], proportion: 0.12, p_value: 0.006 },
          { mediator: 'web_traffic', indirect_effect: 0.17, indirect_effect_ci: [0.02, 0.32], proportion: 0.07, p_value: 0.02 },
        ],
      },
      time_series_analysis: {
        granger_causality: [
          { cause: 'marketing_spend', effect: 'sales', f_statistic: 12.4, p_value: 0.001, optimal_lag: 2, causality: true },
          { cause: 'sales', effect: 'marketing_spend', f_statistic: 1.2, p_value: 0.28, optimal_lag: 1, causality: false },
        ],
        transfer_entropy: [
          { source: 'marketing_spend', target: 'sales', transfer_entropy: 0.34, p_value: 0.002, significant: true },
          { source: 'sales', target: 'marketing_spend', transfer_entropy: 0.02, p_value: 0.45, significant: false },
        ],
        convergent_cross_mapping: [
          { variable1: 'marketing_spend', variable2: 'sales', cross_map_skill: 0.72, p_value: 0.001, causal_direction: '1->2' },
        ],
        instantaneous_effects: [
          { variable1: 'marketing_spend', variable2: 'sales', correlation: 0.45, partial_correlation: 0.38 },
        ],
      },
      created_at: '2026-01-10T14:30:00Z',
      completed_at: '2026-01-10T15:45:00Z',
    },
    {
      id: 'ca_2',
      name: 'Supplier Lead Time Impact on Inventory',
      description: 'Analyze how supplier lead time variability affects inventory levels',
      treatment_variable: 'lead_time_variability',
      outcome_variable: 'inventory_level',
      covariates: ['demand_volatility', 'order_quantity', 'reorder_point', 'supplier_reliability'],
      dataset_id: 'ds_inventory',
      method: 'causal_forest',
      status: 'completed',
      progress: 100,
      causal_effect: {
        ate: -0.67,
        ate_ci_lower: -0.89,
        ate_ci_upper: -0.45,
        ate_p_value: 0.0002,
        cate: [
          { subgroup: 'high_demand_vol', conditions: { demand_volatility: 'high' }, cate: -1.12, cate_ci_lower: -1.45, cate_ci_upper: -0.79, sample_size: 1500, p_value: 0.0001 },
          { subgroup: 'low_demand_vol', conditions: { demand_volatility: 'low' }, cate: -0.34, cate_ci_lower: -0.58, cate_ci_upper: -0.10, sample_size: 2200, p_value: 0.01 },
        ],
        method: 'causal_forest',
        assumptions_satisfied: true,
        sensitivity: { e_value: 3.1, rosenbaum_bounds: [], conclusion: 'robust' },
        diagnostics: {
          balance_diagnostics: { standardized_mean_differences: {}, variance_ratios: {}, ks_statistics: {}, love_plot_data: [], max_smd: 0.05, balanced: true },
          overlap_diagnostics: { propensity_score_histogram: { treated: [], control: [] }, common_support_region: { min: 0.1, max: 0.9 }, units_dropped: 0, trimmed: false },
          model_diagnostics: { propensity_score_model: { auc: 0, calibration_plot: [], hosmer_lemeshow_p: 0 } },
          placebo_tests: [],
          falsification_tests: [],
        },
      },
      causal_graph: {
        nodes: [
          { id: 'lead_time_variability', name: 'Lead Time Variability', type: 'treatment' },
          { id: 'inventory_level', name: 'Inventory Level', type: 'outcome' },
          { id: 'demand_volatility', name: 'Demand Volatility', type: 'confounder' },
          { id: 'order_quantity', name: 'Order Quantity', type: 'confounder' },
          { id: 'reorder_point', name: 'Reorder Point', type: 'confounder' },
          { id: 'supplier_reliability', name: 'Supplier Reliability', type: 'confounder' },
        ],
        edges: [
          { source: 'demand_volatility', target: 'lead_time_variability', weight: 0.4, confidence: 0.75, type: 'directed' },
          { source: 'demand_volatility', target: 'inventory_level', weight: -0.6, confidence: 0.85, type: 'directed' },
          { source: 'lead_time_variability', target: 'inventory_level', weight: -0.67, confidence: 0.9, type: 'directed' },
        ],
        adjacency_matrix: [],
        graph_type: 'dag',
        score: 0.88,
      },
      created_at: '2026-01-12T09:15:00Z',
      completed_at: '2026-01-12T10:30:00Z',
    },
  ];
}

const nodeTypeColors: Record<string, string> = {
  treatment: 'bg-blue-100 text-blue-700 border-blue-200',
  outcome: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  covariate: 'bg-slate-100 text-slate-700 border-slate-200',
  instrument: 'bg-purple-100 text-purple-700 border-purple-200',
  mediator: 'bg-amber-100 text-amber-700 border-amber-200',
  collider: 'bg-red-100 text-red-700 border-red-200',
  confounder: 'bg-orange-100 text-orange-700 border-orange-200',
};
