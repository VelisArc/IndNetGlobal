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
  Code,
  Box,
  Globe,
  Key,
  Download,
  Shield,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Plus,
  Search,
  Filter,
  Edit,
  Trash2,
  Eye,
  Settings,
  Calendar,
  Target,
  BarChart3,
  Zap,
  Brain,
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
  Terminal,
  Package,
  BookOpen,
  Webhook,
  Layers,
  CreditCard,
  Star,
  Store,
  X,
  Share2,
  Lock,
  Unlock,
  Wrench,
  Monitor,
  Database,
  Cloud,
  Server,
  Cpu,
  MemoryStick,
  HardDrive,
  Network,
  Wifi,
  Cable,
  Plug,
  Battery,
  Signal,
  Bluetooth,
  Usb,
  Printer,
  Camera,
  Mic,
  Speaker,
  Headphones,
  Keyboard,
  Mouse,
  MonitorSmartphone,
  Tablet,
  Smartphone,
  Laptop,
  Server as ServerIcon,
  Database as DatabaseIcon,
  Cloud as CloudIcon,
  Globe as GlobeIcon,
} from '@/components/icons/lucide-fallback';

const DeveloperExperiencePage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'apis' | 'versions' | 'subscriptions' | 'sdks' | 'docs' | 'webhooks' | 'analytics' | 'marketplace' | 'tiers'>('apis');
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // APIs
  const { data: apisData, isLoading: apisLoading, refetch: refetchAPIs } = useQuery({
    queryKey: ['developer-experience', 'apis', searchTerm, filters],
    queryFn: () => api.get('/private/developer-experience/apis', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Subscriptions
  const { data: subsData, isLoading: subsLoading } = useQuery({
    queryKey: ['developer-experience', 'subscriptions', searchTerm, filters],
    queryFn: () => api.get('/private/developer-experience/subscriptions', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // SDKs
  const { data: sdksData, isLoading: sdksLoading } = useQuery({
    queryKey: ['developer-experience', 'sdks', searchTerm, filters],
    queryFn: () => api.get('/private/developer-experience/sdks', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Documentation
  const { data: docsData, isLoading: docsLoading } = useQuery({
    queryKey: ['developer-experience', 'documentation', searchTerm, filters],
    queryFn: () => api.get('/private/developer-experience/documentation', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Webhooks
  const { data: webhooksData, isLoading: webhooksLoading } = useQuery({
    queryKey: ['developer-experience', 'webhooks', searchTerm, filters],
    queryFn: () => api.get('/private/developer-experience/webhooks', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Marketplace
  const { data: marketplaceData, isLoading: marketplaceLoading } = useQuery({
    queryKey: ['developer-experience', 'marketplace', searchTerm, filters],
    queryFn: () => api.get('/private/developer-experience/marketplace', { params: { search: searchTerm, ...filters } }).then(r => r.data),
  });

  // Tier Configs
  const { data: tiersData, isLoading: tiersLoading } = useQuery({
    queryKey: ['developer-experience', 'tiers'],
    queryFn: () => api.get('/private/developer-experience/tiers').then(r => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => api.post(`/private/developer-experience/${activeTab === 'apis' ? 'apis' : activeTab === 'subscriptions' ? 'subscriptions' : activeTab === 'sdks' ? 'sdks' : activeTab === 'docs' ? 'documentation' : activeTab === 'webhooks' ? 'webhooks' : activeTab === 'marketplace' ? 'marketplace' : 'tiers'}`, data).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['developer-experience', activeTab] });
      setShowCreateDialog(false);
      setToast({ message: 'Created successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to create', type: 'error' });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => api.patch(`/private/developer-experience/${activeTab === 'apis' ? 'apis' : activeTab === 'subscriptions' ? 'subscriptions' : activeTab === 'sdks' ? 'sdks' : activeTab === 'docs' ? 'documentation' : activeTab === 'webhooks' ? 'webhooks' : activeTab === 'marketplace' ? 'marketplace' : 'tiers'}/${id}`, data).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['developer-experience', activeTab] });
      setSelectedItem(null);
      setToast({ message: 'Updated successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to update', type: 'error' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/private/developer-experience/${activeTab === 'apis' ? 'apis' : activeTab === 'subscriptions' ? 'subscriptions' : activeTab === 'sdks' ? 'sdks' : activeTab === 'docs' ? 'documentation' : activeTab === 'webhooks' ? 'webhooks' : activeTab === 'marketplace' ? 'marketplace' : 'tiers'}/${id}`).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['developer-experience', activeTab] });
      setToast({ message: 'Deleted successfully', type: 'success' });
    },
    onError: (error: any) => {
      setToast({ message: error.response?.data?.message || 'Failed to delete', type: 'error' });
    },
  });

  const getTabData = () => {
    switch (activeTab) {
      case 'apis': return { data: apisData, loading: apisLoading };
      case 'subscriptions': return { data: subsData, loading: subsLoading };
      case 'sdks': return { data: sdksData, loading: sdksLoading };
      case 'docs': return { data: docsData, loading: docsLoading };
      case 'webhooks': return { data: webhooksData, loading: webhooksLoading };
      case 'marketplace': return { data: marketplaceData, loading: marketplaceLoading };
      case 'tiers': return { data: tiersData, loading: tiersLoading };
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
      design: { variant: 'outline' },
      development: { variant: 'secondary' },
      testing: { variant: 'secondary' },
      staging: { variant: 'default' },
      published: { variant: 'default' },
      deprecated: { variant: 'destructive' },
      retired: { variant: 'destructive' },
      private: { variant: 'outline' },
      draft: { variant: 'outline' },
      beta: { variant: 'secondary' },
      stable: { variant: 'default' },
      sunset: { variant: 'destructive' },
      active: { variant: 'default' },
      past_due: { variant: 'destructive' },
      cancelled: { variant: 'destructive' },
      trialing: { variant: 'secondary' },
      paused: { variant: 'outline' },
      generating: { variant: 'secondary' },
      ready: { variant: 'default' },
      failed: { variant: 'destructive' },
      outdated: { variant: 'outline' },
      pending_review: { variant: 'outline' },
      rejected: { variant: 'destructive' },
      suspended: { variant: 'destructive' },
      archived: { variant: 'destructive' },
      failing: { variant: 'destructive' },
      disabled: { variant: 'destructive' },
    };
    const config = statusConfig[status] || { variant: 'outline' };
    return <Badge variant={config.variant}>{status.replace('_', ' ').toUpperCase()}</Badge>;
  };

  const tabs = [
    { id: 'apis', label: 'APIs', icon: Globe, count: apisData?.total || apisData?.length || 0 },
    { id: 'subscriptions', label: 'Subscriptions', icon: CreditCard, count: subsData?.total || subsData?.length || 0 },
    { id: 'sdks', label: 'SDKs', icon: Package, count: sdksData?.total || sdksData?.length || 0 },
    { id: 'docs', label: 'Documentation', icon: BookOpen, count: docsData?.total || docsData?.length || 0 },
    { id: 'webhooks', label: 'Webhooks', icon: Webhook, count: webhooksData?.total || webhooksData?.length || 0 },
    { id: 'analytics', label: 'Analytics', icon: BarChart3, count: 0 },
    { id: 'marketplace', label: 'Marketplace', icon: Store, count: marketplaceData?.total || marketplaceData?.length || 0 },
    { id: 'tiers', label: 'Tier Configs', icon: Settings, count: tiersData?.length || 0 },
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
          <h1 className="text-3xl font-bold text-gray-900">Developer Experience Platform</h1>
          <p className="text-gray-600 mt-1">
            APIs, SDKs, Documentation, Webhooks, Analytics & Marketplace
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => refetchAPIs()} disabled={currentLoading}>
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
        <TabsList className="grid w-full grid-cols-3 md:grid-cols-4 lg:grid-cols-8 gap-1 p-1 bg-gray-100 rounded-lg">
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
                        {tab.id === 'apis' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Slug</TableHead>
                            <TableHead>Version</TableHead>
                            <TableHead>Category</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Subscribers</TableHead>
                            <TableHead>Requests</TableHead>
                            <TableHead>Avg Latency</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'subscriptions' && (
                          <>
                            <TableHead>API</TableHead>
                            <TableHead>Subscriber</TableHead>
                            <TableHead>Tier</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Requests/Month</TableHead>
                            <TableHead>Usage</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'sdks' && (
                          <>
                            <TableHead>API</TableHead>
                            <TableHead>Language</TableHead>
                            <TableHead>Version</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Downloads</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'docs' && (
                          <>
                            <TableHead>Title</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Views</TableHead>
                            <TableHead>Rating</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'webhooks' && (
                          <>
                            <TableHead>URL</TableHead>
                            <TableHead>Events</TableHead>
                            <TableHead>Subscriber</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Deliveries</TableHead>
                            <TableHead>Success Rate</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'marketplace' && (
                          <>
                            <TableHead>Title</TableHead>
                            <TableHead>API</TableHead>
                            <TableHead>Publisher</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Installs</TableHead>
                            <TableHead>Rating</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                        {tab.id === 'tiers' && (
                          <>
                            <TableHead>Name</TableHead>
                            <TableHead>Tier</TableHead>
                            <TableHead>Monthly Price</TableHead>
                            <TableHead>Max APIs</TableHead>
                            <TableHead>Rate Limit Mult.</TableHead>
                            <TableHead>Active</TableHead>
                            <TableHead className="w-32">Actions</TableHead>
                          </>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((item: any) => (
                        <TableRow key={item.id} className="hover:bg-gray-50">
                          {tab.id === 'apis' && (
                            <>
                              <TableCell className="font-medium">{item.name}</TableCell>
                              <TableCell className="font-mono text-sm">{item.slug}</TableCell>
                              <TableCell>{item.version}</TableCell>
                              <TableCell><Badge variant="outline">{item.category}</Badge></TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{item.active_subscriber_count || 0} / {item.subscriber_count || 0}</TableCell>
                              <TableCell>{(item.total_requests || 0).toLocaleString()}</TableCell>
                              <TableCell>{(item.avg_latency_ms || 0).toFixed(0)}ms</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  {item.status !== 'published' && <Button variant="ghost" size="icon" onClick={() => { /* publish */ }}><Globe className="w-4 h-4" /></Button>}
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'subscriptions' && (
                            <>
                              <TableCell>{item.api?.name || item.api_id}</TableCell>
                              <TableCell>{item.subscriber_organization?.name || item.subscriber_organization_id}</TableCell>
                              <TableCell><Badge variant="outline">{item.tier}</Badge></TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{item.tier_config?.requests_per_month?.toLocaleString() || 'N/A'}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <Progress value={((item.usage?.current_month?.requests || 0) / (item.tier_config?.requests_per_month || 1)) * 100} className="w-24 h-2" />
                                  <span className="text-sm">{(item.usage?.current_month?.requests || 0).toLocaleString()}</span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'sdks' && (
                            <>
                              <TableCell>{item.api?.name || item.api_id}</TableCell>
                              <TableCell><Badge variant="outline">{item.language}</Badge></TableCell>
                              <TableCell>{item.version}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{(item.download_count || 0).toLocaleString()}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'docs' && (
                            <>
                              <TableCell className="font-medium">{item.title}</TableCell>
                              <TableCell><Badge variant="outline">{item.type.replace('_', ' ')}</Badge></TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{(item.view_count || 0).toLocaleString()}</TableCell>
                              <TableCell>{(item.helpfulness_rating || 0).toFixed(1)} ⭐</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'webhooks' && (
                            <>
                              <TableCell className="font-mono text-sm max-w-xs truncate">{item.url}</TableCell>
                              <TableCell>{item.events?.length || 0} events</TableCell>
                              <TableCell>{item.subscriber_organization?.name || item.subscriber_organization_id}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{(item.delivery_stats?.total_deliveries || 0).toLocaleString()}</TableCell>
                              <TableCell>{(item.health?.success_rate_24h || 0).toFixed(1)}%</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'marketplace' && (
                            <>
                              <TableCell className="font-medium">{item.title}</TableCell>
                              <TableCell>{item.api?.name || item.api_id}</TableCell>
                              <TableCell>{item.publisher_organization?.name || item.publisher_organization_id}</TableCell>
                              <TableCell>{getStatusBadge(item.status)}</TableCell>
                              <TableCell>{(item.install_count || 0).toLocaleString()}</TableCell>
                              <TableCell>{(item.rating || 0).toFixed(1)} ⭐</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => setSelectedItem(item)}><Eye className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => { setSelectedItem(item); setShowCreateDialog(true); }}><Edit className="w-4 h-4" /></Button>
                                  <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id)}><Trash2 className="w-4 h-4 text-red-500" /></Button>
                                </div>
                              </TableCell>
                            </>
                          )}
                          {tab.id === 'tiers' && (
                            <>
                              <TableCell className="font-medium">{item.name}</TableCell>
                              <TableCell><Badge variant="outline">{item.tier}</Badge></TableCell>
                              <TableCell>${item.pricing?.monthly_price_usd?.toLocaleString() || 0}/mo</TableCell>
                              <TableCell>{item.limits?.max_apis || 'Unlimited'}</TableCell>
                              <TableCell>{item.limits?.rate_limit_multiplier || 1}x</TableCell>
                              <TableCell>{item.is_active ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-gray-300" />}</TableCell>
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
          <DeveloperExperienceForm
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
          <DeveloperExperienceDetailView item={selectedItem} tab={activeTab} onClose={() => setSelectedItem(null)} />
        </DialogContent>
      </Dialog>
    </div>
  );
};

// Form Component
const DeveloperExperienceForm: React.FC<{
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
        {tab === 'apis' && (
          <>
            <div className="md:col-span-2">
              <Label>Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Product Catalog API" />
            </div>
            <div>
              <Label>Version *</Label>
              <Input value={formData.version} onChange={(e) => setFormData({ ...formData, version: e.target.value })} placeholder="v1" />
            </div>
            <div>
              <Label>Category *</Label>
              <Select value={formData.category} onValueChange={(v) => setFormData({ ...formData, category: v })}>
                <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="catalog">Catalog</SelectItem>
                  <SelectItem value="procurement">Procurement</SelectItem>
                  <SelectItem value="inventory">Inventory</SelectItem>
                  <SelectItem value="shipment">Shipment</SelectItem>
                  <SelectItem value="payment">Payment</SelectItem>
                  <SelectItem value="analytics">Analytics</SelectItem>
                  <SelectItem value="quality">Quality</SelectItem>
                  <SelectItem value="supplier">Supplier</SelectItem>
                  <SelectItem value="customer">Customer</SelectItem>
                  <SelectItem value="financial">Financial</SelectItem>
                  <SelectItem value="sustainability">Sustainability</SelectItem>
                  <SelectItem value="compliance">Compliance</SelectItem>
                  <SelectItem value="integration">Integration</SelectItem>
                  <SelectItem value="ai_ml">AI/ML</SelectItem>
                  <SelectItem value="workflow">Workflow</SelectItem>
                  <SelectItem value="notification">Notification</SelectItem>
                  <SelectItem value="document">Document</SelectItem>
                  <SelectItem value="search">Search</SelectItem>
                  <SelectItem value="realtime">Realtime</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Description</Label>
              <Textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={3} placeholder="API for managing product catalog..." />
            </div>
            <div className="md:col-span-2">
              <Label>OpenAPI Spec (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.openapiSpec || {}, null, 2)} onChange={(e) => { try { setFormData({ ...formData, openapiSpec: JSON.parse(e.target.value) }); } catch {} }} rows={10} placeholder='{"openapi": "3.0.0", "info": {"title": "Product API", "version": "1.0.0"}, "paths": {}}' />
            </div>
            <div>
              <Label>Auth Type *</Label>
              <Select value={formData.authType} onValueChange={(v) => setFormData({ ...formData, authType: v })}>
                <SelectTrigger><SelectValue placeholder="Select auth type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="api_key">API Key</SelectItem>
                  <SelectItem value="oauth2">OAuth 2.0</SelectItem>
                  <SelectItem value="bearer_token">Bearer Token</SelectItem>
                  <SelectItem value="jwt">JWT</SelectItem>
                  <SelectItem value="basic_auth">Basic Auth</SelectItem>
                  <SelectItem value="mutual_tls">Mutual TLS</SelectItem>
                  <SelectItem value="none">None</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Scopes (JSON)</Label>
              <Textarea value={JSON.stringify(formData.scopes || [], null, 2)} onChange={(e) => { try { setFormData({ ...formData, scopes: JSON.parse(e.target.value) }); } catch {} }} rows={4} placeholder='[{"name": "read:products", "description": "Read product data", "required": true}]' />
            </div>
          </>
        )}
        {tab === 'subscriptions' && (
          <>
            <div>
              <Label>API *</Label>
              <Select value={formData.apiId} onValueChange={(v) => setFormData({ ...formData, apiId: v })}>
                <SelectTrigger><SelectValue placeholder="Select API" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="api-1">Product Catalog API</SelectItem>
                  <SelectItem value="api-2">Procurement API</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Subscriber Organization *</Label>
              <Select value={formData.subscriberOrgId} onValueChange={(v) => setFormData({ ...formData, subscriberOrgId: v })}>
                <SelectTrigger><SelectValue placeholder="Select organization" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="org-1">Acme Corp</SelectItem>
                  <SelectItem value="org-2">Global Industries</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Tier *</Label>
              <Select value={formData.tier} onValueChange={(v) => setFormData({ ...formData, tier: v })}>
                <SelectTrigger><SelectValue placeholder="Select tier" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Free</SelectItem>
                  <SelectItem value="starter">Starter</SelectItem>
                  <SelectItem value="professional">Professional</SelectItem>
                  <SelectItem value="enterprise">Enterprise</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </>
        )}
        {tab === 'sdks' && (
          <>
            <div>
              <Label>API *</Label>
              <Select value={formData.apiId} onValueChange={(v) => setFormData({ ...formData, apiId: v })}>
                <SelectTrigger><SelectValue placeholder="Select API" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="api-1">Product Catalog API</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Language *</Label>
              <Select value={formData.language} onValueChange={(v) => setFormData({ ...formData, language: v })}>
                <SelectTrigger><SelectValue placeholder="Select language" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="typescript">TypeScript</SelectItem>
                  <SelectItem value="javascript">JavaScript</SelectItem>
                  <SelectItem value="python">Python</SelectItem>
                  <SelectItem value="go">Go</SelectItem>
                  <SelectItem value="java">Java</SelectItem>
                  <SelectItem value="csharp">C#</SelectItem>
                  <SelectItem value="ruby">Ruby</SelectItem>
                  <SelectItem value="php">PHP</SelectItem>
                  <SelectItem value="rust">Rust</SelectItem>
                  <SelectItem value="swift">Swift</SelectItem>
                  <SelectItem value="kotlin">Kotlin</SelectItem>
                  <SelectItem value="dart">Dart</SelectItem>
                  <SelectItem value="cpp">C++</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Version *</Label>
              <Input value={formData.version} onChange={(e) => setFormData({ ...formData, version: e.target.value })} placeholder="1.0.0" />
            </div>
            <div className="md:col-span-2">
              <Label>Generation Config (JSON)</Label>
              <Textarea value={JSON.stringify(formData.generationConfig || {}, null, 2)} onChange={(e) => { try { setFormData({ ...formData, generationConfig: JSON.parse(e.target.value) }); } catch {} }} rows={4} placeholder='{"generator": "openapi-generator", "generator_version": "7.0.0", "options": {}}' />
            </div>
          </>
        )}
        {tab === 'docs' && (
          <>
            <div className="md:col-span-2">
              <Label>Title *</Label>
              <Input value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="Getting Started with Product API" />
            </div>
            <div>
              <Label>Type *</Label>
              <Select value={formData.type} onValueChange={(v) => setFormData({ ...formData, type: v })}>
                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="getting_started">Getting Started</SelectItem>
                  <SelectItem value="api_reference">API Reference</SelectItem>
                  <SelectItem value="tutorial">Tutorial</SelectItem>
                  <SelectItem value="guide">Guide</SelectItem>
                  <SelectItem value="changelog">Changelog</SelectItem>
                  <SelectItem value="faq">FAQ</SelectItem>
                  <SelectItem value="best_practices">Best Practices</SelectItem>
                  <SelectItem value="migration">Migration Guide</SelectItem>
                  <SelectItem value="sdk_reference">SDK Reference</SelectItem>
                  <SelectItem value="webhook_reference">Webhook Reference</SelectItem>
                  <SelectItem value="error_codes">Error Codes</SelectItem>
                  <SelectItem value="rate_limits">Rate Limits</SelectItem>
                  <SelectItem value="authentication">Authentication</SelectItem>
                  <SelectItem value="examples">Examples</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>API (Optional)</Label>
              <Select value={formData.apiId} onValueChange={(v) => setFormData({ ...formData, apiId: v })}>
                <SelectTrigger><SelectValue placeholder="Select API" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="api-1">Product Catalog API</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Content (Markdown) *</Label>
              <Textarea value={formData.content} onChange={(e) => setFormData({ ...formData, content: e.target.value })} rows={15} placeholder="# Getting Started\n\nWelcome to the Product API..." />
            </div>
          </>
        )}
        {tab === 'webhooks' && (
          <>
            <div>
              <Label>API *</Label>
              <Select value={formData.apiId} onValueChange={(v) => setFormData({ ...formData, apiId: v })}>
                <SelectTrigger><SelectValue placeholder="Select API" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="api-1">Product Catalog API</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Subscriber Organization *</Label>
              <Select value={formData.subscriberOrgId} onValueChange={(v) => setFormData({ ...formData, subscriberOrgId: v })}>
                <SelectTrigger><SelectValue placeholder="Select organization" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="org-1">Acme Corp</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>URL *</Label>
              <Input value={formData.url} onChange={(e) => setFormData({ ...formData, url: e.target.value })} placeholder="https://your-app.com/webhooks" />
            </div>
            <div>
              <Label>Events (JSON) *</Label>
              <Textarea value={JSON.stringify(formData.events || [], null, 2)} onChange={(e) => { try { setFormData({ ...formData, events: JSON.parse(e.target.value) }); } catch {} }} rows={4} placeholder='[{"category": "catalog", "event_type": "product.created", "description": "Product created", "version": "1.0"}]' />
            </div>
            <div>
              <Label>Signing Secret</Label>
              <Input value={formData.signingSecret} onChange={(e) => setFormData({ ...formData, signingSecret: e.target.value })} placeholder="Auto-generated if empty" />
            </div>
          </>
        )}
        {tab === 'marketplace' && (
          <>
            <div className="md:col-span-2">
              <Label>API *</Label>
              <Select value={formData.apiId} onValueChange={(v) => setFormData({ ...formData, apiId: v })}>
                <SelectTrigger><SelectValue placeholder="Select API" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="api-1">Product Catalog API</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>Title *</Label>
              <Input value={formData.title} onChange={(e) => setFormData({ ...formData, title: e.target.value })} placeholder="Product Catalog API - Official" />
            </div>
            <div className="md:col-span-2">
              <Label>Description</Label>
              <Textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={3} placeholder="Official Product Catalog API for managing products, categories, and suppliers..." />
            </div>
            <div>
              <Label>Category</Label>
              <Select value={formData.category} onValueChange={(v) => setFormData({ ...formData, category: v })}>
                <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="catalog">Catalog</SelectItem>
                  <SelectItem value="procurement">Procurement</SelectItem>
                  <SelectItem value="analytics">Analytics</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Pricing Model *</Label>
              <Select value={formData.pricingModel} onValueChange={(v) => setFormData({ ...formData, pricingModel: v })}>
                <SelectTrigger><SelectValue placeholder="Select model" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Free</SelectItem>
                  <SelectItem value="freemium">Freemium</SelectItem>
                  <SelectItem value="subscription">Subscription</SelectItem>
                  <SelectItem value="usage">Usage-based</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </>
        )}
        {tab === 'tiers' && (
          <>
            <div className="md:col-span-2">
              <Label>Name *</Label>
              <Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Professional Tier" />
            </div>
            <div>
              <Label>Tier *</Label>
              <Select value={formData.tier} onValueChange={(v) => setFormData({ ...formData, tier: v })}>
                <SelectTrigger><SelectValue placeholder="Select tier" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Free</SelectItem>
                  <SelectItem value="starter">Starter</SelectItem>
                  <SelectItem value="professional">Professional</SelectItem>
                  <SelectItem value="enterprise">Enterprise</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Monthly Price (USD) *</Label>
              <Input type="number" value={formData.monthlyPrice} onChange={(e) => setFormData({ ...formData, monthlyPrice: parseFloat(e.target.value) })} placeholder="99" step="1" />
            </div>
            <div>
              <Label>Max APIs *</Label>
              <Input type="number" value={formData.maxApis} onChange={(e) => setFormData({ ...formData, maxApis: parseInt(e.target.value) })} placeholder="100" />
            </div>
            <div>
              <Label>Rate Limit Multiplier *</Label>
              <Input type="number" value={formData.rateLimitMultiplier} onChange={(e) => setFormData({ ...formData, rateLimitMultiplier: parseFloat(e.target.value) })} placeholder="10" step="0.1" />
            </div>
            <div className="md:col-span-2">
              <Label>Description</Label>
              <Textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={3} placeholder="Professional tier for growing teams..." />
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
const DeveloperExperienceDetailView: React.FC<{
  item: any;
  tab: string;
  onClose: () => void;
}> = ({ item, tab, onClose }) => {
  if (!item) return null;

  return (
    <div className="p-4 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-medium">{item.name || item.title || item.submission_number || item.study_number || item.kpi_name}</h3>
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

      {tab === 'apis' && item.openapi_spec && (
        <div>
          <h4 className="font-medium mb-3">OpenAPI Spec Preview</h4>
          <pre className="bg-gray-900 text-green-400 p-4 rounded-lg text-xs overflow-x-auto max-h-96">
            {JSON.stringify(item.openapi_spec, null, 2).substring(0, 2000)}...
          </pre>
        </div>
      )}

      {tab === 'sdks' && item.build_artifacts && (
        <div>
          <h4 className="font-medium mb-3">Build Artifacts</h4>
          <div className="space-y-2">
            {Object.entries(item.build_artifacts).map(([key, value]) => (
              <div key={key} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <span className="font-medium">{key}</span>
                {typeof value === 'string' && value.startsWith('http') && (
                  <a href={value} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                    Download
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'webhooks' && item.events && (
        <div>
          <h4 className="font-medium mb-3">Subscribed Events</h4>
          <div className="space-y-1">
            {item.events.map((event: any, idx: number) => (
              <Badge key={idx} variant="outline" className="mr-2 mb-2">
                {event.category}: {event.event_type}
              </Badge>
            ))}
          </div>
        </div>
      )}

      {tab === 'marketplace' && item.media && (
        <div>
          <h4 className="font-medium mb-3">Media</h4>
          <div className="flex gap-4">
            {item.media.logo_url && (
              <img src={item.media.logo_url} alt="Logo" className="w-24 h-24 object-cover rounded-lg" />
            )}
            {item.media.banner_url && (
              <img src={item.media.banner_url} alt="Banner" className="w-48 h-24 object-cover rounded-lg" />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DeveloperExperiencePage;