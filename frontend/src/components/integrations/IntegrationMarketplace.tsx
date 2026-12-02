'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useApiQuery, useApiMutation, queryKeys } from '@/lib/hooks/useQuery';
import { apiGet, apiPost, apiDelete } from '@/lib/api';
import {
  Integration,
  InstalledIntegration,
  IntegrationCategory,
  INTEGRATION_CATEGORIES,
  getCategoryInfo,
  getFeaturedIntegrations,
  getIntegrationsByCategory,
  searchIntegrations,
  IntegrationPricing,
} from '@/lib/integrations/marketplace';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { Tooltip } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Search,
  Filter,
  X,
  Plus,
  Download,
  ExternalLink,
  Star,
  Shield,
  CheckCircle,
  AlertCircle,
  Loader2,
  Zap,
  Brain,
  LayoutList,
  LayoutGrid,
  Grid,
  List,
  Tag,
  ArrowRight,
  ChevronRight,
  Settings,
  Plug,
  Unplug,
  RefreshCw,
  Trash2,
  Eye,
  Edit,
  Copy,
  Share2,
  Heart,
  Award,
  Crown,
  Gem,
  Sparkles,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { format } from 'date-fns';

interface IntegrationMarketplaceProps {
  organizationId?: string;
  onInstall?: (integration: Integration) => void;
  embedded?: boolean;
}

const VIEW_MODES = ['grid', 'list'] as const;
type ViewMode = typeof VIEW_MODES[number];

export function IntegrationMarketplace({ organizationId, onInstall, embedded = false }: IntegrationMarketplaceProps) {
  const [activeTab, setActiveTab] = useState<'marketplace' | 'installed' | 'categories' | 'templates'>('marketplace');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<IntegrationCategory | 'all'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortBy, setSortBy] = useState<'featured' | 'rating' | 'popular' | 'recent' | 'name'>('featured');
  const [showFilters, setShowFilters] = useState(false);
  const [pricingFilter, setPricingFilter] = useState<'all' | 'free' | 'freemium' | 'paid'>('all');
  const [detailIntegration, setDetailIntegration] = useState<Integration | null>(null);
  const [installDialogOpen, setInstallDialogOpen] = useState<Integration | null>(null);

  const { data: featuredIntegrations } = useApiQuery<Integration[]>(
    queryKeys.integrations.marketplace(),
    '/private/integrations/marketplace',
    { featured: true, category: selectedCategory === 'all' ? undefined : selectedCategory },
    { enabled: true }
  );

  const { data: allIntegrations } = useApiQuery<Integration[]>(
    queryKeys.integrations.marketplace(),
    '/private/integrations/marketplace',
    { category: selectedCategory === 'all' ? undefined : selectedCategory },
    { enabled: true }
  );

  const { data: installedIntegrations } = useApiQuery<InstalledIntegration[]>(
    queryKeys.integrations.list(),
    '/private/integrations/installed',
    { organizationId },
    { enabled: !!organizationId }
  );

  const installMutation = useApiMutation(
    '/private/integrations/install',
    'post',
    {
      onSuccess: () => {
        toast.success('Integration installed successfully');
        setInstallDialogOpen(null);
      },
      onError: () => toast.error('Installation failed'),
    }
  );

  const uninstallMutation = useApiMutation(
    '/private/integrations/uninstall',
    'post',
    {
      onSuccess: () => {
        toast.success('Integration uninstalled');
      },
      onError: () => toast.error('Uninstall failed'),
    }
  );

  const integrations = useMemo(() => {
    let result = activeTab === 'marketplace'
      ? (featuredIntegrations || getFeaturedIntegrations())
      : activeTab === 'installed'
        ? installedIntegrations?.map(i => i.integration) || []
        : allIntegrations || getFeaturedIntegrations();

    if (searchQuery) {
      result = result.filter(i =>
        i.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        i.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        i.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()))
      );
    }

    if (selectedCategory !== 'all') {
      result = result.filter(i => i.category === selectedCategory);
    }

    if (pricingFilter !== 'all') {
      result = result.filter(i => i.pricing.model === pricingFilter);
    }

    switch (sortBy) {
      case 'rating': return [...result].sort((a, b) => b.rating - a.rating);
      case 'popular': return [...result].sort((a, b) => b.installCount - a.installCount);
      case 'recent': return [...result].sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
      case 'name': return [...result].sort((a, b) => a.name.localeCompare(b.name));
      default: return result;
    }
  }, [activeTab, searchQuery, selectedCategory, pricingFilter, sortBy, featuredIntegrations, allIntegrations, installedIntegrations]);

  const handleInstall = (integration: Integration) => {
    if (integration.pricing.model !== 'free' && integration.pricing.model !== 'freemium') {
      setInstallDialogOpen(integration);
    } else {
      installMutation.mutate({ integrationId: integration.id, organizationId });
      onInstall?.(integration);
    }
  };

  const handleUninstall = (installed: InstalledIntegration) => {
    if (window.confirm(`Uninstall ${installed.integration.name}? This will remove all configurations and data.`)) {
      uninstallMutation.mutate({ integrationId: installed.integrationId, organizationId });
    }
  };

  const getPricingLabel = (pricing: IntegrationPricing) => {
    switch (pricing.model) {
      case 'free': return { label: 'Free', color: 'bg-emerald-100 text-emerald-700' };
      case 'freemium': return { label: 'Freemium', color: 'bg-blue-100 text-blue-700' };
      case 'subscription': return { label: `$${pricing.price}/${pricing.billingPeriod === 'yearly' ? 'yr' : 'mo'}`, color: 'bg-purple-100 text-purple-700' };
      case 'usage': return { label: 'Pay per use', color: 'bg-amber-100 text-amber-700' };
      case 'one_time': return { label: `$${pricing.price} one-time`, color: 'bg-indigo-100 text-indigo-700' };
      default: return { label: 'Custom', color: 'bg-slate-100 text-slate-700' };
    }
  };

  if (embedded) {
    return <EmbeddedMarketplace integrations={integrations} viewMode={viewMode} onInstall={handleInstall} />;
  }

  return (
    <div className="h-full flex flex-col bg-white">
      <Toaster position="top-right" />

      <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-bold text-slate-900">Integration Marketplace</h2>
          <Badge variant="outline" className="text-sm">{integrations.length} integrations</Badge>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search integrations..."
              className="pl-10 text-sm"
            />
          </div>
          <Select value={selectedCategory} onValueChange={setSelectedCategory} className="w-40">
            <SelectTrigger className="text-sm"><SelectValue placeholder="All categories" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {INTEGRATION_CATEGORIES.map(cat => <SelectItem key={cat.value} value={cat.value}>{cat.icon} {cat.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={pricingFilter} onValueChange={setPricingFilter} className="w-36">
            <SelectTrigger className="text-sm"><SelectValue placeholder="Pricing" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="free">Free</SelectItem>
              <SelectItem value="freemium">Freemium</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={setSortBy} className="w-36">
            <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="featured">Featured</SelectItem>
              <SelectItem value="rating">Highest Rated</SelectItem>
              <SelectItem value="popular">Most Popular</SelectItem>
              <SelectItem value="recent">Newest</SelectItem>
              <SelectItem value="name">A-Z</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex border border-slate-200 rounded-lg overflow-hidden">
            {VIEW_MODES.map(mode => (
              <Button key={mode} variant={viewMode === mode ? 'default' : 'ghost'} size="icon" className="h-8 w-8 rounded-none" onClick={() => setViewMode(mode)}>
                {mode === 'grid' && <LayoutGrid className="h-4 w-4" />}
                {mode === 'list' && <List className="h-4 w-4" />}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="border-b border-slate-200">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="marketplace">Marketplace</TabsTrigger>
          <TabsTrigger value="installed">Installed</TabsTrigger>
          <TabsTrigger value="categories">Categories</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
        </TabsList>

        <TabsContent value="marketplace" className="p-4">
          <IntegrationGrid
            integrations={integrations}
            viewMode={viewMode}
            onInstall={handleInstall}
            onDetail={setDetailIntegration}
            getPricingLabel={getPricingLabel}
          />
        </TabsContent>

        <TabsContent value="installed" className="p-4">
          <InstalledIntegrationsList
            installed={installedIntegrations || []}
            onUninstall={handleUninstall}
            onConfigure={(installed) => setDetailIntegration(installed.integration)}
          />
        </TabsContent>

        <TabsContent value="categories" className="p-4">
          <CategoriesView onCategorySelect={setSelectedCategory} />
        </TabsContent>

        <TabsContent value="templates" className="p-4">
          <TemplatesView />
        </TabsContent>
      </Tabs>

      {detailIntegration && (
        <IntegrationDetailDialog
          integration={detailIntegration}
          onClose={() => setDetailIntegration(null)}
          onInstall={handleInstall}
          installed={Boolean(installedIntegrations?.some(i => i.integrationId === detailIntegration.id))}
        />
      )}

      {installDialogOpen && (
        <InstallConfirmDialog
          integration={installDialogOpen}
          onClose={() => setInstallDialogOpen(null)}
          onConfirm={() => {
            installMutation.mutate({ integrationId: installDialogOpen.id, organizationId });
            onInstall?.(installDialogOpen);
            setInstallDialogOpen(null);
          }}
        />
      )}
    </div>
  );
}

function EmbeddedMarketplace({ integrations, viewMode, onInstall }: { integrations: Integration[]; viewMode: ViewMode; onInstall: (i: Integration) => void }) {
  return (
    <div className="flex-1 overflow-y-auto p-4">
      <IntegrationGrid integrations={integrations} viewMode={viewMode} onInstall={onInstall} onDetail={() => {}} getPricingLabel={(p) => ({ label: p.model, color: '' })} />
    </div>
  );
}

function IntegrationGrid({
  integrations,
  viewMode,
  onInstall,
  onDetail,
  getPricingLabel,
}: {
  integrations: Integration[];
  viewMode: ViewMode;
  onInstall: (i: Integration) => void;
  onDetail: (i: Integration) => void;
  getPricingLabel: (p: IntegrationPricing) => { label: string; color: string };
}) {
  if (integrations.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <Search className="h-16 w-16 text-slate-300 mb-4" />
        <h3 className="text-lg font-semibold text-slate-900">No integrations found</h3>
        <p className="text-slate-500 mt-1">Try adjusting your search or filters</p>
      </div>
    );
  }

  if (viewMode === 'list') {
    return (
      <div className="space-y-3 p-4">
        {integrations.map((integration) => (
          <IntegrationListItem key={integration.id} integration={integration} onInstall={onInstall} onDetail={onDetail} getPricingLabel={getPricingLabel} />
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {integrations.map((integration) => (
        <IntegrationCard key={integration.id} integration={integration} onInstall={onInstall} onDetail={onDetail} getPricingLabel={getPricingLabel} />
      ))}
    </div>
  );
}

function IntegrationCard({
  integration,
  onInstall,
  onDetail,
  getPricingLabel,
}: {
  integration: Integration;
  onInstall: (i: Integration) => void;
  onDetail: (i: Integration) => void;
  getPricingLabel: (p: IntegrationPricing) => { label: string; color: string };
}) {
  const pricing = getPricingLabel(integration.pricing);
  const catInfo = getCategoryInfo(integration.category);

  return (
    <Card className="h-full flex flex-col hover:border-slate-400 transition-colors cursor-pointer" onClick={() => onDetail(integration)}>
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <span className="text-3xl">{integration.icon}</span>
          <div>
            <h4 className="font-semibold text-slate-900 truncate max-w-[200px]">{integration.name}</h4>
            <p className="text-sm text-slate-500 truncate max-w-[200px]">{integration.description}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {integration.isOfficial && <Badge variant="outline" className="text-[9px]"><Crown className="h-2.5 w-2.5 mr-1" />Official</Badge>}
          {integration.isVerified && <Badge variant="outline" className="text-[9px]"><Shield className="h-2.5 w-2.5 mr-1" />Verified</Badge>}
          {integration.isFeatured && <Badge variant="default" className="text-[9px]"><Sparkles className="h-2.5 w-2.5 mr-1" />Featured</Badge>}
        </div>
      </div>

      <div className="flex items-center gap-2 mb-3">
        <Badge variant="outline" className="text-xs" style={{ backgroundColor: catInfo.icon === '🏢' ? '#dbeafe' : catInfo.icon === '👥' ? '#fce7f3' : catInfo.icon === '🛒' ? '#dcfce7' : '#fef3c7' }}>
          {catInfo.icon} {catInfo.label}
        </Badge>
        <Badge variant="outline" className={pricing.color + ' text-xs'}>{pricing.label}</Badge>
      </div>

      <div className="flex flex-wrap gap-1 mb-3">
        {integration.tags.slice(0, 4).map((tag) => (
          <Badge key={tag} variant="outline" className="text-[9px]">{tag}</Badge>
        ))}
        {integration.tags.length > 4 && <Badge variant="outline" className="text-[9px]">+{integration.tags.length - 4}</Badge>}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 mb-4">
        <div className="flex items-center gap-1">
          <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
          <span>{integration.rating.toFixed(1)}</span>
          <span className="mx-1">·</span>
          <span>{integration.reviewCount} reviews</span>
        </div>
        <div className="flex items-center gap-1">
          <ArrowRight className="h-3 w-3" />
          <span>{integration.installCount.toLocaleString()} installs</span>
        </div>
      </div>

      <div className="mt-auto pt-3 border-t border-slate-200 flex items-center gap-2">
        <Button variant="outline" size="sm" className="flex-1" onClick={(e) => { e.stopPropagation(); onDetail(integration); }}>
          <Eye className="h-3.5 w-3.5 mr-1" /> Details
        </Button>
        <Button variant="default" size="sm" className="flex-1" onClick={(e) => { e.stopPropagation(); onInstall(integration); }}>
          <Plus className="h-3.5 w-3.5 mr-1" /> Install
        </Button>
      </div>
    </Card>
  );
}

function IntegrationListItem({
  integration,
  onInstall,
  onDetail,
  getPricingLabel,
}: {
  integration: Integration;
  onInstall: (i: Integration) => void;
  onDetail: (i: Integration) => void;
  getPricingLabel: (p: IntegrationPricing) => { label: string; color: string };
}) {
  const pricing = getPricingLabel(integration.pricing);
  const catInfo = getCategoryInfo(integration.category);

  return (
    <Card className="p-4 flex items-center gap-4 hover:border-slate-400 transition-colors cursor-pointer" onClick={() => onDetail(integration)}>
      <span className="text-4xl flex-shrink-0">{integration.icon}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-semibold text-slate-900 truncate">{integration.name}</h4>
            <p className="text-sm text-slate-500 truncate">{integration.description}</p>
          </div>
          <div className="flex items-center gap-2">
            {integration.isOfficial && <Badge variant="outline" className="text-xs"><Crown className="h-2.5 w-2.5 mr-1" />Official</Badge>}
            {integration.isVerified && <Badge variant="outline" className="text-xs"><Shield className="h-2.5 w-2.5 mr-1" />Verified</Badge>}
            <Badge variant="outline" className={pricing.color + ' text-xs'}>{pricing.label}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-2 text-sm text-slate-500">
          <Badge variant="outline" className="text-xs">{catInfo.icon} {catInfo.label}</Badge>
          {integration.tags.slice(0, 5).map((tag) => <Badge key={tag} variant="outline" className="text-[9px]">{tag}</Badge>)}
        </div>
        <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
          <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />{integration.rating.toFixed(1)} ({integration.reviewCount})</span>
          <span className="flex items-center gap-1"><ArrowRight className="h-3 w-3" />{integration.installCount.toLocaleString()} installs</span>
          <span>v{integration.version}</span>
          <span>Updated {format(new Date(integration.updatedAt), 'MMM d, yyyy')}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <Button variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); onDetail(integration); }}><Eye className="h-3.5 w-3.5 mr-1" /> Details</Button>
        <Button variant="default" size="sm" onClick={(e) => { e.stopPropagation(); onInstall(integration); }}><Plus className="h-3.5 w-3.5 mr-1" /> Install</Button>
      </div>
    </Card>
  );
}

function InstalledIntegrationsList({
  installed,
  onUninstall,
  onConfigure,
}: {
  installed: InstalledIntegration[];
  onUninstall: (installed: InstalledIntegration) => void;
  onConfigure: (installed: InstalledIntegration) => void;
}) {
  if (installed.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <Plug className="h-16 w-16 text-slate-300 mb-4" />
        <h3 className="text-lg font-semibold text-slate-900">No integrations installed</h3>
        <p className="text-slate-500 mt-1">Browse the marketplace to add integrations</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {installed.map((inst) => (
        <Card key={inst.id} className="p-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="text-3xl">{inst.integration.icon}</span>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-semibold text-slate-900">{inst.integration.name}</h4>
                <Badge variant={inst.status === 'active' ? 'success' : inst.status === 'error' ? 'destructive' : 'outline'} className="text-xs">{inst.status}</Badge>
                {inst.integration.isOfficial && <Badge variant="outline" className="text-xs"><Crown className="h-2.5 w-2.5 mr-1" />Official</Badge>}
              </div>
              <p className="text-sm text-slate-500 mt-1">{inst.integration.description}</p>
              <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                <span>Installed: {format(new Date(inst.installedAt), 'MMM d, yyyy')}</span>
                <span>Last sync: {inst.lastSyncAt ? format(new Date(inst.lastSyncAt), 'MMM d, HH:mm') : 'Never'}</span>
                <span>API calls today: {inst.usageStats.apiCallsToday.toLocaleString()}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onConfigure(inst)} leftIcon={<Settings className="h-3.5 w-3.5" />}>Configure</Button>
            <Button variant="outline" size="sm" onClick={() => onUninstall(inst)} leftIcon={<Unplug className="h-3.5 w-3.5" />} className="text-red-500">Uninstall</Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

function CategoriesView({ onCategorySelect }: { onCategorySelect: (cat: IntegrationCategory | 'all') => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <Card className="p-6 text-center hover:border-slate-400 transition-colors cursor-pointer" onClick={() => onCategorySelect('all')}>
        <div className="text-5xl mb-3">🔍</div>
        <h3 className="font-semibold text-slate-900">All Integrations</h3>
        <p className="text-sm text-slate-500 mt-1">Browse all available integrations</p>
      </Card>
      {INTEGRATION_CATEGORIES.map((cat) => (
        <Card key={cat.value} className="p-6 text-center hover:border-slate-400 transition-colors cursor-pointer" onClick={() => onCategorySelect(cat.value)}>
          <div className="text-5xl mb-3">{cat.icon}</div>
          <h3 className="font-semibold text-slate-900">{cat.label}</h3>
          <p className="text-sm text-slate-500 mt-1">{cat.description}</p>
          <Badge variant="outline" className="mt-2 text-xs">{getIntegrationsByCategory(cat.value).length} integrations</Badge>
        </Card>
      ))}
    </div>
  );
}

function TemplatesView() {
  const templates = [
    { id: 'erp-procurement', name: 'ERP Procurement Suite', description: 'Complete ERP integration for procurement, finance, and inventory', integrations: ['sap-s4hana', 'quickbooks', 'powerbi'], icon: '🏢', difficulty: 'medium', time: '2-4 weeks' },
    { id: 'supplier-onboarding', name: 'Supplier Onboarding Automation', description: 'Automated supplier registration, verification, and onboarding', integrations: ['salesforce', 'slack', 'docusign'], icon: '🤝', difficulty: 'easy', time: '1-2 weeks' },
    { id: 'logistics-tracking', name: 'End-to-End Logistics Tracking', description: 'Real-time shipment tracking across multiple carriers', integrations: ['fedex', 'ups', 'dhl', 'project44'], icon: '🚚', difficulty: 'medium', time: '2-3 weeks' },
    { id: 'spend-analytics', name: 'Advanced Spend Analytics', description: 'Comprehensive spend analysis with Power BI and Tableau', integrations: ['powerbi', 'tableau', 'snowflake'], icon: '📊', difficulty: 'easy', time: '1 week' },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {templates.map((template) => (
        <Card key={template.id} className="p-6 hover:border-slate-400 transition-colors">
          <div className="flex items-start justify-between mb-4">
            <span className="text-4xl">{template.icon}</span>
            <Badge variant="outline" className="text-xs capitalize">{template.difficulty}</Badge>
          </div>
          <h3 className="font-semibold text-slate-900 mb-1">{template.name}</h3>
          <p className="text-sm text-slate-500 mb-4">{template.description}</p>
          <div className="flex flex-wrap gap-1 mb-4">
            {template.integrations.map((id) => <Badge key={id} variant="outline" className="text-[9px]">{id}</Badge>)}
          </div>
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>Setup time: {template.time}</span>
            <Button variant="outline" size="sm">View Template</Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

function IntegrationDetailDialog({
  integration,
  onClose,
  onInstall,
  installed,
}: {
  integration: Integration;
  onClose: () => void;
  onInstall: (i: Integration) => void;
  installed: boolean;
}) {
  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh]">
        <DialogHeader className="flex flex-row items-start justify-between">
          <div className="flex items-center gap-4">
            <span className="text-5xl">{integration.icon}</span>
            <div>
              <DialogTitle>{integration.name}</DialogTitle>
              <DialogDescription>{integration.longDescription}</DialogDescription>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="h-5 w-5" /></Button>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh] p-4 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            {integration.isOfficial && <Badge variant="default"><Crown className="h-3 w-3 mr-1" />Official</Badge>}
            {integration.isVerified && <Badge variant="outline"><Shield className="h-3 w-3 mr-1" />Verified</Badge>}
            {integration.isFeatured && <Badge variant="default"><Sparkles className="h-3 w-3 mr-1" />Featured</Badge>}
            <Badge variant="outline">{getCategoryInfo(integration.category).icon} {getCategoryInfo(integration.category).label}</Badge>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="p-3 bg-slate-50 rounded-lg">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Rating</p>
              <p className="text-2xl font-bold text-slate-900 flex items-center gap-1">
                <Star className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                {integration.rating.toFixed(1)}
              </p>
              <p className="text-sm text-slate-500">{integration.reviewCount} reviews</p>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Installs</p>
              <p className="text-2xl font-bold text-slate-900">{integration.installCount.toLocaleString()}</p>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Version</p>
              <p className="text-2xl font-bold text-slate-900">{integration.version}</p>
              <p className="text-sm text-slate-500">Updated {format(new Date(integration.updatedAt), 'MMM d, yyyy')}</p>
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 mb-3">Key Features</h4>
            <div className="flex flex-wrap gap-2">
              {integration.features.map((feature) => (
                <Badge key={feature} variant="outline" className="text-xs"><CheckCircle className="h-2.5 w-2.5 mr-1" />{feature}</Badge>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 mb-3">Requirements</h4>
            <div className="space-y-2">
              {integration.requirements.map((req) => (
                <div key={req.type + req.name} className="flex items-center gap-2 p-2 bg-slate-50 rounded">
                  <Badge variant={req.required ? 'default' : 'outline'} className="text-xs">{req.required ? 'Required' : 'Optional'}</Badge>
                  <span className="font-medium">{req.name}</span>
                  <span className="text-slate-600">{req.description}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 mb-3">Pricing</h4>
            <div className="space-y-2">
              {integration.pricing.tiers?.map((tier) => (
                <Card key={tier.name} className={tier.popular ? 'border-purple-500' : ''}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{tier.name}</span>
                          {tier.popular && <Badge variant="default" className="text-xs">Popular</Badge>}
                        </div>
                        <p className="text-sm text-slate-500 mt-1">{tier.features.join(', ')}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-bold">{tier.price === 0 ? 'Free' : `$${tier.price}/${integration.pricing.billingPeriod === 'yearly' ? 'yr' : 'mo'}`}</p>
                        <p className="text-xs text-slate-500">{Object.entries(tier.limits).map(([k, v]) => `${k}: ${v === -1 ? 'Unlimited' : v.toLocaleString()}`).join(' · ')}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 mb-3">Documentation & Support</h4>
            <div className="flex flex-wrap gap-2">
              {integration.documentation.map((doc) => (
                <Button key={doc.url} variant="outline" size="sm" asChild onClick={() => window.open(doc.url, '_blank')}>
                  <ExternalLink className="h-3.5 w-3.5 mr-1" /> {doc.title}
                </Button>
              ))}
            </div>
            <p className="text-sm text-slate-500 mt-2">Support: {integration.support.email} · {integration.support.responseTime} response · {integration.support.supportHours}</p>
          </div>
        </ScrollArea>

        <DialogFooter className="border-t border-slate-200">
          {installed ? (
            <Button variant="outline" onClick={onClose} className="flex-1">Already Installed</Button>
          ) : (
            <Button onClick={() => onInstall(integration)} className="flex-1" leftIcon={<Plus className="h-4 w-4" />}>
              Install Integration
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InstallConfirmDialog({
  integration,
  onClose,
  onConfirm,
}: {
  integration: Integration;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Confirm Installation</DialogTitle>
          <DialogDescription>Install {integration.name} ({integration.pricing.model === 'free' ? 'Free' : `Paid - ${integration.pricing.price}/${integration.pricing.billingPeriod}`})?</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={onConfirm} leftIcon={<Plus className="h-4 w-4" />}>
            Confirm Install
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}