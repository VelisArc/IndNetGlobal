'use client';

import { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, subDays, addDays, differenceInDays } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';

import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Target,
  DollarSign,
  Package,
  Brain,
  Zap,
  Eye,
  Settings,
  Plus,
  Download,
  Filter,
  RefreshCw,
  AlertCircle,
  CheckCircle,
  XCircle,
  Clock,
  BarChart3,
  LineChart as LineChartIcon,
  PieChart,
  Bell,
} from '@/components/icons/lucide-fallback';

import { sonner } from '@/components/sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

// Types
interface DemandForecast {
  id: string;
  product_id: string;
  product?: { name: string; sku: string };
  warehouse_id?: string;
  forecast_date: string;
  predicted_demand: number;
  lower_bound?: number;
  upper_bound?: number;
  mape?: number;
  bias?: number;
  granularity: string;
  horizon_days: number;
  created_at: string;
}

interface SpendPrediction {
  id: string;
  category_id?: string;
  prediction_period: string;
  predicted_spend: number;
  lower_bound?: number;
  upper_bound?: number;
  mape?: number;
  breakdown?: Record<string, number>;
  created_at: string;
}

interface AnomalyDetection {
  id: string;
  entity_type: string;
  entity_id: string;
  anomaly_type: string;
  severity: string;
  anomaly_score: number;
  threshold: number;
  status: string;
  detected_at: string;
  assigned_to?: string;
  resolution_notes?: string;
}

interface PriceOptimizationRecommendation {
  id: string;
  product_id: string;
  product?: { name: string; sku: string };
  current_price: number;
  recommended_price: number;
  expected_volume_change_pct?: number;
  expected_revenue_change_pct?: number;
  price_elasticity: { elasticity: number; confidence: number };
  status: string;
  created_at: string;
}

interface SupplierRiskPrediction {
  id: string;
  supplier_id: string;
  supplier?: { name: string };
  risk_score: number;
  risk_level: string;
  risk_factors: Record<string, number>;
  valid_until: string;
  created_at: string;
}

interface InventoryOptimizationRecommendation {
  id: string;
  product_id: string;
  product?: { name: string; sku: string };
  warehouse_id: string;
  recommendation_type: string;
  current_value: number;
  recommended_value: number;
  expected_cost_savings?: number;
  service_level_target?: number;
  status: string;
  created_at: string;
}

interface WhatIfScenario {
  id: string;
  name: string;
  scenario_type: string;
  simulation_results: {
    baseResult: number;
    scenarioResult: number;
    difference: number;
    percentChange: number;
    sensitivity: Record<string, number>;
  };
  created_at: string;
}

interface PredictiveAlert {
  id: string;
  alert_type: string;
  entity_type: string;
  entity_id: string;
  severity: string;
  title: string;
  message: string;
  status: string;
  created_at: string;
}

interface PredictiveModel {
  id: string;
  name: string;
  model_type: string;
  framework: string;
  status: string;
  evaluation_metrics?: Record<string, number>;
  created_at: string;
}

// API functions
const fetchModels = (orgId: string) => api.get(`/private/predictive-analytics/models?organizationId=${orgId}`);
const fetchDemandForecasts = (orgId: string, params?: Record<string, string>) => {
  const query = new URLSearchParams({ organizationId: orgId, ...params });
  return api.get(`/private/predictive-analytics/forecasts/demand?${query}`);
};
const fetchSpendPredictions = (orgId: string) => api.get(`/private/predictive-analytics/predictions/spend?organizationId=${orgId}`);
const fetchAnomalies = (orgId: string, params?: Record<string, string>) => {
  const query = new URLSearchParams({ organizationId: orgId, ...params });
  return api.get(`/private/predictive-analytics/anomalies?${query}`);
};
const fetchPriceOptimizations = (orgId: string, params?: Record<string, string>) => {
  const query = new URLSearchParams({ organizationId: orgId, ...params });
  return api.get(`/private/predictive-analytics/optimization/price?${query}`);
};
const fetchSupplierRisks = (orgId: string, params?: Record<string, string>) => {
  const query = new URLSearchParams({ organizationId: orgId, ...params });
  return api.get(`/private/predictive-analytics/risk/supplier?${query}`);
};
const fetchInventoryOptimizations = (orgId: string, params?: Record<string, string>) => {
  const query = new URLSearchParams({ organizationId: orgId, ...params });
  return api.get(`/private/predictive-analytics/optimization/inventory?${query}`);
};
const fetchWhatIfScenarios = (orgId: string) => api.get(`/private/predictive-analytics/scenarios?organizationId=${orgId}`);
const fetchAlerts = (orgId: string, params?: Record<string, string>) => {
  const query = new URLSearchParams({ organizationId: orgId, ...params });
  return api.get(`/private/predictive-analytics/alerts?${query}`);
};

const generateDemandForecast = (orgId: string, userId: string, data: any) =>
  api.post(`/private/predictive-analytics/forecasts/demand?organizationId=${orgId}&userId=${userId}`, data);
const detectAnomalies = (orgId: string, userId: string, data: any) =>
  api.post(`/private/predictive-analytics/anomalies/detect?organizationId=${orgId}&userId=${userId}`, data);
const optimizePrice = (orgId: string, userId: string, data: any) =>
  api.post(`/private/predictive-analytics/optimization/price?organizationId=${orgId}&userId=${userId}`, data);
const calculateSupplierRisk = (orgId: string, userId: string, data: any) =>
  api.post(`/private/predictive-analytics/risk/supplier?organizationId=${orgId}&userId=${userId}`, data);
const calculateSafetyStock = (orgId: string, userId: string, data: any) =>
  api.post(`/private/predictive-analytics/optimization/inventory/safety-stock?organizationId=${orgId}&userId=${userId}`, data);
const runWhatIfScenario = (orgId: string, userId: string, data: any) =>
  api.post(`/private/predictive-analytics/scenarios?organizationId=${orgId}&userId=${userId}`, data);
const acknowledgeAlert = (orgId: string, alertId: string, userId: string) =>
  api.put(`/private/predictive-analytics/alerts/${alertId}/acknowledge?organizationId=${orgId}&userId=${userId}`);
const resolveAlert = (orgId: string, alertId: string, userId: string) =>
  api.put(`/private/predictive-analytics/alerts/${alertId}/resolve?organizationId=${orgId}&userId=${userId}`);
const updateAnomalyStatus = (orgId: string, anomalyId: string, userId: string, status: string, notes?: string) =>
  api.put(`/private/predictive-analytics/anomalies/${anomalyId}/status?organizationId=${orgId}&userId=${userId}`, { status, resolution_notes: notes });
const approvePriceRecommendation = (orgId: string, recId: string, userId: string, notes?: string) =>
  api.put(`/private/predictive-analytics/optimization/price/${recId}/approve?organizationId=${orgId}&userId=${userId}`, { notes });

// Helper components
const StatCard = ({ title, value, change, icon: Icon, trend }: { title: string; value: string | number; change?: string; icon: React.ComponentType<{ className?: string }>; trend?: 'up' | 'down' | 'neutral' }) => (
  <Card>
    <CardContent className="p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="text-2xl font-bold mt-1">{value}</p>
          {change && (
            <p className={`text-sm mt-1 flex items-center gap-1 ${trend === 'up' ? 'text-green-600' : trend === 'down' ? 'text-red-600' : 'text-muted-foreground'}`}>
              <TrendingUp className="h-3 w-3" /> {change}
            </p>
          )}
        </div>
        <div className="p-3 bg-primary/10 rounded-lg text-primary">
          <Icon className="h-6 w-6" />
        </div>
      </div>
    </CardContent>
  </Card>
);

const StatusBadge = ({ status }: { status: string }) => {
  const statusConfig: Record<string, { className: string; icon: React.ComponentType<{ className?: string }> }> = {
    active: { className: 'bg-green-100 text-green-800', icon: CheckCircle },
    pending: { className: 'bg-yellow-100 text-yellow-800', icon: Clock },
    acknowledged: { className: 'bg-blue-100 text-blue-800', icon: Eye },
    resolved: { className: 'bg-green-100 text-green-800', icon: CheckCircle },
    dismissed: { className: 'bg-gray-100 text-gray-800', icon: XCircle },
    open: { className: 'bg-red-100 text-red-800', icon: AlertCircle },
    investigating: { className: 'bg-blue-100 text-blue-800', icon: Zap },
    suppressed: { className: 'bg-gray-100 text-gray-800', icon: XCircle },
    false_positive: { className: 'bg-gray-100 text-gray-800', icon: XCircle },
    approved: { className: 'bg-green-100 text-green-800', icon: CheckCircle },
    rejected: { className: 'bg-red-100 text-red-800', icon: XCircle },
    implemented: { className: 'bg-blue-100 text-blue-800', icon: CheckCircle },
    expired: { className: 'bg-gray-100 text-gray-800', icon: Clock },
    trained: { className: 'bg-green-100 text-green-800', icon: CheckCircle },
    deployed: { className: 'bg-blue-100 text-blue-800', icon: Zap },
    training: { className: 'bg-yellow-100 text-yellow-800', icon: Clock },
    draft: { className: 'bg-gray-100 text-gray-800', icon: Clock },
    failed: { className: 'bg-red-100 text-red-800', icon: XCircle },
  };

  const config = statusConfig[status] || { className: 'bg-gray-100 text-gray-800', icon: Clock };
  const Icon = config.icon;

  return (
    <Badge className={`${config.className} gap-1`} variant="default">
      <Icon className="h-3 w-3" />
      {status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' ')}
    </Badge>
  );
};

const SeverityBadge = ({ severity }: { severity: string }) => {
  const config: Record<string, { className: string; icon: React.ComponentType<{ className?: string }> }> = {
    critical: { className: 'bg-red-100 text-red-800', icon: AlertTriangle },
    high: { className: 'bg-orange-100 text-orange-800', icon: AlertCircle },
    medium: { className: 'bg-yellow-100 text-yellow-800', icon: AlertTriangle },
    low: { className: 'bg-green-100 text-green-800', icon: CheckCircle },
  };

  const c = config[severity] || config.medium;
  const Icon = c.icon;

  return (
    <Badge className={`${c.className} gap-1`} variant="default">
      <Icon className="h-3 w-3" />
      {severity.charAt(0).toUpperCase() + severity.slice(1)}
    </Badge>
  );
};

// Main page component
export default function PredictiveAnalyticsPage() {
  const { user, organization } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('overview');
  const [filters, setFilters] = useState({ status: '', severity: '', entity_type: '' });
  const [dialogOpen, setDialogOpen] = useState<{ type: string; data?: any } | null>(null);
  const [forecastParams, setForecastParams] = useState({ product_id: '', warehouse_id: '', horizon_days: 30 });
  const [anomalyParams, setAnomalyParams] = useState({ entity_type: '', entity_id: '', method: 'zscore', threshold: 3 });
  const [priceOptParams, setPriceOptParams] = useState({ product_id: '', price_history: [] as any[] });
  const [supplierRiskParams, setSupplierRiskParams] = useState({ supplier_id: '', deliveryRisk: 50, qualityRisk: 50, financialRisk: 50, complianceRisk: 50, operationalRisk: 50, reputationalRisk: 50, concentrationRisk: 50 });
  const [safetyStockParams, setSafetyStockParams] = useState({ product_id: '', warehouse_id: '', lead_time_days: 7, lead_time_std_dev: 2, service_level: 0.95 });
  const [scenarioParams, setScenarioParams] = useState({ name: '', scenario_type: 'inventory_cost', base_params: {}, scenario_params: {} });

  const orgId = organization?.id;
  const userId = user?.id;

  // Fetch data
  const { data: modelsData, isLoading: modelsLoading } = useQuery({
    queryKey: ['predictive-models', orgId],
    queryFn: () => fetchModels(orgId!),
    enabled: !!orgId,
  });

  const { data: demandForecastsData, isLoading: forecastsLoading } = useQuery({
    queryKey: ['demand-forecasts', orgId, filters],
    queryFn: () => fetchDemandForecasts(orgId!, { limit: '50', ...filters }),
    enabled: !!orgId,
  });

  const { data: anomaliesData, isLoading: anomaliesLoading } = useQuery({
    queryKey: ['anomalies', orgId, filters],
    queryFn: () => fetchAnomalies(orgId!, { limit: '50', ...filters }),
    enabled: !!orgId,
  });

  const { data: priceOptsData, isLoading: priceOptsLoading } = useQuery({
    queryKey: ['price-optimizations', orgId, filters],
    queryFn: () => fetchPriceOptimizations(orgId!, { limit: '50', ...filters }),
    enabled: !!orgId,
  });

  const { data: supplierRisksData, isLoading: supplierRisksLoading } = useQuery({
    queryKey: ['supplier-risks', orgId, filters],
    queryFn: () => fetchSupplierRisks(orgId!, { limit: '50', ...filters }),
    enabled: !!orgId,
  });

  const { data: inventoryOptsData, isLoading: inventoryOptsLoading } = useQuery({
    queryKey: ['inventory-optimizations', orgId, filters],
    queryFn: () => fetchInventoryOptimizations(orgId!, { limit: '50', ...filters }),
    enabled: !!orgId,
  });

  const { data: scenariosData, isLoading: scenariosLoading } = useQuery({
    queryKey: ['what-if-scenarios', orgId],
    queryFn: () => fetchWhatIfScenarios(orgId!),
    enabled: !!orgId,
  });

  const { data: alertsData, isLoading: alertsLoading } = useQuery({
    queryKey: ['predictive-alerts', orgId, filters],
    queryFn: () => fetchAlerts(orgId!, { limit: '20', status: 'active' }),
    enabled: !!orgId,
    refetchInterval: 30000,
  });

  // Mutations
  const generateForecastMutation = useMutation({
    mutationFn: (data: any) => generateDemandForecast(orgId!, userId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['demand-forecasts'] });
      sonner.success('Demand forecast generated successfully');
      setDialogOpen(null);
    },
    onError: (error: any) => sonner.error(error.response?.data?.message || 'Failed to generate forecast'),
  });

  const detectAnomaliesMutation = useMutation({
    mutationFn: (data: any) => detectAnomalies(orgId!, userId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['anomalies'] });
      queryClient.invalidateQueries({ queryKey: ['predictive-alerts'] });
      sonner.success('Anomaly detection completed');
      setDialogOpen(null);
    },
    onError: (error: any) => sonner.error(error.response?.data?.message || 'Failed to detect anomalies'),
  });

  const optimizePriceMutation = useMutation({
    mutationFn: (data: any) => optimizePrice(orgId!, userId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['price-optimizations'] });
      queryClient.invalidateQueries({ queryKey: ['predictive-alerts'] });
      sonner.success('Price optimization recommendation generated');
      setDialogOpen(null);
    },
    onError: (error: any) => sonner.error(error.response?.data?.message || 'Failed to optimize price'),
  });

  const calculateSupplierRiskMutation = useMutation({
    mutationFn: (data: any) => calculateSupplierRisk(orgId!, userId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-risks'] });
      queryClient.invalidateQueries({ queryKey: ['predictive-alerts'] });
      sonner.success('Supplier risk calculated');
      setDialogOpen(null);
    },
    onError: (error: any) => sonner.error(error.response?.data?.message || 'Failed to calculate risk'),
  });

  const calculateSafetyStockMutation = useMutation({
    mutationFn: (data: any) => calculateSafetyStock(orgId!, userId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-optimizations'] });
      sonner.success('Safety stock recommendation generated');
      setDialogOpen(null);
    },
    onError: (error: any) => sonner.error(error.response?.data?.message || 'Failed to calculate safety stock'),
  });

  const runScenarioMutation = useMutation({
    mutationFn: (data: any) => runWhatIfScenario(orgId!, userId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['what-if-scenarios'] });
      sonner.success('What-if scenario completed');
      setDialogOpen(null);
    },
    onError: (error: any) => sonner.error(error.response?.data?.message || 'Failed to run scenario'),
  });

  const acknowledgeAlertMutation = useMutation({
    mutationFn: (alertId: string) => acknowledgeAlert(orgId!, alertId, userId!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['predictive-alerts'] }),
  });

  const resolveAlertMutation = useMutation({
    mutationFn: (alertId: string) => resolveAlert(orgId!, alertId, userId!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['predictive-alerts'] }),
  });

  const updateAnomalyMutation = useMutation({
    mutationFn: ({ id, status, notes }: { id: string; status: string; notes?: string }) => updateAnomalyStatus(orgId!, id, userId!, status, notes),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['anomalies'] }),
  });

  const approvePriceMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes?: string }) => approvePriceRecommendation(orgId!, id, userId!, notes),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['price-optimizations'] }),
  });

  // Summary stats
  const totalModels = modelsData?.data?.length || 0;
  const deployedModels = modelsData?.data?.filter((m: PredictiveModel) => m.status === 'deployed').length || 0;
  const activeAnomalies = anomaliesData?.data?.filter((a: AnomalyDetection) => a.status === 'open').length || 0;
  const pendingPriceOpts = priceOptsData?.data?.filter((p: PriceOptimizationRecommendation) => p.status === 'pending').length || 0;
  const highRiskSuppliers = supplierRisksData?.data?.filter((s: SupplierRiskPrediction) => s.risk_level === 'high' || s.risk_level === 'critical').length || 0;
  const activeAlerts = alertsData?.data?.filter((a: PredictiveAlert) => a.status === 'active').length || 0;

  if (!orgId) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Card className="w-full max-w-md">
          <CardContent className="p-8 text-center">
            <Brain className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <h2 className="text-xl font-semibold mb-2">Predictive Analytics Platform</h2>
            <p className="text-muted-foreground">Select an organization to access predictive analytics capabilities.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

function renderDialogContent(type: string): React.ReactNode {
  switch (type) {
    case 'forecast':
      return (
        <div className="space-y-4">
          <div>
            <Label>Product ID</Label>
            <Input placeholder="Enter product ID" value={forecastParams.product_id} onChange={(e) => setForecastParams({...forecastParams, product_id: e.target.value})} required />
          </div>
          <div>
            <Label>Warehouse ID (optional)</Label>
            <Input placeholder="Enter warehouse ID" value={forecastParams.warehouse_id} onChange={(e) => setForecastParams({...forecastParams, warehouse_id: e.target.value})} />
          </div>
          <div>
            <Label>Forecast Horizon (days)</Label>
            <Input type="number" value={forecastParams.horizon_days} onChange={(e) => setForecastParams({...forecastParams, horizon_days: parseInt(e.target.value)})} min="1" max="365" />
          </div>
          <Alert className="border-blue-200 bg-blue-50">
            <AlertTitle>Info</AlertTitle>
            <AlertDescription>Uses Holt-Winters multiplicative seasonal forecasting with 95% confidence intervals. Requires at least 24 months of historical demand data.</AlertDescription>
          </Alert>
        </div>
      );
    case 'anomaly':
      return (
        <div className="space-y-4">
          <div>
            <Label>Entity Type</Label>
            <Select value={anomalyParams.entity_type} onValueChange={(v) => setAnomalyParams({...anomalyParams, entity_type: v})}>
              <SelectTrigger><SelectValue placeholder="Select entity type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="demand_forecast">Demand Forecast</SelectItem>
                <SelectItem value="spend">Spend</SelectItem>
                <SelectItem value="inventory_level">Inventory Level</SelectItem>
                <SelectItem value="supplier_performance">Supplier Performance</SelectItem>
                <SelectItem value="price">Price</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Entity ID</Label>
            <Input placeholder="Enter entity ID" value={anomalyParams.entity_id} onChange={(e) => setAnomalyParams({...anomalyParams, entity_id: e.target.value})} required />
          </div>
          <div>
            <Label>Detection Method</Label>
            <Select value={anomalyParams.method} onValueChange={(v) => setAnomalyParams({...anomalyParams, method: v})}>
              <SelectTrigger><SelectValue placeholder="Select method" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="zscore">Z-Score (Statistical)</SelectItem>
                <SelectItem value="iqr">IQR (Interquartile Range)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Threshold</Label>
            <Input type="number" step="0.1" value={anomalyParams.threshold} onChange={(e) => setAnomalyParams({...anomalyParams, threshold: parseFloat(e.target.value)})} min="1" max="5" />
          </div>
        </div>
      );
    case 'price-opt':
      return (
        <div className="space-y-4">
          <div>
            <Label>Product ID</Label>
            <Input placeholder="Enter product ID" value={priceOptParams.product_id} onChange={(e) => setPriceOptParams({...priceOptParams, product_id: e.target.value})} required />
          </div>
          <div>
            <Label>Price History (JSON array)</Label>
            <Textarea placeholder='[{"price": 100, "quantity": 1000, "timestamp": "2024-01-01"}, ...]' value={JSON.stringify(priceOptParams.price_history, null, 2)} onChange={(e) => setPriceOptParams({...priceOptParams, price_history: JSON.parse(e.target.value || '[]')})} rows={6} />
          </div>
          <Alert className="border-blue-200 bg-blue-50">
            <AlertTitle>Minimum 3 data points required</AlertTitle>
            <AlertDescription>Provide historical price and quantity pairs with timestamps. The system calculates price elasticity and recommends optimal pricing.</AlertDescription>
          </Alert>
        </div>
      );
    case 'supplier-risk':
      return (
        <div className="space-y-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label>Supplier ID</Label>
            <Input placeholder="Enter supplier ID" value={supplierRiskParams.supplier_id} onChange={(e) => setSupplierRiskParams({...supplierRiskParams, supplier_id: e.target.value})} required />
          </div>
          <RiskSlider label="Delivery Risk" value={supplierRiskParams.deliveryRisk} onChange={(v) => setSupplierRiskParams({...supplierRiskParams, deliveryRisk: v})} />
          <RiskSlider label="Quality Risk" value={supplierRiskParams.qualityRisk} onChange={(v) => setSupplierRiskParams({...supplierRiskParams, qualityRisk: v})} />
          <RiskSlider label="Financial Risk" value={supplierRiskParams.financialRisk} onChange={(v) => setSupplierRiskParams({...supplierRiskParams, financialRisk: v})} />
          <RiskSlider label="Compliance Risk" value={supplierRiskParams.complianceRisk} onChange={(v) => setSupplierRiskParams({...supplierRiskParams, complianceRisk: v})} />
          <RiskSlider label="Operational Risk" value={supplierRiskParams.operationalRisk} onChange={(v) => setSupplierRiskParams({...supplierRiskParams, operationalRisk: v})} />
          <RiskSlider label="Reputational Risk" value={supplierRiskParams.reputationalRisk} onChange={(v) => setSupplierRiskParams({...supplierRiskParams, reputationalRisk: v})} />
          <RiskSlider label="Concentration Risk" value={supplierRiskParams.concentrationRisk} onChange={(v) => setSupplierRiskParams({...supplierRiskParams, concentrationRisk: v})} />
        </div>
      );
    case 'safety-stock':
      return (
        <div className="space-y-4">
          <div>
            <Label>Product ID</Label>
            <Input placeholder="Enter product ID" value={safetyStockParams.product_id} onChange={(e) => setSafetyStockParams({...safetyStockParams, product_id: e.target.value})} required />
          </div>
          <div>
            <Label>Warehouse ID</Label>
            <Input placeholder="Enter warehouse ID" value={safetyStockParams.warehouse_id} onChange={(e) => setSafetyStockParams({...safetyStockParams, warehouse_id: e.target.value})} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Lead Time (days)</Label>
              <Input type="number" value={safetyStockParams.lead_time_days} onChange={(e) => setSafetyStockParams({...safetyStockParams, lead_time_days: parseInt(e.target.value)})} min="1" />
            </div>
            <div>
              <Label>Lead Time Std Dev</Label>
              <Input type="number" step="0.1" value={safetyStockParams.lead_time_std_dev} onChange={(e) => setSafetyStockParams({...safetyStockParams, lead_time_std_dev: parseFloat(e.target.value)})} min="0" />
            </div>
          </div>
          <div>
            <Label>Service Level</Label>
            <Select value={safetyStockParams.service_level.toString()} onValueChange={(v) => setSafetyStockParams({...safetyStockParams, service_level: parseFloat(v)})}>
              <SelectTrigger><SelectValue placeholder="Select service level" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="0.90">90%</SelectItem>
                <SelectItem value="0.95">95%</SelectItem>
                <SelectItem value="0.975">97.5%</SelectItem>
                <SelectItem value="0.99">99%</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      );
    case 'what-if':
      return (
        <div className="space-y-4">
          <div>
            <Label>Scenario Name</Label>
            <Input placeholder="Enter scenario name" value={scenarioParams.name} onChange={(e) => setScenarioParams({...scenarioParams, name: e.target.value})} required />
          </div>
          <div>
            <Label>Scenario Type</Label>
            <Select value={scenarioParams.scenario_type} onValueChange={(v) => setScenarioParams({...scenarioParams, scenario_type: v})}>
              <SelectTrigger><SelectValue placeholder="Select scenario type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="inventory_cost">Inventory Cost Optimization</SelectItem>
                <SelectItem value="revenue_impact">Revenue Impact</SelectItem>
                <SelectItem value="supplier_risk_cost">Supplier Risk Cost</SelectItem>
                <SelectItem value="working_capital">Working Capital</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Base Parameters (JSON)</Label>
            <Textarea placeholder='{"avg_inventory": 1000, "holding_cost": 2, "annual_demand": 10000, "order_qty": 500, "ordering_cost": 50}' value={JSON.stringify(scenarioParams.base_params, null, 2)} onChange={(e) => setScenarioParams({...scenarioParams, base_params: JSON.parse(e.target.value || '{}')})} rows={4} />
          </div>
          <div>
            <Label>Scenario Parameters (JSON)</Label>
            <Textarea placeholder='{"avg_inventory": 800, "order_qty": 600}' value={JSON.stringify(scenarioParams.scenario_params, null, 2)} onChange={(e) => setScenarioParams({...scenarioParams, scenario_params: JSON.parse(e.target.value || '{}')})} rows={3} />
          </div>
        </div>
      );
    case 'create-model':
      return (
        <div className="space-y-4">
          <div>
            <Label>Model Name</Label>
            <Input placeholder="Enter model name" />
          </div>
          <div>
            <Label>Model Type</Label>
            <Select>
              <SelectTrigger><SelectValue placeholder="Select model type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="demand_forecasting">Demand Forecasting</SelectItem>
                <SelectItem value="spend_prediction">Spend Prediction</SelectItem>
                <SelectItem value="supplier_risk">Supplier Risk</SelectItem>
                <SelectItem value="anomaly_detection">Anomaly Detection</SelectItem>
                <SelectItem value="price_optimization">Price Optimization</SelectItem>
                <SelectItem value="lead_time_prediction">Lead Time Prediction</SelectItem>
                <SelectItem value="inventory_optimization">Inventory Optimization</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Framework</Label>
            <Select>
              <SelectTrigger><SelectValue placeholder="Select framework" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pytorch">PyTorch</SelectItem>
                <SelectItem value="tensorflow">TensorFlow</SelectItem>
                <SelectItem value="scikit_learn">Scikit-Learn</SelectItem>
                <SelectItem value="xgboost">XGBoost</SelectItem>
                <SelectItem value="lightgbm">LightGBM</SelectItem>
                <SelectItem value="prophet">Prophet</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      );
    default:
      return null;
  }
}

function handleDialogSubmit(type: string) {
  switch (type) {
    case 'forecast':
      generateForecastMutation.mutate(forecastParams);
      break;
    case 'anomaly':
      detectAnomaliesMutation.mutate({
        entity_type: anomalyParams.entity_type,
        entity_id: anomalyParams.entity_id,
        time_series_data: [], // Would fetch real data
        config: { method: anomalyParams.method, threshold: anomalyParams.threshold },
      });
      break;
    case 'price-opt':
      optimizePriceMutation.mutate({
        product_id: priceOptParams.product_id,
        price_history: priceOptParams.price_history,
      });
      break;
    case 'supplier-risk':
      calculateSupplierRiskMutation.mutate({
        supplier_id: supplierRiskParams.supplier_id,
        risk_components: {
          deliveryRisk: supplierRiskParams.deliveryRisk,
          qualityRisk: supplierRiskParams.qualityRisk,
          financialRisk: supplierRiskParams.financialRisk,
          complianceRisk: supplierRiskParams.complianceRisk,
          operationalRisk: supplierRiskParams.operationalRisk,
          reputationalRisk: supplierRiskParams.reputationalRisk,
          concentrationRisk: supplierRiskParams.concentrationRisk,
        },
      });
      break;
    case 'safety-stock':
      calculateSafetyStockMutation.mutate(safetyStockParams);
      break;
    case 'what-if':
      runScenarioMutation.mutate({
        name: scenarioParams.name,
        scenario_type: scenarioParams.scenario_type,
        base_parameters: scenarioParams.base_params,
        scenario_parameters: scenarioParams.scenario_params,
      });
      break;
  }
}

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Predictive Analytics</h1>
          <p className="text-muted-foreground mt-1">
            AI-powered demand forecasting, anomaly detection, price optimization, and risk intelligence
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => queryClient.invalidateQueries({ queryKey: ['predictive-analytics'] })}>
            <RefreshCw className="h-4 w-4 mr-2" /> Refresh
          </Button>
          <Button onClick={() => setDialogOpen({ type: 'create-model' })}>
            <Plus className="h-4 w-4 mr-2" /> New Model
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
        <StatCard title="Total Models" value={totalModels} change={`${deployedModels} deployed`} trend="up" icon={Brain} />
        <StatCard title="Active Anomalies" value={activeAnomalies} change={activeAnomalies > 0 ? 'Needs attention' : 'All clear'} trend={activeAnomalies > 0 ? 'down' : 'up'} icon={AlertTriangle} />
        <StatCard title="Price Optimizations" value={pendingPriceOpts} change={pendingPriceOpts > 0 ? 'Pending review' : 'Up to date'} trend={pendingPriceOpts > 0 ? 'down' : 'neutral'} icon={DollarSign} />
        <StatCard title="High Risk Suppliers" value={highRiskSuppliers} change={highRiskSuppliers > 0 ? 'Review required' : 'Low risk'} trend={highRiskSuppliers > 0 ? 'down' : 'up'} icon={AlertCircle} />
        <StatCard title="Inventory Recommendations" value={inventoryOptsData?.data?.length || 0} change='Optimization opportunities' icon={Package} />
        <StatCard title="Active Alerts" value={activeAlerts} change={activeAlerts > 0 ? 'Requires action' : 'All clear'} trend={activeAlerts > 0 ? 'down' : 'up'} icon={Bell} />
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-7">
          <TabsTrigger value="overview"><BarChart3 className="h-4 w-4 mr-2" /> Overview</TabsTrigger>
          <TabsTrigger value="forecasting"><TrendingUp className="h-4 w-4 mr-2" /> Demand Forecasting</TabsTrigger>
          <TabsTrigger value="anomalies"><AlertTriangle className="h-4 w-4 mr-2" /> Anomaly Detection</TabsTrigger>
          <TabsTrigger value="price-optimization"><DollarSign className="h-4 w-4 mr-2" /> Price Optimization</TabsTrigger>
          <TabsTrigger value="supplier-risk"><AlertCircle className="h-4 w-4 mr-2" /> Supplier Risk</TabsTrigger>
          <TabsTrigger value="inventory-optimization"><Package className="h-4 w-4 mr-2" /> Inventory Optimization</TabsTrigger>
          <TabsTrigger value="what-if"><Target className="h-4 w-4 mr-2" /> What-If Scenarios</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Recent Alerts */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Recent Predictive Alerts</CardTitle>
                <Button variant="ghost" size="sm" onClick={() => setActiveTab('alerts')}>View All</Button>
              </CardHeader>
              <CardContent>
                {alertsLoading ? (
                  <div className="space-y-3">{[1, 2, 3].map(i => <div key={i} className="h-12 animate-pulse bg-gray-100 rounded" />)}</div>
                ) : alertsData?.data?.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Bell className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No active alerts</p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {alertsData?.data?.slice(0, 10).map((alert: PredictiveAlert) => (
                      <div key={alert.id} className="flex items-start justify-between gap-4 p-3 bg-gray-50 rounded-lg">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <SeverityBadge severity={alert.severity} />
                            <span className="font-medium">{alert.title}</span>
                          </div>
                          <p className="text-sm text-muted-foreground mt-1 line-clamp-1">{alert.message}</p>
                          <p className="text-xs text-muted-foreground mt-1">{alert.entity_type}: {alert.entity_id.slice(0, 8)}... • {format(new Date(alert.created_at), 'MMM d, HH:mm')}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button variant="ghost" size="sm" onClick={() => acknowledgeAlertMutation.mutate(alert.id)}>
                            Acknowledge
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => resolveAlertMutation.mutate(alert.id)}>
                            Resolve
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Model Performance */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Model Performance</CardTitle>
                <Button variant="ghost" size="sm" onClick={() => setActiveTab('models')}>Manage Models</Button>
              </CardHeader>
              <CardContent>
                {modelsLoading ? (
                  <div className="space-y-3">{[1, 2, 3].map(i => <div key={i} className="h-12 animate-pulse bg-gray-100 rounded" />)}</div>
                ) : modelsData?.data?.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Brain className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No models deployed</p>
                    <Button className="mt-4" onClick={() => setDialogOpen({ type: 'create-model' })}>
                      Create First Model
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {modelsData?.data?.slice(0, 5).map((model: PredictiveModel) => (
                      <div key={model.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-primary/10 rounded-lg text-primary">
                            <Brain className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="font-medium">{model.name}</p>
                            <p className="text-xs text-muted-foreground">{model.model_type} • {model.framework}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={model.status} />
                          {model.evaluation_metrics?.mape && (
                            <span className="text-sm text-muted-foreground">MAPE: {model.evaluation_metrics.mape.toFixed(1)}%</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Quick Actions */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <ActionCard
                    title="Generate Demand Forecast"
                    description="Predict future demand for products using Holt-Winters forecasting"
                    icon={<TrendingUp className="h-6 w-6" />}
                    onClick={() => setDialogOpen({ type: 'forecast' })}
                  />
                  <ActionCard
                    title="Detect Anomalies"
                    description="Identify unusual patterns in time series data using Z-score or IQR"
                    icon={<AlertTriangle className="h-6 w-6" />}
                    onClick={() => setDialogOpen({ type: 'anomaly' })}
                  />
                  <ActionCard
                    title="Optimize Pricing"
                    description="Calculate price elasticity and get revenue-maximizing price recommendations"
                    icon={<DollarSign className="h-6 w-6" />}
                    onClick={() => setDialogOpen({ type: 'price-opt' })}
                  />
                  <ActionCard
                    title="Assess Supplier Risk"
                    description="Multi-factor risk scoring with delivery, quality, financial & compliance signals"
                    icon={<AlertCircle className="h-6 w-6" />}
                    onClick={() => setDialogOpen({ type: 'supplier-risk' })}
                  />
                  <ActionCard
                    title="Calculate Safety Stock"
                    description="Statistical safety stock with service level targets and lead time variability"
                    icon={<Package className="h-6 w-6" />}
                    onClick={() => setDialogOpen({ type: 'safety-stock' })}
                  />
                  <ActionCard
                    title="Run What-If Scenario"
                    description="Simulate business scenarios: inventory cost, revenue impact, supplier risk"
                    icon={<Target className="h-6 w-6" />}
                    onClick={() => setDialogOpen({ type: 'what-if' })}
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Demand Forecasting Tab */}
        <TabsContent value="forecasting">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <CardTitle>Demand Forecasts</CardTitle>
              <Button onClick={() => setDialogOpen({ type: 'forecast' })}>Generate Forecast</Button>
            </div>
            <Card>
              <CardContent>
                {forecastsLoading ? (
                  <div className="animate-pulse"><Table><TableHeader><TableRow>{['Product', 'Date', 'Predicted', 'Lower', 'Upper', 'MAPE', 'Status'].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{[1,2,3].map(i => <TableRow key={i}>{[1,2,3,4,5,6,7].map(() => <TableCell><div className="h-4 bg-gray-200 rounded w-full"></div></TableCell>)}</TableRow>)}</TableBody></Table></div>
                ) : (
                  <ScrollArea className="max-h-[500px]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Product</TableHead>
                          <TableHead>Forecast Date</TableHead>
                          <TableHead>Predicted Demand</TableHead>
                          <TableHead>Lower Bound</TableHead>
                          <TableHead>Upper Bound</TableHead>
                          <TableHead>MAPE %</TableHead>
                          <TableHead>Horizon</TableHead>
                          <TableHead>Created</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {demandForecastsData?.data?.map((forecast: DemandForecast) => (
                          <TableRow key={forecast.id}>
                            <TableCell>{forecast.product?.name || forecast.product_id.slice(0, 8)}...</TableCell>
                            <TableCell>{format(new Date(forecast.forecast_date), 'MMM d, yyyy')}</TableCell>
                            <TableCell className="font-mono font-medium">{forecast.predicted_demand.toLocaleString()}</TableCell>
                            <TableCell className="font-mono">{forecast.lower_bound?.toLocaleString() || 'N/A'}</TableCell>
                            <TableCell className="font-mono">{forecast.upper_bound?.toLocaleString() || 'N/A'}</TableCell>
                            <TableCell>{forecast.mape?.toFixed(1) || 'N/A'}</TableCell>
                            <TableCell>{forecast.horizon_days} days</TableCell>
                            <TableCell className="text-muted-foreground">{format(new Date(forecast.created_at), 'MMM d, HH:mm')}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                )}
                {demandForecastsData?.data?.length === 0 && !forecastsLoading && (
                  <div className="text-center py-12 text-muted-foreground">
                    <TrendingUp className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No forecasts generated yet</p>
                    <Button className="mt-4" onClick={() => setDialogOpen({ type: 'forecast' })}>
                      Generate First Forecast
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Anomaly Detection Tab */}
        <TabsContent value="anomalies">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <CardTitle>Anomaly Detections</CardTitle>
              <Button onClick={() => setDialogOpen({ type: 'anomaly' })}>Detect Anomalies</Button>
            </div>
            <Card>
              <CardContent>
                {anomaliesLoading ? (
                  <div className="animate-pulse"><Table><TableHeader><TableRow>{['Entity', 'Type', 'Severity', 'Score', 'Threshold', 'Status', 'Detected'].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{[1,2,3].map(i => <TableRow key={i}>{[1,2,3,4,5,6,7].map(() => <TableCell><div className="h-4 bg-gray-200 rounded w-full"></div></TableCell>)}</TableRow>)}</TableBody></Table></div>
                ) : (
                  <ScrollArea className="max-h-[500px]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Entity</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Severity</TableHead>
                          <TableHead>Score</TableHead>
                          <TableHead>Threshold</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Detected</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {anomaliesData?.data?.map((anomaly: AnomalyDetection) => (
                          <TableRow key={anomaly.id}>
                            <TableCell>{anomaly.entity_type}: {anomaly.entity_id.slice(0, 8)}...</TableCell>
                            <TableCell>{anomaly.anomaly_type}</TableCell>
                            <TableCell><SeverityBadge severity={anomaly.severity} /></TableCell>
                            <TableCell className="font-mono">{anomaly.anomaly_score.toFixed(2)}</TableCell>
                            <TableCell className="font-mono">{anomaly.threshold}</TableCell>
                            <TableCell><StatusBadge status={anomaly.status} /></TableCell>
                            <TableCell className="text-muted-foreground">{format(new Date(anomaly.detected_at), 'MMM d, HH:mm')}</TableCell>
                            <TableCell>
                              <Select value={anomaly.status} onValueChange={(v) => updateAnomalyMutation.mutate({ id: anomaly.id, status: v })}>
                                <SelectTrigger className="w-[140px]"><SelectValue placeholder={anomaly.status} /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="open">Open</SelectItem>
                                  <SelectItem value="acknowledged">Acknowledged</SelectItem>
                                  <SelectItem value="investigating">Investigating</SelectItem>
                                  <SelectItem value="resolved">Resolved</SelectItem>
                                  <SelectItem value="suppressed">Suppressed</SelectItem>
                                  <SelectItem value="false_positive">False Positive</SelectItem>
                                </SelectContent>
                              </Select>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                )}
                {anomaliesData?.data?.length === 0 && !anomaliesLoading && (
                  <div className="text-center py-12 text-muted-foreground">
                    <AlertTriangle className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No anomalies detected</p>
                    <Button className="mt-4" onClick={() => setDialogOpen({ type: 'anomaly' })}>
                      Run Detection
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Price Optimization Tab */}
        <TabsContent value="price-optimization">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <CardTitle>Price Optimization Recommendations</CardTitle>
              <Button onClick={() => setDialogOpen({ type: 'price-opt' })}>Optimize Price</Button>
            </div>
            <Card>
              <CardContent>
                {priceOptsLoading ? (
                  <div className="animate-pulse"><Table><TableHeader><TableRow>{['Product', 'Current', 'Recommended', 'Volume Δ%', 'Revenue Δ%', 'Elasticity', 'Status', 'Created'].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{[1,2,3].map(i => <TableRow key={i}>{[1,2,3,4,5,6,7,8].map(() => <TableCell><div className="h-4 bg-gray-200 rounded w-full"></div></TableCell>)}</TableRow>)}</TableBody></Table></div>
                ) : (
                  <ScrollArea className="max-h-[500px]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Product</TableHead>
                          <TableHead>Current Price</TableHead>
                          <TableHead>Recommended</TableHead>
                          <TableHead>Volume Δ%</TableHead>
                          <TableHead>Revenue Δ%</TableHead>
                          <TableHead>Elasticity</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {priceOptsData?.data?.map((rec: PriceOptimizationRecommendation) => (
                          <TableRow key={rec.id}>
                            <TableCell>{rec.product?.name || rec.product_id.slice(0, 8)}...</TableCell>
                            <TableCell className="font-mono">${rec.current_price.toFixed(2)}</TableCell>
                            <TableCell className="font-mono font-medium text-green-600">${rec.recommended_price.toFixed(2)}</TableCell>
                            <TableCell className={rec.expected_volume_change_pct && rec.expected_volume_change_pct > 0 ? 'text-green-600' : 'text-red-600'}>
                              {rec.expected_volume_change_pct?.toFixed(1) || 'N/A'}%
                            </TableCell>
                            <TableCell className={rec.expected_revenue_change_pct && rec.expected_revenue_change_pct > 0 ? 'text-green-600 font-medium' : 'text-red-600'}>
                              {rec.expected_revenue_change_pct?.toFixed(1) || 'N/A'}%
                            </TableCell>
                            <TableCell>{rec.price_elasticity.elasticity.toFixed(2)} (conf: {rec.price_elasticity.confidence.toFixed(2)})</TableCell>
                            <TableCell><StatusBadge status={rec.status} /></TableCell>
                            <TableCell>
                              {rec.status === 'pending' && (
                                <Button variant="ghost" size="sm" onClick={() => approvePriceMutation.mutate({ id: rec.id })}>
                                  Approve
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                )}
                {priceOptsData?.data?.length === 0 && !priceOptsLoading && (
                  <div className="text-center py-12 text-muted-foreground">
                    <DollarSign className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No price optimizations generated</p>
                    <Button className="mt-4" onClick={() => setDialogOpen({ type: 'price-opt' })}>
                      Optimize First Price
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Supplier Risk Tab */}
        <TabsContent value="supplier-risk">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <CardTitle>Supplier Risk Predictions</CardTitle>
              <Button onClick={() => setDialogOpen({ type: 'supplier-risk' })}>Assess Supplier Risk</Button>
            </div>
            <Card>
              <CardContent>
                {supplierRisksLoading ? (
                  <div className="animate-pulse"><Table><TableHeader><TableRow>{['Supplier', 'Risk Score', 'Risk Level', 'Delivery', 'Quality', 'Financial', 'Compliance', 'Valid Until'].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{[1,2,3].map(i => <TableRow key={i}>{[1,2,3,4,5,6,7,8].map(() => <TableCell><div className="h-4 bg-gray-200 rounded w-full"></div></TableCell>)}</TableRow>)}</TableBody></Table></div>
                ) : (
                  <ScrollArea className="max-h-[500px]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Supplier</TableHead>
                          <TableHead>Risk Score</TableHead>
                          <TableHead>Risk Level</TableHead>
                          <TableHead>Delivery Risk</TableHead>
                          <TableHead>Quality Risk</TableHead>
                          <TableHead>Financial Risk</TableHead>
                          <TableHead>Compliance Risk</TableHead>
                          <TableHead>Valid Until</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {supplierRisksData?.data?.map((risk: SupplierRiskPrediction) => (
                          <TableRow key={risk.id}>
                            <TableCell>{risk.supplier?.name || risk.supplier_id.slice(0, 8)}...</TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div className="w-24 h-2 bg-gray-200 rounded overflow-hidden">
                                  <div className={`h-full rounded ${
                                    risk.risk_score >= 80 ? 'bg-red-500' :
                                    risk.risk_score >= 60 ? 'bg-orange-500' :
                                    risk.risk_score >= 40 ? 'bg-yellow-500' : 'bg-green-500'
                                  }`} style={{ width: `${risk.risk_score}%` }} />
                                </div>
                                <span className="font-mono font-medium">{risk.risk_score}</span>
                              </div>
                            </TableCell>
                            <TableCell><SeverityBadge severity={risk.risk_level} /></TableCell>
                            <TableCell>{risk.risk_factors.deliveryRisk || 0}</TableCell>
                            <TableCell>{risk.risk_factors.qualityRisk || 0}</TableCell>
                            <TableCell>{risk.risk_factors.financialRisk || 0}</TableCell>
                            <TableCell>{risk.risk_factors.complianceRisk || 0}</TableCell>
                            <TableCell>{format(new Date(risk.valid_until), 'MMM d, yyyy')}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                )}
                {supplierRisksData?.data?.length === 0 && !supplierRisksLoading && (
                  <div className="text-center py-12 text-muted-foreground">
                    <AlertCircle className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No supplier risk assessments</p>
                    <Button className="mt-4" onClick={() => setDialogOpen({ type: 'supplier-risk' })}>
                      Assess First Supplier
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Inventory Optimization Tab */}
        <TabsContent value="inventory-optimization">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <CardTitle>Inventory Optimization Recommendations</CardTitle>
              <Button onClick={() => setDialogOpen({ type: 'safety-stock' })}>Calculate Safety Stock</Button>
            </div>
            <Card>
              <CardContent>
                {inventoryOptsLoading ? (
                  <div className="animate-pulse"><Table><TableHeader><TableRow>{['Product', 'Warehouse', 'Type', 'Current', 'Recommended', 'Savings', 'Service Level', 'Status'].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{[1,2,3].map(i => <TableRow key={i}>{[1,2,3,4,5,6,7,8].map(() => <TableCell><div className="h-4 bg-gray-200 rounded w-full"></div></TableCell>)}</TableRow>)}</TableBody></Table></div>
                ) : (
                  <ScrollArea className="max-h-[500px]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Product</TableHead>
                          <TableHead>Warehouse</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Current Value</TableHead>
                          <TableHead>Recommended</TableHead>
                          <TableHead>Cost Savings</TableHead>
                          <TableHead>Service Level</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {inventoryOptsData?.data?.map((rec: InventoryOptimizationRecommendation) => (
                          <TableRow key={rec.id}>
                            <TableCell>{rec.product?.name || rec.product_id.slice(0, 8)}...</TableCell>
                            <TableCell>{rec.warehouse_id.slice(0, 8)}...</TableCell>
                            <TableCell><Badge variant="secondary">{rec.recommendation_type}</Badge></TableCell>
                            <TableCell className="font-mono">{rec.current_value.toLocaleString()}</TableCell>
                            <TableCell className="font-mono font-medium">{rec.recommended_value.toLocaleString()}</TableCell>
                            <TableCell className="text-green-600 font-medium">${rec.expected_cost_savings?.toLocaleString() || 'N/A'}</TableCell>
                            <TableCell>{rec.service_level_target ? `${rec.service_level_target}%` : 'N/A'}</TableCell>
                            <TableCell><StatusBadge status={rec.status} /></TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                )}
                {inventoryOptsData?.data?.length === 0 && !inventoryOptsLoading && (
                  <div className="text-center py-12 text-muted-foreground">
                    <Package className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No inventory optimizations</p>
                    <Button className="mt-4" onClick={() => setDialogOpen({ type: 'safety-stock' })}>
                      Calculate Safety Stock
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* What-If Scenarios Tab */}
        <TabsContent value="what-if">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <CardTitle>What-If Scenarios</CardTitle>
              <Button onClick={() => setDialogOpen({ type: 'what-if' })}>Run Scenario</Button>
            </div>
            <Card>
              <CardContent>
                {scenariosLoading ? (
                  <div className="animate-pulse"><Table><TableHeader><TableRow>{['Name', 'Type', 'Base', 'Scenario', 'Δ%', 'Sensitivity', 'Created'].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{[1,2,3].map(i => <TableRow key={i}>{[1,2,3,4,5,6,7].map(() => <TableCell><div className="h-4 bg-gray-200 rounded w-full"></div></TableCell>)}</TableRow>)}</TableBody></Table></div>
                ) : (
                  <ScrollArea className="max-h-[500px]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Base Result</TableHead>
                          <TableHead>Scenario Result</TableHead>
                          <TableHead>Change %</TableHead>
                          <TableHead>Top Sensitivity</TableHead>
                          <TableHead>Created</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {scenariosData?.data?.map((scenario: WhatIfScenario) => (
                          <TableRow key={scenario.id}>
                            <TableCell className="font-medium">{scenario.name}</TableCell>
                            <TableCell><Badge variant="secondary">{scenario.scenario_type}</Badge></TableCell>
                            <TableCell className="font-mono">{scenario.simulation_results.baseResult.toLocaleString()}</TableCell>
                            <TableCell className="font-mono">{scenario.simulation_results.scenarioResult.toLocaleString()}</TableCell>
                            <TableCell className={scenario.simulation_results.percentChange > 0 ? 'text-green-600' : 'text-red-600'}>
                              {scenario.simulation_results.percentChange > 0 ? '+' : ''}{scenario.simulation_results.percentChange.toFixed(1)}%
                            </TableCell>
                            <TableCell>
                              {scenario.simulation_results.sensitivity && Object.entries(scenario.simulation_results.sensitivity)
                                .sort(([,a], [,b]) => Math.abs(b) - Math.abs(a))
                                .slice(0, 2)
                                .map(([k, v]) => `${k}: ${(v*100).toFixed(1)}%`).join(', ')}
                            </TableCell>
                            <TableCell className="text-muted-foreground">{format(new Date(scenario.created_at), 'MMM d, HH:mm')}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                )}
                {scenariosData?.data?.length === 0 && !scenariosLoading && (
                  <div className="text-center py-12 text-muted-foreground">
                    <Target className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No scenarios run yet</p>
                    <Button className="mt-4" onClick={() => setDialogOpen({ type: 'what-if' })}>
                      Run First Scenario
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
    </Tabs>

    {/* Dialogs */}
    {dialogOpen && (
      <Dialog open={true} onOpenChange={(open) => !open && setDialogOpen(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{getDialogTitle(dialogOpen.type)}</DialogTitle>
          </DialogHeader>
          <DialogContent className="pt-0">
            {renderDialogContent(dialogOpen.type)}
          </DialogContent>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(null)}>Cancel</Button>
            <Button onClick={() => handleDialogSubmit(dialogOpen.type)} disabled={isDialogSubmitting(dialogOpen.type)}>
              {getDialogSubmitLabel(dialogOpen.type)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )}
    </div>
  );
}

// Helper functions for dialogs
function getDialogTitle(type: string): string {
  const titles: Record<string, string> = {
    'forecast': 'Generate Demand Forecast',
    'anomaly': 'Detect Anomalies',
    'price-opt': 'Optimize Price',
    'supplier-risk': 'Assess Supplier Risk',
    'safety-stock': 'Calculate Safety Stock',
    'what-if': 'Run What-If Scenario',
    'create-model': 'Create Predictive Model',
  };
  return titles[type] || 'Action';
}

function getDialogSubmitLabel(type: string): string {
  const labels: Record<string, string> = {
    'forecast': 'Generate Forecast',
    'anomaly': 'Detect Anomalies',
    'price-opt': 'Optimize Price',
    'supplier-risk': 'Calculate Risk',
    'safety-stock': 'Calculate Safety Stock',
    'what-if': 'Run Scenario',
    'create-model': 'Create Model',
  };
  return labels[type] || 'Submit';
}

function isDialogSubmitting(type: string): boolean {
  // This would check mutation states in real implementation
  return false;
}

// Risk Slider Component
function RiskSlider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <Label className="flex items-center justify-between">
        {label}
        <span className="font-mono text-sm">{value}</span>
      </Label>
      <input
        type="range"
        min="0"
        max="100"
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value))}
        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary"
      />
    </div>
  );
}

// Action Card Component
function ActionCard({ title, description, icon, onClick }: { title: string; description: string; icon: React.ReactNode; onClick: () => void }) {
  return (
    <Button variant="outline" className="h-auto p-4 text-left hover:bg-primary/5" onClick={onClick}>
      <div className="flex items-start gap-3">
        <div className="p-2 bg-primary/10 rounded-lg text-primary">{icon}</div>
        <div>
          <p className="font-medium">{title}</p>
          <p className="text-sm text-muted-foreground mt-1">{description}</p>
        </div>
      </div>
    </Button>
  );
}