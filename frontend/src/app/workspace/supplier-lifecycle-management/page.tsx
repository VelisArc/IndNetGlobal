'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Users,
  TrendingUp,
  AlertTriangle,
  Lightbulb,
  Zap,
  Settings,
  Plus,
  Play,
  Eye,
  Download,
  RefreshCw,
  DollarSign,
  Shield,
  Target,
  BarChart2,
  FileText,
  Handshake,
  ArrowUpRight,
  ArrowDownRight,
  Filter,
  Search,
  ChevronDown,
  ChevronUp,
  MoreVertical,
  Star,
  Flag,
  Clock,
  Calendar,
  Percent,
  Building2,
  Award,
  Zap as ZapIcon,
  Heart,
  Brain,
  Link2,
  ArrowRight,
  ArrowLeft,
  Package,
  Truck,
  CheckCircle,
  AlertCircle,
  XCircle,
  Clock as ClockIcon,
  ChevronRight,
  ChevronLeft,
  Home,
  Building,
  Briefcase,
  Handshake as HandshakeIcon,
  Trash2,
  Edit,
  Copy,
  Mail,
  Phone,
  MapPin,
  Globe,
  CreditCard,
  ShieldCheck,
  Activity,
  GitBranch,
  Layers,
  Network,
  Share2,
  ArrowUp,
  ArrowDown,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPut, apiDelete, apiPatch, apiErrorMessage } from '@/lib/api';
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
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';

const STAGE_COLORS: Record<string, string> = {
  identified: 'bg-gray-100 text-gray-800',
  qualified: 'bg-blue-100 text-blue-800',
  onboarding: 'bg-yellow-100 text-yellow-800',
  active: 'bg-green-100 text-green-800',
  strategic: 'bg-purple-100 text-purple-800',
  preferred: 'bg-indigo-100 text-indigo-800',
  under_review: 'bg-orange-100 text-orange-800',
  probation: 'bg-red-100 text-red-800',
  phasing_out: 'bg-amber-100 text-amber-800',
  exited: 'bg-gray-100 text-gray-600',
  blocked: 'bg-red-100 text-red-800',
};

const STAGE_ICONS: Record<string, React.ReactNode> = {
  identified: <Search className="h-4 w-4" />,
  qualified: <CheckCircle className="h-4 w-4" />,
  onboarding: <Package className="h-4 w-4" />,
  active: <Activity className="h-4 w-4" />,
  strategic: <Star className="h-4 w-4" />,
  preferred: <Award className="h-4 w-4" />,
  under_review: <AlertCircle className="h-4 w-4" />,
  probation: <AlertTriangle className="h-4 w-4" />,
  phasing_out: <ArrowDown className="h-4 w-4" />,
  exited: <XCircle className="h-4 w-4" />,
  blocked: <Shield className="h-4 w-4" />,
};

const STAGE_ORDER = [
  'identified', 'qualified', 'onboarding', 'active', 
  'preferred', 'strategic', 'under_review', 'probation', 
  'phasing_out', 'exited', 'blocked'
];

const TIER_COLORS: Record<string, string> = {
  tier_1: 'bg-red-100 text-red-800',
  tier_2: 'bg-orange-100 text-orange-800',
  tier_3: 'bg-yellow-100 text-yellow-800',
  strategic: 'bg-purple-100 text-purple-800',
  critical: 'bg-red-100 text-red-800',
  non_critical: 'bg-gray-100 text-gray-800',
};

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  inactive: 'bg-gray-100 text-gray-800',
  suspended: 'bg-red-100 text-red-800',
  pending_approval: 'bg-yellow-100 text-yellow-800',
  rejected: 'bg-red-100 text-red-800',
  archived: 'bg-gray-100 text-gray-600',
};

const tabs = [
  { id: 'overview', label: 'Overview', icon: BarChart2 },
  { id: 'lifecycle', label: 'Lifecycle', icon: GitBranch },
  { id: 'qualification', label: 'Qualification', icon: ShieldCheck },
  { id: 'onboarding', label: 'Onboarding', icon: Package },
  { id: 'performance', label: 'Performance', icon: TrendingUp },
  { id: 'development', label: 'Development', icon: Brain },
  { id: 'relationship', label: 'Relationship', icon: HandshakeIcon },
  { id: 'risk', label: 'Risk', icon: AlertTriangle },
  { id: 'segmentation', label: 'Segmentation', icon: Layers },
  { id: 'contracts', label: 'Contracts', icon: FileText },
  { id: 'exit', label: 'Exit Management', icon: ArrowRight },
];

interface SupplierLifecycle {
  id: string;
  organizationId: string;
  supplierId: string;
  supplierName: string;
  stage: string;
  status: string;
  tier?: string;
  category?: string;
  classification?: any;
  contactInfo?: any;
  financialProfile?: any;
  operationalProfile?: any;
  identifiedData?: any;
  qualificationData?: any;
  onboardingData?: any;
  activeData?: any;
  strategicData?: any;
  phasingOutData?: any;
  exitData?: any;
  kpis?: any;
  scorecardHistory?: any[];
  riskProfile?: any;
  complianceStatus?: any;
  relationshipManagerId?: string;
  executiveSponsorId?: string;
  stakeholderMap?: any[];
  communicationPlan?: any;
  developmentPlan?: any;
  innovationProgram?: any;
  contractSummary?: any;
  governance?: any;
  metadata?: any;
  customFields?: any;
  createdAt: string;
  updatedAt: string;
  qualifications?: any[];
  onboarding?: any[];
  performances?: any[];
  developments?: any[];
  relationships?: any[];
  risks?: any[];
  segmentations?: any[];
  contracts?: any[];
  exits?: any[];
}

interface DashboardStats {
  totalSuppliers: number;
  stageDistribution: Record<string, number>;
  tierDistribution: Record<string, number>;
  totalSpend: number;
  avgPerformance: number;
  avgRisk: number;
  activeQualifications: number;
  activeOnboarding: number;
  activeDevelopments: number;
  openRisks: number;
  activeExits: number;
  suppliersByStage: Array<{ stage: string; count: number }>;
  suppliersByTier: Array<{ tier: string; count: number }>;
  topSuppliersBySpend: Array<{ id: string; name: string; spend: number; stage: string; tier?: string }>;
  atRiskSuppliers: Array<{ id: string; name: string; riskScore: number; stage: string }>;
}

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
};

const formatNumber = (value: number) => {
  return new Intl.NumberFormat('en-IN').format(value);
};

const getStageProgress = (stage: string): number => {
  const index = STAGE_ORDER.indexOf(stage);
  if (index === -1) return 0;
  // Normalize to 0-100 based on key stages
  const keyStages = ['identified', 'qualified', 'onboarding', 'active', 'preferred', 'strategic'];
  const keyIndex = keyStages.indexOf(stage);
  if (keyIndex !== -1) {
    return ((keyIndex + 1) / keyStages.length) * 100;
  }
  return ((index + 1) / STAGE_ORDER.length) * 100;
};

export default function SupplierLifecycleManagementPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [lifecycles, setLifecycles] = useState<SupplierLifecycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selectedLifecycle, setSelectedLifecycle] = useState<SupplierLifecycle | null>(null);
  const [advanceStageOpen, setAdvanceStageOpen] = useState(false);
  const [advanceStageData, setAdvanceStageData] = useState<{ lifecycleId: string; currentStage: string; targetStage?: string } | null>(null);

  const fetchDashboard = useCallback(async () => {
    try {
      const data = await apiGet<DashboardStats>('/private/supplier-lifecycle-management/lifecycles/dashboard');
      setStats(data);
    } catch (error) {
      console.error('Failed to load dashboard:', error);
    }
  }, []);

  const fetchLifecycles = useCallback(async () => {
    try {
      const data = await apiGet<{ data: SupplierLifecycle[]; total: number }>(
        '/private/supplier-lifecycle-management/lifecycles',
        { page: 1, page_size: 100 }
      );
      setLifecycles(data.data || []);
    } catch (error) {
      console.error('Failed to load lifecycles:', error);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setLoading(true);
    try {
      await Promise.all([fetchDashboard(), fetchLifecycles()]);
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAdvanceStage = async (lifecycleId: string, targetStage: string, reason: string) => {
    setActionLoading('advanceStage');
    try {
      await apiPatch(`/private/supplier-lifecycle-management/lifecycles/${lifecycleId}/advance-stage`, {
        targetStage,
        reason,
      });
      toast.success('Stage advanced successfully');
      setAdvanceStageOpen(false);
      setAdvanceStageData(null);
      loadAllData();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to advance stage'));
    } finally {
      setActionLoading(null);
    }
  };

  const openAdvanceStage = (lifecycle: SupplierLifecycle) => {
    setSelectedLifecycle(lifecycle);
    setAdvanceStageData({ lifecycleId: lifecycle.id, currentStage: lifecycle.stage, targetStage: '' });
    setAdvanceStageOpen(true);
  };

  const getValidNextStages = (currentStage: string): string[] => {
    const transitions: Record<string, string[]> = {
      identified: ['qualified', 'blocked'],
      qualified: ['onboarding', 'blocked', 'identified'],
      onboarding: ['active', 'qualified', 'blocked'],
      active: ['strategic', 'preferred', 'under_review', 'probation', 'phasing_out'],
      strategic: ['active', 'preferred', 'under_review', 'phasing_out'],
      preferred: ['active', 'strategic', 'under_review', 'phasing_out'],
      under_review: ['active', 'probation', 'phasing_out', 'blocked'],
      probation: ['active', 'phasing_out', 'blocked'],
      phasing_out: ['exited', 'active'],
      exited: [],
      blocked: ['identified', 'exited'],
    };
    return transitions[currentStage] || [];
  };

  const renderOverview = () => (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Suppliers</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.totalSuppliers || 0}</div>
            <p className="text-xs text-muted-foreground">Active suppliers</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Spend</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(stats?.totalSpend || 0)}</div>
            <p className="text-xs text-muted-foreground">YTD across all suppliers</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Performance</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{(stats?.avgPerformance || 0).toFixed(1)}%</div>
            <p className="text-xs text-muted-foreground">Overall score</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Risk Score</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">{(stats?.avgRisk || 0).toFixed(1)}</div>
            <p className="text-xs text-muted-foreground">Out of 100</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Qualifications</CardTitle>
            <ShieldCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.activeQualifications || 0}</div>
            <p className="text-xs text-muted-foreground">In progress</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Onboarding</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.activeOnboarding || 0}</div>
            <p className="text-xs text-muted-foreground">In progress</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Development</CardTitle>
            <Brain className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.activeDevelopments || 0}</div>
            <p className="text-xs text-muted-foreground">Plans in progress</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Open Risks</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{stats?.openRisks || 0}</div>
            <p className="text-xs text-muted-foreground">Requiring attention</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Supplier Stage Distribution</CardTitle>
            <CardDescription>Suppliers across lifecycle stages</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats?.suppliersByStage?.map((item) => (
                <div key={item.stage} className="flex items-center justify-between p-3 rounded-lg border border-border">
                  <div className="flex items-center gap-3">
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${STAGE_COLORS[item.stage] || 'bg-gray-100'}`}>
                      {STAGE_ICONS[item.stage] || <Users className="h-4 w-4" />}
                    </div>
                    <span className="font-medium capitalize">{item.stage.replace(/_/g, ' ')}</span>
                  </div>
                  <Badge className={STAGE_COLORS[item.stage] || 'bg-gray-100 text-gray-800'}>{item.count}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Supplier Tier Distribution</CardTitle>
            <CardDescription>Suppliers by strategic tier</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats?.suppliersByTier?.map((item) => (
                <div key={item.tier} className="flex items-center justify-between p-3 rounded-lg border border-border">
                  <div className="flex items-center gap-3">
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TIER_COLORS[item.tier] || 'bg-gray-100'}`}>
                      <Layers className="h-4 w-4" />
                    </div>
                    <span className="font-medium capitalize">{item.tier?.replace(/_/g, ' ') || 'Unclassified'}</span>
                  </div>
                  <Badge className={TIER_COLORS[item.tier] || 'bg-gray-100 text-gray-800'}>{item.count}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Top Suppliers by Spend</CardTitle>
            <CardDescription>Highest spending suppliers</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats?.topSuppliersBySpend?.slice(0, 5).map((supplier) => (
                <div key={supplier.id} className="flex items-center justify-between p-3 rounded-lg border border-border">
                  <div className="flex items-center gap-3">
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${STAGE_COLORS[supplier.stage] || 'bg-gray-100'}`}>
                      {STAGE_ICONS[supplier.stage] || <Building2 className="h-4 w-4" />}
                    </div>
                    <div>
                      <p className="font-medium">{supplier.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {supplier.stage} • {supplier.tier || 'No tier'}
                      </p>
                    </div>
                  </div>
                  <span className="font-semibold">{formatCurrency(supplier.spend)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>At-Risk Suppliers</CardTitle>
            <CardDescription>Suppliers with high risk scores</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats?.atRiskSuppliers?.slice(0, 5).map((supplier) => (
                <div key={supplier.id} className="flex items-center justify-between p-3 rounded-lg border border-border">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-red-100 text-red-600 rounded-lg">
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="font-medium">{supplier.name}</p>
                      <p className="text-xs text-muted-foreground">Stage: {supplier.stage}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className="bg-red-100 text-red-800">Risk: {supplier.riskScore}</Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Common supplier lifecycle actions</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" leftIcon={<Plus className="h-4 w-4" />} onClick={() => toast.info('Create lifecycle functionality coming soon')}>
              Add Supplier
            </Button>
            <Button variant="outline" leftIcon={<ShieldCheck className="h-4 w-4" />} onClick={() => toast.info('Qualification functionality coming soon')}>
              Start Qualification
            </Button>
            <Button variant="outline" leftIcon={<Package className="h-4 w-4" />} onClick={() => toast.info('Onboarding functionality coming soon')}>
              Start Onboarding
            </Button>
            <Button variant="outline" leftIcon={<TrendingUp className="h-4 w-4" />} onClick={() => toast.info('Performance review functionality coming soon')}>
              Create Performance Review
            </Button>
            <Button variant="outline" leftIcon={<Brain className="h-4 w-4" />} onClick={() => toast.info('Development plan functionality coming soon')}>
              Create Development Plan
            </Button>
            <Button variant="outline" leftIcon={<AlertTriangle className="h-4 w-4" />} onClick={() => toast.info('Risk assessment functionality coming soon')}>
              Assess Risk
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const renderLifecycle = () => (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h3 className="text-lg font-semibold">Supplier Lifecycles</h3>
        <div className="flex items-center gap-2">
          <Input placeholder="Search suppliers..." className="w-64" />
          <Select>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All Stages" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Stages</SelectItem>
              {STAGE_ORDER.map(stage => <SelectItem key={stage} value={stage}>{stage.replace(/_/g, ' ')}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All Tiers" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Tiers</SelectItem>
              <SelectItem value="tier_1">Tier 1</SelectItem>
              <SelectItem value="tier_2">Tier 2</SelectItem>
              <SelectItem value="tier_3">Tier 3</SelectItem>
              <SelectItem value="strategic">Strategic</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : lifecycles.length === 0 ? (
        <EmptyState icon={<Users className="h-12 w-12 text-muted-foreground" />} title="No suppliers yet" description="Add suppliers to start managing their lifecycle" />
      ) : (
        <div className="space-y-2">
          {lifecycles.map((lifecycle) => (
            <Card key={lifecycle.id} className="p-4 hover:shadow-md transition-shadow">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ${STAGE_COLORS[lifecycle.stage] || 'bg-gray-100'}`}>
                    {STAGE_ICONS[lifecycle.stage] || <Users className="h-5 w-5" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{lifecycle.supplierName}</span>
                      <Badge className={STAGE_COLORS[lifecycle.stage]}>{lifecycle.stage.replace(/_/g, ' ')}</Badge>
                      <Badge className={TIER_COLORS[lifecycle.tier || '']}>{lifecycle.tier || 'No Tier'}</Badge>
                      <Badge className={STATUS_COLORS[lifecycle.status]}>{lifecycle.status}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {lifecycle.category || 'No category'} • {lifecycle.supplierId?.slice(0, 8)}...
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="w-40 hidden sm:block">
                    <Progress value={getStageProgress(lifecycle.stage)} className="h-2" />
                    <p className="text-xs text-muted-foreground mt-1">Lifecycle Progress: {getStageProgress(lifecycle.stage).toFixed(0)}%</p>
                  </div>
                  <div className="text-right hidden sm:block">
                    <p className="font-semibold">{formatCurrency(lifecycle.activeData?.spendYTD || 0)}</p>
                    <p className="text-xs text-muted-foreground">YTD Spend</p>
                  </div>
                  <div className="text-right hidden sm:block">
                    <p className="font-semibold">{(lifecycle.kpis?.overallScore || 0).toFixed(1)}%</p>
                    <p className="text-xs text-muted-foreground">Performance</p>
                  </div>
                  <div className="text-right hidden sm:block">
                    <p className="font-semibold text-orange-600">{lifecycle.riskProfile?.riskScore || 0}</p>
                    <p className="text-xs text-muted-foreground">Risk Score</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setSelectedLifecycle(lifecycle)}>
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => openAdvanceStage(lifecycle)}>
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-3 border-t">
                <div>
                  <p className="text-xs text-muted-foreground">LTD Spend</p>
                  <p className="font-medium">{formatCurrency(lifecycle.activeData?.spendLTD || 0)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Orders</p>
                  <p className="font-medium">{lifecycle.activeData?.orderCount || 0}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">OTD Rate</p>
                  <p className="font-medium text-green-600">{(lifecycle.activeData?.onTimeDeliveryRate || 0).toFixed(1)}%</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Quality</p>
                  <p className="font-medium">{(lifecycle.activeData?.qualityScore || 0).toFixed(1)}%</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  const renderQualification = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Supplier Qualifications</h3>
      {lifecycles.length === 0 ? (
        <EmptyState icon={<ShieldCheck className="h-8 w-8 text-muted-foreground" />} title="No suppliers" description="Add suppliers to manage qualifications" />
      ) : (
        <div className="space-y-3">
          {lifecycles.flatMap(l => l.qualifications?.map((q: any) => ({ ...q, supplierName: l.supplierName, supplierId: l.id })) || []).slice(0, 20).map((qual) => (
            <Card key={qual.id} hover className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${qual.status === 'qualified' ? 'bg-green-100' : qual.status === 'rejected' ? 'bg-red-100' : 'bg-yellow-100'}`}>
                    <ShieldCheck className="h-5 w-5" style={{ color: qual.status === 'qualified' ? 'green' : qual.status === 'rejected' ? 'red' : 'orange' }} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{qual.name}</span>
                      <Badge variant="secondary">{qual.supplierName}</Badge>
                      <Badge className={qual.status === 'qualified' ? 'bg-green-100 text-green-800' : qual.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'}>
                        {qual.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">Type: {qual.type?.replace(/_/g, ' ')} • Score: {qual.questionnaire?.percentageScore?.toFixed(1) || 'N/A'}%</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {qual.expiryDate && (
                    <Badge variant="secondary">
                      <Calendar className="h-3 w-3 mr-1" /> Expires: {new Date(qual.expiryDate).toLocaleDateString()}
                    </Badge>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  const renderOnboarding = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Supplier Onboarding</h3>
      {lifecycles.length === 0 ? (
        <EmptyState icon={<Package className="h-8 w-8 text-muted-foreground" />} title="No suppliers" description="Add suppliers to manage onboarding" />
      ) : (
        <div className="space-y-3">
          {lifecycles.flatMap(l => l.onboarding?.map((o: any) => ({ ...o, supplierName: l.supplierName, supplierId: l.id })) || []).slice(0, 20).map((onb) => (
            <Card key={onb.id} hover className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${onb.status === 'completed' ? 'bg-green-100' : onb.status === 'cancelled' ? 'bg-red-100' : 'bg-blue-100'}`}>
                    <Package className="h-5 w-5" style={{ color: onb.status === 'completed' ? 'green' : onb.status === 'cancelled' ? 'red' : 'blue' }} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{onb.name}</span>
                      <Badge variant="secondary">{onb.supplierName}</Badge>
                      <Badge className={onb.status === 'completed' ? 'bg-green-100 text-green-800' : onb.status === 'cancelled' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'}>
                        {onb.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">Phase: {onb.currentPhase?.replace(/_/g, ' ')} • Progress: {(onb.onboardingPlan?.[onb.currentPhase]?.progress || 0).toFixed(0)}%</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {onb.plannedEndDate && (
                    <Badge variant="secondary">
                      <Calendar className="h-3 w-3 mr-1" /> Target: {new Date(onb.plannedEndDate).toLocaleDateString()}
                    </Badge>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  const renderPerformance = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Supplier Performance Reviews</h3>
      {lifecycles.length === 0 ? (
        <EmptyState icon={<TrendingUp className="h-8 w-8 text-muted-foreground" />} title="No suppliers" description="Add suppliers to track performance" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Supplier</TableHead>
              <TableHead>Review Period</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Overall Score</TableHead>
              <TableHead>Delivery</TableHead>
              <TableHead>Quality</TableHead>
              <TableHead>Cost</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lifecycles.flatMap(l => l.performances?.map((p: any) => ({ ...p, supplierName: l.supplierName })) || []).slice(0, 20).map((perf) => (
              <TableRow key={perf.id}>
                <TableCell className="font-medium">{perf.supplierName}</TableCell>
                <TableCell>{perf.reviewPeriod}</TableCell>
                <TableCell><Badge variant="secondary">{perf.reviewType?.replace(/_/g, ' ')}</Badge></TableCell>
                <TableCell className="font-bold">{(perf.scores?.overall || 0).toFixed(1)}%</TableCell>
                <TableCell>{(perf.scores?.delivery || 0).toFixed(1)}%</TableCell>
                <TableCell>{(perf.scores?.quality || 0).toFixed(1)}%</TableCell>
                <TableCell>{(perf.scores?.cost || 0).toFixed(1)}%</TableCell>
                <TableCell><Badge className={perf.status === 'finalized' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}>{perf.status}</Badge></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderDevelopment = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Supplier Development Plans</h3>
      {lifecycles.length === 0 ? (
        <EmptyState icon={<Brain className="h-8 w-8 text-muted-foreground" />} title="No suppliers" description="Add suppliers to create development plans" />
      ) : (
        <div className="space-y-3">
          {lifecycles.flatMap(l => l.developments?.map((d: any) => ({ ...d, supplierName: l.supplierName })) || []).slice(0, 20).map((dev) => (
            <Card key={dev.id} hover className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${dev.status === 'completed' ? 'bg-green-100' : dev.status === 'active' ? 'bg-blue-100' : 'bg-yellow-100'}`}>
                    <Brain className="h-5 w-5" style={{ color: dev.status === 'completed' ? 'green' : dev.status === 'active' ? 'blue' : 'orange' }} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{dev.name}</span>
                      <Badge variant="secondary">{dev.supplierName}</Badge>
                      <Badge className={dev.status === 'completed' ? 'bg-green-100 text-green-800' : dev.status === 'active' ? 'bg-blue-100 text-blue-800' : 'bg-yellow-100 text-yellow-800'}>
                        {dev.status.replace(/_/g, ' ')}
                      </Badge>
                      <Badge variant="secondary">{dev.type?.replace(/_/g, ' ')}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">Progress: {dev.progressPercentage.toFixed(0)}% • Budget: {formatCurrency(dev.budget)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Progress value={dev.progressPercentage} className="w-40 h-2" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  const renderRelationship = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Supplier Relationships</h3>
      {lifecycles.length === 0 ? (
        <EmptyState icon={<HandshakeIcon className="h-8 w-8 text-muted-foreground" />} title="No suppliers" description="Add suppliers to manage relationships" />
      ) : (
        <div className="space-y-3">
          {lifecycles.flatMap(l => l.relationships?.map((r: any) => ({ ...r, supplierName: l.supplierName })) || []).slice(0, 20).map((rel) => (
            <Card key={rel.id} hover className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${rel.type === 'strategic' ? 'bg-purple-100' : rel.type === 'partnership' ? 'bg-indigo-100' : 'bg-blue-100'}`}>
                    <HandshakeIcon className="h-5 w-5" style={{ color: rel.type === 'strategic' ? 'purple' : rel.type === 'partnership' ? 'indigo' : 'blue' }} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{rel.supplierName}</Badge>
                      <Badge className={rel.type === 'strategic' ? 'bg-purple-100 text-purple-800' : rel.type === 'partnership' ? 'bg-indigo-100 text-indigo-800' : 'bg-blue-100 text-blue-800'}>
                        {rel.type.replace(/_/g, ' ')}
                      </Badge>
                      <Badge className={rel.engagementLevel === 'high' || rel.engagementLevel === 'executive' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}>
                        {rel.engagementLevel}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">Status: {rel.status} • Health: {(rel.healthIndicators?.trustScore || 0).toFixed(0)}%</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {rel.nextQBR && (
                    <Badge variant="secondary">
                      <Calendar className="h-3 w-3 mr-1" /> Next QBR: {new Date(rel.nextQBR).toLocaleDateString()}
                    </Badge>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  const renderRisk = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Supplier Risks</h3>
      {lifecycles.length === 0 ? (
        <EmptyState icon={<AlertTriangle className="h-8 w-8 text-muted-foreground" />} title="No suppliers" description="Add suppliers to assess risks" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Supplier</TableHead>
              <TableHead>Risk</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Probability</TableHead>
              <TableHead>Impact</TableHead>
              <TableHead>Score</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Owner</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lifecycles.flatMap(l => l.risks?.map((r: any) => ({ ...r, supplierName: l.supplierName })) || []).slice(0, 30).map((risk) => (
              <TableRow key={risk.id}>
                <TableCell className="font-medium">{risk.supplierName}</TableCell>
                <TableCell className="max-w-xs truncate">{risk.title}</TableCell>
                <TableCell><Badge variant="secondary">{risk.category?.replace(/_/g, ' ')}</Badge></TableCell>
                <TableCell>{risk.probability}</TableCell>
                <TableCell>{risk.impact}</TableCell>
                <TableCell className="font-bold text-red-600">{risk.riskScore}</TableCell>
                <TableCell><Badge className={risk.status === 'mitigating' ? 'bg-blue-100 text-blue-800' : risk.status === 'monitoring' ? 'bg-yellow-100 text-yellow-800' : risk.status === 'closed' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}>{risk.status}</Badge></TableCell>
                <TableCell>{risk.ownerId?.slice(0, 8) || 'Unassigned'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderSegmentation = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Supplier Segmentation</h3>
      {lifecycles.length === 0 ? (
        <EmptyState icon={<Layers className="h-8 w-8 text-muted-foreground" />} title="No suppliers" description="Add suppliers to segment them" />
      ) : (
        <div className="space-y-3">
          {lifecycles.flatMap(l => l.segmentations?.map((s: any) => ({ ...s, supplierName: l.supplierName })) || []).slice(0, 20).map((seg) => (
            <Card key={seg.id} hover className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${seg.segment?.name === 'strategic' ? 'bg-purple-100' : seg.segment?.name === 'leverage' ? 'bg-blue-100' : seg.segment?.name === 'bottleneck' ? 'bg-orange-100' : 'bg-green-100'}`}>
                    <Layers className="h-5 w-5" style={{ color: seg.segment?.name === 'strategic' ? 'purple' : seg.segment?.name === 'leverage' ? 'blue' : seg.segment?.name === 'bottleneck' ? 'orange' : 'green' }} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{seg.supplierName}</Badge>
                      <Badge className={seg.model === 'kraljic' ? 'bg-purple-100 text-purple-800' : 'bg-gray-100 text-gray-800'}>
                        {seg.model?.toUpperCase()}
                      </Badge>
                      <Badge className={seg.segment?.name === 'strategic' ? 'bg-purple-100 text-purple-800' : seg.segment?.name === 'leverage' ? 'bg-blue-100 text-blue-800' : seg.segment?.name === 'bottleneck' ? 'bg-orange-100 text-orange-800' : 'bg-green-100 text-green-800'}>
                        {seg.segment?.name?.toUpperCase()}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">Strategy: {seg.managementStrategy?.engagementModel || 'N/A'}</p>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  const renderContracts = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Supplier Contracts</h3>
      {lifecycles.length === 0 ? (
        <EmptyState icon={<FileText className="h-8 w-8 text-muted-foreground" />} title="No suppliers" description="Add suppliers to manage contracts" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Supplier</TableHead>
              <TableHead>Contract</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Value</TableHead>
              <TableHead>Start Date</TableHead>
              <TableHead>End Date</TableHead>
              <TableHead>Renewal</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lifecycles.flatMap(l => l.contracts?.map((c: any) => ({ ...c, supplierName: l.supplierName })) || []).slice(0, 30).map((contract) => (
              <TableRow key={contract.id}>
                <TableCell className="font-medium">{contract.supplierName}</TableCell>
                <TableCell className="max-w-xs truncate">{contract.name}</TableCell>
                <TableCell><Badge variant="secondary">{contract.type?.replace(/_/g, ' ')}</Badge></TableCell>
                <TableCell><Badge className={contract.status === 'active' ? 'bg-green-100 text-green-800' : contract.status === 'expiring' ? 'bg-yellow-100 text-yellow-800' : contract.status === 'expired' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-800'}>{contract.status}</Badge></TableCell>
                <TableCell>{formatCurrency(contract.totalValue)}</TableCell>
                <TableCell>{contract.startDate ? new Date(contract.startDate).toLocaleDateString() : 'N/A'}</TableCell>
                <TableCell className={contract.endDate && new Date(contract.endDate) < new Date() ? 'text-red-600' : ''}>{contract.endDate ? new Date(contract.endDate).toLocaleDateString() : 'N/A'}</TableCell>
                <TableCell>{contract.autoRenewal?.enabled ? 'Auto' : 'Manual'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderExit = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Exit Management</h3>
      {lifecycles.length === 0 ? (
        <EmptyState icon={<ArrowRight className="h-8 w-8 text-muted-foreground" />} title="No suppliers" description="Add suppliers to manage exits" />
      ) : (
        <div className="space-y-3">
          {lifecycles.flatMap(l => l.exits?.map((e: any) => ({ ...e, supplierName: l.supplierName })) || []).slice(0, 20).map((exit) => (
            <Card key={exit.id} hover className="p-4 border-l-4 border-red-500">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center bg-red-100 text-red-600 rounded-lg">
                    <ArrowRight className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{exit.name}</span>
                      <Badge variant="secondary">{exit.supplierName}</Badge>
                      <Badge className={exit.status === 'completed' ? 'bg-green-100 text-green-800' : exit.status === 'cancelled' ? 'bg-gray-100 text-gray-800' : 'bg-red-100 text-red-800'}>
                        {exit.status.replace(/_/g, ' ')}
                      </Badge>
                      <Badge variant="secondary">{exit.reason?.replace(/_/g, ' ')}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">Phase: {exit.currentPhase?.replace(/_/g, ' ')} • Target: {exit.plannedExitDate ? new Date(exit.plannedExitDate).toLocaleDateString() : 'TBD'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{exit.exitType}</Badge>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Supplier Lifecycle Management</h1>
          <p className="text-muted-foreground">
            Manage complete supplier lifecycle from identification to exit
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={loadAllData} disabled={loading}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </Button>
        </div>
      </div>

      <Toaster position="top-right" />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-11">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          {renderOverview()}
        </TabsContent>

        <TabsContent value="lifecycle" className="mt-4">
          {renderLifecycle()}
        </TabsContent>

        <TabsContent value="qualification" className="mt-4">
          {renderQualification()}
        </TabsContent>

        <TabsContent value="onboarding" className="mt-4">
          {renderOnboarding()}
        </TabsContent>

        <TabsContent value="performance" className="mt-4">
          {renderPerformance()}
        </TabsContent>

        <TabsContent value="development" className="mt-4">
          {renderDevelopment()}
        </TabsContent>

        <TabsContent value="relationship" className="mt-4">
          {renderRelationship()}
        </TabsContent>

        <TabsContent value="risk" className="mt-4">
          {renderRisk()}
        </TabsContent>

        <TabsContent value="segmentation" className="mt-4">
          {renderSegmentation()}
        </TabsContent>

        <TabsContent value="contracts" className="mt-4">
          {renderContracts()}
        </TabsContent>

        <TabsContent value="exit" className="mt-4">
          {renderExit()}
        </TabsContent>
      </Tabs>

      {/* Advance Stage Modal */}
      {advanceStageOpen && advanceStageData && (
        <Modal open={advanceStageOpen} onOpenChange={setAdvanceStageOpen}>
          <ModalContent className="max-w-md">
            <ModalHeader>
              <ModalTitle>Advance Supplier Stage</ModalTitle>
              <ModalDescription>Move supplier to the next lifecycle stage</ModalDescription>
            </ModalHeader>
            <div className="grid gap-4 py-4">
              <div>
                <label className="text-sm font-medium">Current Stage</label>
                <Badge className={STAGE_COLORS[advanceStageData.currentStage] || 'bg-gray-100 text-gray-800'}>
                  {advanceStageData.currentStage.replace(/_/g, ' ')}
                </Badge>
              </div>
              <div>
                <label className="text-sm font-medium">Target Stage</label>
                <Select onValueChange={(v) => setAdvanceStageData({...advanceStageData!, targetStage: v})}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select target stage" />
                  </SelectTrigger>
                  <SelectContent>
                    {getValidNextStages(advanceStageData.currentStage).map(stage => (
                      <SelectItem key={stage} value={stage}>{stage.replace(/_/g, ' ')}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium">Reason</label>
                <Textarea placeholder="Reason for stage advancement" rows={3} />
              </div>
            </div>
            <ModalFooter>
              <Button variant="outline" onClick={() => { setAdvanceStageOpen(false); setAdvanceStageData(null); }}>Cancel</Button>
              <Button onClick={() => handleAdvanceStage(advanceStageData.lifecycleId, advanceStageData.targetStage || '', 'Reason')} disabled={actionLoading === 'advanceStage' || !advanceStageData.targetStage}>
                {actionLoading === 'advanceStage' ? 'Advancing...' : 'Advance Stage'}
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}

      {/* Supplier Detail Modal */}
      {selectedLifecycle && (
        <Modal open={!!selectedLifecycle} onOpenChange={() => setSelectedLifecycle(null)}>
          <ModalContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
            <ModalHeader>
              <ModalTitle>{selectedLifecycle.supplierName}</ModalTitle>
              <ModalDescription>Supplier ID: {selectedLifecycle.supplierId}</ModalDescription>
            </ModalHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-4 md:grid-cols-3">
                <Card>
                  <CardHeader>
                    <CardTitle>Lifecycle Stage</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-3">
                      <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-xl ${STAGE_COLORS[selectedLifecycle.stage] || 'bg-gray-100'}`}>
                        {STAGE_ICONS[selectedLifecycle.stage] || <Users className="h-8 w-8" />}
                      </div>
                      <div>
                        <p className="text-2xl font-bold capitalize">{selectedLifecycle.stage.replace(/_/g, ' ')}</p>
                        <p className="text-sm text-muted-foreground">Tier: {selectedLifecycle.tier || 'Unclassified'}</p>
                        <Progress value={getStageProgress(selectedLifecycle.stage)} className="mt-2 h-2" />
                        <p className="text-xs text-muted-foreground mt-1">{getStageProgress(selectedLifecycle.stage).toFixed(0)}% through lifecycle</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Key Metrics</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex justify-between">
                      <span>YTD Spend</span>
                      <span className="font-semibold">{formatCurrency(selectedLifecycle.activeData?.spendYTD || 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>LTD Spend</span>
                      <span className="font-semibold">{formatCurrency(selectedLifecycle.activeData?.spendLTD || 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Orders</span>
                      <span className="font-semibold">{selectedLifecycle.activeData?.orderCount || 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>OTD Rate</span>
                      <span className="font-semibold text-green-600">{(selectedLifecycle.activeData?.onTimeDeliveryRate || 0).toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Quality Score</span>
                      <span className="font-semibold">{(selectedLifecycle.activeData?.qualityScore || 0).toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Risk Score</span>
                      <span className="font-semibold text-orange-600">{selectedLifecycle.riskProfile?.riskScore || 0}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Performance</span>
                      <span className="font-semibold">{(selectedLifecycle.kpis?.overallScore || 0).toFixed(1)}%</span>
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Contact Info</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {selectedLifecycle.contactInfo?.primaryContact && (
                      <div>
                        <p className="font-medium">{selectedLifecycle.contactInfo.primaryContact.name}</p>
                        <p className="text-sm text-muted-foreground">{selectedLifecycle.contactInfo.primaryContact.title}</p>
                        <p className="text-sm text-muted-foreground">{selectedLifecycle.contactInfo.primaryContact.email}</p>
                        <p className="text-sm text-muted-foreground">{selectedLifecycle.contactInfo.primaryContact.phone}</p>
                      </div>
                    )}
                    {selectedLifecycle.financialProfile && (
                      <div className="pt-2 border-t">
                        <p className="text-sm text-muted-foreground">Credit Rating: {selectedLifecycle.financialProfile.creditRating || 'N/A'}</p>
                        <p className="text-sm text-muted-foreground">Payment Terms: {selectedLifecycle.financialProfile.paymentTerms || 'N/A'}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>Active Contracts</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedLifecycle.contracts?.filter((c: any) => c.status === 'active').slice(0, 5).map((c: any) => (
                      <div key={c.id} className="p-2 border-b last:border-0">
                        <p className="font-medium">{c.name}</p>
                        <p className="text-sm text-muted-foreground">{c.type?.replace(/_/g, ' ')} • {formatCurrency(c.totalValue)} • Ends: {c.endDate ? new Date(c.endDate).toLocaleDateString() : 'N/A'}</p>
                      </div>
                    ))}
                    {(selectedLifecycle.contracts?.filter((c: any) => c.status === 'active').length || 0) === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-4">No active contracts</p>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Open Risks</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedLifecycle.risks?.filter((r: any) => r.status !== 'closed' && r.status !== 'accepted').slice(0, 5).map((r: any) => (
                      <div key={r.id} className="p-2 border-b last:border-0">
                        <p className="font-medium">{r.title}</p>
                        <p className="text-sm text-muted-foreground">{r.category?.replace(/_/g, ' ')} • Score: {r.riskScore} • {r.status}</p>
                      </div>
                    ))}
                    {(selectedLifecycle.risks?.filter((r: any) => r.status !== 'closed' && r.status !== 'accepted').length || 0) === 0 && (
                      <p className="text-sm text-muted-foreground text-center py-4">No open risks</p>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
            <ModalFooter>
              <Button variant="outline" onClick={() => setSelectedLifecycle(null)}>Close</Button>
              <Button onClick={() => openAdvanceStage(selectedLifecycle)}>
                <ArrowRight className="h-4 w-4 mr-2" /> Advance Stage
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}
    </div>
  );
}