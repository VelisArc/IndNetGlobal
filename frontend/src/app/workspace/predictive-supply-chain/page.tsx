'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Badge,
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Label,
  Textarea,
  Separator,
  Progress,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  Toast,
  ToastProvider,
  ToastTitle,
  ToastDescription,
  ToastAction,
  Toaster,
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from '@/components/ui';
import { api } from '@/lib/api';
import { format } from 'date-fns';
import {
  Brain,
  Box,
  TrendingUp,
  TrendingDown,
  Target,
  Gauge,
  AlertTriangle,
  Plus,
  Search,
  Filter,
  Edit,
  Trash2,
  Eye,
  Settings,
  Calendar,
  BarChart3,
  Zap,
  Users,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Link2,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Loader2,
  Activity,
  Microscope,
  Wrench,
  ClipboardCheck,
  Flag,
  TriangleAlert,
  LineChart,
  PieChart,
  Warehouse,
  Truck,
  Factory,
  Globe,
  Network,
  Zap as ZapIcon,
  Shield,
  CheckCircle,
  XCircle,
  X,
  Clock,
  RotateCcw,
  Play,
  Pause,
  Square as Stop,
  SkipForward,
  SkipBack,
  FastForward,
  Rewind,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Camera,
  CameraOff,
  Monitor,
  Smartphone,
  Tablet,
  Laptop,
  Server,
  Database,
  Cloud,
  HardDrive,
  Cpu,
  MemoryStick,
  Wifi,
  Bluetooth,
  Usb,
  Printer,
} from '@/components/icons/lucide-fallback';

const PredictiveSupplyChainPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'models' | 'forecasts' | 'scenarios' | 'inventory' | 'replenishment' | 'network' | 'optimization' | 'disruptions' | 'kpis'>('models');
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Forecast Models
  const { data: modelsData, isLoading: modelsLoading, refetch: refetchModels } = useQuery({
    queryKey: ['predictive-supply-chain', 'models', searchTerm, filters],
    queryFn: () => api.get('/private/predictive-supply-chain/models', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Demand Forecasts
  const { data: forecastsData, isLoading: forecastsLoading } = useQuery({
    queryKey: ['predictive-supply-chain', 'forecasts', searchTerm, filters],
    queryFn: () => api.get('/private/predictive-supply-chain/forecasts', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Scenarios
  const { data: scenariosData, isLoading: scenariosLoading } = useQuery({
    queryKey: ['predictive-supply-chain', 'scenarios', searchTerm, filters],
    queryFn: () => api.get('/private/predictive-supply-chain/scenarios', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Inventory Optimizations
  const { data: inventoryData, isLoading: inventoryLoading } = useQuery({
    queryKey: ['predictive-supply-chain', 'inventory', searchTerm, filters],
    queryFn: () => api.get('/private/predictive-supply-chain/inventory/optimizations', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Replenishment Plans
  const { data: replenishmentData, isLoading: replenishmentLoading } = useQuery({
    queryKey: ['predictive-supply-chain', 'replenishment', searchTerm, filters],
    queryFn: () => api.get('/private/predictive-supply-chain/replenishment', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Supply Chain Networks
  const { data: networksData, isLoading: networksLoading } = useQuery({
    queryKey: ['predictive-supply-chain', 'network', searchTerm, filters],
    queryFn: () => api.get('/private/predictive-supply-chain/network', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Optimization Runs
  const { data: optimizationData, isLoading: optimizationLoading } = useQuery({
    queryKey: ['predictive-supply-chain', 'optimization', searchTerm, filters],
    queryFn: () => api.get('/private/predictive-supply-chain/optimization', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Disruptions
  const { data: disruptionsData, isLoading: disruptionsLoading } = useQuery({
    queryKey: ['predictive-supply-chain', 'disruptions', searchTerm, filters],
    queryFn: () => api.get('/private/predictive-supply-chain/disruptions', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // KPIs
  const { data: kpisData, isLoading: kpisLoading } = useQuery({
    queryKey: ['predictive-supply-chain', 'kpis', filters],
    queryFn: () => api.get('/private/predictive-supply-chain/kpis', { params: filters }).then(r => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => api.post(`/private/predictive-supply-chain/${activeTab === 'models' ? 'models' : activeTab === 'forecasts' ? 'forecasts/generate' : activeTab === 'scenarios' ? 'scenarios' : activeTab === 'inventory' ? 'inventory/optimize' : activeTab === 'replenishment' ? 'replenishment' : activeTab === 'network' ? 'network' : activeTab === 'optimization' ? 'optimization' : activeTab === 'disruptions' ? 'disruptions' : 'kpis'}`, data).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['predictive-supply-chain', activeTab] });
      setShowCreateDialog(false);
      setToast({ message: 'Created successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to create', type: 'error' });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.patch(`/private/predictive-supply-chain/${activeTab === 'models' ? 'models' : activeTab === 'forecasts' ? 'forecasts' : activeTab === 'scenarios' ? 'scenarios' : activeTab === 'inventory' ? 'inventory/optimizations' : activeTab === 'replenishment' ? 'replenishment' : activeTab === 'network' ? 'network' : activeTab === 'optimization' ? 'optimization' : activeTab === 'disruptions' ? 'disruptions' : 'kpis'}/${id}`, data).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['predictive-supply-chain', activeTab] });
      setSelectedItem(null);
      setToast({ message: 'Updated successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to update', type: 'error' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/private/predictive-supply-chain/${activeTab === 'models' ? 'models' : activeTab === 'forecasts' ? 'forecasts' : activeTab === 'scenarios' ? 'scenarios' : activeTab === 'inventory' ? 'inventory/optimizations' : activeTab === 'replenishment' ? 'replenishment' : activeTab === 'network' ? 'network' : activeTab === 'optimization' ? 'optimization' : activeTab === 'disruptions' ? 'disruptions' : 'kpis'}/${id}`).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['predictive-supply-chain', activeTab] });
      setToast({ message: 'Deleted successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to delete', type: 'error' });
    },
  });

  const trainModelMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.post(`/private/predictive-supply-chain/models/${id}/train`, data).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['predictive-supply-chain', 'models'] });
      setToast({ message: 'Model training started', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to train model', type: 'error' });
    },
  });

  const generateForecastMutation = useMutation({
    mutationFn: (data: any) => api.post('/private/predictive-supply-chain/forecasts/generate', data).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['predictive-supply-chain', 'forecasts'] });
      queryClient.invalidateQueries({ queryKey: ['predictive-supply-chain', 'scenarios'] });
      setToast({ message: 'Forecast generated successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to generate forecast', type: 'error' });
    },
  });

  const validateNetworkMutation = useMutation({
    mutationFn: (id: string) => api.post(`/private/predictive-supply-chain/network/${id}/validate`).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['predictive-supply-chain', 'network'] });
      setToast({ message: 'Network validated', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to validate network', type: 'error' });
    },
  });

  const getTabData = () => {
    switch (activeTab) {
      case 'models': return { data: modelsData, loading: modelsLoading };
      case 'forecasts': return { data: forecastsData, loading: forecastsLoading };
      case 'scenarios': return { data: scenariosData, loading: scenariosLoading };
      case 'inventory': return { data: inventoryData, loading: inventoryLoading };
      case 'replenishment': return { data: replenishmentData, loading: replenishmentLoading };
      case 'network': return { data: networksData, loading: networksLoading };
      case 'optimization': return { data: optimizationData, loading: optimizationLoading };
      case 'disruptions': return { data: disruptionsData, loading: disruptionsLoading };
      case 'kpis': return { data: kpisData, loading: kpisLoading };
      default: return { data: null, loading: false };
    }
  };

  const { data: currentData, loading: currentLoading } = getTabData();
  const items = currentData?.data || (Array.isArray(currentData) ? currentData : []);
  const total = currentData?.total || items.length;

  const handleCreate = (formData: any) => {
    createMutation.mutate(formData);
  };

  const handleUpdate = (id: string, formData: any) => {
    updateMutation.mutate({ id, data: formData });
  };

  const handleDelete = (id: string) => {
    deleteMutation.mutate(id);
  };

  const handleTrainModel = (id: string) => {
    trainModelMutation.mutate({ id, data: [] }); // In production, would pass training data
  };

  const handleGenerateForecast = (formData: any) => {
    generateForecastMutation.mutate(formData);
  };

  const handleValidateNetwork = (id: string) => {
    validateNetworkMutation.mutate(id);
  };

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
      draft: { variant: 'outline' },
      training: { variant: 'secondary' },
      validating: { variant: 'secondary' },
      active: { variant: 'default' },
      archived: { variant: 'destructive' },
      failed: { variant: 'destructive' },
      running: { variant: 'secondary' },
      completed: { variant: 'default' },
      pending: { variant: 'outline' },
      approved: { variant: 'default' },
      ordered: { variant: 'default' },
      partial: { variant: 'secondary' },
      cancelled: { variant: 'destructive' },
      overdue: { variant: 'destructive' },
      validated: { variant: 'default' },
      optimal: { variant: 'default' },
      feasible: { variant: 'default' },
      infeasible: { variant: 'destructive' },
      timeout: { variant: 'destructive' },
      error: { variant: 'destructive' },
      identified: { variant: 'outline' },
      monitoring: { variant: 'secondary' },
      contained: { variant: 'default' },
      resolved: { variant: 'default' },
      escalated: { variant: 'destructive' },
      capable: { variant: 'default' },
      marginal: { variant: 'outline' },
      not_capable: { variant: 'destructive' },
    };
    const config = statusConfig[status] || { variant: 'outline' };
    return <Badge variant={config.variant}>{status.replace('_', ' ').toUpperCase()}</Badge>;
  };

  const tabs = [
    { id: 'models', label: 'Forecast Models', icon: Brain, count: modelsData?.length || modelsData?.total || 0 },
    { id: 'forecasts', label: 'Forecasts', icon: LineChart, count: forecastsData?.length || forecastsData?.total || 0 },
    { id: 'scenarios', label: 'Scenarios', icon: PieChart, count: scenariosData?.length || scenariosData?.total || 0 },
    { id: 'inventory', label: 'Inventory Opt.', icon: Target, count: inventoryData?.length || inventoryData?.total || 0 },
    { id: 'replenishment', label: 'Replenishment', icon: RotateCcw, count: replenishmentData?.length || replenishmentData?.total || 0 },
    { id: 'network', label: 'Network', icon: Network, count: networksData?.length || networksData?.total || 0 },
    { id: 'optimization', label: 'Optimization', icon: Gauge, count: optimizationData?.length || optimizationData?.total || 0 },
    { id: 'disruptions', label: 'Disruptions', icon: AlertTriangle, count: disruptionsData?.length || disruptionsData?.total || 0 },
    { id: 'kpis', label: 'KPIs', icon: BarChart3, count: kpisData?.length || 0 },
  ];

  return (
    <div className="p-6 space-y-6">
      <ToastProvider>
        {toast && (
          <Toast>
            <div className="flex items-center gap-2">
              {toast.type === 'success' ? <CheckCircle className="w-5 h-5 text-green-500" /> : <AlertTriangle className="w-5 h-5 text-red-500" />}
              <ToastTitle>{toast.type === 'success' ? 'Success' : 'Error'}</ToastTitle>
              <ToastDescription>{toast.message}</ToastDescription>
            </div>
            <ToastAction onClick={() => setToast(null)}>
              <X className="w-4 h-4" />
            </ToastAction>
          </Toast>
        )}
        <Toaster />
      </ToastProvider>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Predictive Supply Chain</h1>
          <p className="text-gray-600 mt-1">
            Demand Forecasting, Inventory Optimization, Network Design & Risk Management
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => refetchModels()} disabled={currentLoading}>
            <RefreshCw className={`w-4 h-4 ${currentLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button onClick={() => setShowCreateDialog(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Create {tabs.find(t => t.id === activeTab)?.label?.split(' ')[0] || 'Item'}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-1 p-1 bg-gray-100 rounded-lg">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id} className="flex items-center justify-center gap-1 px-2 py-2 text-xs">
              <tab.icon className="w-3 h-3" />
              <span className="hidden sm:inline">{tab.label}</span>
              <Badge variant="secondary" className="ml-1">{tab.count}</Badge>
            </TabsTrigger>
          ))}
        </TabsList>

        {tabs.map((tab) => (
          <TabsContent key={tab.id} value={tab.id} className="mt-4">
            {/* Search & Filters */}
            <div className="flex flex-col sm:flex-row gap-3 mb-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  placeholder={`Search ${tab.label.toLowerCase()}...`}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Button variant="outline" onClick={() => setShowCreateDialog(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Add New
              </Button>
            </div>

            {/* Table */}
            <div className="rounded-lg border bg-white shadow-sm overflow-hidden">
              {currentLoading ? (
                <div className="p-8 text-center">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-2" />
                  <p className="text-gray-600">Loading {tab.label.toLowerCase()}...</p>
                </div>
              ) : items.length === 0 ? (
                <div className="p-8 text-center">
                  <tab.icon className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                  <h3 className="text-lg font-medium text-gray-900 mb-1">No {tab.label.toLowerCase()} found</h3>
                  <p className="text-gray-500 mb-4">Get started by creating your first {tab.label.toLowerCase().slice(0, -1)}</p>
                  <Button onClick={() => setShowCreateDialog(true)}>
                    <Plus className="w-4 h-4 mr-2" />
                    Create {tab.label.split(' ')[0]}
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {tab.id === 'models' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Version</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>MAPE (Test)</TableHead>
                            <TableHead>RMSE (Test)</TableHead>
                            <TableHead>Last Trained</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'forecasts' && (
                          <>
                            <TableHead>Product</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Predicted</TableHead>
                            <TableHead>Lower (95%)</TableHead>
                            <TableHead>Upper (95%)</TableHead>
                            <TableHead>Actual</TableHead>
                            <TableHead>Variance %</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'scenarios' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Total Demand</TableHead>
                            <TableHead>Avg Daily</TableHead>
                            <TableHead>Peak Demand</TableHead>
                            <TableHead>Stockout Prob.</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'inventory' && (
                          <>
                            <TableHead>Product</TableHead>
                            <TableHead>Policy</TableHead>
                            <TableHead>Reorder Point</TableHead>
                            <TableHead>Order Qty</TableHead>
                            <TableHead>Service Level</TableHead>
                            <TableHead>Total Cost</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'replenishment' && (
                          <>
                            <TableHead>Product</TableHead>
                            <TableHead>Trigger Type</TableHead>
                            <TableHead>Recommended Qty</TableHead>
                            <TableHead>Trigger Date</TableHead>
                            <TableHead>Due Date</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'network' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Nodes</TableHead>
                            <TableHead>Edges</TableHead>
                            <TableHead>Products</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Validated</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'optimization' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Objective</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Total Cost</TableHead>
                            <TableHead>Total Time</TableHead>
                            <TableHead>Total Carbon</TableHead>
                            <TableHead>Gap</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'disruptions' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Risk Level</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Start Date</TableHead>
                            <TableHead>End Date</TableHead>
                            <TableHead>Revenue Impact</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'kpis' && (
                          <>
                            <TableHead>KPI</TableHead>
                            <TableHead>Value</TableHead>
                            <TableHead>Unit</TableHead>
                            <TableHead>Period</TableHead>
                            <TableHead>Target</TableHead>
                            <TableHead>Trend</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((item: any) => (
                        <TableRow key={item.id} className="hover:bg-gray-50">
                          {tab.id === 'models' && (
                            <>
                              <TableCell className="font-medium">{item.name}</TableCell>
                              <TableCell><Badge variant="outline">{item.model_type}</Badge></TableCell>
                              <TableCell>{item.version}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{item.performance_metrics?.test?.mape?.toFixed(2) || 'N/A'}%</TableCell>
                              <TableCell>{item.performance_metrics?.test?.rmse?.toFixed(1) || 'N/A'}</TableCell>
                              <TableCell>{item.last_trained_at ? format(new Date(item.last_trained_at), 'MMM d, yyyy') : 'Never'}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleTrainModel(item.id)}><Play className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'forecasts' && (
                            <>
                              <TableCell>{item.product?.name || item.product_id}</TableCell>
                              <TableCell>{format(new Date(item.forecast_date), 'MMM d, yyyy')}</TableCell>
                              <TableCell className="font-medium">{item.predicted_quantity?.toLocaleString()}</TableCell>
                              <TableCell>{item.lower_bound?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>{item.upper_bound?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>{item.actuals?.actual_quantity?.toLocaleString() || 'Pending'}</TableCell>
                              <TableCell>
                                {item.actuals?.variance_percentage !== undefined ? (
                                  <Badge variant={item.actuals.variance_percentage > 10 ? 'destructive' : item.actuals.variance_percentage > 5 ? 'outline' : 'default'}>
                                    {item.actuals.variance_percentage > 0 ? '+' : ''}{item.actuals.variance_percentage.toFixed(1)}%
                                  </Badge>
                                ) : 'N/A'}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'scenarios' && (
                            <>
                              <TableCell className="font-medium">{item.name}</TableCell>
                              <TableCell><Badge variant="outline">{item.scenario_type}</Badge></TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{item.results?.summary_statistics?.total_demand?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>{item.results?.summary_statistics?.avg_daily_demand?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>{item.results?.summary_statistics?.peak_demand?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>{(item.results?.risk_metrics?.probability_of_stockout * 100 || 0).toFixed(1)}%</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'inventory' && (
                            <>
                              <TableCell>{item.product?.name || item.product_id}</TableCell>
                              <TableCell><Badge variant="outline">{item.policy_type.replace('_', ' ')}</Badge></TableCell>
                              <TableCell>{item.optimization_results?.optimal_reorder_point?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>{item.optimization_results?.optimal_order_quantity?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>
                                <Progress value={(item.optimization_results?.service_level_achieved || 0) * 100} className="w-24 h-2" />
                                <span className="text-sm ml-1">{(item.optimization_results?.service_level_achieved * 100 || 0).toFixed(1)}%</span>
                              </TableCell>
                              <TableCell>${item.optimization_results?.total_cost?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'replenishment' && (
                            <>
                              <TableCell>{item.product?.name || item.product_id}</TableCell>
                              <TableCell><Badge variant="outline">{item.trigger_type.replace('_', ' ')}</Badge></TableCell>
                              <TableCell>{item.recommended_quantity?.toLocaleString()}</TableCell>
                              <TableCell>{format(new Date(item.trigger_date), 'MMM d, yyyy')}</TableCell>
                              <TableCell>{item.due_date ? format(new Date(item.due_date), 'MMM d, yyyy') : 'N/A'}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  {item.status === 'pending' && <Button variant="ghost" size="icon" onClick={() => { /* approve */ }}><CheckCircle className="w-4 h-4 text-green-500" /></Button>}
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'network' && (
                            <>
                              <TableCell className="font-medium">{item.name}</TableCell>
                              <TableCell>{item.nodes?.length || 0}</TableCell>
                              <TableCell>{item.edges?.length || 0}</TableCell>
                              <TableCell>{item.products?.length || 0}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{item.validation_results?.feasible ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-500" />}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleValidateNetwork(item.id)}><Shield className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'optimization' && (
                            <>
                              <TableCell className="font-medium">{item.name}</TableCell>
                              <TableCell><Badge variant="outline">{item.objective.replace('_', ' ')}</Badge></TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>${item.solution?.total_cost?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>{item.solution?.total_time?.toFixed(1) || 'N/A'} days</TableCell>
                              <TableCell>{item.solution?.total_carbon?.toFixed(1) || 'N/A'} tCO₂e</TableCell>
                              <TableCell>{(item.solution?.gap * 100 || 0).toFixed(2)}%</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'disruptions' && (
                            <>
                              <TableCell className="font-medium">{item.name}</TableCell>
                              <TableCell><Badge variant="outline">{item.disruption_type.replace('_', ' ')}</Badge></TableCell>
                              <TableCell>
                                <Badge variant={item.risk_level === 'critical' || item.risk_level === 'very_high' ? 'destructive' : item.risk_level === 'high' ? 'default' : 'outline'}>
                                  {item.risk_level.replace('_', ' ').toUpperCase()}
                                </Badge>
                              </TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{format(new Date(item.start_date), 'MMM d, yyyy')}</TableCell>
                              <TableCell>{item.end_date ? format(new Date(item.end_date), 'MMM d, yyyy') : 'Ongoing'}</TableCell>
                              <TableCell>${item.impact_assessment?.financial_impact?.estimated_revenue_loss?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'kpis' && (
                            <>
                              <TableCell>{item.kpi_name}</TableCell>
                              <TableCell className="font-mono">{item.value?.toLocaleString()}</TableCell>
                              <TableCell>{item.unit}</TableCell>
                              <TableCell>{format(new Date(item.period_start), 'MMM d, yyyy')} - {format(new Date(item.period_end), 'MMM d, yyyy')}</TableCell>
                              <TableCell>{item.targets?.target_value?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>
                                <Badge variant={item.targets?.trend === 'improving' ? 'default' : item.targets?.trend === 'declining' ? 'destructive' : 'secondary'}>
                                  {item.targets?.trend || 'N/A'}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>

            {/* Pagination */}
            {total > 20 && (
              <div className="flex items-center justify-between mt-4 px-4">
                <p className="text-sm text-gray-600">Showing {items.length} of {total} results</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled>Previous</Button>
                  <Button variant="outline" size="sm" disabled>Next</Button>
                </div>
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>

      {/* Create/Edit Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedItem ? 'Edit' : 'Create'} {tabs.find(t => t.id === activeTab)?.label?.split(' ')[0] || 'Item'}</DialogTitle>
            <DialogDescription>Fill in the details below. Required fields are marked with *.</DialogDescription>
          </DialogHeader>
          <PredictiveSupplyChainForm
            tab={activeTab}
            initialData={selectedItem}
            onSubmit={selectedItem ? (data) => handleUpdate(selectedItem.id, data) : handleCreate}
            onClose={() => { setShowCreateDialog(false); setSelectedItem(null); }}
            onGenerateForecast={handleGenerateForecast}
          />
        </DialogContent>
      </Dialog>

      {/* View Detail Dialog */}
      <Dialog open={!!selectedItem && !showCreateDialog} onOpenChange={(open) => { if (!open) setSelectedItem(null); }}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detail View</DialogTitle>
          </DialogHeader>
          <PredictiveSupplyChainDetailView item={selectedItem} tab={activeTab} onClose={() => setSelectedItem(null)} />
        </DialogContent>
      </Dialog>
    </div>
  );
};

// Form Component
const PredictiveSupplyChainForm: React.FC<{
  tab: string;
  initialData?: any;
  onSubmit: (data: any) => void;
  onClose: () => void;
  onGenerateForecast?: (data: any) => void;
}> = ({ tab, initialData, onSubmit, onClose, onGenerateForecast }) => {
  const [formData, setFormData] = useState<any>(initialData || {});

  useEffect(() => {
    setFormData(initialData || {});
  }, [initialData]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'forecasts' && onGenerateForecast) {
      onGenerateForecast(formData);
    } else {
      onSubmit(formData);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        {tab === 'models' && (
          <>
            <div className="md:col-span-2">
              <Label>Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Demand Forecast - Industrial Motors" />
            </div>
            <div>
              <Label>Version *</Label>
              <Input value={formData.version} onChange={(e) => setFormData({ ...formData, version: e.target.value })} placeholder="1.0" />
            </div>
            <div>
              <Label>Model Type *</Label>
              <Select value={formData.modelType} onValueChange={(v) => setFormData({ ...formData, modelType: v })}>
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="arima">ARIMA</SelectItem>
                  <SelectItem value="sarima">SARIMA</SelectItem>
                  <SelectItem value="prophet">Prophet</SelectItem>
                  <SelectItem value="ets">ETS</SelectItem>
                  <SelectItem value="holt_winters">Holt-Winters</SelectItem>
                  <SelectItem value="linear_regression">Linear Regression</SelectItem>
                  <SelectItem value="random_forest">Random Forest</SelectItem>
                  <SelectItem value="xgboost">XGBoost</SelectItem>
                  <SelectItem value="lightgbm">LightGBM</SelectItem>
                  <SelectItem value="lstm">LSTM</SelectItem>
                  <SelectItem value="gru">GRU</SelectItem>
                  <SelectItem value="transformer">Transformer</SelectItem>
                  <SelectItem value="ensemble">Ensemble</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Hyperparameters (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.hyperparameters || {}, null, 2)} onChange={(e) => { try { setFormData({ ...formData, hyperparameters: JSON.parse(e.target.value) }); } catch {} }} rows={6} placeholder='{"seasonal_periods": 12, "trend": "add", "seasonal": "add"}' />
            </div>
            <div className="md:col-span-2">
              <Label>Training Config (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.trainingConfig || {}, null, 2)} onChange={(e) => { try { setFormData({ ...formData, trainingConfig: JSON.parse(e.target.value) }); } catch {} }} rows={6} placeholder='{"features": ["demand_lag_1", "demand_lag_7", "month", "promo_flag"], "target": "demand", "lookback_window": 90, "forecast_horizon": 30, "frequency": "daily", "train_split": 0.7, "validation_split": 0.15, "test_split": 0.15}' />
            </div>
          </>
        )}
        {tab === 'forecasts' && (
          <>
            <div>
              <Label>Model *</Label>
              <Select value={formData.modelId} onValueChange={(v) => setFormData({ ...formData, modelId: v })}>
                <SelectTrigger><SelectValue placeholder="Select model" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="model-1">Prophet Demand Model v1.0</SelectItem>
                  <SelectItem value="model-2">XGBoost Ensemble v2.0</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Forecast Horizon (days) *</Label>
              <Input type="number" value={formData.forecastHorizon} onChange={(e) => setFormData({ ...formData, forecastHorizon: parseInt(e.target.value) })} placeholder="30" />
            </div>
            <div>
              <Label>Frequency *</Label>
              <Select value={formData.frequency} onValueChange={(v) => setFormData({ ...formData, frequency: v })}>
                <SelectTrigger><SelectValue placeholder="Select frequency" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Product (Optional)</Label>
              <Select value={formData.productId} onValueChange={(v) => setFormData({ ...formData, productId: v })}>
                <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="prod-1">Industrial Motor IM-5000</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Features (JSON - Optional)</Label>
              <Textarea value={JSON.stringify(formData.features || {}, null, 2)} onChange={(e) => { try { setFormData({ ...formData, features: JSON.parse(e.target.value) }); } catch {} }} rows={4} placeholder='{"base_demand": 1000, "trend": 0.01, "seasonality": 0.1, "noise": 0.05}' />
            </div>
          </>
        )}
        {tab === 'scenarios' && (
          <>
            <div>
              <Label>Model *</Label>
              <Select value={formData.modelId} onValueChange={(v) => setFormData({ ...formData, modelId: v })}>
                <SelectTrigger><SelectValue placeholder="Select model" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="model-1">Prophet Demand Model v1.0</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Optimistic Demand Scenario" />
            </div>
            <div>
              <Label>Scenario Type *</Label>
              <Select value={formData.scenarioType} onValueChange={(v) => setFormData({ ...formData, scenarioType: v })}>
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="baseline">Baseline</SelectItem>
                  <SelectItem value="optimistic">Optimistic</SelectItem>
                  <SelectItem value="pessimistic">Pessimistic</SelectItem>
                  <SelectItem value="stress_test">Stress Test</SelectItem>
                  <SelectItem value="what_if">What-If</SelectItem>
                  <SelectItem value="monte_carlo">Monte Carlo</SelectItem>
                  <SelectItem value="seasonal_adjustment">Seasonal Adjustment</SelectItem>
                  <SelectItem value="promotion_impact">Promotion Impact</SelectItem>
                  <SelectItem value="new_product_launch">New Product Launch</SelectItem>
                  <SelectItem value="supply_disruption">Supply Disruption</SelectItem>
                  <SelectItem value="demand_surge">Demand Surge</SelectItem>
                  <SelectItem value="economic_shock">Economic Shock</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Parameters (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.parameters || {}, null, 2)} onChange={(e) => { try { setFormData({ ...formData, parameters: JSON.parse(e.target.value) }); } catch {} }} rows={4} placeholder='{"adjustment_factor": 1.15}' />
            </div>
          </>
        )}
        {tab === 'inventory' && (
          <>
            <div>
              <Label>Product *</Label>
              <Select value={formData.productId} onValueChange={(v) => setFormData({ ...formData, productId: v })}>
                <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="prod-1">Industrial Motor IM-5000</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Policy Type *</Label>
              <Select value={formData.policyType} onValueChange={(v) => setFormData({ ...formData, policyType: v })}>
                <SelectTrigger><SelectValue placeholder="Select policy" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed_order_quantity">Fixed Order Quantity (EOQ)</SelectItem>
                  <SelectItem value="fixed_time_period">Fixed Time Period</SelectItem>
                  <SelectItem value="min_max">Min-Max</SelectItem>
                  <SelectItem value="base_stock">Base Stock</SelectItem>
                  <SelectItem value="s_s_policy">(s,S) Policy</SelectItem>
                  <SelectItem value="r_q_policy">(R,Q) Policy</SelectItem>
                  <SelectItem value="ddmrp">DDMRP</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Lead Time (days) *</Label>
              <Input type="number" value={formData.leadTime} onChange={(e) => setFormData({ ...formData, leadTime: parseInt(e.target.value) })} placeholder="14" />
            </div>
            <div>
              <Label>Service Level Target *</Label>
              <Input type="number" value={formData.serviceLevel} onChange={(e) => setFormData({ ...formData, serviceLevel: parseFloat(e.target.value) })} placeholder="0.95" step="0.01" min="0" max="1" />
            </div>
            <div>
              <Label>Holding Cost/unit/year *</Label>
              <Input type="number" value={formData.holdingCost} onChange={(e) => setFormData({ ...formData, holdingCost: parseFloat(e.target.value) })} placeholder="25" step="0.01" />
            </div>
            <div>
              <Label>Ordering Cost/order *</Label>
              <Input type="number" value={formData.orderingCost} onChange={(e) => setFormData({ ...formData, orderingCost: parseFloat(e.target.value) })} placeholder="150" step="0.01" />
            </div>
            <div>
              <Label>Unit Cost *</Label>
              <Input type="number" value={formData.unitCost} onChange={(e) => setFormData({ ...formData, unitCost: parseFloat(e.target.value) })} placeholder="500" step="0.01" />
            </div>
            <div>
              <Label>Avg Daily Demand *</Label>
              <Input type="number" value={formData.avgDemand} onChange={(e) => setFormData({ ...formData, avgDemand: parseFloat(e.target.value) })} placeholder="50" step="0.01" />
            </div>
            <div>
              <Label>Demand Std Dev *</Label>
              <Input type="number" value={formData.demandStdDev} onChange={(e) => setFormData({ ...formData, demandStdDev: parseFloat(e.target.value) })} placeholder="15" step="0.01" />
            </div>
            <div>
              <Label>Demand CV *</Label>
              <Input type="number" value={formData.cv} onChange={(e) => setFormData({ ...formData, cv: parseFloat(e.target.value) })} placeholder="0.3" step="0.01" />
            </div>
          </>
        )}
        {tab === 'replenishment' && (
          <>
            <div>
              <Label>Product *</Label>
              <Select value={formData.productId} onValueChange={(v) => setFormData({ ...formData, productId: v })}>
                <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="prod-1">Industrial Motor IM-5000</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Trigger Type *</Label>
              <Select value={formData.triggerType} onValueChange={(v) => setFormData({ ...formData, triggerType: v })}>
                <SelectTrigger><SelectValue placeholder="Select trigger" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="reorder_point">Reorder Point</SelectItem>
                  <SelectItem value="time_based">Time Based</SelectItem>
                  <SelectItem value="demand_based">Demand Based</SelectItem>
                  <SelectItem value="forecast_based">Forecast Based</SelectItem>
                  <SelectItem value="ddmrp_buffer">DDMRP Buffer</SelectItem>
                  <SelectItem value="kanban">Kanban</SelectItem>
                  <SelectItem value="vmi">VMI</SelectItem>
                  <SelectItem value="consignment">Consignment</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Recommended Quantity *</Label>
              <Input type="number" value={formData.recommendedQuantity} onChange={(e) => setFormData({ ...formData, recommendedQuantity: parseFloat(e.target.value) })} placeholder="500" step="0.001" />
            </div>
            <div>
              <Label>Due Date</Label>
              <Input type="date" value={formData.dueDate} onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <Label>Context (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.context || {}, null, 2)} onChange={(e) => { try { setFormData({ ...formData, context: JSON.parse(e.target.value) }); } catch {} }} rows={4} placeholder='{"current_inventory": 200, "on_order_quantity": 100, "forecast_demand": 50, "safety_stock": 50, "days_of_supply": 4, "urgency": "medium"}' />
            </div>
          </>
        )}
        {tab === 'network' && (
          <>
            <div className="md:col-span-2">
              <Label>Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Global Supply Chain Network" />
            </div>
            <div className="md:col-span-2">
              <Label>Nodes (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.nodes || [], null, 2)} onChange={(e) => { try { setFormData({ ...formData, nodes: JSON.parse(e.target.value) }); } catch {} }} rows={8} placeholder='[{"node_id": "supplier-1", "name": "Steel Supplier", "type": "supplier", "location": {"city": "Pittsburgh", "country": "USA", "coordinates": {"lat": 40.44, "lng": -79.99}}, "capacity": {"throughput_capacity": 100000}, "costs": {"fixed_cost_per_period": 50000}}]' />
            </div>
            <div className="md:col-span-2">
              <Label>Edges (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.edges || [], null, 2)} onChange={(e) => { try { setFormData({ ...formData, edges: JSON.parse(e.target.value) }); } catch {} }} rows={8} placeholder='[{"edge_id": "edge-1", "from_node": "supplier-1", "to_node": "plant-1", "mode": "truck", "distance_km": 500, "transit_time_days": 2, "capacity_per_period": 10000, "cost_per_unit": 0.5}]' />
            </div>
            <div className="md:col-span-2">
              <Label>Products (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.products || [], null, 2)} onChange={(e) => { try { setFormData({ ...formData, products: JSON.parse(e.target.value) }); } catch {} }} rows={6} placeholder='[{"product_id": "prod-1", "source_nodes": ["supplier-1"], "demand_nodes": ["plant-1"], "demand_profile": {"avg_daily_demand": 100}}]' />
            </div>
          </>
        )}
        {tab === 'optimization' && (
          <>
            <div>
              <Label>Network *</Label>
              <Select value={formData.networkId} onValueChange={(v) => setFormData({ ...formData, networkId: v })}>
                <SelectTrigger><SelectValue placeholder="Select network" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="network-1">Global Supply Chain Network</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Cost Optimization Run" />
            </div>
            <div>
              <Label>Objective *</Label>
              <Select value={formData.objective} onValueChange={(v) => setFormData({ ...formData, objective: v })}>
                <SelectTrigger><SelectValue placeholder="Select objective" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="minimize_cost">Minimize Cost</SelectItem>
                  <SelectItem value="minimize_time">Minimize Time</SelectItem>
                  <SelectItem value="minimize_carbon">Minimize Carbon</SelectItem>
                  <SelectItem value="maximize_service_level">Maximize Service Level</SelectItem>
                  <SelectItem value="maximize_utilization">Maximize Utilization</SelectItem>
                  <SelectItem value="balanced">Balanced</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Solver Config (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.solverConfig || {}, null, 2)} onChange={(e) => { try { setFormData({ ...formData, solverConfig: JSON.parse(e.target.value) }); } catch {} }} rows={6} placeholder='{"solver": "ortools", "time_limit_seconds": 300, "optimality_gap": 0.01, "threads": 4}' />
            </div>
          </>
        )}
        {tab === 'disruptions' && (
          <>
            <div className="md:col-span-2">
              <Label>Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Steel Supplier Bankruptcy" />
            </div>
            <div>
              <Label>Disruption Type *</Label>
              <Select value={formData.disruptionType} onValueChange={(v) => setFormData({ ...formData, disruptionType: v })}>
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="supplier_failure">Supplier Failure</SelectItem>
                  <SelectItem value="transport_delay">Transport Delay</SelectItem>
                  <SelectItem value="natural_disaster">Natural Disaster</SelectItem>
                  <SelectItem value="geopolitical">Geopolitical</SelectItem>
                  <SelectItem value="pandemic">Pandemic</SelectItem>
                  <SelectItem value="cyber_attack">Cyber Attack</SelectItem>
                  <SelectItem value="quality_issue">Quality Issue</SelectItem>
                  <SelectItem value="regulatory_change">Regulatory Change</SelectItem>
                  <SelectItem value="demand_spike">Demand Spike</SelectItem>
                  <SelectItem value="capacity_constraint">Capacity Constraint</SelectItem>
                  <SelectItem value="financial_distress">Financial Distress</SelectItem>
                  <SelectItem value="labor_dispute">Labor Dispute</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Risk Level *</Label>
              <Select value={formData.riskLevel} onValueChange={(v) => setFormData({ ...formData, riskLevel: v })}>
                <SelectTrigger><SelectValue placeholder="Select risk" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="very_low">Very Low</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="very_high">Very High</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Start Date *</Label>
              <Input type="date" value={formData.startDate} onChange={(e) => setFormData({ ...formData, startDate: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <Label>Affected Entities (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.affectedEntities || {}, null, 2)} onChange={(e) => { try { setFormData({ ...formData, affectedEntities: JSON.parse(e.target.value) }); } catch {} }} rows={6} placeholder='{"suppliers": [{"supplier_id": "sup-1", "impact": "critical", "details": "Primary steel supplier"}]}' />
            </div>
            <div className="md:col-span-2">
              <Label>Impact Assessment (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.impactAssessment || {}, null, 2)} onChange={(e) => { try { setFormData({ ...formData, impactAssessment: JSON.parse(e.target.value) }); } catch {} }} rows={6} placeholder='{"demand_impact": {"affected_products": ["prod-1"], "demand_change_percentage": -20, "duration_days": 30}, "financial_impact": {"estimated_revenue_loss": 500000}}' />
            </div>
          </>
        )}
        {tab === 'kpis' && (
          <>
            <div>
              <Label>KPI Type *</Label>
              <Select value={formData.kpiType} onValueChange={(v) => setFormData({ ...formData, kpiType: v })}>
                <SelectTrigger><SelectValue placeholder="Select KPI" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="forecast_accuracy_mape">Forecast Accuracy (MAPE)</SelectItem>
                  <SelectItem value="forecast_accuracy_rmse">Forecast Accuracy (RMSE)</SelectItem>
                  <SelectItem value="forecast_accuracy_mae">Forecast Accuracy (MAE)</SelectItem>
                  <SelectItem value="forecast_bias">Forecast Bias</SelectItem>
                  <SelectItem value="forecast_coverage">Forecast Coverage</SelectItem>
                  <SelectItem value="inventory_turns">Inventory Turns</SelectItem>
                  <SelectItem value="days_of_supply">Days of Supply</SelectItem>
                  <SelectItem value="service_level">Service Level</SelectItem>
                  <SelectItem value="fill_rate">Fill Rate</SelectItem>
                  <SelectItem value="otif_rate">OTIF Rate</SelectItem>
                  <SelectItem value="stockout_rate">Stockout Rate</SelectItem>
                  <SelectItem value="backorder_rate">Backorder Rate</SelectItem>
                  <SelectItem value="carrying_cost">Carrying Cost</SelectItem>
                  <SelectItem value="ordering_cost">Ordering Cost</SelectItem>
                  <SelectItem value="shortage_cost">Shortage Cost</SelectItem>
                  <SelectItem value="total_supply_chain_cost">Total Supply Chain Cost</SelectItem>
                  <SelectItem value="cash_to_cash_cycle">Cash-to-Cash Cycle</SelectItem>
                  <SelectItem value="supply_chain_responsiveness">Supply Chain Responsiveness</SelectItem>
                  <SelectItem value="perfect_order_rate">Perfect Order Rate</SelectItem>
                  <SelectItem value="supply_chain_agility">Supply Chain Agility</SelectItem>
                  <SelectItem value="risk_exposure_index">Risk Exposure Index</SelectItem>
                  <SelectItem value="carbon_footprint">Carbon Footprint</SelectItem>
                  <SelectItem value="network_optimization_savings">Network Optimization Savings</SelectItem>
                  <SelectItem value="scenario_planning_coverage">Scenario Planning Coverage</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>KPI Name *</Label>
              <Input value={formData.kpiName} onChange={(e) => setFormData({ ...formData, kpiName: e.target.value })} placeholder="Monthly MAPE" />
            </div>
            <div>
              <Label>Value *</Label>
              <Input type="number" value={formData.value} onChange={(e) => setFormData({ ...formData, value: parseFloat(e.target.value) })} placeholder="8.5" step="0.01" />
            </div>
            <div>
              <Label>Unit *</Label>
              <Input value={formData.unit} onChange={(e) => setFormData({ ...formData, unit: e.target.value })} placeholder="%" />
            </div>
            <div>
              <Label>Period Start *</Label>
              <Input type="date" value={formData.periodStart} onChange={(e) => setFormData({ ...formData, periodStart: e.target.value })} />
            </div>
            <div>
              <Label>Period End *</Label>
              <Input type="date" value={formData.periodEnd} onChange={(e) => setFormData({ ...formData, periodEnd: e.target.value })} />
            </div>
            <div>
              <Label>Target Value</Label>
              <Input type="number" value={formData.targetValue} onChange={(e) => setFormData({ ...formData, targetValue: parseFloat(e.target.value) })} placeholder="5.0" step="0.01" />
            </div>
            <div>
              <Label>Target Date</Label>
              <Input type="date" value={formData.targetDate} onChange={(e) => setFormData({ ...formData, targetDate: e.target.value })} />
            </div>
          </>
        )}
      </div>
      <div className="flex justify-end gap-3 pt-4 border-t">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={Object.keys(formData).length === 0}>
          {tab === 'forecasts' ? 'Generate Forecast' : initialData ? 'Update' : 'Create'}
        </Button>
      </div>
    </form>
  );
};

// Detail View Component
const PredictiveSupplyChainDetailView: React.FC<{
  item: any;
  tab: string;
  onClose: () => void;
}> = ({ item, tab, onClose }) => {
  if (!item) return null;

  return (
    <div className="p-4 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-medium">{item.name || item.submission_number || item.control_plan_number || item.study_number || item.kpi_name}</h3>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}><X className="w-5 h-5" /></Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Object.entries(item).map(([key, value]) => {
          if (key === 'id' || key === 'created_at' || key === 'updated_at' || key === 'organization_id') return null;
          if (typeof value === 'object' && value !== null && !Array.isArray(value)) return null;
          if (Array.isArray(value)) return null;
          return (
            <div key={key} className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500 uppercase tracking-wider">{key.replace(/_/g, ' ')}</p>
              <p className="font-mono text-sm">{value === null || value === undefined ? 'N/A' : String(value)}</p>
            </div>
          );
        })}
      </div>

      {tab === 'models' && item.performance_metrics && (
        <div>
          <h4 className="font-medium mb-3">Performance Metrics</h4>
          <div className="grid gap-4 md:grid-cols-4">
            {(['train', 'validation', 'test', 'backtest'] as const).map((split) => (
              <div key={split} className="p-4 bg-gray-50 rounded-lg border-l-4 border-blue-500">
                <h5 className="font-medium capitalize mb-2">{split}</h5>
                <div className="space-y-1 text-sm">
                  {Object.entries(item.performance_metrics[split] || {}).map(([metric, val]) => (
                    <div key={metric} className="flex justify-between">
                      <span className="text-gray-600">{metric.toUpperCase()}</span>
                      <span className="font-mono">{(val as number).toFixed(4)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'forecasts' && item.components && (
        <div>
          <h4 className="font-medium mb-3">Forecast Components</h4>
          <div className="grid gap-4 md:grid-cols-4">
            {Object.entries(item.components).map(([comp, val]) => (
              <div key={comp} className="p-4 bg-gray-50 rounded-lg">
                <p className="text-xs text-gray-500 capitalize">{comp}</p>
                <p className="text-2xl font-bold text-blue-600">{String(val ?? '')}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'scenarios' && item.results && (
        <div>
          <h4 className="font-medium mb-3">Scenario Results</h4>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Total Demand</p>
              <p className="text-2xl font-bold">{item.results.summary_statistics?.total_demand?.toLocaleString()}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Avg Daily Demand</p>
              <p className="text-2xl font-bold">{item.results.summary_statistics?.avg_daily_demand?.toLocaleString()}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Peak Demand</p>
              <p className="text-2xl font-bold">{item.results.summary_statistics?.peak_demand?.toLocaleString()}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Stockout Probability</p>
              <p className="text-2xl font-bold text-red-600">{(item.results.risk_metrics?.probability_of_stockout * 100 || 0).toFixed(1)}%</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">VaR 95%</p>
              <p className="text-2xl font-bold">{item.results.risk_metrics?.var_95?.toLocaleString()}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">CVaR 95%</p>
              <p className="text-2xl font-bold">{item.results.risk_metrics?.cvar_95?.toLocaleString()}</p>
            </div>
          </div>
        </div>
      )}

      {tab === 'inventory' && item.optimization_results && (
        <div>
          <h4 className="font-medium mb-3">Optimization Results</h4>
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Reorder Point</p>
              <p className="text-2xl font-bold">{item.optimization_results.optimal_reorder_point?.toLocaleString()}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Order Quantity</p>
              <p className="text-2xl font-bold">{item.optimization_results.optimal_order_quantity?.toLocaleString()}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Service Level</p>
              <p className="text-2xl font-bold text-green-600">{(item.optimization_results.service_level_achieved * 100 || 0).toFixed(1)}%</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Total Cost</p>
              <p className="text-2xl font-bold">${item.optimization_results.total_cost?.toLocaleString()}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Inventory Turns</p>
              <p className="text-2xl font-bold">{item.optimization_results.inventory_turns?.toFixed(1)}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Avg Inventory</p>
              <p className="text-2xl font-bold">{item.optimization_results.avg_inventory_level?.toLocaleString()}</p>
            </div>
          </div>
        </div>
      )}

      {tab === 'network' && item.validation_results && (
        <div>
          <h4 className="font-medium mb-3">Validation Results</h4>
          <div className="p-4 bg-gray-50 rounded-lg">
            <div className="flex items-center justify-between mb-4">
              <span className="font-medium">Feasible</span>
              {item.validation_results.feasible ? (
                <Badge variant="default"><CheckCircle className="w-4 h-4 mr-1" /> Yes</Badge>
              ) : (
                <Badge variant="destructive"><XCircle className="w-4 h-4 mr-1" /> No</Badge>
              )}
            </div>
            {item.validation_results.violations && item.validation_results.violations.length > 0 && (
              <div className="space-y-2">
                <p className="font-medium text-red-600">Violations:</p>
                {item.validation_results.violations.map((v: any, idx: number) => (
                  <div key={idx} className="p-2 bg-red-50 border-l-4 border-red-500 text-sm">
                    <span className="font-medium">{v.constraint}</span>: {v.message}
                  </div>
                ))}
              </div>
            )}
            {item.validation_results.warnings && item.validation_results.warnings.length > 0 && (
              <div className="space-y-2 mt-4">
                <p className="font-medium text-yellow-600">Warnings:</p>
                {item.validation_results.warnings.map((w: any, idx: number) => (
                  <div key={idx} className="p-2 bg-yellow-50 border-l-4 border-yellow-500 text-sm">{w}</div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'optimization' && item.solution && (
        <div>
          <h4 className="font-medium mb-3">Optimization Solution</h4>
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Status</p>
              <p className="text-lg font-bold capitalize">{item.solution.status}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Objective Value</p>
              <p className="text-2xl font-bold">{item.solution.objective_value?.toFixed(2)}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Total Cost</p>
              <p className="text-2xl font-bold">${item.solution.total_cost?.toLocaleString()}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Total Carbon</p>
              <p className="text-2xl font-bold">{item.solution.total_carbon?.toFixed(1)} tCO₂e</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Solve Time</p>
              <p className="text-2xl font-bold">{item.solution.solve_time_seconds?.toFixed(1)}s</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Optimality Gap</p>
              <p className="text-2xl font-bold">{(item.solution.gap * 100 || 0).toFixed(2)}%</p>
            </div>
          </div>
        </div>
      )}

      {tab === 'disruptions' && item.mitigation_strategies && (
        <div>
          <h4 className="font-medium mb-3">Mitigation Strategies</h4>
          <div className="space-y-2">
            {item.mitigation_strategies.map((strategy: any, idx: number) => (
              <div key={idx} className="p-4 bg-gray-50 rounded-lg border-l-4 border-blue-500">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{strategy.name}</span>
                  <Badge variant={strategy.residual_risk === 'critical' || strategy.residual_risk === 'very_high' ? 'destructive' : strategy.residual_risk === 'high' ? 'default' : 'outline'}>
                    Residual: {strategy.residual_risk}
                  </Badge>
                </div>
                <p className="text-sm text-gray-600 mt-1">{strategy.description}</p>
                <div className="flex gap-4 mt-2 text-sm text-gray-500">
                  <span>Type: {strategy.type}</span>
                  <span>Cost: ${strategy.cost?.toLocaleString()}</span>
                  <span>Time: {strategy.implementation_time_days} days</span>
                  <span>Effectiveness: {strategy.effectiveness}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default PredictiveSupplyChainPage;