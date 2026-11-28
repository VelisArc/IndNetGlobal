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
  Network, Brain, Play, Pause, CircleStop as Stop, RefreshCw, Download, Upload, Settings, ChevronDown, ChevronUp,
  BarChart2, LineChart, PieChart, Activity, Zap, Shield, Search, Filter, X, Plus, Minus,
  ArrowUpRight, ArrowDownRight, Target, GitBranch, Layers, Database, Cpu, MemoryStick, Link, Unlink,
  Users, Truck, Package, Warehouse, AlertTriangle, CheckCircle, XCircle, HelpCircle, TrendingUp, TrendingDown, Rocket, ExternalLink,
  Minus as MinusIcon, Eye, Globe, MapPin, DollarSign, AlertCircle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface GNNModel {
  id: string;
  name: string;
  model_type: 'gcn' | 'gat' | 'graphsage' | 'gin' | 'appnp' | 'graph_transformer';
  task_type: 'node_classification' | 'node_regression' | 'link_prediction' | 'graph_classification' | 'graph_regression' | 'community_detection' | 'node_embedding';
  status: 'training' | 'ready' | 'failed' | 'deploying' | 'deployed';
  best_val_metric: number;
  best_test_metric: number;
  training_time_seconds: number;
  model_size_mb: number;
  created_at: string;
  config: GNNConfig;
}

interface GNNConfig {
  hidden_channels: number;
  num_layers: number;
  dropout: number;
  learning_rate: number;
  weight_decay: number;
  epochs: number;
  batch_size: number;
  optimizer: string;
  scheduler: string;
  heads?: number;
  concat?: boolean;
  aggr?: string;
}

interface SupplierNetworkAnalysis {
  network_stats: NetworkStatistics;
  centrality_measures: CentralityMeasures;
  communities: CommunityDetectionResult;
  influential_suppliers: InfluentialSupplier[];
  risk_propagation: RiskPropagationPath[];
  structural_holes: StructuralHole[];
  recommendations: NetworkRecommendation[];
}

interface NetworkStatistics {
  num_nodes: number;
  num_edges: number;
  density: number;
  avg_degree: number;
  avg_clustering: number;
  avg_path_length: number;
  diameter: number;
  assortativity: number;
  num_components: number;
  largest_component_size: number;
  degree_distribution: { degree: number; count: number }[];
}

interface CentralityMeasures {
  degree_centrality: Record<string, number>;
  betweenness_centrality: Record<string, number>;
  closeness_centrality: Record<string, number>;
  eigenvector_centrality: Record<string, number>;
  pagerank: Record<string, number>;
  katz_centrality: Record<string, number>;
}

interface CommunityDetectionResult {
  communities: Community[];
  modularity: number;
  num_communities: number;
  coverage: number;
  performance: number;
}

interface Community {
  id: string;
  nodes: string[];
  size: number;
  internal_edges: number;
  external_edges: number;
  conductance: number;
  modularity_contribution: number;
  central_nodes: string[];
  attributes: Record<string, any>;
}

interface InfluentialSupplier {
  supplier_id: string;
  supplier_name: string;
  influence_score: number;
  centrality_rank: number;
  reach: number;
  risk_exposure: number;
  key_connections: string[];
  role: 'hub' | 'bridge' | 'peripheral' | 'broker';
}

interface RiskPropagationPath {
  source_supplier: string;
  target_supplier: string;
  path: string[];
  probability: number;
  risk_factors: string[];
  mitigation: string[];
}

interface StructuralHole {
  supplier_id: string;
  constraint: number;
  effective_size: number;
  efficiency: number;
  hierarchy: number;
  missing_connections: string[];
  opportunity_score: number;
}

interface NetworkRecommendation {
  type: 'add_connection' | 'remove_connection' | 'monitor' | 'diversify' | 'strengthen';
  description: string;
  priority: 'high' | 'medium' | 'low';
  affected_suppliers: string[];
  expected_impact: string;
  effort: 'low' | 'medium' | 'high';
}

interface SupplierRiskGNNResponse {
  supplier_risks: SupplierRiskScore[];
  propagation_paths: RiskPropagationPath[];
  systemic_risk_score: number;
  critical_nodes: string[];
  contagion_risk: number;
}

interface SupplierRiskScore {
  supplier_id: string;
  supplier_name: string;
  base_risk_score: number;
  network_risk_score: number;
  combined_risk_score: number;
  risk_factors: RiskFactor[];
  propagation_risk: number;
  influenced_by: string[];
  influences: string[];
}

interface RiskFactor {
  factor: string;
  score: number;
  weight: number;
  source: 'direct' | 'network' | 'propagated';
  description: string;
}

interface GNNTrainingRequest {
  name: string;
  model_type: string;
  task_type: string;
  config: Partial<GNNConfig>;
}

const modelTypeIcons: Record<string, React.ReactNode> = {
  gcn: <Layers className="h-4 w-4" />,
  gat: <Brain className="h-4 w-4" />,
  graphsage: <Network className="h-4 w-4" />,
  gin: <GitBranch className="h-4 w-4" />,
  appnp: <Activity className="h-4 w-4" />,
  graph_transformer: <Cpu className="h-4 w-4" />,
};

const taskTypeLabels: Record<string, string> = {
  node_classification: 'Node Classification',
  node_regression: 'Node Regression',
  link_prediction: 'Link Prediction',
  graph_classification: 'Graph Classification',
  graph_regression: 'Graph Regression',
  community_detection: 'Community Detection',
  node_embedding: 'Node Embedding',
};

const statusColors: Record<string, string> = {
  training: 'bg-blue-100 text-blue-600',
  ready: 'bg-emerald-100 text-emerald-600',
  failed: 'bg-red-100 text-red-600',
  deploying: 'bg-amber-100 text-amber-600',
  deployed: 'bg-violet-100 text-violet-600',
};

const roleColors: Record<string, string> = {
  hub: 'bg-red-100 text-red-700',
  bridge: 'bg-amber-100 text-amber-700',
  peripheral: 'bg-slate-100 text-slate-700',
  broker: 'bg-purple-100 text-purple-700',
};

const priorityColors: Record<string, string> = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-700',
  low: 'bg-emerald-100 text-emerald-700',
};

export function GraphNeuralNetworkDashboard() {
  const [activeTab, setActiveTab] = useState<'models' | 'network' | 'risk' | 'train' | 'inference'>('models');
  const [loading, setLoading] = useState(false);
  const [models, setModels] = useState<GNNModel[]>([]);
  const [networkAnalysis, setNetworkAnalysis] = useState<SupplierNetworkAnalysis | null>(null);
  const [riskAnalysis, setRiskAnalysis] = useState<SupplierRiskGNNResponse | null>(null);
  const [selectedModel, setSelectedModel] = useState<GNNModel | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('');

  const loadModels = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/gnn/models?organization_id=current&limit=50');
      setModels(Array.isArray(res) ? res : res.items || []);
    } catch (error) {
      console.error('Failed to load models:', error);
      setModels([]);
    }
  }, []);

  const loadNetworkAnalysis = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiPost('/private/ai-ml/gnn/network/analyze', {});
      setNetworkAnalysis(res);
    } catch (error) {
      console.error('Failed to load network analysis:', error);
      setNetworkAnalysis(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRiskAnalysis = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiPost('/private/ai-ml/gnn/risk/predict', {});
      setRiskAnalysis(res);
    } catch (error) {
      console.error('Failed to load risk analysis:', error);
      setRiskAnalysis(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadModels();
  }, [loadModels]);

  useEffect(() => {
    if (activeTab === 'network') loadNetworkAnalysis();
  }, [activeTab, loadNetworkAnalysis]);

  useEffect(() => {
    if (activeTab === 'risk') loadRiskAnalysis();
  }, [activeTab, loadRiskAnalysis]);

  const trainModel = async (request: GNNTrainingRequest) => {
    setLoading(true);
    try {
      await apiPost('/private/ai-ml/gnn/train', request);
      loadModels();
    } catch (error) {
      console.error('Failed to train model:', error);
    } finally {
      setLoading(false);
    }
  };

  const deployModel = async (modelId: string) => {
    setLoading(true);
    try {
      await apiPost('/private/ai-ml/gnn/deploy', { model_id: modelId, target: 'rest_api' });
      loadModels();
    } catch (error) {
      console.error('Failed to deploy model:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredModels = models.filter(m =>
    m.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
    (!filterStatus || m.status === filterStatus)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Graph Neural Networks</h1>
          <p className="text-slate-500">Supplier networks, risk propagation & graph-based learning</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => { loadModels(); if (activeTab === 'network') loadNetworkAnalysis(); if (activeTab === 'risk') loadRiskAnalysis(); }} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => setActiveTab('train')}>
            <Plus className="h-4 w-4 mr-2" /> Train Model
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-5">
          <TabsTrigger value="models"><Cpu className="h-4 w-4 mr-2" /> Models</TabsTrigger>
          <TabsTrigger value="network"><Network className="h-4 w-4 mr-2" /> Network Analysis</TabsTrigger>
          <TabsTrigger value="risk"><Shield className="h-4 w-4 mr-2" /> Risk GNN</TabsTrigger>
          <TabsTrigger value="train"><Brain className="h-4 w-4 mr-2" /> Train</TabsTrigger>
          <TabsTrigger value="inference"><Zap className="h-4 w-4 mr-2" /> Inference</TabsTrigger>
        </TabsList>

        {/* Models Tab */}
        <TabsContent value="models" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search models..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All</SelectItem>
                <SelectItem value="training">Training</SelectItem>
                <SelectItem value="ready">Ready</SelectItem>
                <SelectItem value="deployed">Deployed</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredModels.map(model => (
              <ModelCard key={model.id} model={model} onSelect={setSelectedModel} onDeploy={deployModel} />
            ))}
            {filteredModels.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-500">
                <Cpu className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No GNN models found. Click "Train Model" to create one.</p>
              </div>
            )}
          </div>

          {selectedModel && (
            <ModelDetail model={selectedModel} onClose={() => setSelectedModel(null)} onDeploy={deployModel} />
          )}
        </TabsContent>

        {/* Network Analysis Tab */}
        <TabsContent value="network" className="space-y-4">
          {networkAnalysis && (
            <>
              <NetworkStatsPanel stats={networkAnalysis.network_stats} />
              <CentralityPanel centrality={networkAnalysis.centrality_measures} />
              <CommunitiesPanel communities={networkAnalysis.communities} />
              <InfluentialSuppliersPanel suppliers={networkAnalysis.influential_suppliers} />
              <RiskPropagationPanel paths={networkAnalysis.risk_propagation} />
              <StructuralHolesPanel holes={networkAnalysis.structural_holes} />
              <RecommendationsPanel recommendations={networkAnalysis.recommendations} />
            </>
          )}

          {!networkAnalysis && !loading && (
            <Card>
              <CardHeader>
                <CardTitle>Supplier Network Analysis</CardTitle>
              </CardHeader>
              <CardContent className="text-center py-8">
                <Network className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="text-slate-500 mb-4">Run network analysis to discover supplier relationships, communities, and risk patterns.</p>
                <Button onClick={loadNetworkAnalysis} disabled={loading}>
                  <Play className="h-4 w-4 mr-2" /> Analyze Network
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Risk GNN Tab */}
        <TabsContent value="risk" className="space-y-4">
          {riskAnalysis && (
            <>
              <RiskOverviewPanel risk={riskAnalysis} />
              <SupplierRiskTable risks={riskAnalysis.supplier_risks} />
              <RiskPropagationPathsPanel paths={riskAnalysis.propagation_paths} />
            </>
          )}

          {!riskAnalysis && !loading && (
            <Card>
              <CardHeader>
                <CardTitle>Supplier Risk Prediction (GNN)</CardTitle>
              </CardHeader>
              <CardContent className="text-center py-8">
                <Shield className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p className="text-slate-500 mb-4">Predict supplier risk using graph neural networks that model network effects and risk propagation.</p>
                <Button onClick={loadRiskAnalysis} disabled={loading}>
                  <Play className="h-4 w-4 mr-2" /> Predict Risk
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Train Tab */}
        <TabsContent value="train" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Train New GNN Model</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium mb-1">Model Name</label>
                  <Input placeholder="e.g., Supplier Risk GAT" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Model Type</label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="GAT" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="gat">GAT (Graph Attention Network)</SelectItem>
                      <SelectItem value="gcn">GCN (Graph Convolutional Network)</SelectItem>
                      <SelectItem value="graphsage">GraphSAGE</SelectItem>
                      <SelectItem value="gin">GIN</SelectItem>
                      <SelectItem value="appnp">APPNP</SelectItem>
                      <SelectItem value="graph_transformer">Graph Transformer</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Task Type</label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="Node Classification" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="node_classification">Node Classification</SelectItem>
                      <SelectItem value="node_regression">Node Regression</SelectItem>
                      <SelectItem value="link_prediction">Link Prediction</SelectItem>
                      <SelectItem value="graph_classification">Graph Classification</SelectItem>
                      <SelectItem value="community_detection">Community Detection</SelectItem>
                      <SelectItem value="node_embedding">Node Embedding</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Hidden Channels</label>
                  <Input type="number" defaultValue="64" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Layers</label>
                  <Input type="number" defaultValue="3" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Dropout</label>
                  <Input type="number" step="0.1" defaultValue="0.2" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Learning Rate</label>
                  <Input type="number" step="0.0001" defaultValue="0.001" />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Epochs</label>
                  <Input type="number" defaultValue="200" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Batch Size</label>
                  <Input type="number" defaultValue="256" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Optimizer</label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="AdamW" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="adamw">AdamW</SelectItem>
                      <SelectItem value="adam">Adam</SelectItem>
                      <SelectItem value="sgd">SGD</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Scheduler</label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="Cosine" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cosine">Cosine</SelectItem>
                      <SelectItem value="step">Step</SelectItem>
                      <SelectItem value="reduce_on_plateau">Reduce on Plateau</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button onClick={() => {}}><Play className="h-4 w-4 mr-2" /> Start Training</Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Inference Tab */}
        <TabsContent value="inference" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Run Inference</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Model</label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="Select deployed model" /></SelectTrigger>
                    <SelectContent>
                      {models.filter(m => m.status === 'deployed').map(m => (
                        <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Task</label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="Link Prediction" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="link_prediction">Link Prediction</SelectItem>
                      <SelectItem value="node_classification">Node Classification</SelectItem>
                      <SelectItem value="community_detection">Community Detection</SelectItem>
                      <SelectItem value="node_embedding">Node Embedding</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Graph Data (JSON)</label>
                <Textarea
                  placeholder='{"nodes": [...], "edges": [...], "node_features": [...]}'
                  rows={6}
                  className="font-mono text-sm"
                />
              </div>

              <Button>
                <Zap className="h-4 w-4 mr-2" /> Run Inference
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ModelCard({ model, onSelect, onDeploy }: { model: GNNModel; onSelect: (m: GNNModel) => void; onDeploy: (id: string) => void }) {
  const statusColor = statusColors[model.status] || 'bg-slate-100 text-slate-600';
  const modelIcon = modelTypeIcons[model.model_type] || <Brain className="h-4 w-4" />;

  return (
    <Card className="h-full hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">{modelIcon} {model.name}</CardTitle>
            <p className="text-sm text-slate-500">{taskTypeLabels[model.task_type] || model.task_type}</p>
          </div>
          <Badge className={cn('text-xs', statusColor)}>{model.model_type.toUpperCase()}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div><p className="text-slate-500">Val Metric</p><p className="font-bold">{model.best_val_metric.toFixed(4)}</p></div>
          <div><p className="text-slate-500">Test Metric</p><p className="font-bold">{model.best_test_metric.toFixed(4)}</p></div>
          <div><p className="text-slate-500">Training Time</p><p className="font-bold">{Math.round(model.training_time_seconds / 60)} min</p></div>
          <div><p className="text-slate-500">Model Size</p><p className="font-bold">{model.model_size_mb} MB</p></div>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <span>Layers: {model.config.num_layers}</span>
          <span>•</span>
          <span>Hidden: {model.config.hidden_channels}</span>
          <span>•</span>
          <span>Dropout: {model.config.dropout}</span>
        </div>
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={() => onSelect(model)}>View Details</Button>
          {model.status === 'ready' && (
            <Button size="sm" onClick={() => onDeploy(model.id)}><Rocket className="h-3.5 w-3.5 mr-1" />Deploy</Button>
          )}
          {model.status === 'deployed' && (
            <Button size="sm" variant="outline" onClick={() => {}}><ExternalLink className="h-3.5 w-3.5 mr-1" />API</Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function ModelDetail({ model, onClose, onDeploy }: { model: GNNModel; onClose: () => void; onDeploy: (id: string) => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle className="flex items-center gap-2">{modelTypeIcons[model.model_type] || <Brain className="h-5 w-5" />} {model.name}</CardTitle>
            <p className="text-sm text-slate-500">{taskTypeLabels[model.task_type] || model.task_type} • {model.status}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-emerald-50 rounded-lg text-center">
              <p className="text-sm text-emerald-600">Val Metric</p>
              <p className="text-2xl font-bold text-emerald-600">{model.best_val_metric.toFixed(4)}</p>
            </div>
            <div className="p-4 bg-blue-50 rounded-lg text-center">
              <p className="text-sm text-blue-600">Test Metric</p>
              <p className="text-2xl font-bold text-blue-600">{model.best_test_metric.toFixed(4)}</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg text-center">
              <p className="text-sm text-amber-600">Training Time</p>
              <p className="text-2xl font-bold text-amber-600">{Math.round(model.training_time_seconds / 60)} min</p>
            </div>
            <div className="p-4 bg-violet-50 rounded-lg text-center">
              <p className="text-sm text-violet-600">Model Size</p>
              <p className="text-2xl font-bold text-violet-600">{model.model_size_mb} MB</p>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Configuration</h4>
            <div className="grid gap-4 md:grid-cols-3">
              <ConfigItem label="Model Type" value={model.model_type.toUpperCase()} />
              <ConfigItem label="Task Type" value={taskTypeLabels[model.task_type] || model.task_type} />
              <ConfigItem label="Hidden Channels" value={model.config.hidden_channels} />
              <ConfigItem label="Layers" value={model.config.num_layers} />
              <ConfigItem label="Dropout" value={model.config.dropout} />
              <ConfigItem label="Learning Rate" value={model.config.learning_rate} />
              <ConfigItem label="Weight Decay" value={model.config.weight_decay} />
              <ConfigItem label="Epochs" value={model.config.epochs} />
              <ConfigItem label="Batch Size" value={model.config.batch_size} />
              <ConfigItem label="Optimizer" value={model.config.optimizer.toUpperCase()} />
              <ConfigItem label="Scheduler" value={model.config.scheduler} />
              {model.config.heads && <ConfigItem label="Attention Heads" value={model.config.heads} />}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
            {model.status === 'ready' && <Button onClick={() => onDeploy(model.id)}><Rocket className="h-4 w-4 mr-2" />Deploy</Button>}
            {model.status === 'deployed' && <Button variant="outline"><ExternalLink className="h-4 w-4 mr-2" />Open API</Button>}
          </div>
        </CardContent>
      </Card>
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

function NetworkStatsPanel({ stats }: { stats: NetworkStatistics }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Network className="h-5 w-5" /> Network Statistics</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6">
          <StatCard label="Nodes" value={stats.num_nodes.toLocaleString()} icon={<Users className="h-5 w-5" />} color="blue" />
          <StatCard label="Edges" value={stats.num_edges.toLocaleString()} icon={<Link className="h-5 w-5" />} color="violet" />
          <StatCard label="Density" value={stats.density.toFixed(4)} icon={<Activity className="h-5 w-5" />} color="emerald" />
          <StatCard label="Avg Degree" value={stats.avg_degree.toFixed(1)} icon={<GitBranch className="h-5 w-5" />} color="amber" />
          <StatCard label="Clustering" value={stats.avg_clustering.toFixed(3)} icon={<Layers className="h-5 w-5" />} color="purple" />
          <StatCard label="Components" value={String(stats.num_components)} icon={<Globe className="h-5 w-5" />} color="orange" />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="p-4 bg-slate-50 rounded-lg">
            <h4 className="font-medium mb-3">Degree Distribution</h4>
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Degree</TableHead>
                  <TableHead className="text-right">Count</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.degree_distribution.slice(0, 10).map((d, i) => (
                  <TableRow key={i}>
                    <TableCell>{d.degree}</TableCell>
                    <TableCell className="text-right">{d.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="p-4 bg-slate-50 rounded-lg">
            <h4 className="font-medium mb-3">Key Metrics</h4>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Avg Path Length</span><span className="font-mono">{stats.avg_path_length.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>Diameter</span><span className="font-mono">{stats.diameter}</span></div>
              <div className="flex justify-between"><span>Assortativity</span><span className="font-mono">{stats.assortativity.toFixed(3)}</span></div>
              <div className="flex justify-between"><span>Largest Component</span><span className="font-mono">{stats.largest_component_size} nodes</span></div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CentralityPanel({ centrality }: { centrality: CentralityMeasures }) {
  const allNodes = new Set([
    ...Object.keys(centrality.degree_centrality),
    ...Object.keys(centrality.betweenness_centrality),
    ...Object.keys(centrality.closeness_centrality),
    ...Object.keys(centrality.eigenvector_centrality),
    ...Object.keys(centrality.pagerank),
    ...Object.keys(centrality.katz_centrality),
  ]);

  const topNodes = Array.from(allNodes).slice(0, 20);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Target className="h-5 w-5" /> Centrality Measures (Top 20)</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Node</TableHead>
                <TableHead className="text-right">Degree</TableHead>
                <TableHead className="text-right">Betweenness</TableHead>
                <TableHead className="text-right">Closeness</TableHead>
                <TableHead className="text-right">Eigenvector</TableHead>
                <TableHead className="text-right">PageRank</TableHead>
                <TableHead className="text-right">Katz</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {topNodes.map(node => (
                <TableRow key={node}>
                  <TableCell className="font-medium max-w-xs truncate">{node}</TableCell>
                  <TableCell className="text-right font-mono">{(centrality.degree_centrality[node] || 0).toFixed(4)}</TableCell>
                  <TableCell className="text-right font-mono">{(centrality.betweenness_centrality[node] || 0).toFixed(4)}</TableCell>
                  <TableCell className="text-right font-mono">{(centrality.closeness_centrality[node] || 0).toFixed(4)}</TableCell>
                  <TableCell className="text-right font-mono">{(centrality.eigenvector_centrality[node] || 0).toFixed(4)}</TableCell>
                  <TableCell className="text-right font-mono">{(centrality.pagerank[node] || 0).toFixed(4)}</TableCell>
                  <TableCell className="text-right font-mono">{(centrality.katz_centrality[node] || 0).toFixed(4)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function CommunitiesPanel({ communities }: { communities: CommunityDetectionResult }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" /> Communities (Modularity: {communities.modularity.toFixed(3)})</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-sm text-slate-500">
            {communities.num_communities} communities • Coverage: {(communities.coverage * 100).toFixed(1)}% • Performance: {(communities.performance * 100).toFixed(1)}%
          </div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Community</TableHead>
                <TableHead className="text-right">Size</TableHead>
                <TableHead className="text-right">Internal Edges</TableHead>
                <TableHead className="text-right">External Edges</TableHead>
                <TableHead className="text-right">Conductance</TableHead>
                <TableHead className="text-right">Modularity</TableHead>
                <TableHead>Central Nodes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {communities.communities.map((c, i) => (
                <TableRow key={i}>
                  <TableCell><Badge variant="outline">{c.id}</Badge></TableCell>
                  <TableCell className="text-right">{c.size}</TableCell>
                  <TableCell className="text-right">{c.internal_edges}</TableCell>
                  <TableCell className="text-right">{c.external_edges}</TableCell>
                  <TableCell className="text-right">
                    <Progress value={c.conductance * 100} className="h-2 w-24" />
                    <span className="ml-2 text-xs">{c.conductance.toFixed(3)}</span>
                  </TableCell>
                  <TableCell className="text-right font-mono">{c.modularity_contribution.toFixed(4)}</TableCell>
                  <TableCell className="text-sm max-w-xs truncate">{c.central_nodes.slice(0, 3).join(', ')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function InfluentialSuppliersPanel({ suppliers }: { suppliers: InfluentialSupplier[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><TrendingUp className="h-5 w-5" /> Influential Suppliers</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rank</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead className="text-right">Influence</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="text-right">Reach</TableHead>
                <TableHead className="text-right">Risk Exposure</TableHead>
                <TableHead>Key Connections</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {suppliers.map((s, i) => (
                <TableRow key={i}>
                  <TableCell className="font-bold">#{s.centrality_rank}</TableCell>
                  <TableCell className="font-medium">{s.supplier_name}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center gap-1">
                      <Progress value={s.influence_score * 100} className="h-2 w-24" />
                      <span className="font-mono text-sm">{s.influence_score.toFixed(3)}</span>
                    </div>
                  </TableCell>
                  <TableCell><Badge variant={roleColors[s.role]}>{s.role.toUpperCase()}</Badge></TableCell>
                  <TableCell className="text-right">{Math.round(s.reach).toLocaleString()}</TableCell>
                  <TableCell className="text-right">{s.risk_exposure.toFixed(1)}</TableCell>
                  <TableCell className="text-sm max-w-xs truncate">{s.key_connections.slice(0, 3).join(', ')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function RiskPropagationPanel({ paths }: { paths: RiskPropagationPath[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5" /> Risk Propagation Paths</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Source</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Path</TableHead>
                <TableHead className="text-right">Probability</TableHead>
                <TableHead>Risk Factors</TableHead>
                <TableHead>Mitigation</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paths.slice(0, 15).map((p, i) => (
                <TableRow key={i} className={p.probability > 0.5 ? 'bg-red-50' : p.probability > 0.3 ? 'bg-amber-50' : ''}>
                  <TableCell className="font-medium">{p.source_supplier}</TableCell>
                  <TableCell className="font-medium">{p.target_supplier}</TableCell>
                  <TableCell className="text-sm font-mono">{p.path.join(' → ')}</TableCell>
                  <TableCell className="text-right font-mono">{(p.probability * 100).toFixed(1)}%</TableCell>
                  <TableCell className="text-sm">{p.risk_factors.join(', ')}</TableCell>
                  <TableCell className="text-sm">{p.mitigation.slice(0, 2).join(', ')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function StructuralHolesPanel({ holes }: { holes: StructuralHole[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Unlink className="h-5 w-5" /> Structural Holes</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Supplier</TableHead>
                <TableHead className="text-right">Constraint</TableHead>
                <TableHead className="text-right">Effective Size</TableHead>
                <TableHead className="text-right">Efficiency</TableHead>
                <TableHead className="text-right">Opportunity</TableHead>
                <TableHead>Missing Connections</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {holes.slice(0, 10).map((h, i) => (
                <TableRow key={i}>
                  <TableCell className="font-medium">{h.supplier_id}</TableCell>
                  <TableCell className="text-right font-mono">{h.constraint.toFixed(3)}</TableCell>
                  <TableCell className="text-right font-mono">{h.effective_size.toFixed(1)}</TableCell>
                  <TableCell className="text-right">
                    <Progress value={h.efficiency * 100} className="h-2 w-24" />
                    <span className="ml-2 text-xs">{(h.efficiency * 100).toFixed(1)}%</span>
                  </TableCell>
                  <TableCell className="text-right font-bold text-emerald-600">{h.opportunity_score.toFixed(2)}</TableCell>
                  <TableCell className="text-sm max-w-xs truncate">{h.missing_connections.slice(0, 3).join(', ')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function RecommendationsPanel({ recommendations }: { recommendations: NetworkRecommendation[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><HelpCircle className="h-5 w-5" /> Recommendations</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {recommendations.map((r, i) => (
          <div key={i} className="p-4 bg-slate-50 rounded-lg border border-slate-200 flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <Badge variant={priorityColors[r.priority]}>{r.priority.toUpperCase()}</Badge>
                <Badge variant="outline">{r.type.replace('_', ' ')}</Badge>
                <Badge variant="outline">{r.effort.toUpperCase()}</Badge>
              </div>
              <p className="text-slate-700">{r.description}</p>
              <p className="text-sm text-slate-500 mt-1">Impact: {r.expected_impact}</p>
              <p className="text-xs text-slate-400">Affected: {r.affected_suppliers.join(', ')}</p>
            </div>
            <Button variant="outline" size="sm">Action</Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function RiskOverviewPanel({ risk }: { risk: SupplierRiskGNNResponse }) {
  return (
    <div className="grid gap-4 md:grid-cols-4">
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Systemic Risk</p>
              <p className="text-3xl font-bold text-red-600">{risk.systemic_risk_score.toFixed(1)}</p>
            </div>
            <div className="p-3 bg-red-100 rounded-full"><AlertCircle className="h-6 w-6 text-red-600" /></div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Contagion Risk</p>
              <p className="text-3xl font-bold text-amber-600">{(risk.contagion_risk * 100).toFixed(1)}%</p>
            </div>
            <div className="p-3 bg-amber-100 rounded-full"><AlertTriangle className="h-6 w-6 text-amber-600" /></div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Critical Nodes</p>
              <p className="text-3xl font-bold text-slate-900">{risk.critical_nodes.length}</p>
            </div>
            <div className="p-3 bg-emerald-100 rounded-full"><Users className="h-6 w-6 text-emerald-600" /></div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Suppliers at Risk</p>
              <p className="text-3xl font-bold text-slate-900">{risk.supplier_risks.filter(r => r.combined_risk_score > 70).length}</p>
            </div>
            <div className="p-3 bg-violet-100 rounded-full"><Shield className="h-6 w-6 text-violet-600" /></div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SupplierRiskTable({ risks }: { risks: SupplierRiskScore[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5" /> Supplier Risk Scores</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Supplier</TableHead>
                <TableHead className="text-right">Base Risk</TableHead>
                <TableHead className="text-right">Network Risk</TableHead>
                <TableHead className="text-right">Combined</TableHead>
                <TableHead className="text-right">Propagation</TableHead>
                <TableHead>Risk Factors</TableHead>
                <TableHead>Influences</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {risks.slice(0, 20).map((r, i) => (
                <TableRow key={i} className={r.combined_risk_score > 70 ? 'bg-red-50' : r.combined_risk_score > 50 ? 'bg-amber-50' : ''}>
                  <TableCell className="font-medium">{r.supplier_name}</TableCell>
                  <TableCell className="text-right">
                    <Progress value={r.base_risk_score} className="h-2 w-24" />
                    <span className="ml-2 font-mono">{r.base_risk_score.toFixed(1)}</span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Progress value={r.network_risk_score} className="h-2 w-24" />
                    <span className="ml-2 font-mono">{r.network_risk_score.toFixed(1)}</span>
                  </TableCell>
                  <TableCell className="text-right font-bold text-lg">
                    {r.combined_risk_score > 70 ? <span className="text-red-600">{r.combined_risk_score.toFixed(1)}</span> :
                     r.combined_risk_score > 50 ? <span className="text-amber-600">{r.combined_risk_score.toFixed(1)}</span> :
                     <span className="text-emerald-600">{r.combined_risk_score.toFixed(1)}</span>}
                  </TableCell>
                  <TableCell className="text-right font-mono">{(r.propagation_risk * 100).toFixed(1)}%</TableCell>
                  <TableCell className="text-sm max-w-xs truncate">
                    {r.risk_factors.slice(0, 2).map(f => (
                      <Badge key={f.factor} variant={f.source === 'direct' ? 'default' : f.source === 'network' ? 'secondary' : 'outline'} className="mr-1">
                        {f.factor}: {f.score}
                      </Badge>
                    ))}
                  </TableCell>
                  <TableCell className="text-sm">{r.influences.slice(0, 3).join(', ')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function RiskPropagationPathsPanel({ paths }: { paths: RiskPropagationPath[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5" /> Top Risk Propagation Paths</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Source</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Path</TableHead>
                <TableHead className="text-right">Probability</TableHead>
                <TableHead>Risk Factors</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paths.slice(0, 15).map((p, i) => (
                <TableRow key={i} className={p.probability > 0.5 ? 'bg-red-50' : p.probability > 0.3 ? 'bg-amber-50' : ''}>
                  <TableCell className="font-medium">{p.source_supplier}</TableCell>
                  <TableCell className="font-medium">{p.target_supplier}</TableCell>
                  <TableCell className="text-sm font-mono">{p.path.join(' → ')}</TableCell>
                  <TableCell className="text-right font-bold">{(p.probability * 100).toFixed(1)}%</TableCell>
                  <TableCell className="text-sm">{p.risk_factors.join(', ')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: string; icon: React.ReactNode; color: string }) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-100 text-blue-600',
    violet: 'bg-violet-100 text-violet-600',
    emerald: 'bg-emerald-100 text-emerald-600',
    amber: 'bg-amber-100 text-amber-600',
    purple: 'bg-purple-100 text-purple-600',
    orange: 'bg-orange-100 text-orange-600',
  };

  return (
    <div className="p-4 bg-white rounded-lg border border-slate-200">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="text-2xl font-bold text-slate-900">{value}</p>
        </div>
        <div className={cn('p-2 rounded-full', colors[color] || 'bg-slate-100 text-slate-600')}>
          {icon}
        </div>
      </div>
    </div>
  );
}

function getMockModels(): GNNModel[] {
  return [
    {
      id: 'gnn_1',
      name: 'Supplier Risk GAT',
      model_type: 'gat',
      task_type: 'node_classification',
      status: 'deployed',
      best_val_metric: 0.9234,
      best_test_metric: 0.9156,
      training_time_seconds: 1245,
      model_size_mb: 45,
      created_at: '2026-01-15T10:30:00Z',
      config: { hidden_channels: 64, num_layers: 3, dropout: 0.2, learning_rate: 0.001, weight_decay: 5e-4, epochs: 200, batch_size: 256, optimizer: 'adamw', scheduler: 'cosine', heads: 4, concat: true },
    },
    {
      id: 'gnn_2',
      name: 'Supply Chain GraphSAGE',
      model_type: 'graphsage',
      task_type: 'link_prediction',
      status: 'ready',
      best_val_metric: 0.8912,
      best_test_metric: 0.8834,
      training_time_seconds: 890,
      model_size_mb: 32,
      created_at: '2026-01-18T14:20:00Z',
      config: { hidden_channels: 128, num_layers: 2, dropout: 0.1, learning_rate: 0.001, weight_decay: 1e-4, epochs: 150, batch_size: 512, optimizer: 'adamw', scheduler: 'cosine', aggr: 'mean' },
    },
    {
      id: 'gnn_3',
      name: 'Community Detection GCN',
      model_type: 'gcn',
      task_type: 'community_detection',
      status: 'training',
      best_val_metric: 0.0,
      best_test_metric: 0.0,
      training_time_seconds: 0,
      model_size_mb: 0,
      created_at: '2026-01-20T09:00:00Z',
      config: { hidden_channels: 64, num_layers: 3, dropout: 0.2, learning_rate: 0.001, weight_decay: 5e-4, epochs: 200, batch_size: 256, optimizer: 'adamw', scheduler: 'cosine' },
    },
  ];
}

function getMockNetworkAnalysis(): SupplierNetworkAnalysis {
  return {
    network_stats: {
      num_nodes: 1247,
      num_edges: 3892,
      density: 0.005,
      avg_degree: 6.24,
      avg_clustering: 0.34,
      avg_path_length: 3.2,
      diameter: 7,
      assortativity: -0.12,
      num_components: 3,
      largest_component_size: 1230,
      degree_distribution: [
        { degree: 1, count: 234 }, { degree: 2, count: 312 }, { degree: 3, count: 289 },
        { degree: 4, count: 198 }, { degree: 5, count: 145 }, { degree: 6, count: 98 },
        { degree: 7, count: 67 }, { degree: 8, count: 45 }, { degree: 9, count: 23 }, { degree: 10, count: 12 },
      ],
    },
    centrality_measures: {
      degree_centrality: { 'sup_1': 0.15, 'sup_2': 0.12, 'sup_3': 0.10, 'sup_4': 0.09, 'sup_5': 0.08 },
      betweenness_centrality: { 'sup_1': 0.23, 'sup_2': 0.18, 'sup_3': 0.15, 'sup_4': 0.12, 'sup_5': 0.10 },
      closeness_centrality: { 'sup_1': 0.45, 'sup_2': 0.42, 'sup_3': 0.40, 'sup_4': 0.38, 'sup_5': 0.36 },
      eigenvector_centrality: { 'sup_1': 0.31, 'sup_2': 0.28, 'sup_3': 0.25, 'sup_4': 0.22, 'sup_5': 0.20 },
      pagerank: { 'sup_1': 0.045, 'sup_2': 0.038, 'sup_3': 0.032, 'sup_4': 0.028, 'sup_5': 0.025 },
      katz_centrality: { 'sup_1': 0.52, 'sup_2': 0.48, 'sup_3': 0.44, 'sup_4': 0.40, 'sup_5': 0.37 },
    },
    communities: {
      communities: [
        { id: 'comm_0', nodes: ['sup_1', 'sup_2', 'sup_3', 'sup_4'], size: 4, internal_edges: 8, external_edges: 12, conductance: 0.25, modularity_contribution: 0.12, central_nodes: ['sup_1', 'sup_2'], attributes: { category: 'raw_materials' } },
        { id: 'comm_1', nodes: ['sup_5', 'sup_6', 'sup_7'], size: 3, internal_edges: 5, external_edges: 8, conductance: 0.31, modularity_contribution: 0.08, central_nodes: ['sup_5'], attributes: { category: 'electronics' } },
        { id: 'comm_2', nodes: ['sup_8', 'sup_9', 'sup_10', 'sup_11', 'sup_12'], size: 5, internal_edges: 12, external_edges: 15, conductance: 0.22, modularity_contribution: 0.15, central_nodes: ['sup_8', 'sup_9'], attributes: { category: 'machinery' } },
      ],
      modularity: 0.42,
      num_communities: 3,
      coverage: 0.78,
      performance: 0.82,
    },
    influential_suppliers: [
      { supplier_id: 'sup_1', supplier_name: 'Global Steel Industries', influence_score: 0.287, centrality_rank: 1, reach: 450, risk_exposure: 67.5, key_connections: ['sup_2', 'sup_3', 'sup_4'], role: 'hub' },
      { supplier_id: 'sup_2', supplier_name: 'Precision Hydraulics', influence_score: 0.234, centrality_rank: 2, reach: 380, risk_exposure: 52.3, key_connections: ['sup_1', 'sup_5'], role: 'bridge' },
      { supplier_id: 'sup_3', supplier_name: 'ElectroTech Components', influence_score: 0.198, centrality_rank: 3, reach: 290, risk_exposure: 41.2, key_connections: ['sup_1', 'sup_6'], role: 'hub' },
    ],
    risk_propagation: [
      { source_supplier: 'sup_1', target_supplier: 'sup_5', path: ['sup_1', 'sup_2', 'sup_5'], probability: 0.67, risk_factors: ['single_source', 'high_dependency'], mitigation: ['qualify_alternative', 'safety_stock'] },
      { source_supplier: 'sup_1', target_supplier: 'sup_8', path: ['sup_1', 'sup_3', 'sup_8'], probability: 0.45, risk_factors: ['geographic_concentration'], mitigation: ['geographic_diversification'] },
    ],
    structural_holes: [
      { supplier_id: 'sup_2', constraint: 0.42, effective_size: 2.4, efficiency: 0.6, hierarchy: 0.1, missing_connections: ['sup_5-sup_3'], opportunity_score: 1.8 },
      { supplier_id: 'sup_5', constraint: 0.58, effective_size: 1.7, efficiency: 0.42, hierarchy: 0.05, missing_connections: ['sup_1-sup_8'], opportunity_score: 1.2 },
    ],
    recommendations: [
      { type: 'diversify', description: 'Global Steel Industries is a critical hub. Qualify alternative steel suppliers.', priority: 'high', affected_suppliers: ['sup_1'], expected_impact: 'Reduce single-point-of-failure risk by 70%', effort: 'high' },
      { type: 'add_connection', description: 'Connect sup_5 and sup_3 to fill structural hole.', priority: 'medium', affected_suppliers: ['sup_2', 'sup_5'], expected_impact: 'Improve network resilience', effort: 'medium' },
    ],
  };
}

function getMockRiskAnalysis(): SupplierRiskGNNResponse {
  return {
    supplier_risks: [
      { supplier_id: 'sup_1', supplier_name: 'Global Steel Industries', base_risk_score: 45, network_risk_score: 65, combined_risk_score: 72.5, risk_factors: [{ factor: 'Financial', score: 55, weight: 0.4, source: 'direct', description: 'Declining revenue trend' }, { factor: 'Network Centrality', score: 75, weight: 0.35, source: 'network', description: 'Hub in supply network' }, { factor: 'Propagation Risk', score: 65, weight: 0.25, source: 'propagated', description: 'Risk to 12 dependent suppliers' }], propagation_risk: 65, influenced_by: [], influences: ['sup_2', 'sup_3', 'sup_4', 'sup_5', 'sup_6'] },
      { supplier_id: 'sup_2', supplier_name: 'Precision Hydraulics', base_risk_score: 25, network_risk_score: 55, combined_risk_score: 58.7, risk_factors: [{ factor: 'Bridge Position', score: 60, weight: 0.5, source: 'network', description: 'Connects raw materials to manufacturing' }, { factor: 'Propagation', score: 45, weight: 0.5, source: 'propagated', description: 'Risk from Global Steel' }], propagation_risk: 45, influenced_by: ['sup_1'], influences: ['sup_5', 'sup_7'] },
      { supplier_id: 'sup_5', supplier_name: 'ElectroTech Components', base_risk_score: 30, network_risk_score: 70, combined_risk_score: 68.2, risk_factors: [{ factor: 'High Propagation', score: 80, weight: 0.6, source: 'propagated', description: 'Downstream of multiple risky suppliers' }, { factor: 'Concentration', score: 50, weight: 0.4, source: 'direct', description: 'Single source for key components' }], propagation_risk: 70, influenced_by: ['sup_1', 'sup_2', 'sup_3'], influences: ['sup_8', 'sup_9'] },
    ],
    propagation_paths: [
      { source_supplier: 'sup_1', target_supplier: 'sup_5', path: ['sup_1', 'sup_2', 'sup_5'], probability: 0.67, risk_factors: ['single_source', 'high_dependency'], mitigation: ['qualify_alternative', 'safety_stock'] },
      { source_supplier: 'sup_1', target_supplier: 'sup_8', path: ['sup_1', 'sup_3', 'sup_8'], probability: 0.45, risk_factors: ['geographic_concentration'], mitigation: ['geographic_diversification'] },
      { source_supplier: 'sup_2', target_supplier: 'sup_9', path: ['sup_2', 'sup_5', 'sup_9'], probability: 0.38, risk_factors: ['cascading_failure'], mitigation: ['buffer_inventory', 'multi_sourcing'] },
    ],
    systemic_risk_score: 68.5,
    critical_nodes: ['sup_1', 'sup_5', 'sup_2'],
    contagion_risk: 0.42,
  };
}
