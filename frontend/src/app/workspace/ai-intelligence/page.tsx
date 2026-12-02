'use client';

import React, { useEffect, useState } from 'react';
import { Brain, Zap, AlertTriangle, Lightbulb, TrendingUp, Settings, Plus, Play, Eye, Download, RefreshCw } from '@/components/icons/lucide-fallback';
import api, { apiGet, apiPost, apiPut } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHead } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { Modal } from '@/components/ui/modal';

interface AiModel {
  id: string;
  name: string;
  type: string;
  framework: string;
  status: string;
  version: number;
  is_active: boolean;
  is_default: boolean;
  metrics: Record<string, number>;
  created_at: string;
  deployed_at: string | null;
}

interface AiPrediction {
  id: string;
  model_id: string;
  target_type: string;
  target_id: string;
  status: string;
  prediction_result: Record<string, any>;
  confidence_score: number | null;
  created_at: string;
  completed_at: string | null;
}

interface AiAnomaly {
  id: string;
  category: string;
  severity: string;
  status: string;
  title: string;
  description: string;
  anomaly_score: number;
  target_type: string;
  target_id: string;
  created_at: string;
}

interface AiRecommendation {
  id: string;
  type: string;
  priority: string;
  status: string;
  title: string;
  description: string;
  estimated_savings: number | null;
  confidence_score: number;
  created_at: string;
}

interface DashboardStats {
  models: { total: number; deployed: number; training: number };
  predictions: { total: number; pending: number; completed: number; failed: number };
  anomalies: { total: number; open: number; critical: number; resolved: number };
  recommendations: { total: number; pending: number; approved: number; implemented: number };
}

const TYPE_LABELS: Record<string, string> = {
  demand_forecasting: 'Demand Forecasting',
  spend_prediction: 'Spend Prediction',
  supplier_risk: 'Supplier Risk',
  anomaly_detection: 'Anomaly Detection',
  price_optimization: 'Price Optimization',
  lead_time_prediction: 'Lead Time Prediction',
  inventory_optimization: 'Inventory Optimization',
  category_classification: 'Category Classification',
  contract_analysis: 'Contract Analysis',
  fraud_detection: 'Fraud Detection',
  churn_prediction: 'Churn Prediction',
  custom: 'Custom',
};

const STATUS_COLORS: Record<string, string> = {
  deployed: 'bg-green-100 text-green-800',
  training: 'bg-yellow-100 text-yellow-800',
  trained: 'bg-blue-100 text-blue-800',
  draft: 'bg-gray-100 text-gray-800',
  failed: 'bg-red-100 text-red-800',
  deprecated: 'bg-slate-100 text-slate-800',
  pending: 'bg-yellow-100 text-yellow-800',
  processing: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  open: 'bg-red-100 text-red-800',
  investigating: 'bg-yellow-100 text-yellow-800',
  resolved: 'bg-green-100 text-green-800',
  false_positive: 'bg-gray-100 text-gray-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  implemented: 'bg-blue-100 text-blue-800',
};

const SEVERITY_COLORS: Record<string, string> = {
  low: 'bg-green-100 text-green-800',
  medium: 'bg-yellow-100 text-yellow-800',
  high: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
};

const PRIORITY_COLORS: Record<string, string> = {
  low: 'bg-gray-100 text-gray-800',
  medium: 'bg-blue-100 text-blue-800',
  high: 'bg-orange-100 text-orange-800',
  urgent: 'bg-red-100 text-red-800',
};

export default function AiIntelligencePage() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [models, setModels] = useState<AiModel[]>([]);
  const [predictions, setPredictions] = useState<AiPrediction[]>([]);
  const [anomalies, setAnomalies] = useState<AiAnomaly[]>([]);
  const [recommendations, setRecommendations] = useState<AiRecommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [modelLoading, setModelLoading] = useState(false);
  const [showCreateModel, setShowCreateModel] = useState(false);
  const [selectedModel, setSelectedModel] = useState<AiModel | null>(null);
  const [selectedAnomaly, setSelectedAnomaly] = useState<AiAnomaly | null>(null);
  const [selectedRecommendation, setSelectedRecommendation] = useState<AiRecommendation | null>(null);

  useEffect(() => {
    loadDashboard();
    loadModels();
    loadPredictions();
    loadAnomalies();
    loadRecommendations();
  }, []);

  const loadDashboard = async () => {
    try {
      const data = await apiGet<DashboardStats>('/private/ai-intelligence/dashboard');
      setStats(data);
    } catch (error) {
      console.error('Failed to load dashboard:', error);
    }
  };

  const loadModels = async () => {
    try {
      const data = await apiGet<AiModel[]>('/private/ai-intelligence/models');
      setModels(data);
    } catch (error) {
      console.error('Failed to load models:', error);
    }
  };

  const loadPredictions = async () => {
    try {
      const { data } = await apiGet<{ data: AiPrediction[] }>('/private/ai-intelligence/predictions', { limit: 50 });
      setPredictions(data);
    } catch (error) {
      console.error('Failed to load predictions:', error);
    }
  };

  const loadAnomalies = async () => {
    try {
      const { data } = await apiGet<{ data: AiAnomaly[] }>('/private/ai-intelligence/anomalies', { limit: 50 });
      setAnomalies(data);
    } catch (error) {
      console.error('Failed to load anomalies:', error);
    }
  };

  const loadRecommendations = async () => {
    try {
      const { data } = await apiGet<{ data: AiRecommendation[] }>('/private/ai-intelligence/recommendations', { limit: 50 });
      setRecommendations(data);
    } catch (error) {
      console.error('Failed to load recommendations:', error);
    }
  };

  const handleTrainModel = async (modelId: string) => {
    setModelLoading(true);
    try {
      await apiPost(`/private/ai-intelligence/models/${modelId}/train`);
      toast.success('Training started');
      loadModels();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to start training');
    } finally {
      setModelLoading(false);
    }
  };

  const handleDeployModel = async (modelId: string) => {
    try {
      await apiPost(`/private/ai-intelligence/models/${modelId}/deploy`);
      toast.success('Model deployed');
      loadModels();
      loadDashboard();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to deploy model');
    }
  };

  const handleDetectAnomalies = async () => {
    try {
      await apiPost('/private/ai-intelligence/anomalies/detect', { triggerRecommendations: true });
      toast.success('Anomaly detection started');
      loadAnomalies();
      loadRecommendations();
      loadDashboard();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to detect anomalies');
    }
  };

  const handleGenerateRecommendations = async (type: string) => {
    try {
      await apiPost('/private/ai-intelligence/recommendations/generate', { type });
      toast.success('Recommendations generated');
      loadRecommendations();
      loadDashboard();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to generate recommendations');
    }
  };

  const handleUpdateAnomalyStatus = async (anomalyId: string, status: string) => {
    try {
      await apiPut(`/private/ai-intelligence/anomalies/${anomalyId}/status`, { status });
      toast.success('Anomaly status updated');
      loadAnomalies();
      loadDashboard();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to update status');
    }
  };

  const handleUpdateRecommendationStatus = async (recId: string, status: string) => {
    try {
      await apiPut(`/private/ai-intelligence/recommendations/${recId}/status`, { status });
      toast.success('Recommendation status updated');
      loadRecommendations();
      loadDashboard();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to update status');
    }
  };

  const handleCreateModel = async (data: any) => {
    try {
      await apiPost('/private/ai-intelligence/models', data);
      toast.success('Model created');
      setShowCreateModel(false);
      loadModels();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to create model');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Toaster position="top-right" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((item) => <Skeleton key={item} variant="card" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text flex items-center gap-2">
            <Brain className="h-6 w-6 text-primary-600" />
            AI Intelligence Center
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Machine learning models, predictions, anomaly detection, and intelligent recommendations for your supply chain.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={handleDetectAnomalies} leftIcon={<Zap className="h-4 w-4" />}>
            Run Anomaly Detection
          </Button>
          <Button size="sm" onClick={() => setShowCreateModel(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Create Model
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card hover>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-purple-100 text-purple-600">
                <Brain className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-text-muted">Models</p>
                <p className="mt-0.5 text-2xl font-bold text-text">{stats.models.total}</p>
                <p className="mt-1 text-xs text-text-muted">
                  {stats.models.deployed} deployed · {stats.models.training} training
                </p>
              </div>
            </div>
          </Card>
          <Card hover>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-blue-100 text-blue-600">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-text-muted">Predictions</p>
                <p className="mt-0.5 text-2xl font-bold text-text">{stats.predictions.total}</p>
                <p className="mt-1 text-xs text-text-muted">
                  {stats.predictions.pending} pending · {stats.predictions.completed} completed
                </p>
              </div>
            </div>
          </Card>
          <Card hover>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-red-100 text-red-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-text-muted">Anomalies</p>
                <p className="mt-0.5 text-2xl font-bold text-text">{stats.anomalies.total}</p>
                <p className="mt-1 text-xs text-text-muted">
                  {stats.anomalies.open} open · {stats.anomalies.critical} critical
                </p>
              </div>
            </div>
          </Card>
          <Card hover>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-green-100 text-green-600">
                <Lightbulb className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-text-muted">Recommendations</p>
                <p className="mt-0.5 text-2xl font-bold text-text">{stats.recommendations.total}</p>
                <p className="mt-1 text-xs text-text-muted">
                  {stats.recommendations.pending} pending · {stats.recommendations.implemented} implemented
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="models">Models</TabsTrigger>
          <TabsTrigger value="predictions">Predictions</TabsTrigger>
          <TabsTrigger value="anomalies">Anomalies</TabsTrigger>
          <TabsTrigger value="recommendations">Recommendations</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
                <CardDescription>Generate insights and recommendations</CardDescription>
              </CardHeader>
              <div className="space-y-3">
                <Button variant="outline" className="w-full justify-start" leftIcon={<Lightbulb className="h-4 w-4" />} onClick={() => handleGenerateRecommendations('reorder')}>
                  Generate Reorder Recommendations
                </Button>
                <Button variant="outline" className="w-full justify-start" leftIcon={<Zap className="h-4 w-4" />} onClick={() => handleGenerateRecommendations('supplier_switch')}>
                  Generate Supplier Switch Recommendations
                </Button>
                <Button variant="outline" className="w-full justify-start" leftIcon={<TrendingUp className="h-4 w-4" />} onClick={() => handleGenerateRecommendations('price_negotiation')}>
                  Generate Price Negotiation Recommendations
                </Button>
                <Button variant="outline" className="w-full justify-start" leftIcon={<AlertTriangle className="h-4 w-4" />} onClick={handleDetectAnomalies}>
                  Run Full Anomaly Detection
                </Button>
              </div>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Model Performance Overview</CardTitle>
                <CardDescription>Deployed models and their key metrics</CardDescription>
              </CardHeader>
              <div className="space-y-3">
                {models.filter(m => m.status === 'deployed').slice(0, 5).map((model) => (
                  <div key={model.id} className="flex items-center justify-between p-3 rounded-lg border border-border">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-purple-100 text-purple-600 rounded-lg">
                        <Brain className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="font-medium text-text">{model.name}</p>
                        <p className="text-xs text-text-muted">{TYPE_LABELS[model.type] || model.type}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={STATUS_COLORS[model.status]}>{model.status}</Badge>
                      {model.metrics && Object.keys(model.metrics).length > 0 && (
                        <span className="text-xs text-text-muted">
                          {Object.entries(model.metrics).map(([k, v]) => `${k}: ${v}`).join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {models.filter(m => m.status === 'deployed').length === 0 && (
                  <p className="text-sm text-text-muted text-center py-4">No deployed models yet</p>
                )}
              </div>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="models">
          <div className="space-y-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <h3 className="text-lg font-semibold text-text">AI Models</h3>
              <Button size="sm" onClick={() => setShowCreateModel(true)} leftIcon={<Plus className="h-4 w-4" />}>
                Create Model
              </Button>
            </div>
            {models.length === 0 ? (
              <EmptyState icon={<Brain className="h-8 w-8 text-text-light" />} title="No models yet" description="Create your first AI model to get started" />
            ) : (
              <div className="space-y-3">
                {models.map((model) => (
                  <Card key={model.id} hover className="p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-purple-100 text-purple-600 rounded-lg">
                          <Brain className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-text">{model.name}</p>
                            <Badge className={STATUS_COLORS[model.status]}>{model.status}</Badge>
                            {model.is_default && <Badge variant="secondary">Default</Badge>}
                          </div>
                          <p className="text-sm text-text-muted">{TYPE_LABELS[model.type] || model.type} · v{model.version} · {model.framework}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {model.status === 'trained' && (
                          <Button size="sm" onClick={() => handleDeployModel(model.id)} leftIcon={<Play className="h-3.5 w-3.5" />}>
                            Deploy
                          </Button>
                        )}
                        {model.status === 'draft' && (
                          <Button size="sm" variant="outline" onClick={() => handleTrainModel(model.id)} leftIcon={<Zap className="h-3.5 w-3.5" />} disabled={modelLoading}>
                            Train
                          </Button>
                        )}
                        {model.status === 'deployed' && (
                          <Button size="sm" variant="ghost" onClick={() => setSelectedModel(model)} leftIcon={<Eye className="h-3.5 w-3.5" />}>
                            View Details
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => setSelectedModel(model)} leftIcon={<Eye className="h-3.5 w-3.5" />}>
                          Details
                        </Button>
                      </div>
                    </div>
                    {model.metrics && Object.keys(model.metrics).length > 0 && (
                      <div className="pt-3 border-t border-border flex flex-wrap gap-4 text-sm">
                        {Object.entries(model.metrics).map(([key, value]) => (
                          <span key={key} className="text-text-muted">{key}: <span className="font-medium text-text">{value}</span></span>
                        ))}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="predictions">
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-text">Predictions</h3>
            {predictions.length === 0 ? (
              <EmptyState icon={<TrendingUp className="h-8 w-8 text-text-light" />} title="No predictions yet" description="Create predictions using your deployed models" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Model</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Confidence</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Completed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {predictions.map((pred) => (
                    <TableRow key={pred.id}>
                      <TableCell>{pred.model_id.substring(0, 8)}...</TableCell>
                      <TableCell>{pred.target_type}: {pred.target_id.substring(0, 8)}...</TableCell>
                      <TableCell><Badge className={STATUS_COLORS[pred.status]}>{pred.status}</Badge></TableCell>
                      <TableCell>{pred.confidence_score ? `${(pred.confidence_score * 100).toFixed(1)}%` : 'N/A'}</TableCell>
                      <TableCell>{new Date(pred.created_at).toLocaleString()}</TableCell>
                      <TableCell>{pred.completed_at ? new Date(pred.completed_at).toLocaleString() : 'N/A'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </TabsContent>

        <TabsContent value="anomalies">
          <div className="space-y-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <h3 className="text-lg font-semibold text-text">Detected Anomalies</h3>
              <Button size="sm" onClick={handleDetectAnomalies} leftIcon={<Zap className="h-4 w-4" />}>
                Run Detection
              </Button>
            </div>
            {anomalies.length === 0 ? (
              <EmptyState icon={<AlertTriangle className="h-8 w-8 text-text-light" />} title="No anomalies detected" description="Run anomaly detection to identify issues" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Created</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {anomalies.map((anomaly) => (
                    <TableRow key={anomaly.id}>
                      <TableCell className="max-w-xs truncate">{anomaly.title}</TableCell>
                      <TableCell>{anomaly.category.replace(/_/g, ' ')}</TableCell>
                      <TableCell><Badge className={SEVERITY_COLORS[anomaly.severity]}>{anomaly.severity}</Badge></TableCell>
                      <TableCell><Badge className={STATUS_COLORS[anomaly.status]}>{anomaly.status}</Badge></TableCell>
                      <TableCell>{(anomaly.anomaly_score * 100).toFixed(1)}%</TableCell>
                      <TableCell>{anomaly.target_type}: {anomaly.target_id?.substring(0, 8)}...</TableCell>
                      <TableCell>{new Date(anomaly.created_at).toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </TabsContent>

        <TabsContent value="recommendations">
          <div className="space-y-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <h3 className="text-lg font-semibold text-text">AI Recommendations</h3>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => handleGenerateRecommendations('reorder')} leftIcon={<Lightbulb className="h-3.5 w-3.5" />}>
                  Reorder
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleGenerateRecommendations('supplier_switch')} leftIcon={<Lightbulb className="h-3.5 w-3.5" />}>
                  Supplier Switch
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleGenerateRecommendations('price_negotiation')} leftIcon={<Lightbulb className="h-3.5 w-3.5" />}>
                  Price Negotiation
                </Button>
              </div>
            </div>
            {recommendations.length === 0 ? (
              <EmptyState icon={<Lightbulb className="h-8 w-8 text-text-light" />} title="No recommendations yet" description="Generate recommendations to get AI-powered insights" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Savings</TableHead>
                    <TableHead>Confidence</TableHead>
                    <TableHead>Created</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recommendations.map((rec) => (
                    <TableRow key={rec.id}>
                      <TableCell className="max-w-xs truncate">{rec.title}</TableCell>
                      <TableCell>{rec.type.replace(/_/g, ' ')}</TableCell>
                      <TableCell><Badge className={PRIORITY_COLORS[rec.priority]}>{rec.priority}</Badge></TableCell>
                      <TableCell><Badge className={STATUS_COLORS[rec.status]}>{rec.status}</Badge></TableCell>
                      <TableCell>{rec.estimated_savings ? `₹${rec.estimated_savings.toLocaleString()}` : 'N/A'}</TableCell>
                      <TableCell>{(rec.confidence_score * 100).toFixed(1)}%</TableCell>
                      <TableCell>{new Date(rec.created_at).toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}