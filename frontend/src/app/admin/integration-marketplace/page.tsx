'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, ColumnDef } from '@/components/ui/data-table';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import {
  Plus, Search, Filter, ChevronDown, ChevronUp,
  Puzzle, RefreshCw, Eye, Edit, Trash2, Download,
  Star, CheckCircle, XCircle, Clock, Zap, Globe,
  Database, Server, FileText, Cloud, Cpu, Wifi,
  Shield, Link, ArrowRightLeft, Play, Pause,
  BarChart, Tag, Copy, Settings, Layers,
  TrendingUp, Building2, Users, Award
} from 'lucide-react';

const API_BASE = '/private/integration-marketplace';

interface Connector {
  id: string;
  slug: string;
  name: string;
  description: string;
  version: string;
  category: 'erp' | 'crm' | 'wms' | 'tms' | 'ecommerce' | 'marketplace' | 'payment' | 'shipping' | 'tax' | 'accounting' | 'procurement' | 'inventory' | 'analytics' | 'communication' | 'document' | 'ai_ml' | 'blockchain' | 'iot' | 'custom';
  type: 'source' | 'destination' | 'bidirectional' | 'webhook' | 'api' | 'file' | 'database' | 'message_queue';
  authentication: 'api_key' | 'bearer' | 'oauth2' | 'basic' | 'certificate' | 'custom';
  rateLimit: number;
  errorHandling: 'retry' | 'dead_letter' | 'ignore' | 'alert';
  monitoringConfig: Record<string, unknown>;
  pricingModel: 'free' | 'subscription' | 'usage' | 'tiered';
  price: number;
  currency: string;
  requirements: string[];
  compatibility: Record<string, string>;
  status: 'draft' | 'published' | 'deprecated' | 'archived';
  publisherId: string;
  publisherName: string;
  changelog: string;
  migrationGuide?: string;
  installCount: number;
  rating: number;
  reviewCount: number;
  organizationId: string;
  organizationName: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

interface Installation {
  id: string;
  connectorId: string;
  connectorName: string;
  connectorSlug: string;
  organizationId: string;
  organizationName: string;
  connectionConfig: Record<string, unknown>;
  authCredentials: Record<string, unknown>;
  fieldMappings: Array<{ source: string; target: string; transform?: string }>;
  syncConfig: {
    frequency: 'realtime' | 'minute' | '5min' | '15min' | 'hour' | '6hour' | 'daily' | 'weekly' | 'manual' | 'cron';
    direction: 'inbound' | 'outbound' | 'bidirectional';
    cronExpression?: string;
  };
  filters: Record<string, unknown>;
  transformationRules: Array<{ field: string; rule: string }>;
  errorHandling: 'retry' | 'dead_letter' | 'ignore' | 'alert';
  notifications: boolean;
  status: 'pending' | 'installing' | 'active' | 'failed' | 'uninstalling' | 'uninstalled' | 'updating';
  lastSyncAt?: string;
  lastSyncStatus?: 'success' | 'failed' | 'partial';
  metrics: {
    recordsProcessed: number;
    recordsSuccessful: number;
    recordsFailed: number;
    successRate: number;
    avgDurationMs: number;
    byEntity: Record<string, { processed: number; successful: number; failed: number }>;
  };
  installedBy: string;
  installedAt: string;
  updatedAt: string;
}

interface Review {
  id: string;
  connectorId: string;
  connectorName: string;
  userId: string;
  userName: string;
  organizationId: string;
  organizationName: string;
  rating: number;
  title: string;
  comment: string;
  pros: string[];
  cons: string[];
  verifiedPurchase: boolean;
  createdAt: string;
  updatedAt: string;
}

interface Template {
  id: string;
  name: string;
  description: string;
  connectorId: string;
  connectorName: string;
  organizationId: string;
  organizationName: string;
  defaultConfig: Record<string, unknown>;
  defaultFieldMappings: Array<{ source: string; target: string; transform?: string }>;
  defaultSyncConfig: {
    frequency: 'realtime' | 'minute' | '5min' | '15min' | 'hour' | '6hour' | 'daily' | 'weekly' | 'manual' | 'cron';
    direction: 'inbound' | 'outbound' | 'bidirectional';
  };
  defaultFilters: Record<string, unknown>;
  defaultTransformations: Array<{ field: string; rule: string }>;
  useCase: string;
  createdAt: string;
  updatedAt: string;
}

interface Flow {
  id: string;
  name: string;
  description: string;
  organizationId: string;
  organizationName: string;
  steps: Array<{
    id: string;
    name: string;
    type: 'trigger' | 'action' | 'condition' | 'transform' | 'filter';
    config: Record<string, unknown>;
    nextSteps: string[];
    errorHandling: 'stop' | 'continue' | 'retry' | 'fallback';
  }>;
  triggers: Array<{ type: string; config: Record<string, unknown> }>;
  schedule?: {
    frequency: 'realtime' | 'minute' | '5min' | '15min' | 'hour' | '6hour' | 'daily' | 'weekly' | 'manual' | 'cron';
    cronExpression?: string;
    timezone: string;
  };
  status: 'draft' | 'active' | 'paused' | 'archived';
  lastExecutionAt?: string;
  lastExecutionStatus?: 'success' | 'failed' | 'partial';
  executionCount: number;
  createdAt: string;
  updatedAt: string;
}

const CATEGORIES = ['erp', 'crm', 'wms', 'tms', 'ecommerce', 'marketplace', 'payment', 'shipping', 'tax', 'accounting', 'procurement', 'inventory', 'analytics', 'communication', 'document', 'ai_ml', 'blockchain', 'iot', 'custom'];
const CONNECTOR_TYPES = ['source', 'destination', 'bidirectional', 'webhook', 'api', 'file', 'database', 'message_queue'];
const AUTH_TYPES = ['api_key', 'bearer', 'oauth2', 'basic', 'certificate', 'custom'];
const ERROR_HANDLING = ['retry', 'dead_letter', 'ignore', 'alert'];
const PRICING_MODELS = ['free', 'subscription', 'usage', 'tiered'];
const CONNECTOR_STATUSES = ['draft', 'published', 'deprecated', 'archived'];
const INSTALL_STATUSES = ['pending', 'installing', 'active', 'failed', 'uninstalling', 'uninstalled', 'updating'];
const SYNC_FREQUENCIES = ['realtime', 'minute', '5min', '15min', 'hour', '6hour', 'daily', 'weekly', 'manual', 'cron'];
const SYNC_DIRECTIONS = ['inbound', 'outbound', 'bidirectional'];
const FLOW_STATUSES = ['draft', 'active', 'paused', 'archived'];
const STEP_TYPES = ['trigger', 'action', 'condition', 'transform', 'filter'];

function formatDate(dateStr: string) {
  return format(new Date(dateStr), 'MMM dd, yyyy HH:mm');
}

function StatusBadge({ status, type }: { status: string; type: 'connector' | 'installation' | 'flow' }) {
  const configs: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
    draft: { bg: 'bg-gray-100 text-gray-700', text: 'Draft', icon: <FileText className="w-3 h-3" /> },
    published: { bg: 'bg-green-100 text-green-700', text: 'Published', icon: <CheckCircle className="w-3 h-3" /> },
    deprecated: { bg: 'bg-orange-100 text-orange-700', text: 'Deprecated', icon: <Clock className="w-3 h-3" /> },
    archived: { bg: 'bg-gray-100 text-gray-500', text: 'Archived', icon: <XCircle className="w-3 h-3" /> },
    pending: { bg: 'bg-gray-100 text-gray-700', text: 'Pending', icon: <Clock className="w-3 h-3" /> },
    installing: { bg: 'bg-blue-100 text-blue-700', text: 'Installing', icon: <Zap className="w-3 h-3" /> },
    active: { bg: 'bg-green-100 text-green-700', text: 'Active', icon: <CheckCircle className="w-3 h-3" /> },
    failed: { bg: 'bg-red-100 text-red-700', text: 'Failed', icon: <XCircle className="w-3 h-3" /> },
    uninstalling: { bg: 'bg-yellow-100 text-yellow-700', text: 'Uninstalling', icon: <Clock className="w-3 h-3" /> },
    uninstalled: { bg: 'bg-gray-100 text-gray-500', text: 'Uninstalled', icon: <XCircle className="w-3 h-3" /> },
    updating: { bg: 'bg-blue-100 text-blue-700', text: 'Updating', icon: <Zap className="w-3 h-3" /> },
    paused: { bg: 'bg-yellow-100 text-yellow-700', text: 'Paused', icon: <Pause className="w-3 h-3" /> },
  };
  const config = configs[status] || { bg: 'bg-gray-100 text-gray-700', text: status, icon: <FileText className="w-3 h-3" /> };
  return (
    <Badge className={`${config.bg} gap-1`} variant="outline">
      {config.icon} {config.text}
    </Badge>
  );
}

export default function AdminIntegrationMarketplacePage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [installations, setInstallations] = useState<Installation[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [flows, setFlows] = useState<Flow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [orgFilter, setOrgFilter] = useState('');

  const fetchConnectors = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (categoryFilter) params.append('category', categoryFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/connectors?${params}`);
      setConnectors(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch connectors');
    }
  }, [searchQuery, statusFilter, categoryFilter, orgFilter]);

  const fetchInstallations = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/installations?${params}`);
      setInstallations(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch installations');
    }
  }, [searchQuery, statusFilter, orgFilter]);

  const fetchReviews = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/reviews?${params}`);
      setReviews(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch reviews');
    }
  }, [searchQuery, orgFilter]);

  const fetchTemplates = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/templates?${params}`);
      setTemplates(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch templates');
    }
  }, [searchQuery, orgFilter]);

  const fetchFlows = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/flows?${params}`);
      setFlows(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch flows');
    }
  }, [searchQuery, statusFilter, orgFilter]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([
        fetchConnectors(),
        fetchInstallations(),
        fetchReviews(),
        fetchTemplates(),
        fetchFlows(),
      ]);
      setLoading(false);
    };
    loadData();
  }, [fetchConnectors, fetchInstallations, fetchReviews, fetchTemplates, fetchFlows]);

  const connectorColumns: ColumnDef<Connector>[] = [
    { header: 'Name', accessorKey: 'name', cell: ({ row }) => (
      <div>
        <p className="font-medium">{row.getValue('name')}</p>
        <p className="text-sm text-gray-500">{row.getValue('description')?.substring(0, 60)}...</p>
      </div>
    )},
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Category', accessorKey: 'category', cell: ({ row }) => <Badge variant="outline">{row.getValue('category').replace('_', ' ').toUpperCase()}</Badge> },
    { header: 'Type', accessorKey: 'type', cell: ({ row }) => <Badge variant="secondary">{row.getValue('type')}</Badge> },
    { header: 'Auth', accessorKey: 'authentication', cell: ({ row }) => <Badge variant="outline">{row.getValue('authentication').replace('_', ' ')}</Badge> },
    { header: 'Version', accessorKey: 'version' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="connector" /> },
    { header: 'Pricing', accessorKey: 'pricing', cell: ({ row }) => {
      const p = row.getValue('pricingModel');
      const price = row.getValue('price');
      return p === 'free' ? 'Free' : `${p} (${price} ${row.getValue('currency')})`;
    }},
    { header: 'Rating', accessorKey: 'rating', cell: ({ row }) => (
      <div className="flex items-center gap-1">
        <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
        <span>{row.getValue('rating').toFixed(1)}</span>
        <span className="text-gray-500">({row.getValue('reviewCount')})</span>
      </div>
    )},
    { header: 'Installs', accessorKey: 'installCount' },
    { header: 'Publisher', accessorKey: 'publisherName' },
  ];

  const installationColumns: ColumnDef<Installation>[] = [
    { header: 'Connector', accessorKey: 'connectorName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="installation" /> },
    { header: 'Direction', accessorKey: 'syncConfig.direction', cell: ({ row }) => <Badge variant="outline">{row.getValue('syncConfig.direction')}</Badge> },
    { header: 'Frequency', accessorKey: 'syncConfig.frequency', cell: ({ row }) => row.getValue('syncConfig.frequency') },
    { header: 'Last Sync', accessorKey: 'lastSyncAt', cell: ({ row }) => row.getValue('lastSyncAt') ? formatDate(row.getValue('lastSyncAt')) : 'Never' },
    { header: 'Last Status', accessorKey: 'lastSyncStatus', cell: ({ row }) => {
      const s = row.getValue('lastSyncStatus');
      if (!s) return '-';
      return <Badge variant={s === 'success' ? 'success' : s === 'failed' ? 'destructive' : 'warning'}>{s}</Badge>;
    }},
    { header: 'Processed', accessorKey: 'metrics.recordsProcessed' },
    { header: 'Success Rate', accessorKey: 'metrics.successRate', cell: ({ row }) => `${row.getValue('metrics.successRate').toFixed(1)}%` },
    { header: 'Avg Duration', accessorKey: 'metrics.avgDurationMs', cell: ({ row }) => `${row.getValue('metrics.avgDurationMs')}ms` },
    { header: 'Installed By', accessorKey: 'installedBy' },
    { header: 'Installed', accessorKey: 'installedAt', cell: ({ row }) => formatDate(row.getValue('installedAt')) },
  ];

  const reviewColumns: ColumnDef<Review>[] = [
    { header: 'Connector', accessorKey: 'connectorName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'User', accessorKey: 'userName' },
    { header: 'Rating', accessorKey: 'rating', cell: ({ row }) => (
      <div className="flex items-center gap-1">
        <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
        <span>{row.getValue('rating')}/5</span>
      </div>
    )},
    { header: 'Title', accessorKey: 'title' },
    { header: 'Comment', accessorKey: 'comment', cell: ({ row }) => row.getValue('comment')?.substring(0, 80) + '...' },
    { header: 'Verified', accessorKey: 'verifiedPurchase', cell: ({ row }) => row.getValue('verifiedPurchase') ? <CheckCircle className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-gray-400" /> },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
  ];

  const templateColumns: ColumnDef<Template>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Connector', accessorKey: 'connectorName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Use Case', accessorKey: 'useCase' },
    { header: 'Direction', accessorKey: 'defaultSyncConfig.direction', cell: ({ row }) => <Badge variant="outline">{row.getValue('defaultSyncConfig.direction')}</Badge> },
    { header: 'Frequency', accessorKey: 'defaultSyncConfig.frequency' },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
  ];

  const flowColumns: ColumnDef<Flow>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Description', accessorKey: 'description', cell: ({ row }) => row.getValue('description')?.substring(0, 80) + '...' },
    { header: 'Steps', accessorKey: 'steps', cell: ({ row }) => row.getValue('steps')?.length || 0 },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="flow" /> },
    { header: 'Schedule', accessorKey: 'schedule.frequency', cell: ({ row }) => row.getValue('schedule')?.frequency || 'Manual' },
    { header: 'Executions', accessorKey: 'executionCount' },
    { header: 'Last Run', accessorKey: 'lastExecutionAt', cell: ({ row }) => row.getValue('lastExecutionAt') ? formatDate(row.getValue('lastExecutionAt')) : 'Never' },
    { header: 'Last Status', accessorKey: 'lastExecutionStatus', cell: ({ row }) => {
      const s = row.getValue('lastExecutionStatus');
      if (!s) return '-';
      return <Badge variant={s === 'success' ? 'success' : s === 'failed' ? 'destructive' : 'warning'}>{s}</Badge>;
    }},
  ];

  const getOverviewStats = () => {
    const totalConnectors = connectors.length;
    const publishedConnectors = connectors.filter(c => c.status === 'published').length;
    const totalInstallations = installations.length;
    const activeInstallations = installations.filter(i => i.status === 'active').length;
    const failedInstallations = installations.filter(i => i.status === 'failed').length;
    const totalReviews = reviews.length;
    const avgRating = reviews.length > 0 ? (reviews.reduce((a, b) => a + b.rating, 0) / reviews.length).toFixed(1) : '0';
    const totalTemplates = templates.length;
    const totalFlows = flows.length;
    const activeFlows = flows.filter(f => f.status === 'active').length;
    const totalRecordsProcessed = installations.reduce((sum, i) => sum + i.metrics.recordsProcessed, 0);
    const avgSuccessRate = installations.length > 0 ? (installations.reduce((a, b) => a + b.metrics.successRate, 0) / installations.length).toFixed(1) : '0';
    const categoriesCovered = new Set(connectors.map(c => c.category)).size;

    return {
      totalConnectors,
      publishedConnectors,
      totalInstallations,
      activeInstallations,
      failedInstallations,
      totalReviews,
      avgRating,
      totalTemplates,
      totalFlows,
      activeFlows,
      totalRecordsProcessed,
      avgSuccessRate,
      categoriesCovered,
    };
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Integration Marketplace (Admin)</h1>
          <p className="text-gray-600">Platform-wide connector ecosystem, installations, and integration flows oversight</p>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {(() => {
            const stats = getOverviewStats();
            return (
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Connectors</CardTitle>
                    <Puzzle className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.totalConnectors}</div>
                    <p className="text-xs text-muted-foreground">{stats.publishedConnectors} published</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Installations</CardTitle>
                    <ArrowRightLeft className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.totalInstallations}</div>
                    <p className="text-xs text-muted-foreground">{stats.activeInstallations} active, {stats.failedInstallations} failed</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Categories Covered</CardTitle>
                    <Tag className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.categoriesCovered}</div>
                    <p className="text-xs text-muted-foreground">Out of 19 categories</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Avg Rating</CardTitle>
                    <Star className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.avgRating}/5</div>
                    <p className="text-xs text-muted-foreground">{stats.totalReviews} reviews</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Records Processed</CardTitle>
                    <Database className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.totalRecordsProcessed.toLocaleString()}</div>
                    <p className="text-xs text-muted-foreground">Across all installations</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Avg Success Rate</CardTitle>
                    <Award className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.avgSuccessRate}%</div>
                    <p className="text-xs text-muted-foreground">Installation health</p>
                  </CardContent>
                </Card>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>Connectors by Category</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {CATEGORIES.map(cat => {
                    const count = connectors.filter(c => c.category === cat).length;
                    if (count === 0) return null;
                    return (
                      <div key={cat} className="flex items-center justify-between">
                        <span className="capitalize">{cat.replace('_', ' ')}</span>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Connectors by Status</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {CONNECTOR_STATUSES.map(status => {
                    const count = connectors.filter(c => c.status === status).length;
                    const configs: Record<string, { bg: string; text: string }> = {
                      draft: { bg: 'bg-gray-100 text-gray-700', text: 'Draft' },
                      published: { bg: 'bg-green-100 text-green-700', text: 'Published' },
                      deprecated: { bg: 'bg-orange-100 text-orange-700', text: 'Deprecated' },
                      archived: { bg: 'bg-gray-100 text-gray-500', text: 'Archived' },
                    };
                    const config = configs[status];
                    return (
                      <div key={status} className="flex items-center justify-between">
                        <Badge className={`${config.bg} gap-1`} variant="outline">{config.text}</Badge>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>Installations by Status</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {INSTALL_STATUSES.map(status => {
                    const count = installations.filter(i => i.status === status).length;
                    const configs: Record<string, { bg: string; text: string }> = {
                      pending: { bg: 'bg-gray-100 text-gray-700', text: 'Pending' },
                      installing: { bg: 'bg-blue-100 text-blue-700', text: 'Installing' },
                      active: { bg: 'bg-green-100 text-green-700', text: 'Active' },
                      failed: { bg: 'bg-red-100 text-red-700', text: 'Failed' },
                      uninstalling: { bg: 'bg-yellow-100 text-yellow-700', text: 'Uninstalling' },
                      uninstalled: { bg: 'bg-gray-100 text-gray-500', text: 'Uninstalled' },
                      updating: { bg: 'bg-blue-100 text-blue-700', text: 'Updating' },
                    };
                    const config = configs[status];
                    return (
                      <div key={status} className="flex items-center justify-between">
                        <Badge className={`${config.bg} gap-1`} variant="outline">{config.text}</Badge>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Flows by Status</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {FLOW_STATUSES.map(status => {
                    const count = flows.filter(f => f.status === status).length;
                    const configs: Record<string, { bg: string; text: string }> = {
                      draft: { bg: 'bg-gray-100 text-gray-700', text: 'Draft' },
                      active: { bg: 'bg-green-100 text-green-700', text: 'Active' },
                      paused: { bg: 'bg-yellow-100 text-yellow-700', text: 'Paused' },
                      archived: { bg: 'bg-gray-100 text-gray-500', text: 'Archived' },
                    };
                    const config = configs[status];
                    return (
                      <div key={status} className="flex items-center justify-between">
                        <Badge className={`${config.bg} gap-1`} variant="outline">{config.text}</Badge>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>Top Connectors by Installations</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {connectors
                    .sort((a, b) => b.installCount - a.installCount)
                    .slice(0, 10)
                    .map(c => (
                      <div key={c.id} className="flex items-center justify-between">
                        <span>{c.name} (v{c.version})</span>
                        <span className="font-medium">{c.installCount}</span>
                      </div>
                    ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Top Connectors by Rating</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {connectors
                    .filter(c => c.reviewCount > 0)
                    .sort((a, b) => b.rating - a.rating)
                    .slice(0, 10)
                    .map(c => (
                      <div key={c.id} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span>{c.name}</span>
                          <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                          <span>{c.rating.toFixed(1)}</span>
                        </div>
                        <span className="text-gray-500 text-sm">({c.reviewCount} reviews)</span>
                      </div>
                    ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setSearchQuery(''); setStatusFilter(''); setCategoryFilter(''); setOrgFilter(''); }} className="space-y-4">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="overview"><TrendingUp className="w-4 h-4 mr-2" /> Overview</TabsTrigger>
          <TabsTrigger value="connectors"><Puzzle className="w-4 h-4 mr-2" /> Connectors</TabsTrigger>
          <TabsTrigger value="installations"><ArrowRightLeft className="w-4 h-4 mr-2" /> Installations</TabsTrigger>
          <TabsTrigger value="reviews"><Star className="w-4 h-4 mr-2" /> Reviews</TabsTrigger>
          <TabsTrigger value="templates"><FileText className="w-4 h-4 mr-2" /> Templates</TabsTrigger>
          <TabsTrigger value="flows"><Layers className="w-4 h-4 mr-2" /> Flows</TabsTrigger>
        </TabsList>

        <TabsContent value="connectors">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search connectors..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All</SelectItem>
                  {CONNECTOR_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Category" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Categories</SelectItem>
                  {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c.replace('_', ' ').toUpperCase()}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchConnectors}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={connectorColumns} data={connectors} />}
          </div>
        </TabsContent>

        <TabsContent value="installations">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search installations..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All</SelectItem>
                  {INSTALL_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchInstallations}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={installationColumns} data={installations} />}
          </div>
        </TabsContent>

        <TabsContent value="reviews">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search reviews..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchReviews}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={reviewColumns} data={reviews} />}
          </div>
        </TabsContent>

        <TabsContent value="templates">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search templates..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchTemplates}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={templateColumns} data={templates} />}
          </div>
        </TabsContent>

        <TabsContent value="flows">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search flows..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All</SelectItem>
                  {FLOW_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchFlows}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={flowColumns} data={flows} />}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}