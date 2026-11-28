'use client';

import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
  Badge,
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Label,
  Textarea,
  Progress,
  Alert,
  AlertTitle,
  AlertDescription,
  Separator,
} from '@/components/ui';
import {
  Plus,
  Search,
  Filter,
  Settings,
  Users,
  Building2,
  Shield,
  Globe,
  Key,
  BarChart2,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
  Loader2,
  Activity,
  DollarSign,
  HardDrive,
  Zap,
  Link2,
  Mail,
  Bell,
  Lock,
  Unlock,
  Server,
  Database,
  Cloud,
  Link,
  FileText,
  Download,
  Copy,
  Eye,
  Edit,
  Trash2,
  Play,
  Pause,
  StopCircle,
  RotateCcw,
  Hash,
  Terminal,
  Globe2,
  Network,
  ShieldCheck,
  Layers,
  SlidersHorizontal,
  LineChart,
  PieChart,
  Bug,
  ShieldAlert,
  FileCode,
  BookOpen,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { format } from 'date-fns';

interface ApiProduct {
  id: string;
  name: string;
  slug: string;
  display_name: string | null;
  description: string | null;
  type: string;
  visibility: string;
  status: string;
  version: string;
  base_url: string | null;
  total_requests: number;
  total_errors: number;
  avg_response_time_ms: number;
  uptime_percentage: number;
  created_at: string;
  updated_at: string;
}

interface ApiSubscription {
  id: string;
  name: string;
  status: string;
  plan: string;
  subscriber_name: string | null;
  subscriber_email: string | null;
  current_period_end: string | null;
  api_key_id: string | null;
}

interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  last_four: string | null;
  type: string;
  status: string;
  scopes: string[];
  expires_at: string | null;
  last_used_at: string | null;
  total_requests: number;
  total_errors: number;
}

interface ApiUsage {
  id: string;
  method: string;
  path: string;
  endpoint: string | null;
  status_code: number;
  status: string;
  response_time_ms: number | null;
  client_ip: string | null;
  error_message?: string | null;
  timestamp: string;
}

interface ApiDocumentation {
  id: string;
  version: string;
  type: string;
  status: string;
  created_at: string;
  updated_at: string;
}

interface ApiGateway {
  id: string;
  name: string;
  host: string;
  port: string;
  type: string;
  status: string;
  total_requests: number;
  total_errors: number;
  avg_latency_ms: number;
  p99_latency_ms: number;
  uptime_percentage: number;
}

interface ApiPolicy {
  id: string;
  name: string;
  type: string;
  phase: string;
  scope: string
  priority: number;
  enabled: boolean;
  gateway_id: string | null;
}

interface Analytics {
  metric_type: string;
  value: number;
  period_start: string;
  period_end: string;
}

interface DashboardData {
  total_products: number;
  published_products: number;
  total_subscriptions: number;
  active_subscriptions: number;
  total_api_keys: number;
  active_api_keys: number;
  total_requests_24h: number;
  avg_response_time_ms: number;
  error_rate: number;
  top_products_by_usage: ApiProduct[];
  recent_errors: ApiUsage[];
}

function ApiManagementPage() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [subscriptions, setSubscriptions] = useState<ApiSubscription[]>([]);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [usage, setUsage] = useState<ApiUsage[]>([]);
  const [docs, setDocs] = useState<ApiDocumentation[]>([]);
  const [gateways, setGateways] = useState<ApiGateway[]>([]);
  const [policies, setPolicies] = useState<ApiPolicy[]>([]);
  const [analytics, setAnalytics] = useState<Analytics[]>([]);
  const [analyticsPeriod, setAnalyticsPeriod] = useState<'realtime' | 'minute' | 'hour' | 'day' | 'week' | 'month'>('realtime');
  const [trendMetric, setTrendMetric] = useState('requests');
  const [trendStart, setTrendStart] = useState(() => format(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'));
  const [trendEnd, setTrendEnd] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [trendResult, setTrendResult] = useState<{ trend: string; changePercentage: number; dataPoints: Array<{ timestamp: string; value: number }> } | null>(null);
  const [anomalyMetric, setAnomalyMetric] = useState('error_rate');
  const [anomalyMethod, setAnomalyMethod] = useState<'statistical' | 'threshold'>('statistical');
  const [anomalyResult, setAnomalyResult] = useState<{ anomalies: Array<{ timestamp: string; value: number; severity: string; description: string }> } | null>(null);
  const [customReportName, setCustomReportName] = useState('API Analytics Report');
  const [customReportMetrics, setCustomReportMetrics] = useState<string[]>(['requests', 'error_rate', 'avg_response_time']);
  const [customReportPeriod, setCustomReportPeriod] = useState('day');
  const [customReportFormat, setCustomReportFormat] = useState<'json' | 'csv'>('json');
  const [reportStatus, setReportStatus] = useState('');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<string>('');
  const [selectedGateway, setSelectedGateway] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [visibilityFilter, setVisibilityFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [dialogType, setDialogType] = useState<'product' | 'subscription' | 'key' | 'gateway' | 'policy' | 'doc'>('product');
  const [newSubscription, setNewSubscription] = useState({
    subscriber_id: '',
    subscriber_name: '',
    subscriber_email: '',
    plan: 'free',
  });
  const [newApiKey, setNewApiKey] = useState({ name: '', type: 'client', scopes: '', subscription_id: '' });
  const [newGateway, setNewGateway] = useState({ name: '', host: '', port: '443', type: 'edge' });
  const [newPolicy, setNewPolicy] = useState({
    name: '',
    type: 'rate_limit',
    phase: 'request',
    scope: 'gateway',
    priority: '100',
    config: '{\n  "requests": 100,\n  "window_seconds": 60\n}',
  });
  const [oneTimeKey, setOneTimeKey] = useState('');
  const [newProduct, setNewProduct] = useState({
    name: '',
    display_name: '',
    description: '',
    type: 'rest',
    visibility: 'private',
    base_url: '',
  });

  const fetchProducts = async () => {
    try {
      const response = await api.get('/private/api-management/products', {
        params: { search: searchQuery, status: statusFilter !== 'all' ? statusFilter : undefined, visibility: visibilityFilter !== 'all' ? visibilityFilter : undefined, type: typeFilter !== 'all' ? typeFilter : undefined },
      });
      const items = Array.isArray(response.data?.items) ? response.data.items : [];
      setProducts(items);
      setSelectedProduct((current) => current || items[0]?.id || '');
    } catch (error) {
      console.error('Failed to fetch products:', error);
    }
  };

  const fetchDashboard = async () => {
    try {
      const response = await api.get('/private/api-management/dashboard');
      setDashboard(response.data);
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    }
  };

  const fetchSubscriptions = async () => {
    if (!selectedProduct) return;
    try {
      const response = await api.get('/private/api-management/subscriptions', {
        params: { api_product_id: selectedProduct },
      });
      setSubscriptions(response.data.items);
    } catch (error) {
      console.error('Failed to fetch subscriptions:', error);
    }
  };

  const fetchKeys = async () => {
    if (!selectedProduct) return;
    try {
      const response = await api.get('/private/api-management/keys', {
        params: { api_product_id: selectedProduct },
      });
      setKeys(response.data.items);
    } catch (error) {
      console.error('Failed to fetch keys:', error);
    }
  };

  const fetchUsage = async () => {
    if (!selectedProduct) return;
    try {
      const response = await api.get('/private/api-management/usage', {
        params: { api_product_id: selectedProduct, limit: 100 },
      });
      setUsage(response.data.items);
    } catch (error) {
      console.error('Failed to fetch usage:', error);
    }
  };

  const fetchDocs = async () => {
    if (!selectedProduct) return;
    try {
      const response = await api.get(`/private/api-management/products/${selectedProduct}/documentation`);
      setDocs(response.data.items);
    } catch (error) {
      console.error('Failed to fetch docs:', error);
    }
  };

  const fetchGateways = async () => {
    try {
      const response = await api.get('/private/api-management/gateways');
      setGateways(response.data.items);
    } catch (error) {
      console.error('Failed to fetch gateways:', error);
    }
  };

  const fetchPolicies = async () => {
    if (!selectedGateway) return;
    try {
      const response = await api.get('/private/api-management/policies', {
        params: { gateway_id: selectedGateway },
      });
      setPolicies(response.data.items);
    } catch (error) {
      console.error('Failed to fetch policies:', error);
    }
  };

  const fetchAnalytics = async (period = analyticsPeriod) => {
    if (!selectedProduct) return;
    try {
      const now = new Date();
      const start = new Date(now.getTime() - 60_000).toISOString();
      const end = now.toISOString();

      if (period !== 'realtime') {
        const response = await api.get('/private/api-management/analytics', {
          params: { productId: selectedProduct, periodType: period, limit: 500 },
        });
        const rows = Array.isArray(response.data) ? response.data : [];
        const latest = new Map<string, Analytics>();
        for (const row of rows) {
          if (!['throughput', 'error_rate', 'avg_response_time', 'p95_response_time'].includes(row.metric_type)) continue;
          const existing = latest.get(row.metric_type);
          if (!existing || new Date(row.period_start).getTime() > new Date(existing.period_start).getTime()) {
            latest.set(row.metric_type, row);
          }
        }
        const metricValue = (name: string) => Number(latest.get(name)?.value || 0);
        const errorRate = metricValue('error_rate');
        setAnalytics([
          { metric_type: 'throughput', value: metricValue('throughput') * 60, period_start: start, period_end: end },
          { metric_type: 'error_rate', value: errorRate <= 1 ? errorRate * 100 : errorRate, period_start: start, period_end: end },
          { metric_type: 'avg_response_time', value: metricValue('avg_response_time'), period_start: start, period_end: end },
          { metric_type: 'p95_response_time', value: metricValue('p95_response_time'), period_start: start, period_end: end },
        ]);
        return;
      }

      const response = await api.get('/private/api-management/analytics/realtime', {
        params: { productId: selectedProduct },
      });
      const metrics = response.data;
      setAnalytics([
        { metric_type: 'throughput', value: Number(metrics.requestsPerSecond || 0) * 60, period_start: start, period_end: end },
        { metric_type: 'error_rate', value: Number(metrics.errorRate || 0) * 100, period_start: start, period_end: end },
        { metric_type: 'avg_response_time', value: Number(metrics.avgResponseTimeMs || 0), period_start: start, period_end: end },
        { metric_type: 'p95_response_time', value: Number(metrics.p95ResponseTimeMs || 0), period_start: start, period_end: end },
      ]);
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
    }
  };

  useEffect(() => {
    void fetchProducts();
    void fetchDashboard();
    void fetchGateways();
    // These loaders are stable for the lifetime of this screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedProduct) return;
    void fetchSubscriptions();
    void fetchKeys();
    void fetchUsage();
    void fetchDocs();
    void fetchAnalytics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProduct]);

  useEffect(() => {
    if (selectedGateway) void fetchPolicies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGateway]);

  const handleCreateProduct = async () => {
    try {
      if (editingProductId) {
        await api.put(`/private/api-management/products/${editingProductId}`, newProduct);
      } else {
        await api.post('/private/api-management/products', newProduct);
      }
      setShowCreateDialog(false);
      setEditingProductId(null);
      setNewProduct({ name: '', display_name: '', description: '', type: 'rest', visibility: 'private', base_url: '' });
      await fetchProducts();
    } catch (error) {
      console.error('Failed to create product:', error);
    }
  };

  const handlePublishProduct = async (productId: string) => {
    try {
      await api.post(`/private/api-management/products/${productId}/publish`);
      fetchProducts();
    } catch (error) {
      console.error('Failed to publish product:', error);
    }
  };

  const handleDeprecateProduct = async (productId: string) => {
    try {
      await api.post(`/private/api-management/products/${productId}/deprecate`, { message: 'Deprecated by admin' });
      fetchProducts();
    } catch (error) {
      console.error('Failed to deprecate product:', error);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!confirm('Are you sure you want to delete this API product?')) return;
    try {
      await api.delete(`/private/api-management/products/${productId}`);
      fetchProducts();
    } catch (error) {
      console.error('Failed to delete product:', error);
    }
  };

  const handleCreateSubscription = async () => {
    if (!selectedProduct || !newSubscription.subscriber_id.trim()) return;
    try {
      await api.post('/private/api-management/subscriptions', {
        api_product_id: selectedProduct,
        subscriber_id: newSubscription.subscriber_id.trim(),
        subscriber_name: newSubscription.subscriber_name.trim() || undefined,
        subscriber_email: newSubscription.subscriber_email.trim() || undefined,
        plan: newSubscription.plan,
      });
      setShowCreateDialog(false);
      setNewSubscription({ subscriber_id: '', subscriber_name: '', subscriber_email: '', plan: 'free' });
      await fetchSubscriptions();
    } catch (error) {
      console.error('Failed to create subscription:', error);
    }
  };

  const handleGenerateKey = async () => {
    if (!selectedProduct || !newApiKey.name.trim()) return;
    try {
      const response = await api.post('/private/api-management/keys', {
        api_product_id: selectedProduct,
        subscription_id: newApiKey.subscription_id || undefined,
        name: newApiKey.name.trim(),
        type: newApiKey.type,
        scopes: newApiKey.scopes.split(',').map((scope) => scope.trim()).filter(Boolean),
      });
      setOneTimeKey(response.data?.plainKey || '');
      setShowCreateDialog(false);
      setNewApiKey({ name: '', type: 'client', scopes: '', subscription_id: '' });
      await fetchKeys();
    } catch (error) {
      console.error('Failed to generate API key:', error);
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    if (!confirm('Are you sure you want to revoke this API key?')) return;
    try {
      await api.post(`/private/api-management/keys/${keyId}/revoke`, { reason: 'Revoked by admin' });
      fetchKeys();
    } catch (error) {
      console.error('Failed to revoke key:', error);
    }
  };

  const handleRotateKey = async (keyId: string) => {
    try {
      const response = await api.post(`/private/api-management/keys/${keyId}/rotate`);
      setOneTimeKey(response.data?.plainKey || '');
      await fetchKeys();
    } catch (error) {
      console.error('Failed to rotate key:', error);
    }
  };

  const handleCreateGateway = async () => {
    if (!newGateway.name.trim() || !newGateway.host.trim()) return;
    try {
      await api.post('/private/api-management/gateways', {
        ...newGateway,
        name: newGateway.name.trim(),
        host: newGateway.host.trim(),
        port: newGateway.port.trim() || '443',
      });
      setShowCreateDialog(false);
      setNewGateway({ name: '', host: '', port: '443', type: 'edge' });
      await fetchGateways();
    } catch (error) {
      console.error('Failed to create gateway:', error);
    }
  };

  const handleDeployGateway = async (gatewayId: string) => {
    try {
      await api.post(`/private/api-management/gateways/${gatewayId}/deploy`);
      fetchGateways();
    } catch (error) {
      console.error('Failed to deploy gateway:', error);
    }
  };

  const handleCreatePolicy = async () => {
    if (!newPolicy.name.trim()) return;
    try {
      const config = JSON.parse(newPolicy.config);
      await api.post('/private/api-management/policies', {
        gateway_id: selectedGateway || undefined,
        name: newPolicy.name.trim(),
        type: newPolicy.type,
        phase: newPolicy.phase,
        scope: newPolicy.scope,
        priority: Number(newPolicy.priority) || 0,
        config,
      });
      setShowCreateDialog(false);
      setNewPolicy({ name: '', type: 'rate_limit', phase: 'request', scope: 'gateway', priority: '100', config: '{\n  "requests": 100,\n  "window_seconds": 60\n}' });
      await fetchPolicies();
    } catch (error) {
      console.error('Failed to create policy. Check the JSON configuration and try again:', error);
    }
  };

  const analyticsDateRange = () => ({
    start: new Date(`${trendStart}T00:00:00`).toISOString(),
    end: new Date(`${trendEnd}T23:59:59.999`).toISOString(),
  });

  const handleGenerateCustomReport = async (
    name = customReportName,
    metrics = customReportMetrics,
    format = customReportFormat,
  ) => {
    if (!selectedProduct || metrics.length === 0 || !trendStart || !trendEnd || trendStart > trendEnd) return;
    try {
      const response = await api.post('/private/api-management/analytics/reports', {
        name,
        description: '',
        apiProductId: selectedProduct,
        metrics,
        period: analyticsDateRange(),
        periodType: customReportPeriod,
        format,
      });
      const { content, filename, mimeType } = response.data;
      const blobUrl = URL.createObjectURL(new Blob([content], { type: mimeType || 'application/octet-stream' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename || 'api-analytics-report';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      setReportStatus(`Downloaded ${link.download}`);
    } catch (error) {
      setReportStatus('Report generation failed. Check your access and report settings.');
      console.error('Failed to generate API report:', error);
    }
  };

  const handleAnalyzeTrend = async () => {
    if (!selectedProduct || !trendStart || !trendEnd || trendStart > trendEnd) return;
    try {
      const response = await api.get('/private/api-management/analytics/trend', {
        params: { metricType: trendMetric, productId: selectedProduct, ...analyticsDateRange() },
      });
      setTrendResult(response.data);
    } catch (error) {
      console.error('Failed to analyze analytics trend:', error);
    }
  };

  const handleDetectAnomalies = async () => {
    if (!selectedProduct || !trendStart || !trendEnd || trendStart > trendEnd) return;
    try {
      const response = await api.get('/private/api-management/analytics/anomalies', {
        params: { metricType: anomalyMetric, productId: selectedProduct, method: anomalyMethod, ...analyticsDateRange() },
      });
      setAnomalyResult(response.data);
    } catch (error) {
      console.error('Failed to detect analytics anomalies:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline' | 'success'> = {
      active: 'success',
      published: 'success',
      draft: 'outline',
      deprecated: 'destructive',
      retired: 'secondary',
      inactive: 'secondary',
      suspended: 'destructive',
      pending: 'default',
      pending_review: 'default',
      maintenance: 'default',
      degraded: 'destructive',
    };
    return <Badge variant={variants[status] || 'default'}>{status}</Badge>;
  };

  const getVisibilityBadge = (visibility: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline' | 'success'> = {
      public: 'success',
      private: 'secondary',
      partner: 'default',
      internal: 'outline',
    };
    return <Badge variant={variants[visibility] || 'default'}>{visibility}</Badge>;
  };

  const getTypeBadge = (type: string) => {
    return <Badge variant="outline">{type.toUpperCase()}</Badge>;
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">API Management</h1>
          <p className="text-muted-foreground">Manage APIs, gateways, subscriptions, and analytics</p>
        </div>
        <div className="flex items-center space-x-2">
          <Button onClick={() => { setDialogType('product'); setShowCreateDialog(true); }}>
            <Plus className="mr-2 h-4 w-4" /> API Product
          </Button>
          <Button onClick={() => { setDialogType('gateway'); setShowCreateDialog(true); }}>
            <Plus className="mr-2 h-4 w-4" /> Gateway
          </Button>
          <Button onClick={() => { setDialogType('policy'); setShowCreateDialog(true); }}>
            <Plus className="mr-2 h-4 w-4" /> Policy
          </Button>
        </div>
      </div>

      <Dialog open={showCreateDialog} onOpenChange={(open) => { setShowCreateDialog(open); if (!open) setEditingProductId(null); }}>
        <DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" /> {dialogType === 'product' ? 'API Product' : dialogType === 'subscription' ? 'Subscription' : dialogType === 'key' ? 'API Key' : dialogType === 'gateway' ? 'Gateway' : 'Policy'}</Button></DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingProductId ? 'Edit API Product' : `Create ${dialogType === 'product' ? 'API Product' : dialogType === 'subscription' ? 'Subscription' : dialogType === 'key' ? 'API Key' : dialogType === 'gateway' ? 'Gateway' : 'Policy'}`}</DialogTitle>
            <DialogDescription>{dialogType === 'product' ? 'Define a new API product for your developers' : dialogType === 'subscription' ? 'Grant a subscriber access to the selected API product' : dialogType === 'key' ? 'Generate a key for the selected API product' : dialogType === 'gateway' ? 'Create a new API gateway' : 'Create a gateway policy'}</DialogDescription>
          </DialogHeader>
          {dialogType === 'product' && (
            <div className="space-y-4">
              <div>
                <Label>Name</Label>
                <Input value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} placeholder="orders-api" />
              </div>
              <div>
                <Label>Display Name</Label>
                <Input value={newProduct.display_name} onChange={e => setNewProduct({...newProduct, display_name: e.target.value})} placeholder="Orders API" />
              </div>
              <div>
                <Label>Description</Label>
                <Textarea value={newProduct.description} onChange={e => setNewProduct({...newProduct, description: e.target.value})} placeholder="API for managing orders" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Type</Label>
                  <Select value={newProduct.type} onValueChange={v => setNewProduct({...newProduct, type: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="rest">REST</SelectItem>
                      <SelectItem value="graphql">GraphQL</SelectItem>
                      <SelectItem value="grpc">gRPC</SelectItem>
                      <SelectItem value="websocket">WebSocket</SelectItem>
                      <SelectItem value="asyncapi">AsyncAPI</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Visibility</Label>
                  <Select value={newProduct.visibility} onValueChange={v => setNewProduct({...newProduct, visibility: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="public">Public</SelectItem>
                      <SelectItem value="private">Private</SelectItem>
                      <SelectItem value="partner">Partner</SelectItem>
                      <SelectItem value="internal">Internal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Base URL</Label>
                <Input value={newProduct.base_url} onChange={e => setNewProduct({...newProduct, base_url: e.target.value})} placeholder="https://api.example.com/v1" />
              </div>
              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => { setShowCreateDialog(false); setEditingProductId(null); }}>Cancel</Button>
                <Button onClick={handleCreateProduct}>{editingProductId ? 'Save changes' : 'Create'}</Button>
              </div>
            </div>
          )}
          {dialogType === 'subscription' && (
            <div className="space-y-4">
              <div><Label htmlFor="subscription-subscriber-id">Subscriber user or organization ID</Label><Input id="subscription-subscriber-id" value={newSubscription.subscriber_id} onChange={(event) => setNewSubscription({ ...newSubscription, subscriber_id: event.target.value })} placeholder="UUID" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label htmlFor="subscription-subscriber-name">Subscriber name</Label><Input id="subscription-subscriber-name" value={newSubscription.subscriber_name} onChange={(event) => setNewSubscription({ ...newSubscription, subscriber_name: event.target.value })} /></div>
                <div><Label htmlFor="subscription-subscriber-email">Subscriber email</Label><Input id="subscription-subscriber-email" type="email" value={newSubscription.subscriber_email} onChange={(event) => setNewSubscription({ ...newSubscription, subscriber_email: event.target.value })} /></div>
              </div>
              <div>
                <Label>Plan</Label>
                <Select value={newSubscription.plan} onValueChange={(plan) => setNewSubscription({ ...newSubscription, plan })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="free">Free</SelectItem><SelectItem value="starter">Starter</SelectItem><SelectItem value="professional">Professional</SelectItem><SelectItem value="enterprise">Enterprise</SelectItem><SelectItem value="custom">Custom</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button><Button onClick={handleCreateSubscription} disabled={!newSubscription.subscriber_id.trim()}>Create subscription</Button></div>
            </div>
          )}
          {dialogType === 'key' && (
            <div className="space-y-4">
              <div><Label htmlFor="api-key-name">Key name</Label><Input id="api-key-name" value={newApiKey.name} onChange={(event) => setNewApiKey({ ...newApiKey, name: event.target.value })} placeholder="Production integration" /></div>
              <div>
                <Label>Key type</Label>
                <Select value={newApiKey.type} onValueChange={(type) => setNewApiKey({ ...newApiKey, type })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="client">Client</SelectItem><SelectItem value="server">Server</SelectItem><SelectItem value="personal">Personal</SelectItem><SelectItem value="webhook">Webhook</SelectItem><SelectItem value="partner">Partner</SelectItem></SelectContent>
                </Select>
              </div>
              <div><Label htmlFor="api-key-scopes">Scopes</Label><Input id="api-key-scopes" value={newApiKey.scopes} onChange={(event) => setNewApiKey({ ...newApiKey, scopes: event.target.value })} placeholder="products:read, orders:read" /><p className="mt-1 text-xs text-muted-foreground">Separate scopes with commas.</p></div>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button><Button onClick={handleGenerateKey} disabled={!newApiKey.name.trim()}>Generate key</Button></div>
            </div>
          )}
          {dialogType === 'gateway' && (
            <div className="space-y-4">
              <div><Label htmlFor="gateway-name">Name</Label><Input id="gateway-name" value={newGateway.name} onChange={(event) => setNewGateway({ ...newGateway, name: event.target.value })} /></div>
              <div><Label htmlFor="gateway-host">Host</Label><Input id="gateway-host" value={newGateway.host} onChange={(event) => setNewGateway({ ...newGateway, host: event.target.value })} placeholder="api.example.com" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label htmlFor="gateway-port">Port</Label><Input id="gateway-port" value={newGateway.port} onChange={(event) => setNewGateway({ ...newGateway, port: event.target.value })} /></div>
                <div>
                  <Label>Type</Label>
                  <Select value={newGateway.type} onValueChange={(type) => setNewGateway({ ...newGateway, type })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="edge">Edge</SelectItem><SelectItem value="internal">Internal</SelectItem><SelectItem value="partner">Partner</SelectItem><SelectItem value="hybrid">Hybrid</SelectItem></SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button><Button onClick={handleCreateGateway} disabled={!newGateway.name.trim() || !newGateway.host.trim()}>Create gateway</Button></div>
            </div>
          )}
          {dialogType === 'policy' && (
            <div className="space-y-4">
              <div><Label htmlFor="policy-name">Name</Label><Input id="policy-name" value={newPolicy.name} onChange={(event) => setNewPolicy({ ...newPolicy, name: event.target.value })} /></div>
              <div>
                <Label>Type</Label>
                <Select value={newPolicy.type} onValueChange={(type) => setNewPolicy({ ...newPolicy, type })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="rate_limit">Rate limit</SelectItem><SelectItem value="quota">Quota</SelectItem><SelectItem value="authentication">Authentication</SelectItem><SelectItem value="authorization">Authorization</SelectItem><SelectItem value="validation">Validation</SelectItem><SelectItem value="cors">CORS</SelectItem><SelectItem value="ip_filter">IP filter</SelectItem><SelectItem value="logging">Logging</SelectItem><SelectItem value="custom">Custom</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Phase</Label>
                  <Select value={newPolicy.phase} onValueChange={(phase) => setNewPolicy({ ...newPolicy, phase })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="request">Request</SelectItem><SelectItem value="response">Response</SelectItem><SelectItem value="error">Error</SelectItem><SelectItem value="pre_routing">Pre-routing</SelectItem><SelectItem value="post_routing">Post-routing</SelectItem></SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Scope</Label>
                  <Select value={newPolicy.scope} onValueChange={(scope) => setNewPolicy({ ...newPolicy, scope })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="global">Global</SelectItem><SelectItem value="gateway">Gateway</SelectItem><SelectItem value="product">Product</SelectItem><SelectItem value="subscription">Subscription</SelectItem><SelectItem value="endpoint">Endpoint</SelectItem><SelectItem value="custom">Custom</SelectItem></SelectContent>
                  </Select>
                </div>
              </div>
              <div><Label htmlFor="policy-priority">Priority</Label><Input id="policy-priority" type="number" value={newPolicy.priority} onChange={(event) => setNewPolicy({ ...newPolicy, priority: event.target.value })} /></div>
              <div><Label htmlFor="policy-config">Configuration (JSON)</Label><Textarea id="policy-config" rows={5} value={newPolicy.config} onChange={(event) => setNewPolicy({ ...newPolicy, config: event.target.value })} /></div>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button><Button onClick={handleCreatePolicy} disabled={!newPolicy.name.trim()}>Create policy</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(oneTimeKey)} onOpenChange={(open) => { if (!open) setOneTimeKey(''); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Copy your API key</DialogTitle>
            <DialogDescription>This secret is shown once. Copy it now and store it securely.</DialogDescription>
          </DialogHeader>
          <code className="block break-all rounded bg-muted p-3 text-sm">{oneTimeKey}</code>
          <Button onClick={() => navigator.clipboard?.writeText(oneTimeKey)}>Copy key</Button>
        </DialogContent>
      </Dialog>

      <div className="space-y-4">
        <div className="flex items-center space-x-4">
          <Input placeholder="Search..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="deprecated">Deprecated</SelectItem>
              <SelectItem value="retired">Retired</SelectItem>
            </SelectContent>
          </Select>
          <Select value={visibilityFilter} onValueChange={setVisibilityFilter}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Visibility</SelectItem>
              <SelectItem value="public">Public</SelectItem>
              <SelectItem value="private">Private</SelectItem>
              <SelectItem value="partner">Partner</SelectItem>
              <SelectItem value="internal">Internal</SelectItem>
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="rest">REST</SelectItem>
              <SelectItem value="graphql">GraphQL</SelectItem>
              <SelectItem value="grpc">gRPC</SelectItem>
              <SelectItem value="websocket">WebSocket</SelectItem>
              <SelectItem value="asyncapi">AsyncAPI</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => { fetchProducts(); fetchDashboard(); fetchGateways(); }}><RefreshCw className="h-4 w-4" /></Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="products">Products</TabsTrigger>
            <TabsTrigger value="subscriptions">Subscriptions</TabsTrigger>
            <TabsTrigger value="keys">API Keys</TabsTrigger>
            <TabsTrigger value="usage">Usage</TabsTrigger>
            <TabsTrigger value="docs">Documentation</TabsTrigger>
            <TabsTrigger value="gateways">Gateways</TabsTrigger>
            <TabsTrigger value="policies">Policies</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
            <TabsTrigger value="reports">Reports</TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard">
            {dashboard ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Total Products</CardTitle>
                      <FileCode className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dashboard.total_products}</div>
                      <p className="text-xs text-muted-foreground">Published: {dashboard.published_products}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Subscriptions</CardTitle>
                      <Users className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dashboard.total_subscriptions}</div>
                      <p className="text-xs text-muted-foreground">Active: {dashboard.active_subscriptions}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">API Keys</CardTitle>
                      <Key className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dashboard.total_api_keys}</div>
                      <p className="text-xs text-muted-foreground">Active: {dashboard.active_api_keys}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Requests (24h)</CardTitle>
                      <Activity className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dashboard.total_requests_24h.toLocaleString()}</div>
                      <p className="text-xs text-muted-foreground">Error Rate: {(dashboard.error_rate * 100).toFixed(2)}%</p>
                    </CardContent>
                  </Card>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card>
                    <CardHeader>
                      <CardTitle>Avg Response Time</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-4xl font-bold">{dashboard.avg_response_time_ms.toFixed(1)}ms</div>
                      <p className="text-xs text-muted-foreground">24-hour average</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle>Error Rate</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-4xl font-bold text-destructive">{(dashboard.error_rate * 100).toFixed(2)}%</div>
                      <p className="text-xs text-muted-foreground">Of total requests</p>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>Top Products by Usage</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Product</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Requests</TableHead>
                          <TableHead>Errors</TableHead>
                          <TableHead>Avg Latency</TableHead>
                          <TableHead>Uptime</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {dashboard.top_products_by_usage.slice(0, 10).map(p => (
                          <TableRow key={p.id}>
                            <TableCell className="font-medium">{p.display_name || p.name}</TableCell>
                            <TableCell>{getTypeBadge(p.type)}</TableCell>
                            <TableCell>{getStatusBadge(p.status)}</TableCell>
                            <TableCell>{p.total_requests.toLocaleString()}</TableCell>
                            <TableCell className="text-destructive">{p.total_errors.toLocaleString()}</TableCell>
                            <TableCell>{p.avg_response_time_ms.toFixed(1)}ms</TableCell>
                            <TableCell>{p.uptime_percentage.toFixed(2)}%</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Recent Errors</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Time</TableHead>
                          <TableHead>Method</TableHead>
                          <TableHead>Path</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Error</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {dashboard.recent_errors.slice(0, 10).map(e => (
                          <TableRow key={e.id}>
                            <TableCell>{format(new Date(e.timestamp), 'HH:mm:ss')}</TableCell>
                            <TableCell><Badge variant="outline">{e.method}</Badge></TableCell>
                            <TableCell className="font-mono text-sm">{e.path}</TableCell>
                            <TableCell><Badge variant="destructive">{e.status_code}</Badge></TableCell>
                            <TableCell className="text-destructive text-sm">{e.error_message || 'Unknown'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card>
                <CardContent className="py-12 text-center">
                  <Server className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium">Loading dashboard...</h3>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="products">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>API Products</CardTitle>
                  <Button onClick={() => { setDialogType('product'); setShowCreateDialog(true); }}>
                    <Plus className="mr-2 h-4 w-4" /> New Product
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center space-x-4 mb-4">
                  <Input placeholder="Search products..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="published">Published</SelectItem>
                      <SelectItem value="deprecated">Deprecated</SelectItem>
                      <SelectItem value="retired">Retired</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={visibilityFilter} onValueChange={setVisibilityFilter}>
                    <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Visibility</SelectItem>
                      <SelectItem value="public">Public</SelectItem>
                      <SelectItem value="private">Private</SelectItem>
                      <SelectItem value="partner">Partner</SelectItem>
                      <SelectItem value="internal">Internal</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={typeFilter} onValueChange={setTypeFilter}>
                    <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Types</SelectItem>
                      <SelectItem value="rest">REST</SelectItem>
                      <SelectItem value="graphql">GraphQL</SelectItem>
                      <SelectItem value="grpc">gRPC</SelectItem>
                      <SelectItem value="websocket">WebSocket</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Slug</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Visibility</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Version</TableHead>
                      <TableHead>Requests</TableHead>
                      <TableHead>Errors</TableHead>
                      <TableHead>Latency</TableHead>
                      <TableHead>Uptime</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {products.map(p => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.display_name || p.name}</TableCell>
                        <TableCell className="font-mono">{p.slug}</TableCell>
                        <TableCell>{getTypeBadge(p.type)}</TableCell>
                        <TableCell>{getVisibilityBadge(p.visibility)}</TableCell>
                        <TableCell>{getStatusBadge(p.status)}</TableCell>
                        <TableCell>{p.version}</TableCell>
                        <TableCell>{p.total_requests.toLocaleString()}</TableCell>
                        <TableCell className="text-destructive">{p.total_errors.toLocaleString()}</TableCell>
                        <TableCell>{p.avg_response_time_ms.toFixed(1)}ms</TableCell>
                        <TableCell>{p.uptime_percentage.toFixed(2)}%</TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            <Button variant="ghost" size="icon" onClick={() => setSelectedProduct(p.id)}><Eye className="h-4 w-4" /></Button>
                            {p.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => handlePublishProduct(p.id)}><Play className="h-4 w-4" /></Button>}
                            {p.status === 'published' && <Button variant="ghost" size="icon" onClick={() => handleDeprecateProduct(p.id)}><Pause className="h-4 w-4" /></Button>}
                            <Button variant="ghost" size="icon" onClick={() => { setEditingProductId(p.id); setNewProduct({ name: p.name, display_name: p.display_name || '', description: p.description || '', type: p.type, visibility: p.visibility, base_url: p.base_url || '' }); setDialogType('product'); setShowCreateDialog(true); }} aria-label={`Edit ${p.display_name || p.name}`}><Edit className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => { setSelectedProduct(p.id); setActiveTab('docs'); }} aria-label={`View documentation for ${p.display_name || p.name}`}><FileText className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDeleteProduct(p.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="subscriptions">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Subscriptions</CardTitle>
                  <Button onClick={() => { setDialogType('subscription'); setShowCreateDialog(true); }} disabled={!selectedProduct}>
                    <Plus className="mr-2 h-4 w-4" /> New Subscription
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {selectedProduct ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Subscriber</TableHead>
                        <TableHead>Plan</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Period End</TableHead>
                        <TableHead>API Key</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {subscriptions.map(s => (
                        <TableRow key={s.id}>
                          <TableCell className="font-medium">{s.name}</TableCell>
                          <TableCell>{s.subscriber_name || s.subscriber_email || 'N/A'}</TableCell>
                          <TableCell><Badge variant="outline">{s.plan}</Badge></TableCell>
                          <TableCell>
                            <Badge variant={s.status === 'active' ? 'success' : s.status === 'trial' ? 'default' : 'destructive'}>
                              {s.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{s.current_period_end ? format(new Date(s.current_period_end), 'MMM d, yyyy') : 'N/A'}</TableCell>
                          <TableCell>{s.api_key_id ? 'Linked' : 'None'}</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" aria-label={`Generate key for ${s.name}`} onClick={() => { setNewApiKey({ name: `${s.name} key`, type: 'client', scopes: '', subscription_id: s.id }); setDialogType('key'); setShowCreateDialog(true); }}><Key className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Users className="h-12 w-12 mx-auto mb-4" />
                    <p>Select a product to view its subscriptions</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="keys">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>API Keys</CardTitle>
                  <Button onClick={() => { setDialogType('key'); setShowCreateDialog(true); }} disabled={!selectedProduct}>
                    <Plus className="mr-2 h-4 w-4" /> Generate Key
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {selectedProduct ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Prefix</TableHead>
                        <TableHead>Last 4</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Scopes</TableHead>
                        <TableHead>Expires</TableHead>
                        <TableHead>Requests</TableHead>
                        <TableHead>Errors</TableHead>
                        <TableHead>Last Used</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {keys.map(k => (
                        <TableRow key={k.id}>
                          <TableCell className="font-medium">{k.name}</TableCell>
                          <TableCell className="font-mono">{k.prefix}****{k.last_four || '****'}</TableCell>
                          <TableCell>{k.last_four || '****'}</TableCell>
                          <TableCell><Badge variant="outline">{k.type}</Badge></TableCell>
                          <TableCell>
                            <Badge variant={k.status === 'active' ? 'success' : k.status === 'revoked' ? 'destructive' : 'secondary'}>
                              {k.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{k.scopes?.join(', ') || 'All'}</TableCell>
                          <TableCell>{k.expires_at ? format(new Date(k.expires_at), 'MMM d, yyyy') : 'Never'}</TableCell>
                          <TableCell>{k.total_requests.toLocaleString()}</TableCell>
                          <TableCell className="text-destructive">{k.total_errors.toLocaleString()}</TableCell>
                          <TableCell>{k.last_used_at ? format(new Date(k.last_used_at), 'MMM d, HH:mm') : 'Never'}</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => handleRotateKey(k.id)}><RotateCcw className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => handleRevokeKey(k.id)} className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Key className="h-12 w-12 mx-auto mb-4" />
                    <p>Select a product to view its API keys</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="usage">
            <Card>
              <CardHeader>
                <CardTitle>API Usage</CardTitle>
              </CardHeader>
              <CardContent>
                {selectedProduct ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Time</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead>Path</TableHead>
                        <TableHead>Endpoint</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Latency</TableHead>
                        <TableHead>IP</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {usage.slice(0, 100).map(u => (
                        <TableRow key={u.id}>
                          <TableCell>{format(new Date(u.timestamp), 'HH:mm:ss')}</TableCell>
                          <TableCell><Badge variant="outline">{u.method}</Badge></TableCell>
                          <TableCell className="font-mono text-sm max-w-xs truncate">{u.path}</TableCell>
                          <TableCell>{u.endpoint || '-'}</TableCell>
                          <TableCell>
                            <Badge variant={u.status === 'success' ? 'success' : u.status === 'error' ? 'destructive' : 'secondary'}>
                              {u.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{u.response_time_ms ? `${u.response_time_ms.toFixed(1)}ms` : '-'}</TableCell>
                          <TableCell>{u.client_ip || '-'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Activity className="h-12 w-12 mx-auto mb-4" />
                    <p>Select a product to view its usage</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="docs">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Documentation</CardTitle>
                  <Button variant="outline"><Plus className="mr-2 h-4 w-4" /> Add Doc</Button>
                </div>
              </CardHeader>
              <CardContent>
                {selectedProduct ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Version</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Created</TableHead>
                        <TableHead>Updated</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {docs.map(d => (
                        <TableRow key={d.id}>
                          <TableCell>v{d.version}</TableCell>
                          <TableCell><Badge variant="outline">{d.type.toUpperCase()}</Badge></TableCell>
                          <TableCell>
                            <Badge variant={d.status === 'published' ? 'success' : 'secondary'}>
                              {d.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{format(new Date(d.created_at), 'MMM d, yyyy')}</TableCell>
                          <TableCell>{format(new Date(d.updated_at), 'MMM d, yyyy')}</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><Download className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><ExternalLink className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <BookOpen className="h-12 w-12 mx-auto mb-4" />
                    <p>Select a product to view its documentation</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="gateways">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Gateways</CardTitle>
                  <Button onClick={() => { setDialogType('gateway'); setShowCreateDialog(true); }}>
                    <Plus className="mr-2 h-4 w-4" /> New Gateway
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Host</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Requests</TableHead>
                      <TableHead>Errors</TableHead>
                      <TableHead>Avg Latency</TableHead>
                      <TableHead>P99 Latency</TableHead>
                      <TableHead>Uptime</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {gateways.map(g => (
                      <TableRow key={g.id}>
                        <TableCell className="font-medium">{g.name}</TableCell>
                        <TableCell className="font-mono">{g.host}:{g.port}</TableCell>
                        <TableCell><Badge variant="outline">{g.type}</Badge></TableCell>
                        <TableCell>
                          <Badge variant={g.status === 'active' ? 'success' : g.status === 'maintenance' ? 'default' : 'destructive'}>
                            {g.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{g.total_requests.toLocaleString()}</TableCell>
                        <TableCell className="text-destructive">{g.total_errors.toLocaleString()}</TableCell>
                        <TableCell>{g.avg_latency_ms.toFixed(1)}ms</TableCell>
                        <TableCell>{g.p99_latency_ms.toFixed(1)}ms</TableCell>
                        <TableCell>{g.uptime_percentage.toFixed(2)}%</TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            <Button variant="ghost" size="icon" onClick={() => setSelectedGateway(g.id)}><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDeployGateway(g.id)}><Play className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="policies">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Policies</CardTitle>
                  <Button onClick={() => { setDialogType('policy'); setShowCreateDialog(true); }}>
                    <Plus className="mr-2 h-4 w-4" /> New Policy
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {selectedGateway ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Phase</TableHead>
                        <TableHead>Scope</TableHead>
                        <TableHead>Priority</TableHead>
                        <TableHead>Enabled</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {policies.map(p => (
                        <TableRow key={p.id}>
                          <TableCell className="font-medium">{p.name}</TableCell>
                          <TableCell><Badge variant="outline">{p.type}</Badge></TableCell>
                          <TableCell>{p.phase}</TableCell>
                          <TableCell>{p.scope}</TableCell>
                          <TableCell>{p.priority}</TableCell>
                          <TableCell>
                            <Badge variant={p.enabled ? 'success' : 'secondary'}>
                              {p.enabled ? 'Enabled' : 'Disabled'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" disabled={!selectedGateway} onClick={async () => { try { await api.post(`/private/api-management/gateways/${selectedGateway}/policies/${p.id}/attach`); await fetchPolicies(); } catch (error) { console.error('Failed to attach policy:', error); } }}>Attach</Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <ShieldCheck className="h-12 w-12 mx-auto mb-4" />
                    <p>Select a gateway to manage its policies</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="analytics">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Analytics</CardTitle>
                  <Select value={analyticsPeriod} onValueChange={(value) => { const period = value as typeof analyticsPeriod; setAnalyticsPeriod(period); void fetchAnalytics(period); }}>
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="realtime">Real-time</SelectItem>
                      <SelectItem value="minute">Minute</SelectItem>
                      <SelectItem value="hour">Hour</SelectItem>
                      <SelectItem value="day">Day</SelectItem>
                      <SelectItem value="week">Week</SelectItem>
                      <SelectItem value="month">Month</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                {selectedProduct ? (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <Card>
                        <CardHeader>
                          <CardTitle>Requests/min</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="text-3xl font-bold">{analytics.find(a => a.metric_type === 'throughput')?.value.toFixed(1) || '0'}</div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardHeader>
                          <CardTitle>Error Rate</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="text-3xl font-bold text-destructive">{(analytics.find(a => a.metric_type === 'error_rate')?.value || 0).toFixed(2)}%</div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardHeader>
                          <CardTitle>Avg Latency</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="text-3xl font-bold">{analytics.find(a => a.metric_type === 'avg_response_time')?.value.toFixed(1) || '0'}ms</div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardHeader>
                          <CardTitle>P95 Latency</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="text-3xl font-bold">{analytics.find(a => a.metric_type === 'p95_response_time')?.value.toFixed(1) || '0'}ms</div>
                        </CardContent>
                      </Card>
                    </div>

                    <Card>
                      <CardHeader>
                        <CardTitle>Trend Analysis</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          <div>
                            <Label>Metric</Label>
                            <Select value={trendMetric} onValueChange={setTrendMetric}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="requests">Requests</SelectItem>
                                <SelectItem value="error_rate">Error Rate</SelectItem>
                                <SelectItem value="avg_response_time">Avg Latency</SelectItem>
                                <SelectItem value="p99_response_time">P99 Latency</SelectItem>
                                <SelectItem value="throughput">Throughput</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Period</Label>
                            <div className="flex items-center space-x-4">
                              <Input type="date" value={trendStart} max={trendEnd} onChange={(event) => setTrendStart(event.target.value)} />
                              <span className="text-muted-foreground">to</span>
                              <Input type="date" value={trendEnd} min={trendStart} onChange={(event) => setTrendEnd(event.target.value)} />
                            </div>
                          </div>
                          <Button className="w-full" onClick={handleAnalyzeTrend} disabled={!selectedProduct || !trendStart || !trendEnd || trendStart > trendEnd}><LineChart className="mr-2 h-4 w-4" /> Analyze Trend</Button>
                          {trendResult && <Alert><AlertTitle>{trendResult.trend} trend · {trendResult.changePercentage.toFixed(2)}% change</AlertTitle><AlertDescription>{trendResult.dataPoints.length} data points returned for the selected period.</AlertDescription></Alert>}
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle>Anomaly Detection</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          <div>
                            <Label>Metric</Label>
                            <Select value={anomalyMetric} onValueChange={setAnomalyMetric}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="error_rate">Error Rate</SelectItem>
                                <SelectItem value="avg_response_time">Avg Latency</SelectItem>
                                <SelectItem value="throughput">Throughput</SelectItem>
                                <SelectItem value="availability">Availability</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>Method</Label>
                            <Select value={anomalyMethod} onValueChange={(method) => setAnomalyMethod(method as typeof anomalyMethod)}>
                              <SelectTrigger><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="statistical">Statistical (Z-score)</SelectItem>
                                <SelectItem value="threshold">Threshold-based</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <Button className="w-full" onClick={handleDetectAnomalies} disabled={!selectedProduct || !trendStart || !trendEnd || trendStart > trendEnd}><Bug className="mr-2 h-4 w-4" /> Detect Anomalies</Button>
                          {anomalyResult && <Alert><AlertTitle>{anomalyResult.anomalies.length} anomal{anomalyResult.anomalies.length === 1 ? 'y' : 'ies'} detected</AlertTitle><AlertDescription>{anomalyResult.anomalies.slice(0, 3).map((anomaly) => `${anomaly.severity}: ${anomaly.description}`).join(' · ') || 'No anomalies found in this period.'}</AlertDescription></Alert>}
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle>Custom Reports</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-4">
                          <div><Label htmlFor="custom-report-name">Report name</Label><Input id="custom-report-name" value={customReportName} onChange={(event) => setCustomReportName(event.target.value)} maxLength={100} /></div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                              <Label>Metrics</Label>
                              <select multiple value={customReportMetrics} onChange={(event) => setCustomReportMetrics(Array.from(event.target.selectedOptions, (option) => option.value))} className="h-32 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                                <option value="requests">Requests</option>
                                <option value="error_rate">Error Rate</option>
                                <option value="avg_response_time">Avg Latency</option>
                                <option value="p95_response_time">P95 Latency</option>
                                <option value="p99_response_time">P99 Latency</option>
                                <option value="throughput">Throughput</option>
                                <option value="availability">Availability</option>
                                <option value="bandwidth_in">Bandwidth In</option>
                                <option value="bandwidth_out">Bandwidth Out</option>
                              </select>
                            </div>
                            <div>
                              <Label>Period</Label>
                              <Select value={customReportPeriod} onValueChange={setCustomReportPeriod}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="hour">Hour</SelectItem>
                                  <SelectItem value="day">Day</SelectItem>
                                  <SelectItem value="week">Week</SelectItem>
                                  <SelectItem value="month">Month</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div>
                              <Label>Format</Label>
                              <Select value={customReportFormat} onValueChange={(value) => setCustomReportFormat(value as typeof customReportFormat)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="json">JSON</SelectItem>
                                  <SelectItem value="csv">CSV</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div><Label htmlFor="custom-report-start">From</Label><Input id="custom-report-start" type="date" value={trendStart} max={trendEnd} onChange={(event) => setTrendStart(event.target.value)} /></div>
                            <div><Label htmlFor="custom-report-end">To</Label><Input id="custom-report-end" type="date" value={trendEnd} min={trendStart} onChange={(event) => setTrendEnd(event.target.value)} /></div>
                          </div>
                          <Button className="w-full" onClick={() => void handleGenerateCustomReport()} disabled={!selectedProduct || customReportMetrics.length === 0 || !customReportName.trim() || trendStart > trendEnd}><FileText className="mr-2 h-4 w-4" /> Generate Report</Button>
                          {reportStatus && <p className="text-sm text-muted-foreground" role="status">{reportStatus}</p>}
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <LineChart className="h-12 w-12 mx-auto mb-4" />
                    <p>Select a product to view analytics</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="reports">
            <Card>
              <CardHeader>
                <CardTitle>Reports</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card>
                      <CardHeader>
                        <CardTitle>API Usage Report</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground mb-4">Comprehensive API usage statistics</p>
                        <Button className="w-full" onClick={() => void handleGenerateCustomReport('API Usage Report', ['requests', 'throughput'], 'csv')}><FileText className="mr-2 h-4 w-4" /> Generate</Button>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle>Error Analysis</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground mb-4">Detailed error breakdown and trends</p>
                        <Button className="w-full" onClick={() => void handleGenerateCustomReport('Error Analysis', ['errors', 'error_rate', 'client_errors', 'server_errors'], 'csv')}><Bug className="mr-2 h-4 w-4" /> Generate</Button>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle>Performance Report</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground mb-4">Latency, throughput, and uptime metrics</p>
                        <Button className="w-full" onClick={() => void handleGenerateCustomReport('Performance Report', ['avg_response_time', 'p95_response_time', 'p99_response_time', 'uptime', 'availability'], 'csv')}><BarChart2 className="mr-2 h-4 w-4" /> Generate</Button>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle>Subscription Revenue</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground mb-4">Revenue by plan and product</p>
                        <Button className="w-full" onClick={() => void handleGenerateCustomReport('Subscription Revenue', ['revenue', 'active_subscriptions', 'new_subscriptions', 'churned_subscriptions'], 'csv')}><DollarSign className="mr-2 h-4 w-4" /> Generate</Button>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle>Developer Activity</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground mb-4">Developer engagement and adoption</p>
                        <Button className="w-full" onClick={() => void handleGenerateCustomReport('Developer Activity', ['unique_clients', 'unique_endpoints', 'api_keys_created', 'api_keys_revoked'], 'csv')}><Users className="mr-2 h-4 w-4" /> Generate</Button>
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle>SLA Compliance</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-muted-foreground mb-4">SLA adherence for the selected API product</p>
                        <Button className="w-full" onClick={() => void handleGenerateCustomReport('SLA Compliance', ['uptime', 'availability', 'error_rate', 'avg_response_time', 'p95_response_time'], 'csv')}><ShieldCheck className="mr-2 h-4 w-4" /> Generate</Button>
                      </CardContent>
                    </Card>
                  </div>
                  {reportStatus && <p className="text-sm text-muted-foreground" role="status">{reportStatus}</p>}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

export default ApiManagementPage;
