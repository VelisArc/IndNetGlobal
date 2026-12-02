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
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
  Toast,
  ToastProvider,
  ToastTitle,
  ToastDescription,
  ToastAction,
  Toaster,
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
} from '@/components/ui';
import { api } from '@/lib/api';
import { format } from 'date-fns';
import {
  Package,
  Recycle,
  Leaf,
  Factory,
  Truck,
  Warehouse,
  BarChart3,
  Target,
  AlertTriangle,
  Plus,
  Search,
  Filter,
  Download,
  Edit,
  Trash2,
  Eye,
  Settings,
  Calendar,
  DollarSign,
  Gauge,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  FileText,
  Link2,
  Shield,
  Zap,
  Brain,
  Globe,
  Users,
  ClipboardList,
  CheckCircle,
  XCircle,
  X,
  Archive,
  Box,
  Cloud as Co2,
  Clock,
  Loader2,
} from '@/components/icons/lucide-fallback';

const CircularEconomyPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'dpp' | 'instances' | 'materials' | 'lca' | 'carbon' | 'nodes' | 'flows' | 'symbiosis' | 'kpis'>('dpp');
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // DPPs
  const { data: dppsData, isLoading: dppsLoading, refetch: refetchDPPs } = useQuery({
    queryKey: ['circular-economy', 'dpps', searchTerm, filters],
    queryFn: () => api.get('/private/circular-economy/dpps', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Product Instances
  const { data: instancesData, isLoading: instancesLoading } = useQuery({
    queryKey: ['circular-economy', 'instances', searchTerm, filters],
    queryFn: () => api.get('/private/circular-economy/instances', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Material Passports
  const { data: materialsData, isLoading: materialsLoading } = useQuery({
    queryKey: ['circular-economy', 'materials', searchTerm, filters],
    queryFn: () => api.get('/private/circular-economy/material-passports', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // LCAs
  const { data: lcasData, isLoading: lcasLoading } = useQuery({
    queryKey: ['circular-economy', 'lcas', searchTerm, filters],
    queryFn: () => api.get('/private/circular-economy/lcas', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Carbon Credits
  const { data: carbonData, isLoading: carbonLoading } = useQuery({
    queryKey: ['circular-economy', 'carbon', searchTerm, filters],
    queryFn: () => api.get('/private/circular-economy/carbon-credits', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Supply Chain Nodes
  const { data: nodesData, isLoading: nodesLoading } = useQuery({
    queryKey: ['circular-economy', 'nodes', searchTerm, filters],
    queryFn: () => api.get('/private/circular-economy/nodes', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Material Flows
  const { data: flowsData, isLoading: flowsLoading } = useQuery({
    queryKey: ['circular-economy', 'flows', searchTerm, filters],
    queryFn: () => api.get('/private/circular-economy/material-flows', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Symbiosis Exchanges
  const { data: symbiosisData, isLoading: symbiosisLoading } = useQuery({
    queryKey: ['circular-economy', 'symbiosis', searchTerm, filters],
    queryFn: () => api.get('/private/circular-economy/symbiosis', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // KPIs
  const { data: kpisData, isLoading: kpisLoading } = useQuery({
    queryKey: ['circular-economy', 'kpis', filters],
    queryFn: () => api.get('/private/circular-economy/kpis', { params: filters }).then(r => r.data),
  });

  // Circularity Indicators
  const { data: indicatorsData, isLoading: indicatorsLoading } = useQuery({
    queryKey: ['circular-economy', 'indicators'],
    queryFn: () => api.get('/private/circular-economy/indicators', { params: { periodStart: new Date(Date.now() - 30 * 86400000).toISOString(), periodEnd: new Date().toISOString() } }).then(r => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => {
      switch (activeTab) {
        case 'dpp': return api.post('/private/circular-economy/dpps', data).then(r => r.data);
        case 'instances': return api.post('/private/circular-economy/instances', data).then(r => r.data);
        case 'materials': return api.post('/private/circular-economy/material-passports', data).then(r => r.data);
        case 'lca': return api.post('/private/circular-economy/lcas', data).then(r => r.data);
        case 'carbon': return api.post('/private/circular-economy/carbon-credits', data).then(r => r.data);
        case 'nodes': return api.post('/private/circular-economy/nodes', data).then(r => r.data);
        case 'flows': return api.post('/private/circular-economy/material-flows', data).then(r => r.data);
        case 'symbiosis': return api.post('/private/circular-economy/symbiosis', data).then(r => r.data);
        case 'kpis': return api.post('/private/circular-economy/kpis', data).then(r => r.data);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['circular-economy', activeTab] });
      setShowCreateDialog(false);
      setToast({ message: 'Created successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to create', type: 'error' });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.patch(`/private/circular-economy/dpps/${id}`, data).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['circular-economy', 'dpps'] });
      setSelectedItem(null);
      setToast({ message: 'Updated successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to update', type: 'error' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/private/circular-economy/dpps/${id}`).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['circular-economy', 'dpps'] });
      setToast({ message: 'Deleted successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to delete', type: 'error' });
    },
  });

  const publishDPPMutation = useMutation({
    mutationFn: (id: string) => api.post(`/private/circular-economy/dpps/${id}/publish`).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['circular-economy', 'dpps'] });
      setToast({ message: 'DPP published successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to publish', type: 'error' });
    },
  });

  const recordLifecycleEventMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.post(`/private/circular-economy/instances/${id}/lifecycle-events`, data).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['circular-economy', 'instances'] });
      setToast({ message: 'Lifecycle event recorded', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to record event', type: 'error' });
    },
  });

  const getTabData = () => {
    switch (activeTab) {
      case 'dpp': return { data: dppsData, loading: dppsLoading };
      case 'instances': return { data: instancesData, loading: instancesLoading };
      case 'materials': return { data: materialsData, loading: materialsLoading };
      case 'lca': return { data: lcasData, loading: lcasLoading };
      case 'carbon': return { data: carbonData, loading: carbonLoading };
      case 'nodes': return { data: nodesData, loading: nodesLoading };
      case 'flows': return { data: flowsData, loading: flowsLoading };
      case 'symbiosis': return { data: symbiosisData, loading: symbiosisLoading };
      case 'kpis': return { data: kpisData, loading: kpisLoading };
      default: return { data: null, loading: false };
    }
  };

  const { data: currentData, loading: currentLoading } = getTabData();
  const items = currentData?.data || [];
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

  const handlePublishDPP = (id: string) => {
    publishDPPMutation.mutate(id);
  };

  const handleRecordLifecycleEvent = (id: string, eventData: any) => {
    recordLifecycleEventMutation.mutate({ id, data: eventData });
  };

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { variant: 'default' | 'secondary' | 'destructive' | 'outline'; icon: React.ReactNode }> = {
      draft: { variant: 'outline', icon: <FileText className="w-3 h-3" /> },
      active: { variant: 'default', icon: <CheckCircle className="w-3 h-3" /> },
      updated: { variant: 'secondary', icon: <RefreshCw className="w-3 h-3" /> },
      published: { variant: 'default', icon: <Globe className="w-3 h-3" /> },
      expired: { variant: 'destructive', icon: <XCircle className="w-3 h-3" /> },
      revoked: { variant: 'destructive', icon: <Shield className="w-3 h-3" /> },
      in_use: { variant: 'default', icon: <Zap className="w-3 h-3" /> },
      collected: { variant: 'secondary', icon: <Package className="w-3 h-3" /> },
      refurbishing: { variant: 'outline', icon: <Settings className="w-3 h-3" /> },
      refurbished: { variant: 'default', icon: <Recycle className="w-3 h-3" /> },
      recycling: { variant: 'outline', icon: <Recycle className="w-3 h-3" /> },
      recycled: { variant: 'default', icon: <Leaf className="w-3 h-3" /> },
      disposed: { variant: 'destructive', icon: <Trash2 className="w-3 h-3" /> },
      pending: { variant: 'outline', icon: <Clock className="w-3 h-3" /> },
      verified: { variant: 'default', icon: <CheckCircle className="w-3 h-3" /> },
      issued: { variant: 'default', icon: <DollarSign className="w-3 h-3" /> },
      retired: { variant: 'secondary', icon: <Archive className="w-3 h-3" /> },
      rejected: { variant: 'destructive', icon: <XCircle className="w-3 h-3" /> },
      proposed: { variant: 'outline', icon: <Brain className="w-3 h-3" /> },
      negotiating: { variant: 'outline', icon: <Users className="w-3 h-3" /> },
      completed: { variant: 'default', icon: <CheckCircle className="w-3 h-3" /> },
      terminated: { variant: 'destructive', icon: <XCircle className="w-3 h-3" /> },
      identified: { variant: 'outline', icon: <AlertTriangle className="w-3 h-3" /> },
      monitoring: { variant: 'secondary', icon: <Eye className="w-3 h-3" /> },
      contained: { variant: 'default', icon: <Shield className="w-3 h-3" /> },
      resolved: { variant: 'default', icon: <CheckCircle className="w-3 h-3" /> },
      escalated: { variant: 'destructive', icon: <AlertTriangle className="w-3 h-3" /> },
    };
    const config = statusConfig[status] || { variant: 'outline', icon: <FileText className="w-3 h-3" /> };
    return (
      <Badge variant={config.variant} className="gap-1">
        {config.icon}
        {status.charAt(0).toUpperCase() + status.slice(1).replace('_', ' ')}
      </Badge>
    );
  };

  const tabs = [
    { id: 'dpp', label: 'Digital Product Passports', icon: Package, count: dppsData?.total || 0 },
    { id: 'instances', label: 'Product Instances', icon: Box, count: instancesData?.total || 0 },
    { id: 'materials', label: 'Material Passports', icon: Factory, count: materialsData?.total || 0 },
    { id: 'lca', label: 'Life Cycle Assessments', icon: Leaf, count: lcasData?.total || 0 },
    { id: 'carbon', label: 'Carbon Credits', icon: Co2, count: carbonData?.total || 0 },
    { id: 'nodes', label: 'Supply Chain Nodes', icon: Warehouse, count: nodesData?.total || 0 },
    { id: 'flows', label: 'Material Flows', icon: Truck, count: flowsData?.total || 0 },
    { id: 'symbiosis', label: 'Industrial Symbiosis', icon: Link2, count: symbiosisData?.total || 0 },
    { id: 'kpis', label: 'KPIs & Indicators', icon: BarChart3, count: kpisData?.length || 0 },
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
          <h1 className="text-3xl font-bold text-gray-900">Circular Economy</h1>
          <p className="text-gray-600 mt-1">
            Digital Product Passports, Material Circularity, LCA, Carbon Credits & Industrial Symbiosis
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => refetchDPPs()} disabled={currentLoading}>
            <RefreshCw className={`w-4 h-4 ${currentLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button onClick={() => setShowCreateDialog(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Create {tabs.find(t => t.id === activeTab)?.label?.split(' ')[0] || 'Item'}
          </Button>
        </div>
      </div>

      {/* Circularity Indicators Summary */}
      {indicatorsData && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg"><Recycle className="w-5 h-5 text-blue-600" /></div>
                <div>
                  <p className="text-sm text-gray-600">Material Circularity Indicator</p>
                  <p className="text-2xl font-bold text-gray-900">{(indicatorsData.materialCircularityIndicator * 100).toFixed(1)}%</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-100 rounded-lg"><ArrowUpRight className="w-5 h-5 text-green-600" /></div>
                <div>
                  <p className="text-sm text-gray-600">Recycled Input Rate</p>
                  <p className="text-2xl font-bold text-gray-900">{(indicatorsData.recycledInputRate * 100).toFixed(1)}%</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 rounded-lg"><Recycle className="w-5 h-5 text-purple-600" /></div>
                <div>
                  <p className="text-sm text-gray-600">Recycling Rate</p>
                  <p className="text-2xl font-bold text-gray-900">{(indicatorsData.recyclingRate * 100).toFixed(1)}%</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-100 rounded-lg"><ArrowUpRight className="w-5 h-5 text-orange-600" /></div>
                <div>
                  <p className="text-sm text-gray-600">Reuse Rate</p>
                  <p className="text-2xl font-bold text-gray-900">{(indicatorsData.reuseRate * 100).toFixed(1)}%</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-100 rounded-lg"><Leaf className="w-5 h-5 text-emerald-600" /></div>
                <div>
                  <p className="text-sm text-gray-600">Waste Diversion Rate</p>
                  <p className="text-2xl font-bold text-gray-900">{(indicatorsData.wasteDiversionRate * 100).toFixed(1)}%</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-red-100 rounded-lg"><ArrowDownRight className="w-5 h-5 text-red-600" /></div>
                <div>
                  <p className="text-sm text-gray-600">Carbon Footprint Reduction</p>
                  <p className="text-2xl font-bold text-gray-900">{indicatorsData.carbonFootprintReduction.toFixed(1)} kg CO₂e</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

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
                        {tab.id === 'dpp' && (
                          <>
                            <TableHead>DPP ID</TableHead>
                            <TableHead>Product</TableHead>
                            <TableHead>Version</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>MCI</TableHead>
                            <TableHead>Carbon (kg CO₂e)</TableHead>
                            <TableHead>Published</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'instances' && (
                          <>
                            <TableHead>Serial Number</TableHead>
                            <TableHead>Product</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Current Owner</TableHead>
                            <TableHead>Condition</TableHead>
                            <TableHead>Last Event</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'materials' && (
                          <>
                            <TableHead>Material ID</TableHead>
                            <TableHead>Name</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Recyclability</TableHead>
                            <TableHead>Carbon/kg CO₂e</TableHead>
                            <TableHead>Criticality</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'lca' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Standard</TableHead>
                            <TableHead>Scope</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Carbon (kg CO₂e)</TableHead>
                            <TableHead>Verified</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'carbon' && (
                          <>
                            <TableHead>Project</TableHead>
                            <TableHead>Registry</TableHead>
                            <TableHead>Vintage</TableHead>
                            <TableHead>Quantity (tCO₂e)</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Retired</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'nodes' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Location</TableHead>
                            <TableHead>Capacity (t/yr)</TableHead>
                            <TableHead>Recovery Rate</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'flows' && (
                          <>
                            <TableHead>From → To</TableHead>
                            <TableHead>Material</TableHead>
                            <TableHead>Quantity (t)</TableHead>
                            <TableHead>Quality</TableHead>
                            <TableHead>CO₂e (kg)</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'symbiosis' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Provider → Receiver</TableHead>
                            <TableHead>Resource</TableHead>
                            <TableHead>Annual Qty (t)</TableHead>
                            <TableHead>CO₂e Savings (t/yr)</TableHead>
                            <TableHead>Status</TableHead>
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
                          {tab.id === 'dpp' && (
                            <>
                              <TableCell className="font-mono text-sm">{item.dpp_id}</TableCell>
                              <TableCell>
                                <div>
                                  <p className="font-medium">{item.product?.name || item.product_id}</p>
                                  <p className="text-sm text-gray-500">{item.product?.sku || ''}</p>
                                </div>
                              </TableCell>
                              <TableCell>{item.version}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <Progress value={item.circularity_metrics?.material_circularity_indicator * 100 || 0} className="w-24 h-2" />
                                  <span className="text-sm font-medium">{(item.circularity_metrics?.material_circularity_indicator * 100 || 0).toFixed(0)}%</span>
                                </div>
                              </TableCell>
                              <TableCell>{item.carbon_footprint?.total_kg_co2e?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>{item.published_at ? format(new Date(item.published_at), 'MMM d, yyyy') : 'Not published'}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>}
                                  {item.status !== 'published' && <Button variant="ghost" size="icon" onClick={() => handlePublishDPP(item.id)}><Globe className="w-4 h-4" /></Button>}
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>}
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'instances' && (
                            <>
                              <TableCell className="font-mono text-sm">{item.serial_number}</TableCell>
                              <TableCell>{item.dpp?.product?.name || item.dpp_id}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{item.current_owner?.name || item.current_custodian?.entity_name || 'N/A'}</TableCell>
                              <TableCell>
                                <Progress value={item.current_condition?.overall_score || 0} className="w-24 h-2" />
                                <span className="text-sm ml-1">{(item.current_condition?.overall_score || 0).toFixed(0)}%</span>
                              </TableCell>
                              <TableCell>
                                {item.lifecycle_events?.[item.lifecycle_events.length - 1] ? (
                                  <>
                                    <p className="text-sm">{item.lifecycle_events[item.lifecycle_events.length - 1].stage}</p>
                                    <p className="text-xs text-gray-500">{format(new Date(item.lifecycle_events[item.lifecycle_events.length - 1].timestamp), 'MMM d, yyyy')}</p>
                                  </>
                                ) : 'No events'}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem({ ...item, showLifecycleModal: true }); setShowCreateDialog(true); }}><ClipboardList className="w-4 h-4" /></Button>
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>}
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'materials' && (
                            <>
                              <TableCell className="font-mono text-sm">{item.material_id}</TableCell>
                              <TableCell>{item.material_name}</TableCell>
                              <TableCell><Badge variant="outline">{item.material_type}</Badge></TableCell>
                              <TableCell>
                                <Progress value={item.circularity_potential?.recyclability_rate * 100 || 0} className="w-24 h-2" />
                                <span className="text-sm ml-1">{(item.circularity_potential?.recyclability_rate * 100 || 0).toFixed(0)}%</span>
                              </TableCell>
                              <TableCell>{item.environmental_impact?.carbon_footprint_kg_co2e_per_kg?.toFixed(2) || 'N/A'}</TableCell>
                              <TableCell>
                                <Badge variant={item.circularity_potential?.criticality?.is_critical_raw_material ? 'destructive' : 'secondary'}>
                                  {item.circularity_potential?.criticality?.is_critical_raw_material ? 'Critical' : 'Normal'}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>}
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>}
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'lca' && (
                            <>
                              <TableCell>{item.name}</TableCell>
                              <TableCell><Badge variant="outline">{item.standard}</Badge></TableCell>
                              <TableCell>{item.scope.replace('_', ' ')}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{item.impact_assessment?.key_impact_categories?.climate_change_kg_co2e?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>{item.verification?.verified ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-gray-300" />}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>}
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>}
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'carbon' && (
                            <>
                              <TableCell>{item.project_name}</TableCell>
                              <TableCell><Badge variant="outline">{item.registry}</Badge></TableCell>
                              <TableCell>{item.vintage}</TableCell>
                              <TableCell>{item.quantity_tons_co2e?.toLocaleString()}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{item.quantity_retired_tons_co2e?.toLocaleString() || '0'}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>}
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>}
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'nodes' && (
                            <>
                              <TableCell>{item.name}</TableCell>
                              <TableCell><Badge variant="outline">{item.node_type.replace('_', ' ')}</Badge></TableCell>
                              <TableCell>{item.location?.city}, {item.location?.country}</TableCell>
                              <TableCell>{item.capacity?.annual_throughput_tons?.toLocaleString()}</TableCell>
                              <TableCell>
                                <Progress value={item.environmental_performance?.recovery_rate_percentage || 0} className="w-24 h-2" />
                                <span className="text-sm ml-1">{(item.environmental_performance?.recovery_rate_percentage || 0).toFixed(1)}%</span>
                              </TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>}
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>}
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'flows' && (
                            <>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <span className="font-medium">{item.from_node?.name || item.from_node_id}</span>
                                  <span className="text-gray-400">→</span>
                                  <span className="font-medium">{item.to_node?.name || item.to_node_id}</span>
                                </div>
                              </TableCell>
                              <TableCell><Badge variant="outline">{item.material_type}</Badge></TableCell>
                              <TableCell>{item.quantity_tons?.toLocaleString()}</TableCell>
                              <TableCell>{item.quality?.grade || item.quality?.purity_percentage + '%'}</TableCell>
                              <TableCell>{item.logistics?.total_co2e_kg?.toLocaleString()}</TableCell>
                              <TableCell>{format(new Date(item.timestamp), 'MMM d, yyyy')}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>}
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'symbiosis' && (
                            <>
                              <TableCell>{item.name}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <span className="font-medium">{item.provider_node?.name || item.provider_node_id}</span>
                                  <span className="text-gray-400">→</span>
                                  <span className="font-medium">{item.receiver_node?.name || item.receiver_node_id}</span>
                                </div>
                              </TableCell>
                              <TableCell><Badge variant="outline">{item.resource_type}</Badge></TableCell>
                              <TableCell>{item.annual_quantity_tons?.toLocaleString()}</TableCell>
                              <TableCell>{(item.benefits?.system?.total_emission_reduction_kg_co2e_per_year / 1000)?.toFixed(1) || '0'} t</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>}
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>}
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
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>}
                                  {activeTab === 'dpp' && item.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>}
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
            <DialogTitle>{selectedItem ? 'Edit' : 'Create'} {tabs.find(t => t.id === activeTab)?.label?.slice(0, -1) || 'Item'}</DialogTitle>
            <DialogDescription>Fill in the details below. Required fields are marked with *.</DialogDescription>
          </DialogHeader>
          <CircularEconomyForm
            tab={activeTab}
            initialData={selectedItem}
            onSubmit={selectedItem ? (data) => handleUpdate(selectedItem.id, data) : handleCreate}
            onClose={() => { setShowCreateDialog(false); setSelectedItem(null); }}
          />
        </DialogContent>
      </Dialog>

      {/* View Detail Dialog */}
      <Dialog open={!!selectedItem && !showCreateDialog} onOpenChange={(open) => { if (!open) setSelectedItem(null); }}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detail View</DialogTitle>
          </DialogHeader>
          <CircularEconomyDetailView item={selectedItem} tab={activeTab} onClose={() => setSelectedItem(null)} />
        </DialogContent>
      </Dialog>
    </div>
  );
};

// Form Component
const CircularEconomyForm: React.FC<{
  tab: string;
  initialData?: any;
  onSubmit: (data: any) => void;
  onClose: () => void;
}> = ({ tab, initialData, onSubmit, onClose }) => {
  const [formData, setFormData] = useState<any>(initialData || {});

  useEffect(() => {
    setFormData(initialData || {});
  }, [initialData]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  // Simplified form - in production would have full field mapping per tab
  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        {tab === 'dpp' && (
          <>
            <div className="md:col-span-2">
              <Label>Product *</Label>
              <Select value={formData.productId} onValueChange={(v) => setFormData({ ...formData, productId: v })}>
                <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="prod-1">Industrial Motor IM-5000</SelectItem>
                  <SelectItem value="prod-2">Pump Assembly PA-200</SelectItem>
                  <SelectItem value="prod-3">Control Panel CP-100</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Version *</Label>
              <Input value={formData.version} onChange={(e) => setFormData({ ...formData, version: e.target.value })} placeholder="1.0.0" />
            </div>
            <div>
              <Label>DPP ID (auto-generated)</Label>
              <Input value={formData.dpp_id || 'AUTO'} disabled />
            </div>
            <div className="md:col-span-2">
              <Label>Manufacturing Date *</Label>
              <Input type="date" value={formData.manufacturingDate} onChange={(e) => setFormData({ ...formData, manufacturingDate: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <Label>Manufacturer *</Label>
              <Input value={formData.manufacturerName} onChange={(e) => setFormData({ ...formData, manufacturerName: e.target.value })} placeholder="Acme Manufacturing Inc." />
            </div>
            <div className="md:col-span-2">
              <Label>Material Composition (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.materialComposition || [], null, 2)} onChange={(e) => setFormData({ ...formData, materialComposition: JSON.parse(e.target.value) })} rows={6} placeholder='[{"material_type": "metal_ferrous", "material_name": "Steel", "weight_grams": 5000, "weight_percentage": 60, "recycled_content_percentage": 30}]' />
            </div>
            <div className="md:col-span-2">
              <Label>Carbon Footprint (kg CO₂e) *</Label>
              <Input type="number" value={formData.carbonFootprint} onChange={(e) => setFormData({ ...formData, carbonFootprint: parseFloat(e.target.value) })} placeholder="150.5" step="0.1" />
            </div>
            <div className="md:col-span-2">
              <Label>Material Circularity Indicator (0-1) *</Label>
              <Input type="number" value={formData.mci} onChange={(e) => setFormData({ ...formData, mci: parseFloat(e.target.value) })} placeholder="0.45" step="0.01" min="0" max="1" />
            </div>
          </>
        )}
        {tab === 'instances' && (
          <>
            <div>
              <Label>DPP *</Label>
              <Select value={formData.dppId} onValueChange={(v) => setFormData({ ...formData, dppId: v })}>
                <SelectTrigger><SelectValue placeholder="Select DPP" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="dpp-1">DPP-IM5000-A1B2</SelectItem>
                  <SelectItem value="dpp-2">DPP-PA200-C3D4</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Serial Number *</Label>
              <Input value={formData.serialNumber} onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })} placeholder="SN-2024-001234" />
            </div>
            <div>
              <Label>Batch/Lot Number</Label>
              <Input value={formData.batchLotNumber} onChange={(e) => setFormData({ ...formData, batchLotNumber: e.target.value })} placeholder="LOT-2024-Q1-001" />
            </div>
            <div>
              <Label>Initial Condition Score *</Label>
              <Input type="number" value={formData.initialCondition} onChange={(e) => setFormData({ ...formData, initialCondition: parseInt(e.target.value) })} placeholder="100" min="0" max="100" />
            </div>
          </>
        )}
        {tab === 'materials' && (
          <>
            <div>
              <Label>Material ID *</Label>
              <Input value={formData.materialId} onChange={(e) => setFormData({ ...formData, materialId: e.target.value })} placeholder="MAT-STEEL-001" />
            </div>
            <div>
              <Label>Material Name *</Label>
              <Input value={formData.materialName} onChange={(e) => setFormData({ ...formData, materialName: e.target.value })} placeholder="Carbon Steel" />
            </div>
            <div>
              <Label>Material Type *</Label>
              <Select value={formData.materialType} onValueChange={(v) => setFormData({ ...formData, materialType: v })}>
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="metal_ferrous">Metal - Ferrous</SelectItem>
                  <SelectItem value="metal_non_ferrous">Metal - Non-Ferrous</SelectItem>
                  <SelectItem value="plastic">Plastic</SelectItem>
                  <SelectItem value="electronics">Electronics</SelectItem>
                  <SelectItem value="composite">Composite</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Recyclability Rate (0-1) *</Label>
              <Input type="number" value={formData.recyclabilityRate} onChange={(e) => setFormData({ ...formData, recyclabilityRate: parseFloat(e.target.value) })} placeholder="0.85" step="0.01" min="0" max="1" />
            </div>
            <div>
              <Label>Carbon Footprint (kg CO₂e/kg) *</Label>
              <Input type="number" value={formData.carbonFootprint} onChange={(e) => setFormData({ ...formData, carbonFootprint: parseFloat(e.target.value) })} placeholder="2.5" step="0.01" />
            </div>
          </>
        )}
        {tab === 'lca' && (
          <>
            <div>
              <Label>Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="LCA for Industrial Motor IM-5000" />
            </div>
            <div>
              <Label>Standard *</Label>
              <Select value={formData.standard} onValueChange={(v) => setFormData({ ...formData, standard: v })}>
                <SelectTrigger><SelectValue placeholder="Select standard" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ISO 14040/14044">ISO 14040/14044</SelectItem>
                  <SelectItem value="ISO 14067">ISO 14067</SelectItem>
                  <SelectItem value="GHG Protocol">GHG Protocol</SelectItem>
                  <SelectItem value="PEF">Product Environmental Footprint (PEF)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Scope *</Label>
              <Select value={formData.scope} onValueChange={(v) => setFormData({ ...formData, scope: v })}>
                <SelectTrigger><SelectValue placeholder="Select scope" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cradle_to_gate">Cradle to Gate</SelectItem>
                  <SelectItem value="cradle_to_grave">Cradle to Grave</SelectItem>
                  <SelectItem value="cradle_to_cradle">Cradle to Cradle</SelectItem>
                  <SelectItem value="gate_to_gate">Gate to Gate</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Carbon Footprint (kg CO₂e) *</Label>
              <Input type="number" value={formData.carbonFootprint} onChange={(e) => setFormData({ ...formData, carbonFootprint: parseFloat(e.target.value) })} placeholder="150.5" step="0.1" />
            </div>
          </>
        )}
        {tab === 'carbon' && (
          <>
            <div>
              <Label>Project ID *</Label>
              <Input value={formData.projectId} onChange={(e) => setFormData({ ...formData, projectId: e.target.value })} placeholder="VCS-1234" />
            </div>
            <div>
              <Label>Project Name *</Label>
              <Input value={formData.projectName} onChange={(e) => setFormData({ ...formData, projectName: e.target.value })} placeholder="Reforestation Project Brazil" />
            </div>
            <div>
              <Label>Registry *</Label>
              <Select value={formData.registry} onValueChange={(v) => setFormData({ ...formData, registry: v })}>
                <SelectTrigger><SelectValue placeholder="Select registry" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Verra">Verra (VCS)</SelectItem>
                  <SelectItem value="Gold Standard">Gold Standard</SelectItem>
                  <SelectItem value="CDM">Clean Development Mechanism</SelectItem>
                  <SelectItem value="ART">Architecture for REDD+ Transactions</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Serial Number *</Label>
              <Input value={formData.serialNumber} onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })} placeholder="VCU-123456789" />
            </div>
            <div>
              <Label>Vintage *</Label>
              <Input type="number" value={formData.vintage} onChange={(e) => setFormData({ ...formData, vintage: parseInt(e.target.value) })} placeholder="2023" min="2000" max={new Date().getFullYear()} />
            </div>
            <div>
              <Label>Quantity (tCO₂e) *</Label>
              <Input type="number" value={formData.quantityTonsCo2e} onChange={(e) => setFormData({ ...formData, quantityTonsCo2e: parseFloat(e.target.value) })} placeholder="1000" step="0.001" />
            </div>
          </>
        )}
        {tab === 'nodes' && (
          <>
            <div>
              <Label>Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Central Recycling Facility" />
            </div>
            <div>
              <Label>Node Type *</Label>
              <Select value={formData.nodeType} onValueChange={(v) => setFormData({ ...formData, nodeType: v })}>
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="collection_point">Collection Point</SelectItem>
                  <SelectItem value="sorting_facility">Sorting Facility</SelectItem>
                  <SelectItem value="refurbishment_center">Refurbishment Center</SelectItem>
                  <SelectItem value="recycling_plant">Recycling Plant</SelectItem>
                  <SelectItem value="remanufacturing_facility">Remanufacturing Facility</SelectItem>
                  <SelectItem value="redistribution_hub">Redistribution Hub</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Location *</Label>
              <div className="grid gap-4 md:grid-cols-3">
                <Input value={formData.city} onChange={(e) => setFormData({ ...formData, city: e.target.value })} placeholder="City" />
                <Input value={formData.country} onChange={(e) => setFormData({ ...formData, country: e.target.value })} placeholder="Country" />
                <Input value={formData.region} onChange={(e) => setFormData({ ...formData, region: e.target.value })} placeholder="Region" />
              </div>
            </div>
            <div>
              <Label>Annual Capacity (tons) *</Label>
              <Input type="number" value={formData.capacity} onChange={(e) => setFormData({ ...formData, capacity: parseFloat(e.target.value) })} placeholder="50000" />
            </div>
            <div>
              <Label>Recovery Rate (%) *</Label>
              <Input type="number" value={formData.recoveryRate} onChange={(e) => setFormData({ ...formData, recoveryRate: parseFloat(e.target.value) })} placeholder="85" min="0" max="100" />
            </div>
          </>
        )}
        {tab === 'flows' && (
          <>
            <div>
              <Label>From Node *</Label>
              <Select value={formData.fromNodeId} onValueChange={(v) => setFormData({ ...formData, fromNodeId: v })}>
                <SelectTrigger><SelectValue placeholder="Select source node" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="node-1">Central Collection Point</SelectItem>
                  <SelectItem value="node-2">Regional Sorting Facility</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>To Node *</Label>
              <Select value={formData.toNodeId} onValueChange={(v) => setFormData({ ...formData, toNodeId: v })}>
                <SelectTrigger><SelectValue placeholder="Select destination node" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="node-3">Recycling Plant North</SelectItem>
                  <SelectItem value="node-4">Refurbishment Center</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Material Type *</Label>
              <Select value={formData.materialType} onValueChange={(v) => setFormData({ ...formData, materialType: v })}>
                <SelectTrigger><SelectValue placeholder="Select material" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="metal_ferrous">Metal - Ferrous</SelectItem>
                  <SelectItem value="plastic">Plastic</SelectItem>
                  <SelectItem value="electronics">Electronics</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Quantity (tons) *</Label>
              <Input type="number" value={formData.quantityTons} onChange={(e) => setFormData({ ...formData, quantityTons: parseFloat(e.target.value) })} placeholder="100" step="0.001" />
            </div>
            <div>
              <Label>Purity (%) *</Label>
              <Input type="number" value={formData.purity} onChange={(e) => setFormData({ ...formData, purity: parseFloat(e.target.value) })} placeholder="95" min="0" max="100" />
            </div>
            <div>
              <Label>CO₂e (kg) *</Label>
              <Input type="number" value={formData.co2e} onChange={(e) => setFormData({ ...formData, co2e: parseFloat(e.target.value) })} placeholder="500" step="0.1" />
            </div>
          </>
        )}
        {tab === 'symbiosis' && (
          <>
            <div>
              <Label>Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Steel Scrap Exchange" />
            </div>
            <div>
              <Label>Provider Node *</Label>
              <Select value={formData.providerNodeId} onValueChange={(v) => setFormData({ ...formData, providerNodeId: v })}>
                <SelectTrigger><SelectValue placeholder="Select provider" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="node-1">Manufacturing Plant A</SelectItem>
                  <SelectItem value="node-2">Demolition Site B</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Receiver Node *</Label>
              <Select value={formData.receiverNodeId} onValueChange={(v) => setFormData({ ...formData, receiverNodeId: v })}>
                <SelectTrigger><SelectValue placeholder="Select receiver" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="node-3">Steel Mill C</SelectItem>
                  <SelectItem value="node-4">Foundry D</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Resource Type *</Label>
              <Select value={formData.resourceType} onValueChange={(v) => setFormData({ ...formData, resourceType: v })}>
                <SelectTrigger><SelectValue placeholder="Select resource" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="metal_ferrous">Metal - Ferrous</SelectItem>
                  <SelectItem value="metal_non_ferrous">Metal - Non-Ferrous</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Annual Quantity (tons) *</Label>
              <Input type="number" value={formData.annualQuantity} onChange={(e) => setFormData({ ...formData, annualQuantity: parseFloat(e.target.value) })} placeholder="10000" />
            </div>
            <div>
              <Label>CO₂e Savings (t/yr) *</Label>
              <Input type="number" value={formData.co2eSavings} onChange={(e) => setFormData({ ...formData, co2eSavings: parseFloat(e.target.value) })} placeholder="500" step="0.1" />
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
                  <SelectItem value="material_circularity_indicator">Material Circularity Indicator</SelectItem>
                  <SelectItem value="recycled_input_rate">Recycled Input Rate</SelectItem>
                  <SelectItem value="recycling_rate">Recycling Rate</SelectItem>
                  <SelectItem value="reuse_rate">Reuse Rate</SelectItem>
                  <SelectItem value="waste_diversion_rate">Waste Diversion Rate</SelectItem>
                  <SelectItem value="carbon_footprint_reduction">Carbon Footprint Reduction</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>KPI Name *</Label>
              <Input value={formData.kpiName} onChange={(e) => setFormData({ ...formData, kpiName: e.target.value })} placeholder="Monthly MCI" />
            </div>
            <div>
              <Label>Value *</Label>
              <Input type="number" value={formData.value} onChange={(e) => setFormData({ ...formData, value: parseFloat(e.target.value) })} placeholder="45.5" step="0.01" />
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
          </>
        )}
      </div>
      <div className="flex justify-end gap-3 pt-4 border-t">
        <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={Object.keys(formData).length === 0}>
          {initialData ? 'Update' : 'Create'}
        </Button>
      </div>
    </form>
  );
};

// Detail View Component
const CircularEconomyDetailView: React.FC<{
  item: any;
  tab: string;
  onClose: () => void;
}> = ({ item, tab, onClose }) => {
  if (!item) return null;

  return (
    <div className="p-4 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          {tab === 'dpp' && <h3 className="text-lg font-medium">{item.dpp_id}</h3>}
          {tab === 'instances' && <h3 className="text-lg font-medium">{item.serial_number}</h3>}
          {tab === 'materials' && <h3 className="text-lg font-medium">{item.material_name}</h3>}
          {tab === 'lca' && <h3 className="text-lg font-medium">{item.name}</h3>}
          {tab === 'carbon' && <h3 className="text-lg font-medium">{item.project_name}</h3>}
          {tab === 'nodes' && <h3 className="text-lg font-medium">{item.name}</h3>}
          {tab === 'flows' && <h3 className="text-lg font-medium">Material Flow</h3>}
          {tab === 'symbiosis' && <h3 className="text-lg font-medium">{item.name}</h3>}
          {tab === 'kpis' && <h3 className="text-lg font-medium">{item.kpi_name}</h3>}
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}><X className="w-5 h-5" /></Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Object.entries(item).map(([key, value]) => {
          if (key === 'id' || key === 'created_at' || key === 'updated_at' || key === 'organization_id') return null;
          if (typeof value === 'object' && value !== null) return null;
          return (
            <div key={key} className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500 uppercase tracking-wider">{key.replace(/_/g, ' ')}</p>
              <p className="font-mono text-sm">{value === null || value === undefined ? 'N/A' : String(value)}</p>
            </div>
          );
        })}
      </div>

      {item.lifecycle_events && item.lifecycle_events.length > 0 && (
        <div>
          <h4 className="font-medium mb-3">Lifecycle Events</h4>
          <div className="space-y-2">
            {item.lifecycle_events.slice(-10).map((event: any, idx: number) => (
              <div key={idx} className="p-3 bg-gray-50 rounded-lg border-l-4 border-blue-500">
                <p className="font-medium">{event.stage} - {event.description}</p>
                <p className="text-sm text-gray-500">{format(new Date(event.timestamp), 'MMM d, yyyy HH:mm')} | {event.location} | {event.actor?.entity_name}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default CircularEconomyPage;
