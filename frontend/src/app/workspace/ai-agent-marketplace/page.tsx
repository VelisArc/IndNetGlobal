'use client';

import React, { useEffect, useState } from 'react';
import {
  Store,
  Package,
  Star,
  Download,
  Play,
  Settings,
  Plus,
  Search,
  Filter,
  Trash2,
  Edit,
  Eye,
  Rocket,
  Clock,
  AlertCircle,
  CheckCircle,
  XCircle,
  ArrowUpRight,
  ShoppingCart,
  Heart,
  BarChart3,
  Layers,
  Globe,
  Lock,
  Tag,
  DollarSign,
  Zap,
  Brain,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from '@/components/icons/lucide-fallback';
import api, { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHead } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

interface Template {
  id: string;
  name: string;
  slug: string;
  description: string;
  longDescription?: string;
  category: string;
  tags: string[];
  pricingModel: string;
  price: number;
  subscriptionPrice?: number;
  status: string;
  visibility: string;
  analytics: {
    totalInstalls: number;
    activeInstalls: number;
    totalExecutions: number;
    successRate: number;
    averageExecutionTime: number;
    averageRating: number;
    totalReviews: number;
    revenue: number;
  };
  branding: {
    icon?: string;
    banner?: string;
    screenshots: string[];
    colorScheme?: { primary: string; secondary: string; accent: string };
  };
  metadata: {
    version: string;
    author: string;
    capabilities: string[];
    supportedLanguages: string[];
    requiredPermissions: string[];
  };
  authorId: string;
  author?: { id: string; name: string; email: string };
  organizationId: string;
  organization?: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

interface Installation {
  id: string;
  templateId: string;
  template?: Template;
  versionId: string;
  status: string;
  source: string;
  configuration: Record<string, any>;
  metrics: {
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    averageExecutionTime: number;
    totalCost: number;
    currentCost: number;
    errorRate: number;
    availability: number;
  };
  health: {
    status: string;
    lastCheck: string;
    uptime: number;
    restarts: number;
  };
  billing: {
    plan: string;
    status: string;
    nextBillingDate: string;
  };
  installedAt: string;
  activatedAt?: string;
  lastExecutedAt?: string;
}

interface Execution {
  id: string;
  installationId: string;
  installation?: Installation;
  versionId: string;
  name: string;
  trigger: string;
  status: string;
  input: Record<string, any>;
  output?: Record<string, any>;
  metrics: {
    duration: number;
    cost: number;
    cpuTime: number;
    memoryPeak: number;
  };
  error?: { code: string; message: string; recoverable: boolean };
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
}

interface Review {
  id: string;
  templateId: string;
  userId: string;
  user?: { id: string; name: string; avatar?: string };
  rating: number;
  title?: string;
  content?: string;
  ratings: { functionality: number; easeOfUse: number; performance: number; documentation: number; support: number; valueForMoney: number };
  status: string;
  helpful: { count: number; users: string[] };
  unhelpful: { count: number; users: string[] };
  createdAt: string;
}

interface CategoryCount {
  category: string;
  count: number;
}

interface MarketplaceStats {
  templates: { total: number; published: number; draft: number; pendingReview: number; byCategory: Record<string, number> };
  installations: { total: number; active: number; byStatus: Record<string, number> };
  executions: { total: number; successful: number; failed: number; averageDuration: number };
  reviews: { total: number; averageRating: number };
}

const CATEGORIES = [
  { value: 'procurement', label: 'Procurement' },
  { value: 'supply_chain', label: 'Supply Chain' },
  { value: 'finance', label: 'Finance' },
  { value: 'hr', label: 'Human Resources' },
  { value: 'customer_service', label: 'Customer Service' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'sales', label: 'Sales' },
  { value: 'operations', label: 'Operations' },
  { value: 'compliance', label: 'Compliance' },
  { value: 'security', label: 'Security' },
  { value: 'data_analysis', label: 'Data Analysis' },
  { value: 'automation', label: 'Automation' },
  { value: 'integration', label: 'Integration' },
  { value: 'custom', label: 'Custom' },
];

const STATUS_COLORS: Record<string, string> = {
  published: 'bg-green-100 text-green-800',
  draft: 'bg-gray-100 text-gray-800',
  pending_review: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-blue-100 text-blue-800',
  rejected: 'bg-red-100 text-red-800',
  deprecated: 'bg-slate-100 text-slate-800',
  archived: 'bg-slate-100 text-slate-800',
};

const INSTALLATION_STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  installing: 'bg-blue-100 text-blue-800',
  pending: 'bg-yellow-100 text-yellow-800',
  paused: 'bg-orange-100 text-orange-800',
  error: 'bg-red-100 text-red-800',
  uninstalling: 'bg-purple-100 text-purple-800',
  uninstalled: 'bg-slate-100 text-slate-800',
  updating: 'bg-blue-100 text-blue-800',
  rolling_back: 'bg-orange-100 text-orange-800',
};

const EXECUTION_STATUS_COLORS: Record<string, string> = {
  completed: 'bg-green-100 text-green-800',
  running: 'bg-blue-100 text-blue-800',
  queued: 'bg-yellow-100 text-yellow-800',
  pending: 'bg-gray-100 text-gray-800',
  failed: 'bg-red-100 text-red-800',
  cancelled: 'bg-slate-100 text-slate-800',
  timeout: 'bg-orange-100 text-orange-800',
  retrying: 'bg-purple-100 text-purple-800',
};

const PRICING_MODEL_LABELS: Record<string, string> = {
  free: 'Free',
  subscription: 'Subscription',
  usage_based: 'Usage Based',
  one_time: 'One-time',
  freemium: 'Freemium',
};

const VISIBILITY_LABELS: Record<string, string> = {
  private: 'Private',
  organization: 'Organization',
  public: 'Public',
  partner: 'Partner',
};

const VISIBILITY_ICONS: Record<string, React.ReactNode> = {
  private: <Lock className="w-3 h-3" />,
  organization: <Layers className="w-3 h-3" />,
  public: <Globe className="w-3 h-3" />,
  partner: <Heart className="w-3 h-3" />,
};

function formatDate(dateString?: string): string {
  if (!dateString) return 'N/A';
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCurrency(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3600000) return `${(ms / 60000).toFixed(1)}m`;
  return `${(ms / 3600000).toFixed(1)}h`;
}

function getCategoryLabel(category: string): string {
  const cat = CATEGORIES.find(c => c.value === category);
  return cat?.label || category;
}

function StatusBadge({ status, colors = STATUS_COLORS }: { status: string; colors?: Record<string, string> }) {
  return (
    <Badge className={colors[status] || 'bg-gray-100 text-gray-800'} variant="secondary">
      {status.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
    </Badge>
  );
}

function PricingBadge({ model, price, subscriptionPrice }: { model: string; price: number; subscriptionPrice?: number }) {
  if (model === 'free') return <Badge variant="success">Free</Badge>;
  if (model === 'subscription') return <Badge variant="secondary">{formatCurrency(subscriptionPrice || price)}/month</Badge>;
  if (model === 'usage_based') return <Badge variant="outline">{formatCurrency(price)}/execution</Badge>;
  if (model === 'one_time') return <Badge variant="secondary">{formatCurrency(price)}</Badge>;
  if (model === 'freemium') return <Badge variant="secondary">Freemium</Badge>;
  return <Badge variant="outline">{model}</Badge>;
}

function StarRating({ rating, max = 5, size = 'sm' }: { rating: number; max?: number; size?: 'sm' | 'md' | 'lg' }) {
  const starSize = size === 'sm' ? 'w-3 h-3' : size === 'md' ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <div className="flex items-center gap-0.5">
      {[...Array(max)].map((_, i) => (
        <Star
          key={i}
          className={`${starSize} ${i < Math.floor(rating) ? 'text-yellow-400 fill-yellow-400' : i < rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`}
        />
      ))}
      <span className="text-sm text-gray-600 ml-1">{rating.toFixed(1)}</span>
    </div>
  );
}

export default function AiAgentMarketplacePage() {
  const [activeTab, setActiveTab] = useState<'browse' | 'my-templates' | 'installations' | 'executions' | 'analytics'>('browse');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [myTemplates, setMyTemplates] = useState<Template[]>([]);
  const [installations, setInstallations] = useState<Installation[]>([]);
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [stats, setStats] = useState<MarketplaceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedPricingModel, setSelectedPricingModel] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState<Template | null>(null);
  const [showInstallModal, setShowInstallModal] = useState<Template | null>(null);
  const [showExecuteModal, setShowExecuteModal] = useState<Installation | null>(null);
  const [showReviewModal, setShowReviewModal] = useState<{ template: Template; review?: Review } | null>(null);
  const [creating, setCreating] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    description: '',
    longDescription: '',
    category: 'custom',
    tags: '',
    pricingModel: 'free',
    price: 0,
    subscriptionPrice: 0,
    visibility: 'private',
    entryPoint: 'index.js',
    runtime: 'node',
    version: '1.0.0',
  });

  useEffect(() => {
    loadData();
  }, [activeTab, page, searchQuery, selectedCategory, selectedPricingModel, selectedStatus]);

  const loadData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'browse') {
        const params = new URLSearchParams({
          page: page.toString(),
          limit: '20',
        });
        if (searchQuery) params.append('search', searchQuery);
        if (selectedCategory) params.append('category', selectedCategory);
        if (selectedPricingModel) params.append('pricingModel', selectedPricingModel);
        if (selectedStatus) params.append('status', selectedStatus);

        const response = await apiGet<any>(`/ai-agent-marketplace/templates?${params}`);
        setTemplates(response.data.data || []);
        setTotalCount(response.data.total || 0);
        setTotalPages(Math.ceil((response.data.total || 0) / 20));
      } else if (activeTab === 'my-templates') {
        const response = await apiGet<any>(`/ai-agent-marketplace/templates?authorId=me&page=${page}&limit=20`);
        setMyTemplates(response.data.data || []);
        setTotalCount(response.data.total || 0);
        setTotalPages(Math.ceil((response.data.total || 0) / 20));
      } else if (activeTab === 'installations') {
        const response = await apiGet<any>(`/ai-agent-marketplace/installations?page=${page}&limit=20`);
        setInstallations(response.data.data || []);
      } else if (activeTab === 'executions') {
        const response = await apiGet<any>(`/ai-agent-marketplace/executions?page=${page}&limit=20`);
        setExecutions(response.data.data || []);
      } else if (activeTab === 'analytics') {
        const response = await apiGet<any>(`/ai-agent-marketplace/templates/stats`);
        setStats(response.data);
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const data = {
        ...formData,
        tags: formData.tags.split(',').map(t => t.trim()).filter(Boolean),
        price: Number(formData.price),
        subscriptionPrice: Number(formData.subscriptionPrice),
        manifest: {
          entryPoint: formData.entryPoint,
          runtime: formData.runtime,
          version: formData.version,
          files: [],
        },
      };
      await apiPost('/ai-agent-marketplace/templates', data);
      toast.success('Template created successfully');
      setShowCreateModal(false);
      resetForm();
      loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to create template');
    } finally {
      setCreating(false);
    }
  };

  const handleInstallTemplate = async (template: Template) => {
    setInstalling(true);
    try {
      await apiPost('/ai-agent-marketplace/installations', { templateId: template.id });
      toast.success('Template installed successfully');
      setShowInstallModal(null);
      loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to install template');
    } finally {
      setInstalling(false);
    }
  };

  const handleExecuteAgent = async (installation: Installation, input: Record<string, any>) => {
    setExecuting(true);
    try {
      await apiPost('/ai-agent-marketplace/executions', { installationId: installation.id, input });
      toast.success('Execution started');
      setShowExecuteModal(null);
      setActiveTab('executions');
      loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to start execution');
    } finally {
      setExecuting(false);
    }
  };

  const handleSubmitReview = async (template: Template, reviewData: any) => {
    try {
      await apiPost('/ai-agent-marketplace/reviews', { ...reviewData, templateId: template.id });
      toast.success('Review submitted');
      setShowReviewModal(null);
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to submit review');
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm('Are you sure you want to delete this template?')) return;
    try {
      await apiDelete(`/ai-agent-marketplace/templates/${id}`);
      toast.success('Template deleted');
      loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to delete template');
    }
  };

  const handlePublishTemplate = async (id: string) => {
    try {
      await apiPost(`/ai-agent-marketplace/templates/${id}/publish`);
      toast.success('Template published');
      loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to publish template');
    }
  };

  const handleDeprecateTemplate = async (id: string) => {
    try {
      await apiPost(`/ai-agent-marketplace/templates/${id}/deprecate`);
      toast.success('Template deprecated');
      loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to deprecate template');
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      slug: '',
      description: '',
      longDescription: '',
      category: 'custom',
      tags: '',
      pricingModel: 'free',
      price: 0,
      subscriptionPrice: 0,
      visibility: 'private',
      entryPoint: 'index.js',
      runtime: 'node',
      version: '1.0.0',
    });
  };

  const renderTemplateCard = (template: Template, showActions = true) => (
    <Card className="h-full flex flex-col transition-all hover:shadow-lg">
      <div className="relative">
        {template.branding?.banner && (
          <div className="h-32 w-full overflow-hidden">
            <img
              src={template.branding.banner}
              alt={template.name}
              className="w-full h-full object-cover"
            />
          </div>
        )}
        <div className="absolute top-2 right-2 flex gap-1">
          <StatusBadge status={template.status} />
          <Badge variant="outline" className="flex items-center gap-1">
            {VISIBILITY_ICONS[template.visibility]}
            {VISIBILITY_LABELS[template.visibility]}
          </Badge>
        </div>
      </div>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            {template.branding?.icon ? (
              <img src={template.branding.icon} alt={template.name} className="w-12 h-12 rounded-lg" />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
                <Brain className="w-6 h-6 text-white" />
              </div>
            )}
            <div>
              <CardTitle className="text-lg">{template.name}</CardTitle>
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <Badge variant="outline" className="gap-1">
                  <Tag className="w-3 h-3" />
                  {getCategoryLabel(template.category)}
                </Badge>
                <PricingBadge model={template.pricingModel} price={template.price} subscriptionPrice={template.subscriptionPrice} />
              </div>
            </div>
          </div>
          {showActions && (
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" onClick={() => setShowDetailModal(template)}>
                <Eye className="w-4 h-4" />
              </Button>
              {template.status !== 'published' && (
                <Button variant="ghost" size="icon" onClick={() => handlePublishTemplate(template.id)}>
                  <Rocket className="w-4 h-4" />
                </Button>
              )}
              {template.status === 'published' && (
                <Button variant="ghost" size="icon" onClick={() => handleDeprecateTemplate(template.id)}>
                  <AlertCircle className="w-4 h-4" />
                </Button>
              )}
              <Button variant="ghost" size="icon" onClick={() => handleDeleteTemplate(template.id)}>
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>
        <CardDescription className="text-base line-clamp-2">{template.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 space-y-3">
        <div className="flex flex-wrap gap-1">
          {template.tags.slice(0, 5).map(tag => (
            <Badge key={tag} variant="outline" className="text-xs">{tag}</Badge>
          ))}
          {template.tags.length > 5 && <Badge variant="outline" className="text-xs">+{template.tags.length - 5} more</Badge>}
        </div>
        <div className="grid grid-cols-3 gap-4 text-sm pt-2 border-t">
          <div className="text-center">
            <div className="font-semibold text-lg">{template.analytics.totalInstalls.toLocaleString()}</div>
            <div className="text-gray-500">Installs</div>
          </div>
          <div className="text-center">
            <div className="font-semibold text-lg">{template.analytics.activeInstalls.toLocaleString()}</div>
            <div className="text-gray-500">Active</div>
          </div>
          <div className="text-center">
            <StarRating rating={template.analytics.averageRating} size="sm" />
            <div className="text-gray-500">({template.analytics.totalReviews})</div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <span>By {template.author?.name || template.authorId}</span>
          <span>•</span>
          <span>{template.organization?.name || template.organizationId}</span>
          <span>•</span>
          <span>v{template.metadata.version}</span>
          <span>•</span>
          <span>Updated {formatDate(template.updatedAt)}</span>
        </div>
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2 pt-2">
        {template.status === 'published' && (
          <Button
            className="flex-1"
            onClick={() => setShowInstallModal(template)}
            disabled={installing}
          >
            <Download className="w-4 h-4 mr-2" />
            Install
          </Button>
        )}
        {template.status === 'published' && (
          <Button variant="outline" className="flex-1" onClick={() => setShowDetailModal(template)}>
            <Eye className="w-4 h-4 mr-2" />
            Details
          </Button>
        )}
        {showActions && template.status !== 'published' && (
          <Button variant="outline" className="flex-1" onClick={() => handlePublishTemplate(template.id)}>
            <Rocket className="w-4 h-4 mr-2" />
            Publish
          </Button>
        )}
      </CardFooter>
    </Card>
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Store className="text-blue-600" />
            AI Agent Marketplace
          </h1>
          <p className="text-gray-600 mt-1">Discover, install, and manage AI agents for your organization</p>
        </div>
        <Button onClick={() => setShowCreateModal(true)} className="ml-auto">
          <Plus className="w-4 h-4 mr-2" />
          Create Template
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="browse">
            <Store className="w-4 h-4 mr-2" />
            Browse
          </TabsTrigger>
          <TabsTrigger value="my-templates">
            <Package className="w-4 h-4 mr-2" />
            My Templates
          </TabsTrigger>
          <TabsTrigger value="installations">
            <Download className="w-4 h-4 mr-2" />
            Installations
          </TabsTrigger>
          <TabsTrigger value="executions">
            <Play className="w-4 h-4 mr-2" />
            Executions
          </TabsTrigger>
          <TabsTrigger value="analytics">
            <BarChart3 className="w-4 h-4 mr-2" />
            Analytics
          </TabsTrigger>
        </TabsList>

        {activeTab === 'browse' && (
          <TabsContent value="browse" className="space-y-4">
            <div className="flex flex-wrap gap-4 items-center">
              <div className="relative flex-1 min-w-[250px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  placeholder="Search templates..."
                  value={searchQuery}
                  onChange={e => { setSearchQuery(e.target.value); setPage(1); }}
                  className="pl-10"
                />
              </div>
              <Select value={selectedCategory} onValueChange={v => { setSelectedCategory(v); setPage(1); }}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Categories</SelectItem>
                  {CATEGORIES.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={selectedPricingModel} onValueChange={v => { setSelectedPricingModel(v); setPage(1); }}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Pricing Model" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Models</SelectItem>
                  <SelectItem value="free">Free</SelectItem>
                  <SelectItem value="subscription">Subscription</SelectItem>
                  <SelectItem value="usage_based">Usage Based</SelectItem>
                  <SelectItem value="one_time">One-time</SelectItem>
                  <SelectItem value="freemium">Freemium</SelectItem>
                </SelectContent>
              </Select>
              <Select value={selectedStatus} onValueChange={v => { setSelectedStatus(v); setPage(1); }}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Status</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                  <SelectItem value="pending_review">Pending Review</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {[...Array(8)].map((_, i) => (
                  <Card key={i} className="h-[400px]">
                    <Skeleton className="h-32 w-full rounded-t-lg" />
                    <CardHeader>
                      <Skeleton className="h-6 w-3/4" />
                      <Skeleton className="h-4 w-1/2 mt-2" />
                    </CardHeader>
                    <CardContent>
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-3/4 mt-2" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : templates.length === 0 ? (
              <EmptyState
                icon={<Store className="h-10 w-10 text-slate-400" />}
                title="No templates found"
                description="Try adjusting your filters or create a new template"
                action={<Button onClick={() => setShowCreateModal(true)}>Create Template</Button>}
              />
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {templates.map(template => renderTemplateCard(template))}
                </div>
                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2">
                    <Button variant="outline" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                    <span className="px-4">Page {page} of {totalPages} ({totalCount} total)</span>
                    <Button variant="outline" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                )}
              </>
            )}
          </TabsContent>
        )}

        {activeTab === 'my-templates' && (
          <TabsContent value="my-templates" className="space-y-4">
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {[...Array(8)].map((_, i) => (
                  <Card key={i} className="h-[400px]"><Skeleton className="h-32 w-full rounded-t-lg" /><CardHeader><Skeleton className="h-6 w-3/4" /><Skeleton className="h-4 w-1/2 mt-2" /></CardHeader></Card>
                ))}
              </div>
            ) : myTemplates.length === 0 ? (
              <EmptyState
                icon={<Package className="h-10 w-10 text-slate-400" />}
                title="No templates yet"
                description="Create your first AI agent template to get started"
                action={<Button onClick={() => setShowCreateModal(true)}>Create Template</Button>}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {myTemplates.map(template => renderTemplateCard(template, true))}
              </div>
            )}
          </TabsContent>
        )}

        {activeTab === 'installations' && (
          <TabsContent value="installations" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>My Installations</CardTitle>
                <CardDescription>Manage your installed AI agents</CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Table>
                    <TableHeader><TableRow>{['Template', 'Version', 'Status', 'Health', 'Executions', 'Cost', 'Actions'].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
                    <TableBody>{[...Array(5)].map((_, i) => <TableRow key={i}><TableCell colSpan={7}><Skeleton className="h-12 w-full" /></TableCell></TableRow>)}</TableBody>
                  </Table>
                ) : installations.length === 0 ? (
                  <EmptyState icon={<Download className="h-10 w-10 text-slate-400" />} title="No installations" description="Browse the marketplace and install templates" />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {['Template', 'Version', 'Status', 'Health', 'Executions', 'Cost', 'Actions'].map(h => <TableHead key={h}>{h}</TableHead>)}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {installations.map(inst => (
                        <TableRow key={inst.id}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              {inst.template?.branding?.icon ? (
                                <img src={inst.template.branding.icon} alt="" className="w-8 h-8 rounded" />
                              ) : (
                                <div className="w-8 h-8 rounded bg-gray-200" />
                              )}
                              <div>
                                <div className="font-medium">{inst.template?.name || 'Unknown'}</div>
                                <div className="text-sm text-gray-500">{inst.template?.category}</div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>{inst.versionId.slice(0, 8)}...</TableCell>
                          <TableCell><StatusBadge status={inst.status} colors={INSTALLATION_STATUS_COLORS} /></TableCell>
                          <TableCell>
                            <Badge variant={inst.health.status === 'healthy' ? 'success' : inst.health.status === 'degraded' ? 'warning' : 'destructive'}>
                              {inst.health.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{inst.metrics.totalExecutions.toLocaleString()}</TableCell>
                          <TableCell>{formatCurrency(inst.metrics.totalCost)}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="icon" onClick={() => setShowExecuteModal(inst)}>
                                <Play className="w-4 h-4" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => setShowDetailModal(inst.template!)}>
                                <Eye className="w-4 h-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {activeTab === 'executions' && (
          <TabsContent value="executions" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Recent Executions</CardTitle>
                <CardDescription>Monitor your AI agent executions</CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Table>
                    <TableHeader><TableRow>{['Name', 'Template', 'Trigger', 'Status', 'Duration', 'Cost', 'Started'].map(h => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
                    <TableBody>{[...Array(5)].map((_, i) => <TableRow key={i}><TableCell colSpan={7}><Skeleton className="h-12 w-full" /></TableCell></TableRow>)}</TableBody>
                  </Table>
                ) : executions.length === 0 ? (
                  <EmptyState icon={<Play className="h-10 w-10 text-slate-400" />} title="No executions" description="Execute an installed agent to see results here" />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {['Name', 'Template', 'Trigger', 'Status', 'Duration', 'Cost', 'Started'].map(h => <TableHead key={h}>{h}</TableHead>)}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {executions.map(exec => (
                        <TableRow key={exec.id}>
                          <TableCell className="font-medium">{exec.name}</TableCell>
                          <TableCell>{exec.installation?.template?.name || 'Unknown'}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{exec.trigger.replace(/_/g, ' ')}</Badge>
                          </TableCell>
                          <TableCell><StatusBadge status={exec.status} colors={EXECUTION_STATUS_COLORS} /></TableCell>
                          <TableCell>{formatDuration(exec.metrics.duration)}</TableCell>
                          <TableCell>{formatCurrency(exec.metrics.cost)}</TableCell>
                          <TableCell>{formatDate(exec.startedAt || exec.createdAt)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {activeTab === 'analytics' && stats && (
          <TabsContent value="analytics" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Templates</CardTitle>
                  <Store className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{stats.templates.total}</div>
                  <p className="text-xs text-muted-foreground">Published: {stats.templates.published} | Draft: {stats.templates.draft}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Active Installations</CardTitle>
                  <Download className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{stats.installations.active}</div>
                  <p className="text-xs text-muted-foreground">Total: {stats.installations.total}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Executions</CardTitle>
                  <Play className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{stats.executions.total.toLocaleString()}</div>
                  <p className="text-xs text-muted-foreground">Success: {stats.executions.successful} | Failed: {stats.executions.failed}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Avg Rating</CardTitle>
                  <Star className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{stats.reviews.averageRating.toFixed(1)}</div>
                  <p className="text-xs text-muted-foreground">{stats.reviews.total} reviews</p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Templates by Category</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                  {Object.entries(stats.templates.byCategory).map(([category, count]) => (
                    <div key={category} className="p-4 bg-gray-50 rounded-lg text-center">
                      <div className="text-2xl font-bold">{count}</div>
                      <div className="text-sm text-gray-600 capitalize">{category.replace(/_/g, ' ')}</div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}