'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { ScrollArea } from '@/components/ui/scroll-area';
import { apiGet, apiPost } from '@/lib/api';
import {
  TrendingUp, TrendingDown, Minus, AlertTriangle, Shield, Package, DollarSign, Zap, Brain, Filter, Download, RefreshCw, Calendar, Search, ChevronDown, ChevronUp, Play, Pause, RotateCcw, Trash2, Edit, Eye, BarChart, Users, Target, Wand2, List, Clock, CheckCircle, XCircle, MoreHorizontal, Settings, Copy, Clipboard, Plus, X, Activity, Wrench
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface Forecast {
  id: string;
  name: string;
  type: 'demand' | 'price' | 'supplier_performance' | 'inventory' | 'spend' | 'custom';
  method: 'arima' | 'prophet' | 'lstm' | 'xgboost' | 'linear_regression' | 'moving_average' | 'exponential_smoothing' | 'custom';
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  horizon: number;
  status: 'training' | 'ready' | 'failed' | 'archived';
  accuracy_mape?: number;
  accuracy_rmse?: number;
  accuracy_mae?: number;
  predictions: Array<{ date: string; predicted: number; actual?: number; lower_bound?: number; upper_bound?: number }>;
  created_at: string;
  updated_at: string;
}

interface Anomaly {
  id: string;
  entity_type: string;
  entity_id: string;
  type: 'point' | 'collective' | 'contextual' | 'seasonal' | 'trend' | 'level_shift';
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'new' | 'investigating' | 'resolved' | 'false_positive' | 'ignored';
  detection_method: 'statistical' | 'ml_based' | 'rule_based' | 'hybrid';
  value: number;
  expected_value: number;
  deviation_pct: number;
  detected_at: string;
  assigned_to?: string;
  resolution_notes?: string;
}

interface Cohort {
  id: string;
  name: string;
  type: 'acquisition' | 'retention' | 'revenue' | 'behavioral' | 'supplier' | 'product';
  start_date: string;
  end_date?: string;
  status: 'active' | 'completed' | 'archived';
  cohort_size: number;
  retention_rates: number[];
  created_at: string;
}

interface Segmentation {
  id: string;
  name: string;
  type: 'customer' | 'supplier' | 'product' | 'transaction' | 'spend' | 'risk';
  method: 'kmeans' | 'dbscan' | 'hierarchical' | 'gmm' | 'rfm' | 'custom';
  status: 'training' | 'ready' | 'failed' | 'archived';
  n_segments: number;
  segment_profiles: Array<{ segment_id: string; name: string; size: number; percentage: number; characteristics: Record<string, any>; key_metrics: Record<string, number> }>;
  created_at: string;
}

interface Attribution {
  id: string;
  name: string;
  type: 'marketing' | 'sales' | 'procurement' | 'supplier' | 'channel' | 'campaign';
  model: 'first_touch' | 'last_touch' | 'linear' | 'time_decay' | 'position_based' | 'data_driven' | 'custom';
  entity_type: string;
  entity_id: string;
  status: 'computing' | 'completed' | 'failed';
  touchpoints: Array<{ channel: string; touchpoint_type: string; timestamp: string; weight: number; attributed_value: number }>;
  created_at: string;
}

interface Optimization {
  id: string;
  name: string;
  type: 'inventory' | 'procurement' | 'logistics' | 'supplier_selection' | 'pricing' | 'production' | 'custom';
  method: 'linear_programming' | 'integer_programming' | 'genetic_algorithm' | 'simulated_annealing' | 'gradient_descent' | 'reinforcement_learning';
  objective: 'minimize_cost' | 'maximize_profit' | 'minimize_time' | 'maximize_service_level' | 'minimize_risk' | 'maximize_sustainability' | 'custom';
  status: 'formulating' | 'solving' | 'completed' | 'failed';
  variables: number;
  constraints: number;
  optimal_value?: number;
  created_at: string;
}

const typeColors = {
  demand: 'bg-blue-100 text-blue-700',
  price: 'bg-amber-100 text-amber-700',
  supplier_performance: 'bg-emerald-100 text-emerald-700',
  inventory: 'bg-violet-100 text-violet-700',
  spend: 'bg-orange-100 text-orange-700',
  custom: 'bg-slate-100 text-slate-700',
};

const methodColors = {
  arima: 'bg-blue-100 text-blue-700',
  prophet: 'bg-purple-100 text-purple-700',
  lstm: 'bg-emerald-100 text-emerald-700',
  xgboost: 'bg-amber-100 text-amber-700',
  linear_regression: 'bg-cyan-100 text-cyan-700',
  moving_average: 'bg-pink-100 text-pink-700',
  exponential_smoothing: 'bg-orange-100 text-orange-700',
  custom: 'bg-slate-100 text-slate-700',
};

const anomalySeverityColors = {
  low: 'bg-emerald-100 text-emerald-700',
  medium: 'bg-amber-100 text-amber-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

const anomalyStatusColors = {
  new: 'bg-blue-100 text-blue-700',
  investigating: 'bg-amber-100 text-amber-700',
  resolved: 'bg-emerald-100 text-emerald-700',
  false_positive: 'bg-slate-100 text-slate-700',
  ignored: 'bg-slate-100 text-slate-500',
};

const cohortStatusColors = {
  active: 'bg-blue-100 text-blue-700',
  completed: 'bg-emerald-100 text-emerald-700',
  archived: 'bg-slate-100 text-slate-700',
};

const optimizationStatusColors = {
  formulating: 'bg-blue-100 text-blue-700',
  solving: 'bg-amber-100 text-amber-700',
  completed: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
};

export default function AdvancedAnalyticsPage() {
  const [activeTab, setActiveTab] = useState<'forecasts' | 'anomalies' | 'cohorts' | 'segments' | 'attributions' | 'optimizations'>('forecasts');
  const [loading, setLoading] = useState(false);
  const [forecasts, setForecasts] = useState<Forecast[]>([]);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [cohorts, setCohorts] = useState<Cohort[]>([]);
  const [segments, setSegments] = useState<Segmentation[]>([]);
  const [attributions, setAttributions] = useState<Attribution[]>([]);
  const [optimizations, setOptimizations] = useState<Optimization[]>([]);
  const [selectedForecast, setSelectedForecast] = useState<Forecast | null>(null);
  const [selectedAnomaly, setSelectedAnomaly] = useState<Anomaly | null>(null);
  const [selectedCohort, setSelectedCohort] = useState<Cohort | null>(null);
  const [selectedSegment, setSelectedSegment] = useState<Segmentation | null>(null);
  const [selectedAttribution, setSelectedAttribution] = useState<Attribution | null>(null);
  const [selectedOptimization, setSelectedOptimization] = useState<Optimization | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({ type: '', status: '' });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createType, setCreateType] = useState<'forecast' | 'anomaly' | 'cohort' | 'segment' | 'attribution' | 'optimization'>('forecast');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [forecastsRes, anomaliesRes, cohortsRes, segmentsRes, attributionsRes, optimizationsRes] = await Promise.allSettled([
        apiGet('/private/advanced-analytics/forecasts?organization_id=current&limit=100'),
        apiGet('/private/advanced-analytics/anomalies?organization_id=current&limit=100'),
        apiGet('/private/advanced-analytics/cohorts?organization_id=current&limit=100'),
        apiGet('/private/advanced-analytics/segments?organization_id=current&limit=100'),
        apiGet('/private/advanced-analytics/attributions?organization_id=current&limit=100'),
        apiGet('/private/advanced-analytics/optimizations?organization_id=current&limit=100'),
      ]);

      if (forecastsRes.status === 'fulfilled') setForecasts(forecastsRes.value.items || []);
      if (anomaliesRes.status === 'fulfilled') setAnomalies(anomaliesRes.value.items || []);
      if (cohortsRes.status === 'fulfilled') setCohorts(cohortsRes.value.items || []);
      if (segmentsRes.status === 'fulfilled') setSegments(segmentsRes.value.items || []);
      if (attributionsRes.status === 'fulfilled') setAttributions(attributionsRes.value.items || []);
      if (optimizationsRes.status === 'fulfilled') setOptimizations(optimizationsRes.value.items || []);
    } catch (error) {
      console.error('Failed to load analytics data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (data: any) => {
    try {
      let endpoint = '';
      switch (createType) {
        case 'forecast':
          endpoint = '/private/advanced-analytics/forecasts';
          break;
        case 'anomaly':
          endpoint = '/private/advanced-analytics/anomalies/detect';
          break;
        case 'cohort':
          endpoint = '/private/advanced-analytics/cohorts';
          break;
        case 'segment':
          endpoint = '/private/advanced-analytics/segments';
          break;
        case 'attribution':
          endpoint = '/private/advanced-analytics/attributions';
          break;
        case 'optimization':
          endpoint = '/private/advanced-analytics/optimizations';
          break;
      }
      await apiPost(endpoint, { ...data, organization_id: 'current' });
      setShowCreateModal(false);
      loadData();
    } catch (error) {
      console.error('Failed to create:', error);
      alert('Failed to create. Please try again.');
    }
  };

  const handleScenarioAnalysis = async (type: string, id: string) => {
    try {
      const scenarios = [
        { name: 'Optimistic', adjustments: { demand: 1.2, price: 0.9 } },
        { name: 'Base', adjustments: { demand: 1.0, price: 1.0 } },
        { name: 'Pessimistic', adjustments: { demand: 0.8, price: 1.1 } },
      ];

      let endpoint = '';
      if (type === 'forecast') endpoint = `/private/advanced-analytics/forecasts/${id}/scenarios`;
      if (type === 'optimization') endpoint = `/private/advanced-analytics/optimizations/${id}/scenarios`;

      await apiPost(endpoint, { scenarios });
      loadData();
    } catch (error) {
      console.error('Failed to run scenario analysis:', error);
    }
  };

  const filteredForecasts = forecasts.filter(f =>
    f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    f.type.toLowerCase().includes(searchQuery.toLowerCase())
  ).filter(f => {
    if (filters.type && f.type !== filters.type) return false;
    if (filters.status && f.status !== filters.status) return false;
    return true;
  });

  const filteredAnomalies = anomalies.filter(a =>
    a.entity_type.toLowerCase().includes(searchQuery.toLowerCase()) ||
    a.entity_id.toLowerCase().includes(searchQuery.toLowerCase())
  ).filter(a => {
    if (filters.type && a.type !== filters.type) return false;
    if (filters.status && a.status !== filters.status) return false;
    return true;
  });

  const forecastTypes = [...new Set(forecasts.map(f => f.type))];
  const anomalyTypes = [...new Set(anomalies.map(a => a.type))];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Advanced Analytics</h1>
          <p className="text-slate-500">Forecasting, anomaly detection, cohort analysis, segmentation & optimization</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => loadData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => {
            const typeMap: Record<string, any> = {
              forecasts: 'forecast',
              anomalies: 'anomaly',
              cohorts: 'cohort',
              segments: 'segment',
              attributions: 'attribution',
              optimizations: 'optimization',
            };
            setCreateType(typeMap[activeTab] || 'forecast');
            setShowCreateModal(true);
          }}>
            <Plus className="h-4 w-4 mr-2" /> New {activeTab.slice(0, -1).charAt(0).toUpperCase() + activeTab.slice(1, -1)}
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <TabsTrigger value="forecasts"><TrendingUp className="h-4 w-4 mr-2" />Forecasts</TabsTrigger>
          <TabsTrigger value="anomalies"><AlertTriangle className="h-4 w-4 mr-2" />Anomalies</TabsTrigger>
          <TabsTrigger value="cohorts"><Users className="h-4 w-4 mr-2" />Cohorts</TabsTrigger>
          <TabsTrigger value="segments"><Package className="h-4 w-4 mr-2" />Segments</TabsTrigger>
          <TabsTrigger value="attributions"><Shield className="h-4 w-4 mr-2" />Attribution</TabsTrigger>
          <TabsTrigger value="optimizations"><Target className="h-4 w-4 mr-2" />Optimization</TabsTrigger>
        </TabsList>

        <TabsContent value="forecasts" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Forecasts ({filteredForecasts.length})</CardTitle>
              <div className="flex items-center gap-2">
                <Select value={filters.type} onValueChange={v => setFilters({...filters, type: v})}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="All Types" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Types</SelectItem>
                    {forecastTypes.map(t => <SelectItem key={t} value={t}>{t.replace('_', ' ').toUpperCase()}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filters.status} onValueChange={v => setFilters({...filters, status: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Status</SelectItem>
                    <SelectItem value="training">Training</SelectItem>
                    <SelectItem value="ready">Ready</SelectItem>
                    <SelectItem value="failed">Failed</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Search forecasts..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Forecast</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Frequency</TableHead>
                      <TableHead>Horizon</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Accuracy (MAPE)</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredForecasts.map(forecast => (
                      <TableRow key={forecast.id} onClick={() => setSelectedForecast(forecast)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{forecast.name}</TableCell>
                        <TableCell><Badge className={cn(typeColors[forecast.type])}>{forecast.type}</Badge></TableCell>
                        <TableCell><Badge className={cn(methodColors[forecast.method])}>{forecast.method}</Badge></TableCell>
                        <TableCell>{forecast.frequency}</TableCell>
                        <TableCell>{forecast.horizon} periods</TableCell>
                        <TableCell>
                          <Badge variant={
                            forecast.status === 'ready' ? 'default' :
                            forecast.status === 'training' ? 'secondary' :
                            forecast.status === 'failed' ? 'destructive' : 'outline'
                          }>{forecast.status}</Badge>
                        </TableCell>
                        <TableCell>
                          {forecast.accuracy_mape !== undefined && (
                            <div className="flex items-center gap-2">
                              <span className="font-mono">{forecast.accuracy_mape.toFixed(1)}%</span>
                              <Badge variant="outline" className="text-xs">RMSE: {forecast.accuracy_rmse?.toFixed(1)}</Badge>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>{format(new Date(forecast.created_at), 'MMM dd, yyyy')}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedForecast(forecast); }}><Eye className="h-4 w-4" /></Button>
                            {forecast.status === 'ready' && (
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleScenarioAnalysis('forecast', forecast.id); }}>
                                <BarChart className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="anomalies" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Anomalies ({filteredAnomalies.length})</CardTitle>
              <div className="flex items-center gap-2">
                <Select value={filters.type} onValueChange={v => setFilters({...filters, type: v})}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="All Types" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Types</SelectItem>
                    {anomalyTypes.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filters.status} onValueChange={v => setFilters({...filters, status: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Status</SelectItem>
                    <SelectItem value="new">New</SelectItem>
                    <SelectItem value="investigating">Investigating</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="false_positive">False Positive</SelectItem>
                    <SelectItem value="ignored">Ignored</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Search anomalies..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Anomaly</TableHead>
                      <TableHead>Entity</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Value</TableHead>
                      <TableHead>Expected</TableHead>
                      <TableHead>Deviation</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Detected</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAnomalies.map(anomaly => (
                      <TableRow key={anomaly.id} onClick={() => setSelectedAnomaly(anomaly)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{anomaly.id.slice(0, 8)}...</TableCell>
                        <TableCell>{anomaly.entity_type}: {anomaly.entity_id.slice(0, 8)}...</TableCell>
                        <TableCell><Badge variant="outline">{anomaly.type}</Badge></TableCell>
                        <TableCell>
                          <Badge className={cn(anomalySeverityColors[anomaly.severity])}>
                            {anomaly.severity === 'critical' && <AlertTriangle className="h-3 w-3 mr-1" />}
                            {anomaly.severity}
                          </Badge>
                        </TableCell>
                        <TableCell><Badge variant="outline">{anomaly.detection_method}</Badge></TableCell>
                        <TableCell className="font-mono">{anomaly.value.toFixed(2)}</TableCell>
                        <TableCell className="font-mono">{anomaly.expected_value.toFixed(2)}</TableCell>
                        <TableCell className="font-mono text-red-600">{anomaly.deviation_pct.toFixed(1)}%</TableCell>
                        <TableCell>
                          <Badge className={cn(anomalyStatusColors[anomaly.status])}>{anomaly.status}</Badge>
                        </TableCell>
                        <TableCell>{format(new Date(anomaly.detected_at), 'MMM dd, HH:mm')}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedAnomaly(anomaly); }}><Eye className="h-4 w-4" /></Button>
                            {anomaly.status === 'new' && (
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); updateAnomalyStatus(anomaly.id, 'investigating'); }}>
                                <Search className="h-4 w-4" />
                              </Button>
                            )}
                            {anomaly.status === 'investigating' && (
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); updateAnomalyStatus(anomaly.id, 'resolved'); }}>
                                <CheckCircle className="h-4 w-4 text-emerald-600" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cohorts" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Cohort Analyses ({cohorts.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cohort</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Size</TableHead>
                      <TableHead>Retention (Period 1)</TableHead>
                      <TableHead>Retention (Period 3)</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cohorts.map(cohort => (
                      <TableRow key={cohort.id} onClick={() => setSelectedCohort(cohort)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{cohort.name}</TableCell>
                        <TableCell><Badge variant="outline">{cohort.type}</Badge></TableCell>
                        <TableCell>
                          {format(new Date(cohort.start_date), 'MMM dd, yyyy')}
                          {cohort.end_date && ` - ${format(new Date(cohort.end_date), 'MMM dd, yyyy')}`}
                        </TableCell>
                        <TableCell>
                          <Badge className={cn(cohortStatusColors[cohort.status])}>{cohort.status}</Badge>
                        </TableCell>
                        <TableCell>{cohort.cohort_size}</TableCell>
                        <TableCell>
                          {cohort.retention_rates[0] !== undefined && (
                            <div className="flex items-center gap-2">
                              <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-emerald-500" style={{ width: `${cohort.retention_rates[0] * 100}%` }} />
                              </div>
                              <span className="text-sm font-mono">{(cohort.retention_rates[0] * 100).toFixed(1)}%</span>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          {cohort.retention_rates[2] !== undefined && (
                            <span className="font-mono">{(cohort.retention_rates[2] * 100).toFixed(1)}%</span>
                          )}
                        </TableCell>
                        <TableCell>{format(new Date(cohort.created_at), 'MMM dd, yyyy')}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedCohort(cohort); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="segments" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Segmentations ({segments.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {segments.map(segment => (
                    <SegmentCard key={segment.id} segment={segment} onClick={() => setSelectedSegment(segment)} />
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attributions" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Attribution Analyses ({attributions.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Attribution</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Model</TableHead>
                      <TableHead>Entity</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Touchpoints</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attributions.map(attr => (
                      <TableRow key={attr.id} onClick={() => setSelectedAttribution(attr)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{attr.name}</TableCell>
                        <TableCell><Badge variant="outline">{attr.type}</Badge></TableCell>
                        <TableCell><Badge variant="outline">{attr.model}</Badge></TableCell>
                        <TableCell>{attr.entity_type}: {attr.entity_id.slice(0, 8)}...</TableCell>
                        <TableCell>
                          <Badge variant={
                            attr.status === 'completed' ? 'default' :
                            attr.status === 'computing' ? 'secondary' : 'destructive'
                          }>{attr.status}</Badge>
                        </TableCell>
                        <TableCell>{attr.touchpoints.length}</TableCell>
                        <TableCell>{format(new Date(attr.created_at), 'MMM dd, yyyy')}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedAttribution(attr); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="optimizations" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Optimizations ({optimizations.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Optimization</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Objective</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Variables</TableHead>
                      <TableHead>Constraints</TableHead>
                      <TableHead>Optimal Value</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {optimizations.map(opt => (
                      <TableRow key={opt.id} onClick={() => setSelectedOptimization(opt)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{opt.name}</TableCell>
                        <TableCell><Badge variant="outline">{opt.type}</Badge></TableCell>
                        <TableCell><Badge variant="outline">{opt.method}</Badge></TableCell>
                        <TableCell><Badge variant="outline">{opt.objective.replace('_', ' ')}</Badge></TableCell>
                        <TableCell>
                          <Badge className={cn(optimizationStatusColors[opt.status])}>
                            {opt.status === 'solving' && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                            {opt.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{opt.variables}</TableCell>
                        <TableCell>{opt.constraints}</TableCell>
                        <TableCell>{opt.optimal_value !== undefined ? opt.optimal_value.toFixed(2) : '-'}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedOptimization(opt); }}><Eye className="h-4 w-4" /></Button>
                            {opt.status === 'completed' && (
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleScenarioAnalysis('optimization', opt.id); }}>
                                <BarChart className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {selectedForecast && (
        <ForecastDetailModal forecast={selectedForecast} onClose={() => setSelectedForecast(null)} onScenario={handleScenarioAnalysis} />
      )}
      {selectedAnomaly && (
        <AnomalyDetailModal anomaly={selectedAnomaly} onClose={() => setSelectedAnomaly(null)} onUpdateStatus={updateAnomalyStatus} />
      )}
      {selectedCohort && (
        <CohortDetailModal cohort={selectedCohort} onClose={() => setSelectedCohort(null)} />
      )}
      {selectedSegment && (
        <SegmentDetailModal segment={selectedSegment} onClose={() => setSelectedSegment(null)} />
      )}
      {selectedAttribution && (
        <AttributionDetailModal attribution={selectedAttribution} onClose={() => setSelectedAttribution(null)} />
      )}
      {selectedOptimization && (
        <OptimizationDetailModal optimization={selectedOptimization} onClose={() => setSelectedOptimization(null)} onScenario={handleScenarioAnalysis} />
      )}

      {showCreateModal && (
        <CreateModal type={createType} onClose={() => setShowCreateModal(false)} onSubmit={handleCreate} />
      )}
    </div>
  );
}

function SegmentCard({ segment, onClick }: { segment: Segmentation; onClick: () => void }) {
  return (
    <Card className="hover:shadow-lg transition-shadow cursor-pointer h-full" onClick={onClick}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h4 className="font-medium text-slate-900">{segment.name}</h4>
            <p className="text-xs text-slate-500">{segment.type} &bull; {segment.method}</p>
          </div>
          <Badge variant={
            segment.status === 'ready' ? 'default' :
            segment.status === 'training' ? 'secondary' : 'destructive'
          } className="text-xs">{segment.status}</Badge>
        </div>

        <div className="mb-3">
          <div className="flex items-center justify-between text-sm mb-1">
            <span>Segments</span>
            <span className="font-bold text-violet-600">{segment.n_segments}</span>
          </div>
          <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
            <div className="h-full bg-violet-600" style={{ width: `${Math.min(segment.n_segments * 10, 100)}%` }} />
          </div>
        </div>

        <div className="flex items-center gap-2 mb-3">
          <Badge variant="outline">{segment.type}</Badge>
          <Badge variant="outline">{segment.method}</Badge>
        </div>

        <div className="pt-3 border-t flex items-center justify-between">
          <span className="text-xs text-slate-500">{segment.segment_profiles.length} profiles</span>
        </div>
      </CardContent>
    </Card>
  );
}

function ForecastDetailModal({ forecast, onClose, onScenario }: { forecast: Forecast; onClose: () => void; onScenario: (type: string, id: string) => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{forecast.name}</h2>
            <p className="text-slate-500">{forecast.type} &bull; {forecast.method} &bull; {forecast.frequency}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="results">Results</TabsTrigger>
            <TabsTrigger value="scenarios">Scenarios</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Status" value={<Badge variant={
                forecast.status === 'ready' ? 'default' :
                forecast.status === 'training' ? 'secondary' : 'destructive'
              }>{forecast.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
              <StatCard label="Type" value={<Badge className={cn(typeColors[forecast.type])}>{forecast.type}</Badge>} icon={<TrendingUp className="h-5 w-5" />} />
              <StatCard label="Method" value={<Badge className={cn(methodColors[forecast.method])}>{forecast.method}</Badge>} icon={<Brain className="h-5 w-5" />} />
              <StatCard label="Horizon" value={`${forecast.horizon} periods`} icon={<Calendar className="h-5 w-5" />} />
            </div>

            {forecast.accuracy_mape !== undefined && (
              <Card>
                <CardHeader><CardTitle>Accuracy Metrics</CardTitle></CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-3">
                  <div className="p-4 bg-slate-50 rounded-lg">
                    <p className="text-sm text-slate-500">MAPE (Mean Absolute Percentage Error)</p>
                    <p className="text-3xl font-bold text-violet-600">{forecast.accuracy_mape.toFixed(2)}%</p>
                    <p className="text-xs text-slate-500 mt-1">Lower is better &lt; 10% excellent, 10-20% good, &gt; 20% needs improvement</p>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg">
                    <p className="text-sm text-slate-500">RMSE (Root Mean Square Error)</p>
                    <p className="text-3xl font-bold text-violet-600">{forecast.accuracy_rmse?.toFixed(2)}</p>
                    <p className="text-xs text-slate-500 mt-1">Lower is better &bull; In same units as target variable</p>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-lg">
                    <p className="text-sm text-slate-500">MAE (Mean Absolute Error)</p>
                    <p className="text-3xl font-bold text-violet-600">{forecast.accuracy_mae?.toFixed(2)}</p>
                    <p className="text-xs text-slate-500 mt-1">Lower is better &bull; In same units as target variable</p>
                  </div>
                </CardContent>
              </Card>
            )}

            {forecast.status === 'ready' && (
              <Card>
                <CardHeader className="flex items-center justify-between"><CardTitle>Actions</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  <Button className="w-full" onClick={() => onScenario('forecast', forecast.id)}>
                    <BarChart className="h-4 w-4 mr-2" /> Run Scenario Analysis
                  </Button>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="results">
            <p className="text-slate-500 text-center py-8">Forecast results with predictions would be displayed here</p>
          </TabsContent>

          <TabsContent value="scenarios">
            <p className="text-slate-500 text-center py-8">Scenario analysis results would be displayed here</p>
          </TabsContent>
        </Tabs>
      </div>
    </Modal>
  );
}

function AnomalyDetailModal({ anomaly, onClose, onUpdateStatus }: { anomaly: Anomaly; onClose: () => void; onUpdateStatus: (id: string, status: string) => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <h2 className="text-2xl font-bold">Anomaly #{anomaly.id.slice(0, 8)}</h2>
              <Badge className={cn(anomalySeverityColors[anomaly.severity])}>
                {anomaly.severity === 'critical' && <AlertTriangle className="h-3 w-3 mr-1" />}
                {anomaly.severity.toUpperCase()}
              </Badge>
            </div>
            <p className="text-slate-500">{anomaly.entity_type}: {anomaly.entity_id}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Type" value={anomaly.type} icon={<AlertTriangle className="h-5 w-5" />} />
          <StatCard label="Method" value={anomaly.detection_method} icon={<Brain className="h-5 w-5" />} />
          <StatCard label="Status" value={<Badge className={cn(anomalyStatusColors[anomaly.status])}>{anomaly.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Deviation" value={`${anomaly.deviation_pct.toFixed(1)}%`} icon={<TrendingUp className="h-5 w-5" />} color="text-red-600" />
        </div>

        <Card>
          <CardHeader><CardTitle>Values</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="p-4 bg-red-50 rounded-lg">
              <p className="text-sm text-red-600">Actual Value</p>
              <p className="text-2xl font-bold text-red-800">{anomaly.value.toFixed(2)}</p>
            </div>
            <div className="p-4 bg-emerald-50 rounded-lg">
              <p className="text-sm text-emerald-600">Expected Value</p>
              <p className="text-2xl font-bold text-emerald-800">{anomaly.expected_value.toFixed(2)}</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg">
              <p className="text-sm text-amber-600">Deviation</p>
              <p className="text-2xl font-bold text-amber-800">{anomaly.deviation_pct.toFixed(1)}%</p>
            </div>
            <div className="p-4 bg-blue-50 rounded-lg">
              <p className="text-sm text-blue-600">Detected</p>
              <p className="text-lg font-bold text-blue-800">{format(new Date(anomaly.detected_at), 'MMM dd, HH:mm')}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Status</CardTitle>
            <Badge className={cn(anomalyStatusColors[anomaly.status])}>{anomaly.status}</Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex gap-2">
              {['new', 'investigating', 'resolved', 'false_positive', 'ignored'].map(s => (
                <Button
                  key={s}
                  variant={anomaly.status === s ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => onUpdateStatus(anomaly.id, s)}
                >
                  {s.charAt(0).toUpperCase() + s.slice(1).replace('_', ' ')}
                </Button>
              ))}
            </div>
            {anomaly.resolution_notes && (
              <div className="p-4 bg-slate-50 rounded-lg">
                <p className="font-medium">Resolution Notes</p>
                <p className="text-sm text-slate-600 mt-1">{anomaly.resolution_notes}</p>
              </div>
            )}
            {anomaly.assigned_to && (
              <p className="text-sm text-slate-500">Assigned to: {anomaly.assigned_to}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function CohortDetailModal({ cohort, onClose }: { cohort: Cohort; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{cohort.name}</h2>
            <p className="text-slate-500">{cohort.type} &bull; {format(new Date(cohort.start_date), 'MMM dd, yyyy')}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(cohortStatusColors[cohort.status])}>{cohort.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Type" value={cohort.type} icon={<Users className="h-5 w-5" />} />
          <StatCard label="Size" value={cohort.cohort_size} icon={<Users className="h-5 w-5" />} />
          <StatCard label="Periods" value={cohort.retention_rates.length} icon={<Calendar className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Retention Curve</CardTitle></CardHeader>
          <CardContent>
            <div className="h-64 flex items-end justify-around p-4">
              {cohort.retention_rates.map((rate, i) => (
                <div key={i} className="flex flex-col items-center" style={{ width: `${100 / cohort.retention_rates.length}%` }}>
                  <div
                    className="bg-violet-600 rounded-t transition-all duration-300"
                    style={{
                      width: '40px',
                      height: `${rate * 100}%`,
                      minHeight: '4px'
                    }}
                  />
                  <span className="text-xs text-slate-500 mt-1">P{i + 1}</span>
                  <span className="text-xs font-mono text-violet-600">{(rate * 100).toFixed(1)}%</span>
                </div>
              ))}
            </div>
            <div className="mt-4 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Period</TableHead>
                    <TableHead>Retention Rate</TableHead>
                    <TableHead>Retained Users</TableHead>
                    <TableHead>Churned Users</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cohort.retention_rates.map((rate, i) => (
                    <TableRow key={i}>
                      <TableCell>Period {i + 1}</TableCell>
                      <TableCell className="font-mono">{(rate * 100).toFixed(1)}%</TableCell>
                      <TableCell>{Math.round(cohort.cohort_size * rate)}</TableCell>
                      <TableCell className="text-red-600">{cohort.cohort_size - Math.round(cohort.cohort_size * rate)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function SegmentDetailModal({ segment, onClose }: { segment: Segmentation; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{segment.name}</h2>
            <p className="text-slate-500">{segment.type} &bull; {segment.method} &bull; {segment.n_segments} segments</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge variant={
            segment.status === 'ready' ? 'default' :
            segment.status === 'training' ? 'secondary' : 'destructive'
          }>{segment.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Type" value={segment.type} icon={<Package className="h-5 w-5" />} />
          <StatCard label="Method" value={segment.method} icon={<Brain className="h-5 w-5" />} />
          <StatCard label="Segments" value={segment.n_segments} icon={<Users className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Segment Profiles</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Segment</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Size</TableHead>
                  <TableHead>Percentage</TableHead>
                  <TableHead>Key Characteristics</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {segment.segment_profiles.map((profile, i) => (
                  <TableRow key={i}>
                    <TableCell>{profile.segment_id}</TableCell>
                    <TableCell className="font-medium">{profile.name}</TableCell>
                    <TableCell>{profile.size}</TableCell>
                    <TableCell className="font-mono">{(profile.percentage * 100).toFixed(1)}%</TableCell>
                    <TableCell className="text-sm max-w-xs">
                      {Object.entries(profile.characteristics).slice(0, 3).map(([k, v]) => (
                        <Badge key={k} variant="outline" className="text-xs mr-1">{k}: {String(v).slice(0, 20)}</Badge>
                      ))}
                      {Object.keys(profile.characteristics).length > 3 && <Badge variant="outline" className="text-xs">+{Object.keys(profile.characteristics).length - 3}</Badge>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function AttributionDetailModal({ attribution, onClose }: { attribution: Attribution; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{attribution.name}</h2>
            <p className="text-slate-500">{attribution.type} &bull; {attribution.model}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge variant={
            attribution.status === 'completed' ? 'default' :
            attribution.status === 'computing' ? 'secondary' : 'destructive'
          }>{attribution.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Type" value={attribution.type} icon={<Shield className="h-5 w-5" />} />
          <StatCard label="Model" value={attribution.model} icon={<Brain className="h-5 w-5" />} />
          <StatCard label="Touchpoints" value={attribution.touchpoints.length} icon={<Zap className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Touchpoint Attribution</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Channel</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Weight</TableHead>
                  <TableHead>Attributed Value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attribution.touchpoints.map((tp, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{tp.channel}</TableCell>
                    <TableCell>{tp.touchpoint_type}</TableCell>
                    <TableCell>{format(new Date(tp.timestamp), 'MMM dd, HH:mm')}</TableCell>
                    <TableCell className="font-mono">{(tp.weight * 100).toFixed(1)}%</TableCell>
                    <TableCell className="font-mono font-bold">{tp.attributed_value.toFixed(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function OptimizationDetailModal({ optimization, onClose, onScenario }: { optimization: Optimization; onClose: () => void; onScenario: (type: string, id: string) => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{optimization.name}</h2>
            <p className="text-slate-500">{optimization.type} &bull; {optimization.method} &bull; {optimization.objective.replace('_', ' ')}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(optimizationStatusColors[optimization.status])}>{optimization.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Type" value={optimization.type} icon={<Target className="h-5 w-5" />} />
          <StatCard label="Variables" value={optimization.variables} icon={<Wrench className="h-5 w-5" />} />
          <StatCard label="Constraints" value={optimization.constraints} icon={<Shield className="h-5 w-5" />} />
        </div>

        {optimization.optimal_value !== undefined && (
          <Card className="border-emerald-200 bg-emerald-50">
            <CardHeader><CardTitle className="text-emerald-700">Optimal Solution Found</CardTitle></CardHeader>
            <CardContent className="text-center">
              <p className="text-4xl font-bold text-emerald-600">{optimization.optimal_value.toFixed(2)}</p>
              <p className="text-emerald-600">Optimal objective value</p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="flex items-center justify-between"><CardTitle>Configuration</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="font-medium">Method</p>
              <p className="text-sm text-slate-600">{optimization.method}</p>
            </div>
            <div>
              <p className="font-medium">Objective</p>
              <p className="text-sm text-slate-600">{optimization.objective.replace('_', ' ')}</p>
            </div>
          </CardContent>
        </Card>

        {optimization.status === 'completed' && (
          <Card>
            <CardHeader className="flex items-center justify-between"><CardTitle>Actions</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Button className="w-full" onClick={() => onScenario('optimization', optimization.id)}>
                <BarChart className="h-4 w-4 mr-2" /> Run Scenario Analysis
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </Modal>
  );
}

function CreateModal({ type, onClose, onSubmit }: { type: string; onClose: () => void; onSubmit: (data: any) => void }) {
  const [formData, setFormData] = useState<any>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await onSubmit(formData);
    setSubmitting(false);
  };

  const fields: Record<string, any[]> = {
    forecast: [
      { name: 'name', label: 'Forecast Name', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['demand', 'price', 'supplier_performance', 'inventory', 'spend', 'custom'], required: true },
      { name: 'method', label: 'Method', type: 'select', options: ['arima', 'prophet', 'lstm', 'xgboost', 'linear_regression', 'moving_average', 'exponential_smoothing', 'custom'], required: true },
      { name: 'frequency', label: 'Frequency', type: 'select', options: ['daily', 'weekly', 'monthly', 'quarterly', 'yearly'], required: true },
      { name: 'horizon', label: 'Horizon (periods)', type: 'number', required: true, default: 30 },
      { name: 'training_data', label: 'Training Data (JSON)', type: 'textarea', required: true, placeholder: '{"entity_ids": [], "date_column": "date", "target_column": "value"}' },
    ],
    anomaly: [
      { name: 'entity_type', label: 'Entity Type', type: 'text', required: true },
      { name: 'entity_id', label: 'Entity ID', type: 'text', required: true },
      { name: 'method', label: 'Detection Method', type: 'select', options: ['statistical', 'ml_based', 'rule_based', 'hybrid'], required: true },
      { name: 'config', label: 'Configuration (JSON)', type: 'textarea', required: true, placeholder: '{"window_size": 30, "threshold": 3, "seasonal_period": 7}' },
    ],
    cohort: [
      { name: 'name', label: 'Cohort Name', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['acquisition', 'retention', 'revenue', 'behavioral', 'supplier', 'product'], required: true },
      { name: 'start_date', label: 'Start Date', type: 'date', required: true },
      { name: 'end_date', label: 'End Date (optional)', type: 'date' },
    ],
    segment: [
      { name: 'name', label: 'Segmentation Name', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['customer', 'supplier', 'product', 'transaction', 'spend', 'risk'], required: true },
      { name: 'method', label: 'Method', type: 'select', options: ['kmeans', 'dbscan', 'hierarchical', 'gmm', 'rfm', 'custom'], required: true },
      { name: 'features', label: 'Features (JSON)', type: 'textarea', required: true, placeholder: '["feature1", "feature2", "feature3"]' },
      { name: 'method_config', label: 'Method Config (JSON)', type: 'textarea', required: true, placeholder: '{"n_clusters": 5, "random_state": 42}' },
    ],
    attribution: [
      { name: 'name', label: 'Attribution Name', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['marketing', 'sales', 'procurement', 'supplier', 'channel', 'campaign'], required: true },
      { name: 'model', label: 'Model', type: 'select', options: ['first_touch', 'last_touch', 'linear', 'time_decay', 'position_based', 'data_driven', 'custom'], required: true },
      { name: 'entity_type', label: 'Entity Type', type: 'text', required: true },
      { name: 'entity_id', label: 'Entity ID', type: 'text', required: true },
      { name: 'start_date', label: 'Start Date', type: 'date', required: true },
      { name: 'end_date', label: 'End Date', type: 'date', required: true },
      { name: 'touchpoints', label: 'Touchpoints (JSON)', type: 'textarea', required: true, placeholder: '[{"channel": "email", "type": "click", "timestamp": "2024-01-01", "value": 100}]' },
    ],
    optimization: [
      { name: 'name', label: 'Optimization Name', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['inventory', 'procurement', 'logistics', 'supplier_selection', 'pricing', 'production', 'custom'], required: true },
      { name: 'method', label: 'Method', type: 'select', options: ['linear_programming', 'integer_programming', 'genetic_algorithm', 'simulated_annealing', 'gradient_descent', 'reinforcement_learning'], required: true },
      { name: 'objective', label: 'Objective', type: 'select', options: ['minimize_cost', 'maximize_profit', 'minimize_time', 'maximize_service_level', 'minimize_risk', 'maximize_sustainability', 'custom'], required: true },
      { name: 'variables', label: 'Variables (JSON)', type: 'textarea', required: true, placeholder: '[{"name": "x1", "type": "continuous", "bounds": [0, 100]}]' },
      { name: 'constraints', label: 'Constraints (JSON)', type: 'textarea', required: true, placeholder: '[{"expression": "x1 + x2 <= 100", "type": "inequality"}]' },
      { name: 'parameters', label: 'Parameters (JSON)', type: 'textarea', required: true, placeholder: '{"population_size": 100, "generations": 50}' },
    ],
  };

  const typeFields = fields[type] || [];

  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[80vh] overflow-y-auto">
        <h2 className="text-xl font-bold">Create {type.charAt(0).toUpperCase() + type.slice(1)}</h2>
        {typeFields.map(field => (
          <div key={field.name} className="space-y-1">
            <label className="block text-sm font-medium">{field.label}{field.required && <span className="text-red-500 ml-1">*</span>}</label>
            {field.type === 'select' ? (
              <Select value={formData[field.name] || field.default || ''} onValueChange={v => setFormData({...formData, [field.name]: v})}>
                <SelectTrigger><SelectValue placeholder={field.placeholder || `Select ${field.label}`} /></SelectTrigger>
                <SelectContent>
                  {field.options?.map((opt: string) => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : field.type === 'textarea' ? (
              <Textarea value={formData[field.name] || ''} onChange={e => setFormData({...formData, [field.name]: e.target.value})} rows={4} placeholder={field.placeholder} />
            ) : (
              <Input type={field.type || 'text'} value={formData[field.name] || field.default || ''} onChange={e => setFormData({...formData, [field.name]: e.target.value})} placeholder={field.placeholder} />
            )}
          </div>
        ))}
        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button type="submit" disabled={submitting}>{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: string | number | React.ReactNode; icon: React.ReactNode; color?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">{label}</p>
            <p className={`text-2xl font-bold ${color || 'text-slate-900'}`}>{typeof value === 'string' || typeof value === 'number' ? value : ''}</p>
            {typeof value === 'object' && value}
          </div>
          <div className="p-2 bg-violet-100 rounded-lg">{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}

async function updateAnomalyStatus(id: string, status: string) {
  try {
    await apiPut(`/private/advanced-analytics/anomalies/${id}/status`, {
      status,
      assigned_to: 'current_user',
    });
  } catch (error) {
    console.error('Failed to update status:', error);
  }
}

import { Textarea } from '@/components/ui/textarea';
import { apiPut } from '@/lib/api';
import { Loader2 } from 'lucide-react';
