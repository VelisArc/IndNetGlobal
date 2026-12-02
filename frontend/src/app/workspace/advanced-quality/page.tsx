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
  FileText,
  ClipboardList,
  Shield,
  CheckCircle,
  XCircle,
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
  Target,
  BarChart3,
  Zap,
  Brain,
  Globe,
  Users,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Link2,
  Gauge,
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
  X,
} from '@/components/icons/lucide-fallback';

const AdvancedQualityPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'fmea' | 'apqp' | 'ppap' | 'control-plans' | 'msa' | 'capability' | 'kpis'>('fmea');
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // FMEAs
  const { data: fmeasData, isLoading: fmeasLoading, refetch: refetchFMEAs } = useQuery({
    queryKey: ['advanced-quality', 'fmeas', searchTerm, filters],
    queryFn: () => api.get('/private/advanced-quality/fmea', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // APQP Projects
  const { data: apqpData, isLoading: apqpLoading } = useQuery({
    queryKey: ['advanced-quality', 'apqp', searchTerm, filters],
    queryFn: () => api.get('/private/advanced-quality/apqp', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // PPAP Submissions
  const { data: ppapData, isLoading: ppapLoading } = useQuery({
    queryKey: ['advanced-quality', 'ppap', searchTerm, filters],
    queryFn: () => api.get('/private/advanced-quality/ppap', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Control Plans
  const { data: controlPlansData, isLoading: controlPlansLoading } = useQuery({
    queryKey: ['advanced-quality', 'control-plans', searchTerm, filters],
    queryFn: () => api.get('/private/advanced-quality/control-plans', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // MSA Studies
  const { data: msaData, isLoading: msaLoading } = useQuery({
    queryKey: ['advanced-quality', 'msa', searchTerm, filters],
    queryFn: () => api.get('/private/advanced-quality/msa', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Capability Studies
  const { data: capabilityData, isLoading: capabilityLoading } = useQuery({
    queryKey: ['advanced-quality', 'capability', searchTerm, filters],
    queryFn: () => api.get('/private/advanced-quality/capability', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // KPIs
  const { data: kpisData, isLoading: kpisLoading } = useQuery({
    queryKey: ['advanced-quality', 'kpis', filters],
    queryFn: () => api.get('/private/advanced-quality/kpis', { params: filters }).then(r => r.data),
  });

  // Quality Indicators
  const { data: indicatorsData, isLoading: indicatorsLoading } = useQuery({
    queryKey: ['advanced-quality', 'indicators'],
    queryFn: () => api.get('/private/advanced-quality/indicators', { params: { periodStart: new Date(Date.now() - 30 * 86400000).toISOString(), periodEnd: new Date().toISOString() } }).then(r => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => api.post(`/private/advanced-quality/${activeTab === 'fmea' ? 'fmea' : activeTab === 'apqp' ? 'apqp' : activeTab === 'ppap' ? 'ppap' : activeTab === 'control-plans' ? 'control-plans' : activeTab === 'msa' ? 'msa' : activeTab === 'capability' ? 'capability' : 'kpis'}`, data).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['advanced-quality', activeTab] });
      setShowCreateDialog(false);
      setToast({ message: 'Created successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to create', type: 'error' });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.patch(`/private/advanced-quality/${activeTab === 'fmea' ? 'fmea' : activeTab === 'apqp' ? 'apqp' : activeTab === 'ppap' ? 'ppap' : activeTab === 'control-plans' ? 'control-plans' : activeTab === 'msa' ? 'msa' : activeTab === 'capability' ? 'capability' : 'kpis'}/${id}`, data).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['advanced-quality', activeTab] });
      setSelectedItem(null);
      setToast({ message: 'Updated successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to update', type: 'error' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/private/advanced-quality/${activeTab === 'fmea' ? 'fmea' : activeTab === 'apqp' ? 'apqp' : activeTab === 'ppap' ? 'ppap' : activeTab === 'control-plans' ? 'control-plans' : activeTab === 'msa' ? 'msa' : activeTab === 'capability' ? 'capability' : 'kpis'}/${id}`).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['advanced-quality', activeTab] });
      setToast({ message: 'Deleted successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to delete', type: 'error' });
    },
  });

  const getTabData = () => {
    switch (activeTab) {
      case 'fmea': return { data: fmeasData, loading: fmeasLoading };
      case 'apqp': return { data: apqpData, loading: apqpLoading };
      case 'ppap': return { data: ppapData, loading: ppapLoading };
      case 'control-plans': return { data: controlPlansData, loading: controlPlansLoading };
      case 'msa': return { data: msaData, loading: msaLoading };
      case 'capability': return { data: capabilityData, loading: capabilityLoading };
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

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
      draft: { variant: 'outline' },
      in_progress: { variant: 'secondary' },
      review: { variant: 'outline' },
      approved: { variant: 'default' },
      released: { variant: 'default' },
      archived: { variant: 'destructive' },
      not_started: { variant: 'outline' },
      completed: { variant: 'default' },
      on_hold: { variant: 'secondary' },
      cancelled: { variant: 'destructive' },
      submitted: { variant: 'default' },
      under_review: { variant: 'secondary' },
      conditional: { variant: 'outline' },
      rejected: { variant: 'destructive' },
      resubmitted: { variant: 'secondary' },
      pending: { variant: 'outline' },
      running: { variant: 'secondary' },
      failed: { variant: 'destructive' },
      capable: { variant: 'default' },
      marginal: { variant: 'outline' },
      not_capable: { variant: 'destructive' },
      acceptable: { variant: 'default' },
      unacceptable: { variant: 'destructive' },
    };
    const config = statusConfig[status] || { variant: 'outline' };
    return <Badge variant={config.variant}>{status.replace('_', ' ').toUpperCase()}</Badge>;
  };

  const getSeverityBadge = (severity: number) => {
    if (severity >= 8) return <Badge variant="destructive">S{severity} - Critical</Badge>;
    if (severity >= 5) return <Badge variant="default">S{severity} - High</Badge>;
    if (severity >= 3) return <Badge variant="secondary">S{severity} - Medium</Badge>;
    return <Badge variant="outline">S{severity} - Low</Badge>;
  };

  const tabs = [
    { id: 'fmea', label: 'FMEA', icon: Shield, count: fmeasData?.length || fmeasData?.total || 0 },
    { id: 'apqp', label: 'APQP', icon: ClipboardList, count: apqpData?.length || apqpData?.total || 0 },
    { id: 'ppap', label: 'PPAP', icon: FileText, count: ppapData?.length || ppapData?.total || 0 },
    { id: 'control-plans', label: 'Control Plans', icon: Settings, count: controlPlansData?.length || controlPlansData?.total || 0 },
    { id: 'msa', label: 'MSA Studies', icon: Microscope, count: msaData?.length || msaData?.total || 0 },
    { id: 'capability', label: 'Capability', icon: Gauge, count: capabilityData?.length || capabilityData?.total || 0 },
    { id: 'kpis', label: 'Quality KPIs', icon: BarChart3, count: kpisData?.length || 0 },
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
          <h1 className="text-3xl font-bold text-gray-900">Advanced Quality Management</h1>
          <p className="text-gray-600 mt-1">
            FMEA, APQP, PPAP, Control Plans, MSA & Process Capability
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => refetchFMEAs()} disabled={currentLoading}>
            <RefreshCw className={`w-4 h-4 ${currentLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button onClick={() => setShowCreateDialog(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Create {tabs.find(t => t.id === activeTab)?.label?.split(' ')[0] || 'Item'}
          </Button>
        </div>
      </div>

      {/* Quality Indicators Summary */}
      {indicatorsData && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg"><Shield className="w-5 h-5 text-blue-600" /></div>
                <div>
                  <p className="text-sm text-gray-600">FMEA Coverage</p>
                  <p className="text-2xl font-bold text-gray-900">{indicatorsData.fmeaCoverage.toFixed(1)}%</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-100 rounded-lg"><ClipboardCheck className="w-5 h-5 text-green-600" /></div>
                <div>
                  <p className="text-sm text-gray-600">APQP On-Time Rate</p>
                  <p className="text-2xl font-bold text-gray-900">{indicatorsData.apqpOnTimeRate.toFixed(1)}%</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 rounded-lg"><FileText className="w-5 h-5 text-purple-600" /></div>
                <div>
                  <p className="text-sm text-gray-600">PPAP First-Time Approval</p>
                  <p className="text-2xl font-bold text-gray-900">{indicatorsData.ppapFirstTimeApprovalRate.toFixed(1)}%</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-100 rounded-lg"><Gauge className="w-5 h-5 text-orange-600" /></div>
                <div>
                  <p className="text-sm text-gray-600">Average Cpk</p>
                  <p className="text-2xl font-bold text-gray-900">{indicatorsData.avgCpk.toFixed(2)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-1 p-1 bg-gray-100 rounded-lg">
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
                  <p className="text-gray-500 mb-4">Get started by creating your first {tab.label.toLowerCase()}</p>
                  <Button onClick={() => setShowCreateDialog(true)}>
                    <Plus className="w-4 h-4 mr-2" />
                    Create {tab.label}
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {tab.id === 'fmea' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Version</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Functions</TableHead>
                            <TableHead>Failure Modes</TableHead>
                            <TableHead>High RPN</TableHead>
                            <TableHead>Actions Open</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'apqp' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Product</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Completion</TableHead>
                            <TableHead>Target Production</TableHead>
                            <TableHead>Actual Production</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'ppap' && (
                          <>
                            <TableHead>Submission #</TableHead>
                            <TableHead>Level</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Submitted</TableHead>
                            <TableHead>Reviewed</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'control-plans' && (
                          <>
                            <TableHead>Number</TableHead>
                            <TableHead>Version</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Characteristics</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'msa' && (
                          <>
                            <TableHead>Study #</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Characteristic</TableHead>
                            <TableHead>GRR %</TableHead>
                            <TableHead>NDC</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Conclusion</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'capability' && (
                          <>
                            <TableHead>Study #</TableHead>
                            <TableHead>Characteristic</TableHead>
                            <TableHead>Cpk</TableHead>
                            <TableHead>Ppk</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Assessment</TableHead>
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
                          {tab.id === 'fmea' && (
                            <>
                              <TableCell className="font-medium">{item.name}</TableCell>
                              <TableCell><Badge variant="outline">{item.type}</Badge></TableCell>
                              <TableCell>{item.version}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{item.total_functions || 0}</TableCell>
                              <TableCell>{item.total_failure_modes || 0}</TableCell>
                              <TableCell>{item.high_rpn_count || 0}</TableCell>
                              <TableCell>{item.actions_open || 0}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'apqp' && (
                            <>
                              <TableCell className="font-medium">{item.name}</TableCell>
                              <TableCell>{item.product?.name || item.product_id || 'N/A'}</TableCell>
                              <TableCell>{getStatusBadge(item.overall_status)}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <Progress value={item.overall_completion_percentage || 0} className="w-24 h-2" />
                                  <span className="text-sm font-medium">{item.overall_completion_percentage || 0}%</span>
                                </div>
                              </TableCell>
                              <TableCell>{item.target_production_date ? format(new Date(item.target_production_date), 'MMM d, yyyy') : 'N/A'}</TableCell>
                              <TableCell>{item.actual_production_date ? format(new Date(item.actual_production_date), 'MMM d, yyyy') : 'N/A'}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'ppap' && (
                            <>
                              <TableCell className="font-mono text-sm">{item.submission_number}</TableCell>
                              <TableCell><Badge variant="outline">Level {item.ppap_level}</Badge></TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{item.submitted_at ? format(new Date(item.submitted_at), 'MMM d, yyyy') : 'Not submitted'}</TableCell>
                              <TableCell>{item.reviewed_at ? format(new Date(item.reviewed_at), 'MMM d, yyyy') : 'N/A'}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'control-plans' && (
                            <>
                              <TableCell className="font-mono text-sm">{item.control_plan_number}</TableCell>
                              <TableCell>{item.version}</TableCell>
                              <TableCell><Badge variant="outline">{item.type.replace('_', ' ')}</Badge></TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{item.characteristics?.length || 0}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'msa' && (
                            <>
                              <TableCell className="font-mono text-sm">{item.study_number}</TableCell>
                              <TableCell><Badge variant="outline">{item.study_type.replace('_', ' ')}</Badge></TableCell>
                              <TableCell>{item.characteristic_name}</TableCell>
                              <TableCell>{item.results?.grr_percentage?.toFixed(1) || 'N/A'}%</TableCell>
                              <TableCell>{item.results?.ndc || 'N/A'}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>
                                {item.conclusion && (
                                  <Badge variant={item.conclusion.status === 'acceptable' ? 'default' : item.conclusion.status === 'marginal' ? 'outline' : 'destructive'}>
                                    {item.conclusion.status}
                                  </Badge>
                                )}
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
                          {tab.id === 'capability' && (
                            <>
                              <TableCell className="font-mono text-sm">{item.study_number}</TableCell>
                              <TableCell>{item.characteristic_name}</TableCell>
                              <TableCell>{item.statistics?.cpk?.toFixed(2) || 'N/A'}</TableCell>
                              <TableCell>{item.statistics?.ppk?.toFixed(2) || 'N/A'}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>
                                {item.conclusion && (
                                  <Badge variant={item.conclusion.overall_assessment === 'capable' ? 'default' : item.conclusion.overall_assessment === 'marginal' ? 'outline' : 'destructive'}>
                                    {item.conclusion.overall_assessment}
                                  </Badge>
                                )}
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
          <AdvancedQualityForm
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
          <AdvancedQualityDetailView item={selectedItem} tab={activeTab} onClose={() => setSelectedItem(null)} />
        </DialogContent>
      </Dialog>
    </div>
  );
};

// Form Component
const AdvancedQualityForm: React.FC<{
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

  return (
    <form onSubmit={handleSubmit} className="p-4 space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        {tab === 'fmea' && (
          <>
            <div className="md:col-span-2">
              <Label>Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Design FMEA - Industrial Motor" />
            </div>
            <div>
              <Label>Version *</Label>
              <Input value={formData.version} onChange={(e) => setFormData({ ...formData, version: e.target.value })} placeholder="1.0" />
            </div>
            <div>
              <Label>Type *</Label>
              <Select value={formData.type} onValueChange={(v) => setFormData({ ...formData, type: v })}>
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="design">Design FMEA (DFMEA)</SelectItem>
                  <SelectItem value="process">Process FMEA (PFMEA)</SelectItem>
                  <SelectItem value="system">System FMEA</SelectItem>
                  <SelectItem value="service">Service FMEA</SelectItem>
                  <SelectItem value="software">Software FMEA</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Description</Label>
              <Textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={3} placeholder="FMEA for the new industrial motor product line..." />
            </div>
            <div>
              <Label>Product</Label>
              <Select value={formData.productId} onValueChange={(v) => setFormData({ ...formData, productId: v })}>
                <SelectTrigger><SelectValue placeholder="Select product (optional)" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="prod-1">Industrial Motor IM-5000</SelectItem>
                  <SelectItem value="prod-2">Pump Assembly PA-200</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Supplier</Label>
              <Select value={formData.supplierId} onValueChange={(v) => setFormData({ ...formData, supplierId: v })}>
                <SelectTrigger><SelectValue placeholder="Select supplier (optional)" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sup-1">Acme Manufacturing</SelectItem>
                  <SelectItem value="sup-2">Global Components Inc.</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </>
        )}
        {tab === 'apqp' && (
          <>
            <div className="md:col-span-2">
              <Label>Project Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="APQP - Industrial Motor IM-5000" />
            </div>
            <div>
              <Label>Product</Label>
              <Select value={formData.productId} onValueChange={(v) => setFormData({ ...formData, productId: v })}>
                <SelectTrigger><SelectValue placeholder="Select product" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="prod-1">Industrial Motor IM-5000</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Supplier</Label>
              <Select value={formData.supplierId} onValueChange={(v) => setFormData({ ...formData, supplierId: v })}>
                <SelectTrigger><SelectValue placeholder="Select supplier" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="sup-1">Acme Manufacturing</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Target Production Date</Label>
              <Input type="date" value={formData.targetProductionDate} onChange={(e) => setFormData({ ...formData, targetProductionDate: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <Label>Customer Name *</Label>
              <Input value={formData.customerName} onChange={(e) => setFormData({ ...formData, customerName: e.target.value })} placeholder="AutoTech Industries" />
            </div>
            <div>
              <Label>Customer Part Number *</Label>
              <Input value={formData.customerPartNumber} onChange={(e) => setFormData({ ...formData, customerPartNumber: e.target.value })} placeholder="AT-IM5000-001" />
            </div>
            <div>
              <Label>Annual Volume *</Label>
              <Input type="number" value={formData.annualVolume} onChange={(e) => setFormData({ ...formData, annualVolume: parseInt(e.target.value) })} placeholder="50000" />
            </div>
            <div>
              <Label>PPAP Level Required *</Label>
              <Select value={formData.ppapLevel} onValueChange={(v) => setFormData({ ...formData, ppapLevel: parseInt(v) })}>
                <SelectTrigger><SelectValue placeholder="Select PPAP level" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Level 1 - PSW Only</SelectItem>
                  <SelectItem value="2">Level 2 - PSW + Samples</SelectItem>
                  <SelectItem value="3">Level 3 - PSW + Complete Data</SelectItem>
                  <SelectItem value="4">Level 4 - PSW + Customer Defined</SelectItem>
                  <SelectItem value="5">Level 5 - PSW + On-site Review</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Submission Date *</Label>
              <Input type="date" value={formData.submissionDate} onChange={(e) => setFormData({ ...formData, submissionDate: e.target.value })} />
            </div>
          </>
        )}
        {tab === 'ppap' && (
          <>
            <div>
              <Label>APQP Project *</Label>
              <Select value={formData.apqpProjectId} onValueChange={(v) => setFormData({ ...formData, apqpProjectId: v })}>
                <SelectTrigger><SelectValue placeholder="Select APQP project" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="apqp-1">APQP - Industrial Motor IM-5000</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Submission Number *</Label>
              <Input value={formData.submissionNumber} onChange={(e) => setFormData({ ...formData, submissionNumber: e.target.value })} placeholder="PPAP-2024-001" />
            </div>
            <div>
              <Label>Version *</Label>
              <Input value={formData.version} onChange={(e) => setFormData({ ...formData, version: e.target.value })} placeholder="1.0" />
            </div>
            <div>
              <Label>PPAP Level *</Label>
              <Select value={formData.ppapLevel} onValueChange={(v) => setFormData({ ...formData, ppapLevel: parseInt(v) })}>
                <SelectTrigger><SelectValue placeholder="Select level" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Level 1</SelectItem>
                  <SelectItem value="2">Level 2</SelectItem>
                  <SelectItem value="3">Level 3</SelectItem>
                  <SelectItem value="4">Level 4</SelectItem>
                  <SelectItem value="5">Level 5</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </>
        )}
        {tab === 'control-plans' && (
          <>
            <div className="md:col-span-2">
              <Label>Control Plan Number *</Label>
              <Input value={formData.controlPlanNumber} onChange={(e) => setFormData({ ...formData, controlPlanNumber: e.target.value })} placeholder="CP-IM5000-001" />
            </div>
            <div>
              <Label>Version *</Label>
              <Input value={formData.version} onChange={(e) => setFormData({ ...formData, version: e.target.value })} placeholder="1.0" />
            </div>
            <div>
              <Label>Type *</Label>
              <Select value={formData.type} onValueChange={(v) => setFormData({ ...formData, type: v })}>
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="prototype">Prototype</SelectItem>
                  <SelectItem value="pre_launch">Pre-Launch</SelectItem>
                  <SelectItem value="production">Production</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Part Number *</Label>
              <Input value={formData.partNumber} onChange={(e) => setFormData({ ...formData, partNumber: e.target.value })} placeholder="IM-5000" />
            </div>
            <div className="md:col-span-2">
              <Label>Part Name *</Label>
              <Input value={formData.partName} onChange={(e) => setFormData({ ...formData, partName: e.target.value })} placeholder="Industrial Motor 5000W" />
            </div>
            <div className="md:col-span-2">
              <Label>Supplier Name *</Label>
              <Input value={formData.supplierName} onChange={(e) => setFormData({ ...formData, supplierName: e.target.value })} placeholder="Acme Manufacturing" />
            </div>
            <div className="md:col-span-2">
              <Label>Customer Name *</Label>
              <Input value={formData.customerName} onChange={(e) => setFormData({ ...formData, customerName: e.target.value })} placeholder="AutoTech Industries" />
            </div>
            <div className="md:col-span-2">
              <Label>Process Description *</Label>
              <Textarea value={formData.processDescription} onChange={(e) => setFormData({ ...formData, processDescription: e.target.value })} rows={3} placeholder="Assembly and testing of industrial motor..." />
            </div>
          </>
        )}
        {tab === 'msa' && (
          <>
            <div>
              <Label>Study Number *</Label>
              <Input value={formData.studyNumber} onChange={(e) => setFormData({ ...formData, studyNumber: e.target.value })} placeholder="MSA-2024-001" />
            </div>
            <div>
              <Label>Study Type *</Label>
              <Select value={formData.studyType} onValueChange={(v) => setFormData({ ...formData, studyType: v })}>
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="gage_rr_crossed">Gage R&R Crossed</SelectItem>
                  <SelectItem value="gage_rr_nested">Gage R&R Nested</SelectItem>
                  <SelectItem value="attribute_agreement">Attribute Agreement</SelectItem>
                  <SelectItem value="linearity">Linearity</SelectItem>
                  <SelectItem value="bias">Bias</SelectItem>
                  <SelectItem value="stability">Stability</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Characteristic Name *</Label>
              <Input value={formData.characteristicName} onChange={(e) => setFormData({ ...formData, characteristicName: e.target.value })} placeholder="Shaft Diameter" />
            </div>
            <div>
              <Label>Gage Name *</Label>
              <Input value={formData.gageName} onChange={(e) => setFormData({ ...formData, gageName: e.target.value })} placeholder="Digital Micrometer DM-500" />
            </div>
            <div>
              <Label>Gage Type *</Label>
              <Input value={formData.gageType} onChange={(e) => setFormData({ ...formData, gageType: e.target.value })} placeholder="Micrometer" />
            </div>
            <div>
              <Label>Resolution *</Label>
              <Input type="number" value={formData.resolution} onChange={(e) => setFormData({ ...formData, resolution: parseFloat(e.target.value) })} placeholder="0.001" step="0.001" />
            </div>
            <div>
              <Label>Appraisers *</Label>
              <Input type="number" value={formData.appraisers} onChange={(e) => setFormData({ ...formData, appraisers: parseInt(e.target.value) })} placeholder="3" />
            </div>
            <div>
              <Label>Trials *</Label>
              <Input type="number" value={formData.trials} onChange={(e) => setFormData({ ...formData, trials: parseInt(e.target.value) })} placeholder="3" />
            </div>
            <div>
              <Label>Parts *</Label>
              <Input type="number" value={formData.parts} onChange={(e) => setFormData({ ...formData, parts: parseInt(e.target.value) })} placeholder="10" />
            </div>
          </>
        )}
        {tab === 'capability' && (
          <>
            <div>
              <Label>Study Number *</Label>
              <Input value={formData.studyNumber} onChange={(e) => setFormData({ ...formData, studyNumber: e.target.value })} placeholder="CP-2024-001" />
            </div>
            <div>
              <Label>Characteristic Name *</Label>
              <Input value={formData.characteristicName} onChange={(e) => setFormData({ ...formData, characteristicName: e.target.value })} placeholder="Shaft Diameter" />
            </div>
            <div>
              <Label>Nominal *</Label>
              <Input type="number" value={formData.nominal} onChange={(e) => setFormData({ ...formData, nominal: parseFloat(e.target.value) })} placeholder="25.0" step="0.01" />
            </div>
            <div>
              <Label>Upper Limit *</Label>
              <Input type="number" value={formData.upperLimit} onChange={(e) => setFormData({ ...formData, upperLimit: parseFloat(e.target.value) })} placeholder="25.05" step="0.01" />
            </div>
            <div>
              <Label>Lower Limit *</Label>
              <Input type="number" value={formData.lowerLimit} onChange={(e) => setFormData({ ...formData, lowerLimit: parseFloat(e.target.value) })} placeholder="24.95" step="0.01" />
            </div>
            <div>
              <Label>Unit *</Label>
              <Input value={formData.unit} onChange={(e) => setFormData({ ...formData, unit: e.target.value })} placeholder="mm" />
            </div>
            <div>
              <Label>Sample Size *</Label>
              <Input type="number" value={formData.sampleSize} onChange={(e) => setFormData({ ...formData, sampleSize: parseInt(e.target.value) })} placeholder="30" />
            </div>
            <div className="md:col-span-2">
              <Label>Data Points (comma-separated) *</Label>
              <Textarea value={formData.dataPoints?.join(', ') || ''} onChange={(e) => setFormData({ ...formData, dataPoints: e.target.value.split(',').map(v => parseFloat(v.trim())) })} rows={3} placeholder="25.01, 24.99, 25.00, 25.02, 24.98, ..." />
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
                  <SelectItem value="fmea_coverage">FMEA Coverage</SelectItem>
                  <SelectItem value="fmea_rpn_reduction">FMEA RPN Reduction</SelectItem>
                  <SelectItem value="apqp_on_time_delivery">APQP On-Time Delivery</SelectItem>
                  <SelectItem value="ppap_first_time_approval_rate">PPAP First-Time Approval Rate</SelectItem>
                  <SelectItem value="control_plan_effectiveness">Control Plan Effectiveness</SelectItem>
                  <SelectItem value="msa_acceptable_rate">MSA Acceptable Rate</SelectItem>
                  <SelectItem value="process_capability_index">Process Capability Index</SelectItem>
                  <SelectItem value="scrap_rate">Scrap Rate</SelectItem>
                  <SelectItem value="rework_rate">Rework Rate</SelectItem>
                  <SelectItem value="customer_ppm">Customer PPM</SelectItem>
                  <SelectItem value="warranty_claims">Warranty Claims</SelectItem>
                  <SelectItem value="cost_of_poor_quality">Cost of Poor Quality</SelectItem>
                  <SelectItem value="first_pass_yield">First Pass Yield</SelectItem>
                  <SelectItem value="rolled_throughput_yield">Rolled Throughput Yield</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>KPI Name *</Label>
              <Input value={formData.kpiName} onChange={(e) => setFormData({ ...formData, kpiName: e.target.value })} placeholder="Monthly Cpk Average" />
            </div>
            <div>
              <Label>Value *</Label>
              <Input type="number" value={formData.value} onChange={(e) => setFormData({ ...formData, value: parseFloat(e.target.value) })} placeholder="1.67" step="0.01" />
            </div>
            <div>
              <Label>Unit *</Label>
              <Input value={formData.unit} onChange={(e) => setFormData({ ...formData, unit: e.target.value })} placeholder="Index" />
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
              <Input type="number" value={formData.targetValue} onChange={(e) => setFormData({ ...formData, targetValue: parseFloat(e.target.value) })} placeholder="1.67" step="0.01" />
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
          {initialData ? 'Update' : 'Create'}
        </Button>
      </div>
    </form>
  );
};

// Detail View Component
const AdvancedQualityDetailView: React.FC<{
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

      {tab === 'fmea' && item.functions && (
        <div>
          <h4 className="font-medium mb-3">Functions ({item.functions.length})</h4>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {item.functions.slice(0, 10).map((func: any, idx: number) => (
              <div key={idx} className="p-3 bg-gray-50 rounded-lg border-l-4 border-blue-500">
                <p className="font-medium">{func.function_number}: {func.function_name}</p>
                <p className="text-sm text-gray-500">{func.function_description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'fmea' && item.failure_modes && (
        <div>
          <h4 className="font-medium mb-3">Failure Modes ({item.failure_modes.length})</h4>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {item.failure_modes.slice(0, 10).map((fm: any, idx: number) => (
              <div key={idx} className="p-3 bg-gray-50 rounded-lg border-l-4 border-red-500">
                <div className="flex items-center justify-between">
                  <p className="font-medium">{fm.failure_mode_number}: {fm.failure_mode_name}</p>
                  <span className="text-sm">{fm.rpn > 100 ? 'High RPN' : 'Normal'}</span>
                </div>
                <p className="text-sm text-gray-500 mt-1">S:{fm.severity} O:{fm.occurrence} D:{fm.detection} | RPN: {fm.rpn}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'apqp' && item.phases && (
        <div>
          <h4 className="font-medium mb-3">APQP Phases</h4>
          <div className="space-y-2">
            {Object.entries(item.phases).map(([phase, data]: [string, any]) => (
              <div key={phase} className="p-3 bg-gray-50 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{phase.replace('_', ' ').toUpperCase()}</span>
                  <Badge variant={data.status === 'completed' ? 'default' : data.status === 'in_progress' ? 'secondary' : 'outline'}>
                    {data.status} ({data.completion_percentage}%)
                  </Badge>
                </div>
                <Progress value={data.completion_percentage} className="mt-2 h-2" />
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'msa' && item.results && (
        <div>
          <h4 className="font-medium mb-3">MSA Results</h4>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">GRR %</p>
              <p className="text-2xl font-bold">{item.results.grr_percentage?.toFixed(1)}%</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">NDC</p>
              <p className="text-2xl font-bold">{item.results.ndc}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">% Tolerance</p>
              <p className="text-2xl font-bold">{item.results.percent_tolerance?.toFixed(1)}%</p>
            </div>
          </div>
        </div>
      )}

      {tab === 'capability' && item.statistics && (
        <div>
          <h4 className="font-medium mb-3">Capability Statistics</h4>
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Mean</p>
              <p className="text-2xl font-bold">{item.statistics.mean?.toFixed(3)}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Std Dev</p>
              <p className="text-2xl font-bold">{item.statistics.std_dev?.toFixed(3)}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Cpk</p>
              <p className="text-2xl font-bold text-green-600">{item.statistics.cpk?.toFixed(2)}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-lg">
              <p className="text-xs text-gray-500">Ppk</p>
              <p className="text-2xl font-bold text-blue-600">{item.statistics.ppk?.toFixed(2)}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdvancedQualityPage;