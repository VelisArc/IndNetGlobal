'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, ColumnDef } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import {
  Plus, Search, Filter, ChevronDown, ChevronUp,
  Puzzle, RefreshCw, Eye, Edit, Trash2, Download,
  Star, CheckCircle, XCircle, Clock, Zap, Globe,
  Database, Server, FileText, Cloud, Cpu, Wifi,
  Shield, Link, ArrowRightLeft, Play, Pause,
  BarChart, Tag, Copy, Settings, Layers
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

export default function IntegrationMarketplacePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('connectors');
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [installations, setInstallations] = useState<Installation[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [flows, setFlows] = useState<Flow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState<'connector' | 'installation' | 'review' | 'template' | 'flow'>('connector');
  const [editingItem, setEditingItem] = useState<any>(null);
  const [formData, setFormData] = useState<any>({});
  const [selectedConnector, setSelectedConnector] = useState<Connector | null>(null);

  const fetchConnectors = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (categoryFilter) params.append('category', categoryFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/connectors?${params}`);
      setConnectors(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch connectors');
    }
  }, [searchQuery, statusFilter, categoryFilter]);

  const fetchInstallations = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/installations?${params}`);
      setInstallations(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch installations');
    }
  }, [searchQuery, statusFilter]);

  const fetchReviews = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/reviews?${params}`);
      setReviews(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch reviews');
    }
  }, [searchQuery]);

  const fetchTemplates = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/templates?${params}`);
      setTemplates(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch templates');
    }
  }, [searchQuery]);

  const fetchFlows = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/flows?${params}`);
      setFlows(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch flows');
    }
  }, [searchQuery, statusFilter]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let endpoint = '';
      let successMsg = '';
      if (modalType === 'connector') {
        endpoint = editingItem ? `${API_BASE}/connectors/${editingItem.id}` : `${API_BASE}/connectors`;
        successMsg = editingItem ? 'Connector updated' : 'Connector created';
      } else if (modalType === 'installation') {
        endpoint = editingItem ? `${API_BASE}/installations/${editingItem.id}` : `${API_BASE}/installations`;
        successMsg = editingItem ? 'Installation updated' : 'Installation created';
      } else if (modalType === 'review') {
        endpoint = editingItem ? `${API_BASE}/reviews/${editingItem.id}` : `${API_BASE}/reviews`;
        successMsg = editingItem ? 'Review updated' : 'Review created';
      } else if (modalType === 'template') {
        endpoint = editingItem ? `${API_BASE}/templates/${editingItem.id}` : `${API_BASE}/templates`;
        successMsg = editingItem ? 'Template updated' : 'Template created';
      } else if (modalType === 'flow') {
        endpoint = editingItem ? `${API_BASE}/flows/${editingItem.id}` : `${API_BASE}/flows`;
        successMsg = editingItem ? 'Flow updated' : 'Flow created';
      }

      if (editingItem) {
        await api.patch(endpoint, formData);
      } else {
        await api.post(endpoint, formData);
      }
      toast.success(successMsg);
      setShowModal(false);
      setEditingItem(null);
      setFormData({});
      if (modalType === 'connector') fetchConnectors();
      else if (modalType === 'installation') fetchInstallations();
      else if (modalType === 'review') fetchReviews();
      else if (modalType === 'template') fetchTemplates();
      else if (modalType === 'flow') fetchFlows();
    } catch (error) {
      toast.error('Failed to save');
    }
  };

  const handleAction = async (item: any, action: string) => {
    try {
      let endpoint = '';
      if (modalType === 'connector') endpoint = `${API_BASE}/connectors/${item.id}/${action}`;
      else if (modalType === 'installation') endpoint = `${API_BASE}/installations/${item.id}/${action}`;
      else if (modalType === 'flow') endpoint = `${API_BASE}/flows/${item.id}/${action}`;
      await api.post(endpoint);
      toast.success(`${action.charAt(0).toUpperCase() + action.slice(1)} successful`);
      if (modalType === 'connector') fetchConnectors();
      else if (modalType === 'installation') fetchInstallations();
      else if (modalType === 'flow') fetchFlows();
    } catch (error) {
      toast.error(`Failed to ${action}`);
    }
  };

  const handleEdit = (item: any) => {
    setEditingItem(item);
    setFormData({ ...item });
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this item?')) return;
    try {
      let endpoint = '';
      if (modalType === 'connector') endpoint = `${API_BASE}/connectors/${id}`;
      else if (modalType === 'installation') endpoint = `${API_BASE}/installations/${id}`;
      else if (modalType === 'review') endpoint = `${API_BASE}/reviews/${id}`;
      else if (modalType === 'template') endpoint = `${API_BASE}/templates/${id}`;
      else if (modalType === 'flow') endpoint = `${API_BASE}/flows/${id}`;
      await api.delete(endpoint);
      toast.success('Deleted successfully');
      if (modalType === 'connector') fetchConnectors();
      else if (modalType === 'installation') fetchInstallations();
      else if (modalType === 'review') fetchReviews();
      else if (modalType === 'template') fetchTemplates();
      else if (modalType === 'flow') fetchFlows();
    } catch (error) {
      toast.error('Failed to delete');
    }
  };

  const connectorColumns: ColumnDef<Connector>[] = [
    { header: 'Name', accessorKey: 'name', cell: ({ row }) => (
      <div>
        <p className="font-medium">{row.getValue('name')}</p>
        <p className="text-sm text-gray-500">{row.getValue('description')?.substring(0, 60)}...</p>
      </div>
    )},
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
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/integration-marketplace/connectors/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        {row.getValue('status') === 'draft' && (
          <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'publish')}>Publish</Button>
        )}
        {row.getValue('status') === 'published' && (
          <>
            <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'deprecate')}>Deprecate</Button>
            <Button variant="outline" size="sm" onClick={() => { setSelectedConnector(row.original); setModalType('installation'); setEditingItem(null); setFormData({ connectorId: row.original.id }); setShowModal(true); }}>Install</Button>
          </>
        )}
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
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
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/integration-marketplace/installations/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        {row.getValue('status') === 'active' && (
          <>
            <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'sync')}>
              <ArrowRightLeft className="w-4 h-4 mr-1" /> Sync
            </Button>
          </>
        )}
        {row.getValue('status') === 'active' && (
          <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'uninstall')}>Uninstall</Button>
        )}
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const reviewColumns: ColumnDef<Review>[] = [
    { header: 'Connector', accessorKey: 'connectorName' },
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
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const templateColumns: ColumnDef<Template>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Connector', accessorKey: 'connectorName' },
    { header: 'Use Case', accessorKey: 'useCase' },
    { header: 'Direction', accessorKey: 'defaultSyncConfig.direction', cell: ({ row }) => <Badge variant="outline">{row.getValue('defaultSyncConfig.direction')}</Badge> },
    { header: 'Frequency', accessorKey: 'defaultSyncConfig.frequency' },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const flowColumns: ColumnDef<Flow>[] = [
    { header: 'Name', accessorKey: 'name' },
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
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/integration-marketplace/flows/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        {row.getValue('status') === 'active' && (
          <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'execute')}>
            <Play className="w-4 h-4 mr-1" /> Execute
          </Button>
        )}
        {row.getValue('status') === 'active' && (
          <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'pause')}>
            <Pause className="w-4 h-4 mr-1" /> Pause
          </Button>
        )}
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const renderFormFields = () => {
    switch (modalType) {
      case 'connector':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Slug *</Label><Input value={formData.slug || ''} onChange={(e) => setFormData({...formData, slug: e.target.value})} required placeholder="my-connector" /></div>
              <div><Label>Name *</Label><Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required /></div>
              <div><Label>Category *</Label><Select value={formData.category || ''} onValueChange={(v) => setFormData({...formData, category: v})} required><SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger><SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c.replace('_', ' ').toUpperCase()}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Type *</Label><Select value={formData.type || ''} onValueChange={(v) => setFormData({...formData, type: v})} required><SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger><SelectContent>{CONNECTOR_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Authentication *</Label><Select value={formData.authentication || ''} onValueChange={(v) => setFormData({...formData, authentication: v})} required><SelectTrigger><SelectValue placeholder="Select auth" /></SelectTrigger><SelectContent>{AUTH_TYPES.map(a => <SelectItem key={a} value={a}>{a.replace('_', ' ')}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Version *</Label><Input value={formData.version || '1.0.0'} onChange={(e) => setFormData({...formData, version: e.target.value})} required /></div>
              <div><Label>Status *</Label><Select value={formData.status || 'draft'} onValueChange={(v) => setFormData({...formData, status: v})} required><SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger><SelectContent>{CONNECTOR_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Pricing Model *</Label><Select value={formData.pricingModel || 'free'} onValueChange={(v) => setFormData({...formData, pricingModel: v})} required><SelectTrigger><SelectValue placeholder="Select pricing" /></SelectTrigger><SelectContent>{PRICING_MODELS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div><Label>Description</Label><Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={3} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Price</Label><Input type="number" step="0.01" value={formData.price || 0} onChange={(e) => setFormData({...formData, price: parseFloat(e.target.value)})} /></div>
              <div><Label>Currency</Label><Input value={formData.currency || 'USD'} onChange={(e) => setFormData({...formData, currency: e.target.value})} /></div>
              <div><Label>Rate Limit (req/min)</Label><Input type="number" value={formData.rateLimit || 60} onChange={(e) => setFormData({...formData, rateLimit: parseInt(e.target.value)})} /></div>
              <div><Label>Error Handling *</Label><Select value={formData.errorHandling || 'retry'} onValueChange={(v) => setFormData({...formData, errorHandling: v})} required><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger><SelectContent>{ERROR_HANDLING.map(e => <SelectItem key={e} value={e}>{e.replace('_', ' ')}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div><Label>Requirements (comma-separated)</Label><Input value={(formData.requirements as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, requirements: e.target.value.split(',').map(s => s.trim())})} /></div>
            <div><Label>Changelog</Label><Textarea value={formData.changelog || ''} onChange={(e) => setFormData({...formData, changelog: e.target.value})} rows={3} /></div>
            <div><Label>Migration Guide (optional)</Label><Textarea value={formData.migrationGuide || ''} onChange={(e) => setFormData({...formData, migrationGuide: e.target.value})} rows={2} /></div>
          </div>
        );
      case 'installation':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Connector *</Label><Select value={formData.connectorId || ''} onValueChange={(v) => setFormData({...formData, connectorId: v})} required><SelectTrigger><SelectValue placeholder="Select connector" /></SelectTrigger><SelectContent>{connectors.map(c => <SelectItem key={c.id} value={c.id}>{c.name} (v{c.version})</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Organization Name *</Label><Input value={formData.organizationName || ''} onChange={(e) => setFormData({...formData, organizationName: e.target.value})} required /></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Sync Frequency *</Label><Select value={formData.syncConfig?.frequency || 'daily'} onValueChange={(v) => setFormData({...formData, syncConfig: {...formData.syncConfig, frequency: v}})} required><SelectTrigger><SelectValue placeholder="Select frequency" /></SelectTrigger><SelectContent>{SYNC_FREQUENCIES.map(f => <SelectItem key={f} value={f}>{f.replace('5min', '5 min').replace('15min', '15 min').replace('6hour', '6 hour')}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Sync Direction *</Label><Select value={formData.syncConfig?.direction || 'bidirectional'} onValueChange={(v) => setFormData({...formData, syncConfig: {...formData.syncConfig, direction: v}})} required><SelectTrigger><SelectValue placeholder="Select direction" /></SelectTrigger><SelectContent>{SYNC_DIRECTIONS.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Cron Expression (if cron)</Label><Input value={formData.syncConfig?.cronExpression || ''} onChange={(e) => setFormData({...formData, syncConfig: {...formData.syncConfig, cronExpression: e.target.value}})} placeholder="0 2 * * *" /></div>
            </div>
            <div><Label>Connection Config (JSON)</Label><Textarea value={JSON.stringify(formData.connectionConfig || {}, null, 2)} onChange={(e) => { try { setFormData({...formData, connectionConfig: JSON.parse(e.target.value)}); } catch {} }} rows={4} placeholder='{"host": "api.example.com", "port": 443}' /></div>
            <div><Label>Field Mappings (JSON array)</Label><Textarea value={JSON.stringify(formData.fieldMappings || [], null, 2)} onChange={(e) => { try { setFormData({...formData, fieldMappings: JSON.parse(e.target.value)}); } catch {} }} rows={4} placeholder='[{"source": "id", "target": "external_id"}]' /></div>
            <div><Label>Transformation Rules (JSON array)</Label><Textarea value={JSON.stringify(formData.transformationRules || [], null, 2)} onChange={(e) => { try { setFormData({...formData, transformationRules: JSON.parse(e.target.value)}); } catch {} }} rows={3} placeholder='[{"field": "email", "rule": "lowercase"}]' /></div>
            <div><Label>Filters (JSON)</Label><Textarea value={JSON.stringify(formData.filters || {}, null, 2)} onChange={(e) => { try { setFormData({...formData, filters: JSON.parse(e.target.value)}); } catch {} }} rows={3} /></div>
          </div>
        );
      case 'review':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Connector *</Label><Select value={formData.connectorId || ''} onValueChange={(v) => setFormData({...formData, connectorId: v})} required><SelectTrigger><SelectValue placeholder="Select connector" /></SelectTrigger><SelectContent>{connectors.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Rating *</Label><Select value={String(formData.rating || 5)} onValueChange={(v) => setFormData({...formData, rating: parseInt(v, 10)})} required><SelectTrigger><SelectValue placeholder="Select rating" /></SelectTrigger><SelectContent>{[5,4,3,2,1].map(r => <SelectItem key={r} value={String(r)}>{r} Stars</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div><Label>Title *</Label><Input value={formData.title || ''} onChange={(e) => setFormData({...formData, title: e.target.value})} required /></div>
            <div><Label>Comment *</Label><Textarea value={formData.comment || ''} onChange={(e) => setFormData({...formData, comment: e.target.value})} rows={4} required /></div>
            <div><Label>Pros (one per line)</Label><Textarea value={(formData.pros as string[])?.join('\n') || ''} onChange={(e) => setFormData({...formData, pros: e.target.value.split('\n').filter(s => s.trim())})} rows={3} /></div>
            <div><Label>Cons (one per line)</Label><Textarea value={(formData.cons as string[])?.join('\n') || ''} onChange={(e) => setFormData({...formData, cons: e.target.value.split('\n').filter(s => s.trim())})} rows={3} /></div>
            <div><Label>Verified Purchase</Label><Select value={formData.verifiedPurchase ? 'true' : 'false'} onValueChange={(v) => setFormData({...formData, verifiedPurchase: v === 'true'})}><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger><SelectContent><SelectItem value="true">Yes</SelectItem><SelectItem value="false">No</SelectItem></SelectContent></Select></div>
          </div>
        );
      case 'template':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Name *</Label><Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required /></div>
              <div><Label>Connector *</Label><Select value={formData.connectorId || ''} onValueChange={(v) => setFormData({...formData, connectorId: v})} required><SelectTrigger><SelectValue placeholder="Select connector" /></SelectTrigger><SelectContent>{connectors.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div><Label>Description</Label><Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={3} /></div>
            <div><Label>Use Case *</Label><Input value={formData.useCase || ''} onChange={(e) => setFormData({...formData, useCase: e.target.value})} required placeholder="e.g., Sync orders from Shopify to ERP" /></div>
            <div><Label>Default Config (JSON)</Label><Textarea value={JSON.stringify(formData.defaultConfig || {}, null, 2)} onChange={(e) => { try { setFormData({...formData, defaultConfig: JSON.parse(e.target.value)}); } catch {} }} rows={4} /></div>
            <div><Label>Default Field Mappings (JSON array)</Label><Textarea value={JSON.stringify(formData.defaultFieldMappings || [], null, 2)} onChange={(e) => { try { setFormData({...formData, defaultFieldMappings: JSON.parse(e.target.value)}); } catch {} }} rows={3} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Default Sync Frequency *</Label><Select value={formData.defaultSyncConfig?.frequency || 'daily'} onValueChange={(v) => setFormData({...formData, defaultSyncConfig: {...formData.defaultSyncConfig, frequency: v}})} required><SelectTrigger><SelectValue placeholder="Select frequency" /></SelectTrigger><SelectContent>{SYNC_FREQUENCIES.map(f => <SelectItem key={f} value={f}>{f.replace('5min', '5 min').replace('15min', '15 min').replace('6hour', '6 hour')}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Default Sync Direction *</Label><Select value={formData.defaultSyncConfig?.direction || 'bidirectional'} onValueChange={(v) => setFormData({...formData, defaultSyncConfig: {...formData.defaultSyncConfig, direction: v}})} required><SelectTrigger><SelectValue placeholder="Select direction" /></SelectTrigger><SelectContent>{SYNC_DIRECTIONS.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div><Label>Default Filters (JSON)</Label><Textarea value={JSON.stringify(formData.defaultFilters || {}, null, 2)} onChange={(e) => { try { setFormData({...formData, defaultFilters: JSON.parse(e.target.value)}); } catch {} }} rows={3} /></div>
            <div><Label>Default Transformations (JSON array)</Label><Textarea value={JSON.stringify(formData.defaultTransformations || [], null, 2)} onChange={(e) => { try { setFormData({...formData, defaultTransformations: JSON.parse(e.target.value)}); } catch {} }} rows={3} /></div>
          </div>
        );
      case 'flow':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Name *</Label><Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required /></div>
              <div><Label>Status *</Label><Select value={formData.status || 'draft'} onValueChange={(v) => setFormData({...formData, status: v})} required><SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger><SelectContent>{FLOW_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div><Label>Description</Label><Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={3} /></div>
            <div><Label>Steps (JSON array)</Label><Textarea value={JSON.stringify(formData.steps || [], null, 2)} onChange={(e) => { try { setFormData({...formData, steps: JSON.parse(e.target.value)}); } catch {} }} rows={6} placeholder='[{"id": "1", "name": "Trigger", "type": "trigger", "config": {}, "nextSteps": ["2"], "errorHandling": "stop"}]' /></div>
            <div><Label>Triggers (JSON array)</Label><Textarea value={JSON.stringify(formData.triggers || [], null, 2)} onChange={(e) => { try { setFormData({...formData, triggers: JSON.parse(e.target.value)}); } catch {} }} rows={4} placeholder='[{"type": "schedule", "config": {"cron": "0 * * * *"}}]' /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Schedule Frequency</Label><Select value={formData.schedule?.frequency || 'manual'} onValueChange={(v) => setFormData({...formData, schedule: {...formData.schedule, frequency: v}})}><SelectTrigger><SelectValue placeholder="Select frequency" /></SelectTrigger><SelectContent>{SYNC_FREQUENCIES.map(f => <SelectItem key={f} value={f}>{f.replace('5min', '5 min').replace('15min', '15 min').replace('6hour', '6 hour')}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Cron Expression (if cron)</Label><Input value={formData.schedule?.cronExpression || ''} onChange={(e) => setFormData({...formData, schedule: {...formData.schedule, cronExpression: e.target.value}})} placeholder="0 * * * *" /></div>
              <div><Label>Timezone</Label><Input value={formData.schedule?.timezone || 'UTC'} onChange={(e) => setFormData({...formData, schedule: {...formData.schedule, timezone: e.target.value}})} /></div>
            </div>
          </div>
        );
    }
  };

  const getModalTitle = () => {
    const titles = {
      connector: editingItem ? 'Edit Connector' : 'Create Connector',
      installation: editingItem ? 'Edit Installation' : 'Install Connector',
      review: editingItem ? 'Edit Review' : 'Write Review',
      template: editingItem ? 'Edit Template' : 'Create Template',
      flow: editingItem ? 'Edit Flow' : 'Create Flow',
    };
    return titles[modalType];
  };

  const getCreateButton = () => {
    const labels = {
      connector: 'New Connector',
      installation: 'Install Connector',
      review: 'Write Review',
      template: 'New Template',
      flow: 'New Flow',
    };
    return (
      <Button onClick={() => { setEditingItem(null); setFormData({}); setShowModal(true); }}>
        <Plus className="w-4 h-4 mr-2" /> {labels[modalType]}
      </Button>
    );
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Integration Marketplace</h1>
          <p className="text-gray-600">Connector ecosystem for rapid system integration</p>
        </div>
        {getCreateButton()}
      </div>

      <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setModalType(v as any); setSearchQuery(''); setStatusFilter(''); setCategoryFilter(''); }} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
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
              <Button variant="outline" onClick={fetchInstallations}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={installationColumns} data={installations} />}
          </div>
        </TabsContent>

        <TabsContent value="reviews">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search reviews..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button variant="outline" onClick={fetchReviews}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={reviewColumns} data={reviews} />}
          </div>
        </TabsContent>

        <TabsContent value="templates">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search templates..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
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
              <Button variant="outline" onClick={fetchFlows}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={flowColumns} data={flows} />}
          </div>
        </TabsContent>
      </Tabs>

      <Modal open={showModal} onOpenChange={setShowModal} title={getModalTitle()}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {renderFormFields()}
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit">{editingItem ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
