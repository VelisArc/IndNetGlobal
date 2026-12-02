'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  FolderTree,
  BarChart3,
  Target,
  TrendingUp,
  AlertTriangle,
  Lightbulb,
  Plus,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  MoreVertical,
  DollarSign,
  Shield,
  Eye,
  Edit,
  Trash2,
  Download,
  Upload,
  ArrowUpRight,
  ArrowDownRight,
  Percent,
  Users,
  Building2,
  FileText,
  Zap,
  Settings,
  RefreshCw,
  Flag,
  Calendar,
  CheckCircle,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPut, apiDelete, apiErrorMessage } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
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

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  inactive: 'bg-gray-100 text-gray-800',
  draft: 'bg-yellow-100 text-yellow-800',
  archived: 'bg-gray-100 text-gray-800',
  under_review: 'bg-blue-100 text-blue-800',
};

const TYPE_COLORS: Record<string, string> = {
  direct: 'bg-blue-100 text-blue-800',
  indirect: 'bg-green-100 text-green-800',
  capex: 'bg-purple-100 text-purple-800',
  services: 'bg-orange-100 text-orange-800',
  mro: 'bg-teal-100 text-teal-800',
  it: 'bg-indigo-100 text-indigo-800',
  marketing: 'bg-pink-100 text-pink-800',
  hr: 'bg-rose-100 text-rose-800',
  facilities: 'bg-amber-100 text-amber-800',
  logistics: 'bg-cyan-100 text-cyan-800',
};

const CRITICALITY_COLORS: Record<string, string> = {
  strategic: 'bg-red-100 text-red-800',
  leverage: 'bg-orange-100 text-orange-800',
  bottleneck: 'bg-yellow-100 text-yellow-800',
  routine: 'bg-green-100 text-green-800',
  non_critical: 'bg-gray-100 text-gray-800',
};

const STRATEGY_STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-800',
  in_review: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  active: 'bg-blue-100 text-blue-800',
  on_hold: 'bg-yellow-100 text-yellow-800',
  completed: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-red-100 text-red-800',
  superseded: 'bg-gray-100 text-gray-800',
};

const INITIATIVE_STATUS_COLORS: Record<string, string> = {
  not_started: 'bg-gray-100 text-gray-800',
  planning: 'bg-blue-100 text-blue-800',
  in_progress: 'bg-yellow-100 text-yellow-800',
  on_hold: 'bg-orange-100 text-orange-800',
  at_risk: 'bg-red-100 text-red-800',
  completed: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-100 text-gray-800',
  deferred: 'bg-purple-100 text-purple-800',
};

const SAVINGS_STATUS_COLORS: Record<string, string> = {
  identified: 'bg-blue-100 text-blue-800',
  validating: 'bg-yellow-100 text-yellow-800',
  validated: 'bg-green-100 text-green-800',
  approved: 'bg-purple-100 text-purple-800',
  in_progress: 'bg-orange-100 text-orange-800',
  implemented: 'bg-teal-100 text-teal-800',
  realized: 'bg-emerald-100 text-emerald-800',
  verified: 'bg-indigo-100 text-indigo-800',
  rejected: 'bg-red-100 text-red-800',
  on_hold: 'bg-gray-100 text-gray-800',
  cancelled: 'bg-gray-100 text-gray-800',
};

const tabs = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'strategies', label: 'Strategies', icon: Target },
  { id: 'initiatives', label: 'Initiatives', icon: Zap },
  { id: 'benchmarks', label: 'Benchmarks', icon: BarChart3 },
  { id: 'intelligence', label: 'Market Intel', icon: Lightbulb },
  { id: 'risk', label: 'Risk', icon: AlertTriangle },
  { id: 'savings', label: 'Savings Tracker', icon: DollarSign },
  { id: 'taxonomy', label: 'Taxonomy', icon: FileText },
];

function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < csv.length; index += 1) {
    const char = csv[index];
    if (quoted) {
      if (char === '"' && csv[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field.replace(/\r$/, ''));
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ''));
    if (row.some((value) => value.trim())) rows.push(row);
  }
  if (quoted) throw new Error('The CSV file contains an unterminated quoted value.');
  return rows;
}

function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function omitEmptyStrings<T extends Record<string, unknown>>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== '' && value !== undefined),
  ) as Partial<T>;
}

interface Category {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  description?: string;
  type: string;
  status: string;
  criticality?: string;
  spendVisibility?: string;
  parentId?: string;
  level: number;
  path?: string;
  annualSpend: number;
  ytdSpend: number;
  forecastedSpend: number;
  supplierCount: number;
  activeSupplierCount: number;
  contractCount: number;
  maverickSpendPercentage: number;
  tailSpendPercentage: number;
  contractCoveragePercentage: number;
  savingsTargetPercentage: number;
  savingsAchievedPercentage: number;
  strategy?: any;
  marketAnalysis?: any;
  supplierLandscape?: any;
  categoryTree?: any;
  governance?: any;
  kpis?: any;
  budget?: any;
  aiInsights?: any;
  classification?: any;
  collaboration?: any;
  metadata?: any;
  customFields?: any;
  children?: Category[];
  categoryManagerId?: string;
  categoryLeadId?: string;
  createdAt: string;
  updatedAt: string;
}

interface CategoryStrategy {
  id: string;
  organizationId: string;
  categoryId: string;
  name: string;
  description?: string;
  status: string;
  approach?: string;
  sourcingStrategy?: string;
  fiscalYear?: string;
  annualSpend: number;
  savingsTarget: number;
  savingsAchieved: number;
  progressPercentage: number;
  costAvoidanceTarget: number;
  costAvoidanceAchieved: number;
  objectives?: any;
  keyInitiatives?: any[];
  supplierStrategy?: any;
  marketStrategy?: any;
  negotiationStrategy?: any;
  riskManagement?: any;
  changeManagement?: any;
  sustainability?: any;
  digitalTransformation?: any;
  performance?: any;
  benchmarks?: any;
  versioning?: any;
  ownerId?: string;
  stakeholders?: any[];
  executiveSponsor?: any;
  approvalWorkflow?: any;
  createdAt: string;
  updatedAt: string;
}

interface Initiative {
  id: string;
  organizationId: string;
  strategyId: string;
  name: string;
  description?: string;
  type: string;
  status: string;
  priority: string;
  plannedStartDate?: string;
  plannedEndDate?: string;
  actualStartDate?: string;
  actualEndDate?: string;
  budget: number;
  actualCost: number;
  expectedSavings: number;
  actualSavings: number;
  costAvoidance: number;
  progressPercentage: number;
  healthScore: number;
  scope?: any;
  deliverables?: any[];
  kpis?: any[];
  resources?: any;
  dependencies?: any;
  assumptions?: any[];
  constraints?: any[];
  executionPlan?: any;
  currentPhase?: any;
  issues?: any[];
  decisions?: any[];
  changeRequests?: any[];
  ownerId?: string;
  sponsorId?: string;
  steeringCommittee?: any[];
  approvals?: any[];
  reporting?: any;
  lessonsLearned?: any[];
  benefitsRealization?: any;
  createdAt: string;
  updatedAt: string;
}

interface SavingsTracker {
  id: string;
  organizationId: string;
  categoryId: string;
  initiativeId?: string;
  name: string;
  description?: string;
  type: string;
  savingsCategory: string;
  status: string;
  fiscalYear?: string;
  identifiedAmount: number;
  validatedAmount: number;
  approvedAmount: number;
  implementedAmount: number;
  realizedAmount: number;
  verifiedAmount: number;
  ytdRealized: number;
  forecastedAnnualized: number;
  confidenceLevel: number;
  validationMethod?: string;
  baseline?: any;
  newState?: any;
  calculation?: any;
  validation?: any;
  implementation?: any;
  realization?: any;
  verification?: any;
  supplierImpact?: any[];
  stakeholderImpact?: any[];
  riskFactors?: any[];
  approvals?: any[];
  tags?: string[];
  ownerId?: string;
  sponsorId?: string;
  createdAt: string;
  updatedAt: string;
}

interface Benchmark {
  id: string;
  organizationId: string;
  categoryId: string;
  metric: string;
  type: string;
  name: string;
  currentValue: number;
  benchmarkValue: number;
  gapPercentage: number;
  percentileRank?: number;
  priority?: string;
  isAboveBenchmark: boolean;
  period?: string;
  source?: any;
  trend?: any[];
  analysis?: any;
  targets?: any[];
  improvementPlan?: any;
  createdAt: string;
}

interface MarketIntelligence {
  id: string;
  organizationId: string;
  categoryId: string;
  title: string;
  summary?: string;
  type: string;
  source: string;
  publishedDate: string;
  relevance: string;
  actionability: string;
  confidenceLevel: number;
  relevanceScore: number;
  impactAssessment?: any;
  keyEntities?: any;
  signals?: any[];
  recommendations?: any[];
  tags?: string[];
  geography?: any;
  timeHorizon?: any;
  aiAnalysis?: any;
  createdAt: string;
}

interface RiskAssessment {
  id: string;
  organizationId: string;
  categoryId: string;
  name: string;
  type: string;
  assessmentDate: string;
  overallRiskLevel: string;
  overallRiskScore: number;
  riskTrend?: string;
  riskFactors?: any[];
  supplierRisks?: any[];
  supplyChainRisks?: any;
  marketRisks?: any;
  financialRisks?: any;
  complianceRisks?: any;
  esgRisks?: any;
  mitigationPlans?: any[];
  monitoringPlan?: any;
  scenarioAnalysis?: any[];
  createdAt: string;
}

interface DashboardStats {
  categories: number;
  totalSpend: number;
  totalSavingsTarget: number;
  totalSuppliers: number;
  avgContractCoverage: number;
  avgMaverickSpend: number;
  savingsPipeline: {
    identified: number;
    validated: number;
    approved: number;
    inProgress: number;
    implemented: number;
    realized: number;
  };
  riskSummary: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  activeStrategies: number;
  marketIntelligenceItems: number;
  topCategoriesBySpend: Array<{ id: string; name: string; spend: number; savingsTarget: number }>;
  criticalRiskCategories: Array<{ categoryId: string; riskLevel: string; score: number }>;
}

export default function CategoryManagementPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [strategies, setStrategies] = useState<CategoryStrategy[]>([]);
  const [initiatives, setInitiatives] = useState<Initiative[]>([]);
  const [savingsTrackers, setSavingsTrackers] = useState<SavingsTracker[]>([]);
  const [benchmarks, setBenchmarks] = useState<Benchmark[]>([]);
  const [marketIntelligence, setMarketIntelligence] = useState<MarketIntelligence[]>([]);
  const [riskAssessments, setRiskAssessments] = useState<RiskAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [categoryTree, setCategoryTree] = useState<Category[]>([]);

  // Modals
  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);
  const [editCategoryOpen, setEditCategoryOpen] = useState(false);
  const [createStrategyOpen, setCreateStrategyOpen] = useState(false);
  const [createInitiativeOpen, setCreateInitiativeOpen] = useState(false);
  const [createSavingsOpen, setCreateSavingsOpen] = useState(false);
  const [runBenchmarkOpen, setRunBenchmarkOpen] = useState(false);
  const [runRiskAssessmentOpen, setRunRiskAssessmentOpen] = useState(false);
  const categoryImportInput = useRef<HTMLInputElement>(null);

  // Forms
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    code: '',
    description: '',
    type: 'indirect',
    status: 'draft',
    criticality: '',
    parentId: '',
    categoryManagerId: '',
    categoryLeadId: '',
    annualSpend: 0,
    forecastedSpend: 0,
    savingsTargetPercentage: 0,
  });

  const [strategyForm, setStrategyForm] = useState({
    categoryId: '',
    name: '',
    description: '',
    status: 'draft',
    approach: '',
    sourcingStrategy: '',
    fiscalYear: new Date().getFullYear().toString(),
    annualSpend: 0,
    savingsTarget: 0,
    costAvoidanceTarget: 0,
    budgetAllocated: 0,
    ownerId: '',
  });

  const [initiativeForm, setInitiativeForm] = useState({
    strategyId: '',
    name: '',
    description: '',
    type: 'sourcing',
    priority: 'medium',
    plannedStartDate: '',
    plannedEndDate: '',
    budget: 0,
    expectedSavings: 0,
    scope: {},
    deliverables: [],
    kpis: [],
  });

  const [savingsForm, setSavingsForm] = useState({
    categoryId: '',
    name: '',
    description: '',
    type: 'cost_reduction',
    savingsCategory: 'hard',
    identifiedAmount: 0,
    confidenceLevel: 50,
    baseline: {},
    newState: {},
    calculation: {},
  });

  const fetchDashboard = useCallback(async () => {
    try {
      const data = await apiGet<DashboardStats>('/private/category-management/categories/dashboard');
      setStats(data);
    } catch (error) {
      console.error('Failed to load dashboard:', error);
    }
  }, []);

  const fetchCategories = useCallback(async () => {
    try {
      const data = await apiGet<{ data: Category[]; total: number }>(
        '/private/category-management/categories',
        { page: 1, pageSize: 100 }
      );
      setCategories(data.data || []);
    } catch (error) {
      console.error('Failed to load categories:', error);
    }
  }, []);

  const fetchCategoryTree = useCallback(async () => {
    try {
      const data = await apiGet<Category[]>('/private/category-management/categories/tree', {
        includeSpend: true,
        includeMetrics: true,
      });
      setCategoryTree(data || []);
    } catch (error) {
      console.error('Failed to load category tree:', error);
    }
  }, []);

  const fetchStrategies = useCallback(async () => {
    try {
      const data = await apiGet<{ data: CategoryStrategy[]; total: number }>(
        '/private/category-management/strategies',
        { page: 1, pageSize: 50 }
      );
      setStrategies(data.data || []);
    } catch (error) {
      console.error('Failed to load strategies:', error);
    }
  }, []);

  const fetchInitiatives = useCallback(async () => {
    try {
      const data = await apiGet<Initiative[]>('/private/category-management/initiatives');
      setInitiatives(data || []);
    } catch (error) {
      console.error('Failed to load initiatives:', error);
    }
  }, []);

  const fetchSavings = useCallback(async () => {
    try {
      const data = await apiGet<SavingsTracker[]>('/private/category-management/savings');
      setSavingsTrackers(data || []);
    } catch (error) {
      console.error('Failed to load savings trackers:', error);
    }
  }, []);

  const fetchBenchmarks = useCallback(async () => {
    try {
      const data = await apiGet<Benchmark[]>('/private/category-management/benchmarks');
      setBenchmarks(data || []);
    } catch (error) {
      console.error('Failed to load benchmarks:', error);
    }
  }, []);

  const fetchMarketIntelligence = useCallback(async () => {
    try {
      const data = await apiGet<MarketIntelligence[]>('/private/category-management/market-intelligence');
      setMarketIntelligence(data || []);
    } catch (error) {
      console.error('Failed to load market intelligence:', error);
    }
  }, []);

  const fetchRiskAssessments = useCallback(async () => {
    try {
      const data = await apiGet<RiskAssessment[]>('/private/category-management/risk-assessments');
      setRiskAssessments(data || []);
    } catch (error) {
      console.error('Failed to load risk assessments:', error);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        fetchDashboard(),
        fetchCategories(),
        fetchStrategies(),
        fetchInitiatives(),
        fetchSavings(),
        fetchBenchmarks(),
        fetchMarketIntelligence(),
        fetchRiskAssessments(),
      ]);
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCategory = async () => {
    setActionLoading('createCategory');
    try {
      await apiPost('/private/category-management/categories', omitEmptyStrings(categoryForm));
      toast.success('Category created successfully');
      setCreateCategoryOpen(false);
      resetCategoryForm();
      fetchCategories();
      fetchDashboard();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to create category'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateStrategy = async () => {
    setActionLoading('createStrategy');
    try {
      await apiPost('/private/category-management/strategies', omitEmptyStrings(strategyForm));
      toast.success('Strategy created successfully');
      setCreateStrategyOpen(false);
      resetStrategyForm();
      fetchStrategies();
      fetchDashboard();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to create strategy'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateInitiative = async () => {
    setActionLoading('createInitiative');
    try {
      await apiPost(
        `/private/category-management/strategies/${initiativeForm.strategyId}/initiatives`,
        omitEmptyStrings(initiativeForm),
      );
      toast.success('Initiative created successfully');
      setCreateInitiativeOpen(false);
      resetInitiativeForm();
      fetchInitiatives();
      fetchDashboard();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to create initiative'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateSavings = async () => {
    setActionLoading('createSavings');
    try {
      await apiPost('/private/category-management/savings', omitEmptyStrings(savingsForm));
      toast.success('Savings tracker created successfully');
      setCreateSavingsOpen(false);
      resetSavingsForm();
      fetchSavings();
      fetchDashboard();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to create savings tracker'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleRunBenchmarks = async () => {
    setActionLoading('runBenchmarks');
    try {
      await apiPost('/private/category-management/benchmarks/run', {});
      toast.success('Benchmarks completed');
      setRunBenchmarkOpen(false);
      fetchBenchmarks();
      fetchDashboard();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to run benchmarks'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleRunRiskAssessment = async (categoryId: string) => {
    setActionLoading('runRiskAssessment');
    try {
      await apiPost(`/private/category-management/categories/${categoryId}/risk-assessment/run`, {});
      toast.success('Risk assessment completed');
      setRunRiskAssessmentOpen(false);
      fetchRiskAssessments();
      fetchDashboard();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to run risk assessment'));
    } finally {
      setActionLoading(null);
    }
  };

  const handleImportCategories = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setActionLoading('importCategories');
    try {
      if (file.size > 5 * 1024 * 1024) {
        throw new Error('Choose a CSV file smaller than 5 MB.');
      }

      const rows = parseCsvRows((await file.text()).replace(/^\uFEFF/, ''));
      if (rows.length < 2) throw new Error('The CSV needs a header and at least one category.');
      if (rows.length > 1001) throw new Error('Import a maximum of 1,000 categories at a time.');

      const headers = rows[0].map((value) => value.trim().toLowerCase().replace(/[\s_-]/g, ''));
      const nameIndex = headers.indexOf('name');
      const codeIndex = headers.indexOf('code');
      if (nameIndex < 0 || codeIndex < 0) {
        throw new Error('The CSV must include name and code columns.');
      }

      const categories = rows.slice(1).map((values, index) => {
        const get = (key: string) => values[headers.indexOf(key)]?.trim() ?? '';
        const name = values[nameIndex]?.trim() ?? '';
        const code = values[codeIndex]?.trim() ?? '';
        if (!name || !code) throw new Error(`Row ${index + 2} is missing name or code.`);

        const category: Record<string, unknown> = { name, code };
        for (const key of ['description', 'type', 'status', 'criticality', 'parentid', 'spendvisibility']) {
          const value = get(key);
          if (value) {
            const property = key === 'parentid' ? 'parentId' : key === 'spendvisibility' ? 'spendVisibility' : key;
            category[property] = value;
          }
        }
        for (const key of ['annualspend', 'forecastedspend', 'savingstargetpercentage']) {
          const value = get(key);
          if (value) {
            const amount = Number(value);
            if (!Number.isFinite(amount) || amount < 0) {
              throw new Error(`Row ${index + 2} has an invalid ${key} value.`);
            }
            const property = key === 'annualspend'
              ? 'annualSpend'
              : key === 'forecastedspend'
                ? 'forecastedSpend'
                : 'savingsTargetPercentage';
            category[property] = amount;
          }
        }
        return category;
      });

      const result = await apiPost<{
        created: number;
        updated: number;
        errors: Array<{ category?: string; error: string }>;
      }>('/private/category-management/categories/import', { categories });

      await Promise.all([fetchCategories(), fetchDashboard()]);
      const summary = `${result.created} created, ${result.updated} updated`;
      if (result.errors.length) {
        toast.error(`${summary}; ${result.errors.length} failed. ${result.errors[0].error}`);
      } else {
        toast.success(`Imported ${summary}`);
      }
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to import categories'));
    } finally {
      event.target.value = '';
      setActionLoading(null);
    }
  };

  const handleExportCategories = async () => {
    setActionLoading('exportCategories');
    try {
      const allCategories: Category[] = [];
      let total = Number.POSITIVE_INFINITY;
      let page = 1;
      while (allCategories.length < total) {
        const result = await apiGet<{ data: Category[]; total: number }>(
          '/private/category-management/categories',
          { page, pageSize: 100 },
        );
        const batch = Array.isArray(result.data) ? result.data : [];
        if (batch.length === 0) break;
        allCategories.push(...batch);
        total = Number(result.total) || allCategories.length;
        page += 1;
      }

      const columns: Array<[string, keyof Category]> = [
        ['name', 'name'],
        ['code', 'code'],
        ['description', 'description'],
        ['type', 'type'],
        ['status', 'status'],
        ['criticality', 'criticality'],
        ['annualSpend', 'annualSpend'],
        ['forecastedSpend', 'forecastedSpend'],
        ['savingsTargetPercentage', 'savingsTargetPercentage'],
        ['parentId', 'parentId'],
      ];
      const csv = [
        columns.map(([label]) => csvCell(label)).join(','),
        ...allCategories.map((category) =>
          columns.map(([, key]) => csvCell(category[key])).join(','),
        ),
      ].join('\r\n');
      const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `categories-${new Date().toISOString().slice(0, 10)}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${allCategories.length} categories`);
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to export categories'));
    } finally {
      setActionLoading(null);
    }
  };

  const resetCategoryForm = () => {
    setCategoryForm({
      name: '',
      code: '',
      description: '',
      type: 'indirect',
      status: 'draft',
      criticality: '',
      parentId: '',
      categoryManagerId: '',
      categoryLeadId: '',
      annualSpend: 0,
      forecastedSpend: 0,
      savingsTargetPercentage: 0,
    });
  };

  const resetStrategyForm = () => {
    setStrategyForm({
      categoryId: '',
      name: '',
      description: '',
      status: 'draft',
      approach: '',
      sourcingStrategy: '',
      fiscalYear: new Date().getFullYear().toString(),
      annualSpend: 0,
      savingsTarget: 0,
      costAvoidanceTarget: 0,
      budgetAllocated: 0,
      ownerId: '',
    });
  };

  const resetInitiativeForm = () => {
    setInitiativeForm({
      strategyId: '',
      name: '',
      description: '',
      type: 'sourcing',
      priority: 'medium',
      plannedStartDate: '',
      plannedEndDate: '',
      budget: 0,
      expectedSavings: 0,
      scope: {},
      deliverables: [],
      kpis: [],
    });
  };

  const resetSavingsForm = () => {
    setSavingsForm({
      categoryId: '',
      name: '',
      description: '',
      type: 'cost_reduction',
      savingsCategory: 'hard',
      identifiedAmount: 0,
      confidenceLevel: 50,
      baseline: {},
      newState: {},
      calculation: {},
    });
  };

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

  const renderOverview = () => (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Categories</CardTitle>
            <FolderTree className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.categories || 0}</div>
            <p className="text-xs text-muted-foreground">Active categories</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Annual Spend</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(stats?.totalSpend || 0)}</div>
            <p className="text-xs text-muted-foreground">Across all categories</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Savings Target</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(stats?.totalSavingsTarget || 0)}</div>
            <p className="text-xs text-muted-foreground">Pipeline target</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Suppliers</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatNumber(stats?.totalSuppliers || 0)}</div>
            <p className="text-xs text-muted-foreground">Across categories</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Contract Coverage</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{(stats?.avgContractCoverage || 0).toFixed(1)}%</div>
            <p className="text-xs text-muted-foreground">Category average</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Maverick Spend</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">{(stats?.avgMaverickSpend || 0).toFixed(1)}%</div>
            <p className="text-xs text-muted-foreground">Category average</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Strategies</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.activeStrategies || 0}</div>
            <p className="text-xs text-muted-foreground">In execution</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Market Intelligence</CardTitle>
            <Lightbulb className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.marketIntelligenceItems || 0}</div>
            <p className="text-xs text-muted-foreground">Total items</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Savings Pipeline</CardTitle>
            <CardDescription>Savings identified through realization</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {[
                { label: 'Identified', value: stats?.savingsPipeline?.identified || 0, color: 'text-blue-600', icon: Lightbulb },
                { label: 'Validated', value: stats?.savingsPipeline?.validated || 0, color: 'text-yellow-600', icon: Shield },
                { label: 'Approved', value: stats?.savingsPipeline?.approved || 0, color: 'text-purple-600', icon: CheckCircle },
                { label: 'In Progress', value: stats?.savingsPipeline?.inProgress || 0, color: 'text-orange-600', icon: Zap },
                { label: 'Implemented', value: stats?.savingsPipeline?.implemented || 0, color: 'text-teal-600', icon: ArrowUpRight },
                { label: 'Realized', value: stats?.savingsPipeline?.realized || 0, color: 'text-green-600', icon: DollarSign },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between p-3 rounded-lg border border-border">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-gray-100 rounded-lg">
                      <item.icon className="h-4 w-4" style={{ color: item.color }} />
                    </div>
                    <span className="font-medium">{item.label}</span>
                  </div>
                  <span className="font-semibold" style={{ color: item.color }}>{formatCurrency(item.value)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Risk Summary</CardTitle>
            <CardDescription>Categories by risk level</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {[
                { label: 'Critical', value: stats?.riskSummary?.critical || 0, color: 'text-red-600', bg: 'bg-red-100' },
                { label: 'High', value: stats?.riskSummary?.high || 0, color: 'text-orange-600', bg: 'bg-orange-100' },
                { label: 'Medium', value: stats?.riskSummary?.medium || 0, color: 'text-yellow-600', bg: 'bg-yellow-100' },
                { label: 'Low', value: stats?.riskSummary?.low || 0, color: 'text-green-600', bg: 'bg-green-100' },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between p-3 rounded-lg border border-border">
                  <div className="flex items-center gap-3">
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.bg}`}>
                      <AlertTriangle className="h-4 w-4" style={{ color: item.color }} />
                    </div>
                    <span className="font-medium">{item.label} Risk</span>
                  </div>
                  <Badge className={item.bg.replace('bg-', 'bg-').replace('100', '100').replace('600', '800')}>{item.value}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Top Categories by Spend</CardTitle>
            <CardDescription>Highest spending categories</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats?.topCategoriesBySpend?.slice(0, 5).map((cat) => (
                <div key={cat.id} className="flex items-center justify-between p-3 rounded-lg border border-border">
                  <div>
                    <p className="font-medium">{cat.name}</p>
                    <p className="text-xs text-muted-foreground">Target: {cat.savingsTarget}%</p>
                  </div>
                  <span className="font-semibold">{formatCurrency(cat.spend)}</span>
                </div>
              ))}
              {(!stats?.topCategoriesBySpend || stats.topCategoriesBySpend.length === 0) && (
                <p className="text-sm text-muted-foreground text-center py-4">No category spend data available</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Critical Risk Categories</CardTitle>
            <CardDescription>Categories requiring immediate attention</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats?.criticalRiskCategories?.slice(0, 5).map((risk) => (
                <div key={risk.categoryId} className="flex items-center justify-between p-3 rounded-lg border border-border">
                  <div className="flex items-center gap-3">
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${risk.riskLevel === 'critical' ? 'bg-red-100' : 'bg-orange-100'}`}>
                      <AlertTriangle className="h-4 w-4" style={{ color: risk.riskLevel === 'critical' ? 'red' : 'orange' }} />
                    </div>
                    <span className="font-medium">Category {risk.categoryId.slice(0, 8)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={risk.riskLevel === 'critical' ? 'bg-red-100 text-red-800' : 'bg-orange-100 text-orange-800'}>
                      {risk.riskLevel}
                    </Badge>
                    <span className="text-xs text-muted-foreground">Score: {risk.score}</span>
                  </div>
                </div>
              ))}
              {(!stats?.criticalRiskCategories || stats.criticalRiskCategories.length === 0) && (
                <p className="text-sm text-muted-foreground text-center py-4">No critical/high risk categories</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Common category management actions</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateCategoryOpen(true)}>
              Create Category
            </Button>
            <Button variant="outline" leftIcon={<Target className="h-4 w-4" />} onClick={() => setCreateStrategyOpen(true)}>
              Create Strategy
            </Button>
            <Button variant="outline" leftIcon={<Zap className="h-4 w-4" />} onClick={() => setCreateInitiativeOpen(true)}>
              Create Initiative
            </Button>
            <Button variant="outline" leftIcon={<DollarSign className="h-4 w-4" />} onClick={() => setCreateSavingsOpen(true)}>
              Track Savings
            </Button>
            <Button variant="outline" leftIcon={<BarChart3 className="h-4 w-4" />} onClick={() => setRunBenchmarkOpen(true)}>
              Run Benchmarks
            </Button>
            <Button variant="outline" leftIcon={<AlertTriangle className="h-4 w-4" />} onClick={() => setRunRiskAssessmentOpen(true)}>
              Run Risk Assessment
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const renderCategories = () => (
    <div className="space-y-4">
      <input
        ref={categoryImportInput}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={handleImportCategories}
      />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <h3 className="text-lg font-semibold">Categories</h3>
          <Button variant="outline" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreateCategoryOpen(true)}>
            New Category
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Upload className="h-3.5 w-3.5" />}
            onClick={() => categoryImportInput.current?.click()}
            disabled={actionLoading === 'importCategories'}
          >
            Import
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Download className="h-3.5 w-3.5" />}
            onClick={handleExportCategories}
            disabled={actionLoading === 'exportCategories'}
          >
            Export
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Input placeholder="Search categories..." className="w-64" />
          <Select>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="direct">Direct</SelectItem>
              <SelectItem value="indirect">Indirect</SelectItem>
              <SelectItem value="capex">CapEx</SelectItem>
              <SelectItem value="services">Services</SelectItem>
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
      ) : categories.length === 0 ? (
        <EmptyState 
          icon={<FolderTree className="h-12 w-12 text-muted-foreground" />} 
          title="No categories yet" 
          description="Create your first category to get started" 
        />
      ) : (
        <div className="space-y-2">
          {categories.map((category) => (
            <Card key={category.id} className="p-4 hover:shadow-md transition-shadow">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${TYPE_COLORS[category.type] || 'bg-gray-100'}`}>
                    <FolderTree className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{category.name}</span>
                      <Badge variant="secondary" className="text-xs">{category.code}</Badge>
                      <Badge className={STATUS_COLORS[category.status]}>{category.status}</Badge>
                      <Badge className={TYPE_COLORS[category.type]}>{category.type}</Badge>
                      {category.criticality && (
                        <Badge className={CRITICALITY_COLORS[category.criticality]}>{category.criticality}</Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">Level {category.level} • {category.supplierCount} suppliers • {category.contractCount} contracts</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right hidden sm:block">
                    <p className="font-semibold">{formatCurrency(category.annualSpend)}</p>
                    <p className="text-xs text-muted-foreground">Annual Spend</p>
                  </div>
                  <div className="text-right hidden sm:block">
                    <p className="font-semibold text-green-600">{category.savingsTargetPercentage}%</p>
                    <p className="text-xs text-muted-foreground">Savings Target</p>
                  </div>
                  <div className="text-right hidden sm:block">
                    <p className="font-semibold">{category.contractCoveragePercentage.toFixed(1)}%</p>
                    <p className="text-xs text-muted-foreground">Contract Coverage</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setSelectedCategory(category)}>
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => { setEditCategoryOpen(true); setSelectedCategory(category); }}>
                      <Edit className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4 pt-3 border-t">
                <div>
                  <p className="text-xs text-muted-foreground">YTD Spend</p>
                  <p className="font-medium">{formatCurrency(category.ytdSpend)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Maverick %</p>
                  <p className="font-medium text-orange-600">{category.maverickSpendPercentage.toFixed(1)}%</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Tail Spend %</p>
                  <p className="font-medium text-orange-600">{category.tailSpendPercentage.toFixed(1)}%</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  const renderStrategies = () => (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h3 className="text-lg font-semibold">Category Strategies</h3>
        <Button leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreateStrategyOpen(true)}>
          New Strategy
        </Button>
      </div>
      {strategies.length === 0 ? (
        <EmptyState icon={<Target className="h-8 w-8 text-muted-foreground" />} title="No strategies yet" description="Create strategies for your key categories" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Strategy</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Approach</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Annual Spend</TableHead>
              <TableHead>Savings Target</TableHead>
              <TableHead>Achieved</TableHead>
              <TableHead>Progress</TableHead>
              <TableHead>Fiscal Year</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {strategies.map((strategy) => (
              <TableRow key={strategy.id}>
                <TableCell className="font-medium">{strategy.name}</TableCell>
                <TableCell>{strategy.categoryId?.slice(0, 8)}...</TableCell>
                <TableCell>
                  <Badge variant="secondary">{strategy.approach || 'N/A'}</Badge>
                </TableCell>
                <TableCell><Badge className={STRATEGY_STATUS_COLORS[strategy.status]}>{strategy.status}</Badge></TableCell>
                <TableCell>{formatCurrency(strategy.annualSpend)}</TableCell>
                <TableCell>{formatCurrency(strategy.savingsTarget)}</TableCell>
                <TableCell className="font-semibold text-green-600">{formatCurrency(strategy.savingsAchieved)}</TableCell>
                <TableCell>
                  <div className="w-32">
                    <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${strategy.progressPercentage}%` }} />
                    </div>
                  </div>
                </TableCell>
                <TableCell>{strategy.fiscalYear}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderInitiatives = () => (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h3 className="text-lg font-semibold">Initiatives</h3>
        <Button leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreateInitiativeOpen(true)}>
          New Initiative
        </Button>
      </div>
      {initiatives.length === 0 ? (
        <EmptyState icon={<Zap className="h-8 w-8 text-muted-foreground" />} title="No initiatives yet" description="Create initiatives to execute your strategies" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Initiative</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Budget</TableHead>
              <TableHead>Expected Savings</TableHead>
              <TableHead>Actual Savings</TableHead>
              <TableHead>Progress</TableHead>
              <TableHead>Health</TableHead>
              <TableHead>Dates</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {initiatives.map((init) => (
              <TableRow key={init.id}>
                <TableCell className="font-medium max-w-xs truncate">{init.name}</TableCell>
                <TableCell><Badge variant="secondary">{init.type}</Badge></TableCell>
                <TableCell><Badge className={INITIATIVE_STATUS_COLORS[init.status]}>{init.status}</Badge></TableCell>
                <TableCell>
                  <Badge variant={init.priority === 'critical' ? 'destructive' : init.priority === 'high' ? 'default' : 'secondary'}>
                    {init.priority}
                  </Badge>
                </TableCell>
                <TableCell>{formatCurrency(init.budget)}</TableCell>
                <TableCell>{formatCurrency(init.expectedSavings)}</TableCell>
                <TableCell className="font-semibold text-green-600">{formatCurrency(init.actualSavings)}</TableCell>
                <TableCell>
                  <div className="w-24">
                    <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${init.progressPercentage}%` }} />
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge className={init.healthScore >= 80 ? 'bg-green-100 text-green-800' : init.healthScore >= 60 ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'}>
                    {init.healthScore}%
                  </Badge>
                </TableCell>
                <TableCell className="text-xs">
                  {init.plannedStartDate && init.plannedEndDate && (
                    <>
                      {new Date(init.plannedStartDate).toLocaleDateString()} - {new Date(init.plannedEndDate).toLocaleDateString()}
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderBenchmarks = () => (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h3 className="text-lg font-semibold">Benchmarks</h3>
        <Button leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => setRunBenchmarkOpen(true)}>
          Run Benchmarks
        </Button>
      </div>
      {benchmarks.length === 0 ? (
        <EmptyState icon={<BarChart3 className="h-8 w-8 text-muted-foreground" />} title="No benchmarks yet" description="Run benchmarks to compare against industry standards" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Metric</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Current</TableHead>
              <TableHead>Benchmark</TableHead>
              <TableHead>Gap %</TableHead>
              <TableHead>Percentile</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Type</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {benchmarks.map((bm) => (
              <TableRow key={bm.id}>
                <TableCell>{bm.metric.replace(/_/g, ' ')}</TableCell>
                <TableCell>{bm.categoryId?.slice(0, 8)}...</TableCell>
                <TableCell>{bm.currentValue.toFixed(2)}</TableCell>
                <TableCell>{bm.benchmarkValue.toFixed(2)}</TableCell>
                <TableCell className={bm.gapPercentage > 0 ? 'text-red-600' : 'text-green-600'}>
                  {bm.gapPercentage > 0 ? '+' : ''}{bm.gapPercentage.toFixed(1)}%
                </TableCell>
                <TableCell>{bm.percentileRank ? `${bm.percentileRank}th` : 'N/A'}</TableCell>
                <TableCell>
                  <Badge className={bm.isAboveBenchmark ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}>
                    {bm.isAboveBenchmark ? 'Above' : 'Below'} Benchmark
                  </Badge>
                </TableCell>
                <TableCell><Badge variant="secondary">{bm.type}</Badge></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderIntelligence = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Market Intelligence</h3>
      {marketIntelligence.length === 0 ? (
        <EmptyState icon={<Lightbulb className="h-8 w-8 text-muted-foreground" />} title="No market intelligence yet" description="Ingest market data to get insights" />
      ) : (
        <div className="space-y-3">
          {marketIntelligence.slice(0, 20).map((intel) => (
            <Card key={intel.id} hover className="p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${intel.relevance === 'critical' ? 'bg-red-100' : intel.relevance === 'high' ? 'bg-orange-100' : 'bg-blue-100'}`}>
                    <Lightbulb className="h-5 w-5" style={{ color: intel.relevance === 'critical' ? 'red' : intel.relevance === 'high' ? 'orange' : 'blue' }} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold">{intel.title}</h4>
                      <Badge variant="secondary">{intel.type.replace(/_/g, ' ')}</Badge>
                      <Badge className={intel.relevance === 'critical' ? 'bg-red-100 text-red-800' : intel.relevance === 'high' ? 'bg-orange-100 text-orange-800' : 'bg-blue-100 text-blue-800'}>
                        {intel.relevance}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{intel.summary || 'No summary'}</p>
                    <p className="text-xs text-muted-foreground">Source: {intel.source} • {new Date(intel.publishedDate).toLocaleDateString()}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={intel.actionability === 'urgent' ? 'bg-red-100 text-red-800' : intel.actionability === 'act' ? 'bg-orange-100 text-orange-800' : 'bg-gray-100 text-gray-800'}>
                    {intel.actionability}
                  </Badge>
                  <span className="text-xs text-muted-foreground">{intel.confidenceLevel}% conf.</span>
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
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h3 className="text-lg font-semibold">Risk Assessments</h3>
        <Button leftIcon={<AlertTriangle className="h-3.5 w-3.5" />} onClick={() => setRunRiskAssessmentOpen(true)}>
          Run Assessment
        </Button>
      </div>
      {riskAssessments.length === 0 ? (
        <EmptyState icon={<AlertTriangle className="h-8 w-8 text-muted-foreground" />} title="No risk assessments yet" description="Run risk assessments to identify vulnerabilities" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Assessment</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Risk Level</TableHead>
              <TableHead>Score</TableHead>
              <TableHead>Trend</TableHead>
              <TableHead>Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {riskAssessments.map((risk) => (
              <TableRow key={risk.id}>
                <TableCell className="font-medium max-w-xs truncate">{risk.name}</TableCell>
                <TableCell>{risk.categoryId?.slice(0, 8)}...</TableCell>
                <TableCell><Badge variant="secondary">{risk.type.replace(/_/g, ' ')}</Badge></TableCell>
                <TableCell>
                  <Badge className={risk.overallRiskLevel === 'critical' ? 'bg-red-100 text-red-800' : risk.overallRiskLevel === 'very_high' ? 'bg-orange-100 text-orange-800' : risk.overallRiskLevel === 'high' ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'}>
                    {risk.overallRiskLevel}
                  </Badge>
                </TableCell>
                <TableCell className="font-bold">{risk.overallRiskScore}</TableCell>
                <TableCell>
                  <Badge variant={risk.riskTrend === 'improving' ? 'default' : risk.riskTrend === 'deteriorating' ? 'destructive' : 'secondary'}>
                    {risk.riskTrend || 'Stable'}
                  </Badge>
                </TableCell>
                <TableCell>{new Date(risk.assessmentDate).toLocaleDateString()}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderSavings = () => (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <h3 className="text-lg font-semibold">Savings Tracker</h3>
        <Button leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setCreateSavingsOpen(true)}>
          New Savings Tracker
        </Button>
      </div>
      {savingsTrackers.length === 0 ? (
        <EmptyState icon={<DollarSign className="h-8 w-8 text-muted-foreground" />} title="No savings trackers yet" description="Track savings opportunities from identification to realization" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tracker</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Identified</TableHead>
              <TableHead>Validated</TableHead>
              <TableHead>Approved</TableHead>
              <TableHead>Realized</TableHead>
              <TableHead>Verified</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {savingsTrackers.map((savings) => (
              <TableRow key={savings.id}>
                <TableCell className="font-medium max-w-xs truncate">{savings.name}</TableCell>
                <TableCell><Badge variant="secondary">{savings.type.replace(/_/g, ' ')}</Badge></TableCell>
                <TableCell>{savings.categoryId?.slice(0, 8)}...</TableCell>
                <TableCell><Badge className={SAVINGS_STATUS_COLORS[savings.status]}>{savings.status}</Badge></TableCell>
                <TableCell>{formatCurrency(savings.identifiedAmount)}</TableCell>
                <TableCell>{formatCurrency(savings.validatedAmount)}</TableCell>
                <TableCell>{formatCurrency(savings.approvedAmount)}</TableCell>
                <TableCell className="font-semibold text-green-600">{formatCurrency(savings.realizedAmount)}</TableCell>
                <TableCell>{formatCurrency(savings.verifiedAmount)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );

  const renderTaxonomy = () => (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Category Taxonomy</h3>
      <p className="text-sm text-muted-foreground">Map categories to standard taxonomies (UNSPSC, GPC, CPV, etc.)</p>
      <Card>
        <CardContent className="pt-6">
          <div className="text-center py-8">
            <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h4 className="text-lg font-medium">Taxonomy Management</h4>
            <p className="text-muted-foreground mt-2">Map your categories to UNSPSC, GPC, CPV, NAICS, and custom taxonomies</p>
            <Button variant="outline" className="mt-4" leftIcon={<Plus className="h-4 w-4" />}>
              Add Taxonomy Mapping
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Category Management</h1>
          <p className="text-muted-foreground">
            Manage categories, strategies, initiatives, benchmarks, market intelligence, risk, and savings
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
        <TabsList className="grid w-full grid-cols-10">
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

        <TabsContent value="categories" className="mt-4">
          {renderCategories()}
        </TabsContent>

        <TabsContent value="strategies" className="mt-4">
          {renderStrategies()}
        </TabsContent>

        <TabsContent value="initiatives" className="mt-4">
          {renderInitiatives()}
        </TabsContent>

        <TabsContent value="benchmarks" className="mt-4">
          {renderBenchmarks()}
        </TabsContent>

        <TabsContent value="intelligence" className="mt-4">
          {renderIntelligence()}
        </TabsContent>

        <TabsContent value="risk" className="mt-4">
          {renderRisk()}
        </TabsContent>

        <TabsContent value="savings" className="mt-4">
          {renderSavings()}
        </TabsContent>

        <TabsContent value="taxonomy" className="mt-4">
          {renderTaxonomy()}
        </TabsContent>
      </Tabs>

      {/* Modals */}
      {createCategoryOpen && (
        <Modal open={createCategoryOpen} onOpenChange={setCreateCategoryOpen}>
          <ModalContent className="max-w-2xl">
            <ModalHeader>
              <ModalTitle>Create Category</ModalTitle>
              <ModalDescription>Add a new category to your taxonomy</ModalDescription>
            </ModalHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium">Name *</label>
                  <Input value={categoryForm.name} onChange={(e) => setCategoryForm({...categoryForm, name: e.target.value})} placeholder="Category name" required />
                </div>
                <div>
                  <label className="text-sm font-medium">Code *</label>
                  <Input value={categoryForm.code} onChange={(e) => setCategoryForm({...categoryForm, code: e.target.value})} placeholder="Unique code" required />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Description</label>
                <Textarea value={categoryForm.description} onChange={(e) => setCategoryForm({...categoryForm, description: e.target.value})} placeholder="Category description" rows={3} />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium">Type *</label>
                  <Select value={categoryForm.type} onValueChange={(v) => setCategoryForm({...categoryForm, type: v})}>
                    <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="direct">Direct</SelectItem>
                      <SelectItem value="indirect">Indirect</SelectItem>
                      <SelectItem value="capex">CapEx</SelectItem>
                      <SelectItem value="services">Services</SelectItem>
                      <SelectItem value="mro">MRO</SelectItem>
                      <SelectItem value="it">IT</SelectItem>
                      <SelectItem value="marketing">Marketing</SelectItem>
                      <SelectItem value="hr">HR</SelectItem>
                      <SelectItem value="facilities">Facilities</SelectItem>
                      <SelectItem value="logistics">Logistics</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-sm font-medium">Status *</label>
                  <Select value={categoryForm.status} onValueChange={(v) => setCategoryForm({...categoryForm, status: v})}>
                    <SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                      <SelectItem value="under_review">Under Review</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium">Criticality</label>
                  <Select value={categoryForm.criticality} onValueChange={(v) => setCategoryForm({...categoryForm, criticality: v})}>
                    <SelectTrigger><SelectValue placeholder="Select criticality" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="strategic">Strategic</SelectItem>
                      <SelectItem value="leverage">Leverage</SelectItem>
                      <SelectItem value="bottleneck">Bottleneck</SelectItem>
                      <SelectItem value="routine">Routine</SelectItem>
                      <SelectItem value="non_critical">Non-Critical</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-sm font-medium">Parent Category</label>
                  <Select value={categoryForm.parentId} onValueChange={(v) => setCategoryForm({...categoryForm, parentId: v})}>
                    <SelectTrigger><SelectValue placeholder="Select parent" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">None (Root)</SelectItem>
                      {categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name} ({c.code})</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <div>
                  <label className="text-sm font-medium">Annual Spend</label>
                  <Input type="number" value={categoryForm.annualSpend} onChange={(e) => setCategoryForm({...categoryForm, annualSpend: parseFloat(e.target.value) || 0})} placeholder="0" />
                </div>
                <div>
                  <label className="text-sm font-medium">Forecasted Spend</label>
                  <Input type="number" value={categoryForm.forecastedSpend} onChange={(e) => setCategoryForm({...categoryForm, forecastedSpend: parseFloat(e.target.value) || 0})} placeholder="0" />
                </div>
                <div>
                  <label className="text-sm font-medium">Savings Target %</label>
                  <Input type="number" step="0.1" value={categoryForm.savingsTargetPercentage} onChange={(e) => setCategoryForm({...categoryForm, savingsTargetPercentage: parseFloat(e.target.value) || 0})} placeholder="0" />
                </div>
              </div>
            </div>
            <ModalFooter>
              <Button variant="outline" onClick={() => { setCreateCategoryOpen(false); resetCategoryForm(); }}>Cancel</Button>
              <Button onClick={handleCreateCategory} disabled={actionLoading === 'createCategory'}>
                {actionLoading === 'createCategory' ? 'Creating...' : 'Create Category'}
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}

      {createStrategyOpen && (
        <Modal open={createStrategyOpen} onOpenChange={setCreateStrategyOpen}>
          <ModalContent className="max-w-2xl">
            <ModalHeader>
              <ModalTitle>Create Strategy</ModalTitle>
              <ModalDescription>Define a strategy for a category</ModalDescription>
            </ModalHeader>
            <div className="grid gap-4 py-4">
              <div>
                <label className="text-sm font-medium">Category *</label>
                <Select value={strategyForm.categoryId} onValueChange={(v) => setStrategyForm({...strategyForm, categoryId: v})}>
                  <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name} ({c.code})</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium">Name *</label>
                  <Input value={strategyForm.name} onChange={(e) => setStrategyForm({...strategyForm, name: e.target.value})} placeholder="Strategy name" required />
                </div>
                <div>
                  <label className="text-sm font-medium">Fiscal Year *</label>
                  <Input value={strategyForm.fiscalYear} onChange={(e) => setStrategyForm({...strategyForm, fiscalYear: e.target.value})} placeholder="2024" required />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Description</label>
                <Textarea value={strategyForm.description} onChange={(e) => setStrategyForm({...strategyForm, description: e.target.value})} placeholder="Strategy description" rows={3} />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium">Approach</label>
                  <Select value={strategyForm.approach} onValueChange={(v) => setStrategyForm({...strategyForm, approach: v})}>
                    <SelectTrigger><SelectValue placeholder="Select approach" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="leverage">Leverage</SelectItem>
                      <SelectItem value="strategic">Strategic</SelectItem>
                      <SelectItem value="bottleneck">Bottleneck</SelectItem>
                      <SelectItem value="routine">Routine</SelectItem>
                      <SelectItem value="consolidate">Consolidate</SelectItem>
                      <SelectItem value="diversify">Diversify</SelectItem>
                      <SelectItem value="innovate">Innovate</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-sm font-medium">Sourcing Strategy</label>
                  <Select value={strategyForm.sourcingStrategy} onValueChange={(v) => setStrategyForm({...strategyForm, sourcingStrategy: v})}>
                    <SelectTrigger><SelectValue placeholder="Select strategy" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="single_source">Single Source</SelectItem>
                      <SelectItem value="dual_source">Dual Source</SelectItem>
                      <SelectItem value="multi_source">Multi Source</SelectItem>
                      <SelectItem value="competitive_bid">Competitive Bid</SelectItem>
                      <SelectItem value="strategic_partnership">Strategic Partnership</SelectItem>
                      <SelectItem value="framework_agreement">Framework Agreement</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <div>
                  <label className="text-sm font-medium">Annual Spend</label>
                  <Input type="number" value={strategyForm.annualSpend} onChange={(e) => setStrategyForm({...strategyForm, annualSpend: parseFloat(e.target.value) || 0})} placeholder="0" />
                </div>
                <div>
                  <label className="text-sm font-medium">Savings Target</label>
                  <Input type="number" value={strategyForm.savingsTarget} onChange={(e) => setStrategyForm({...strategyForm, savingsTarget: parseFloat(e.target.value) || 0})} placeholder="0" />
                </div>
                <div>
                  <label className="text-sm font-medium">Budget Allocated</label>
                  <Input type="number" value={strategyForm.budgetAllocated} onChange={(e) => setStrategyForm({...strategyForm, budgetAllocated: parseFloat(e.target.value) || 0})} placeholder="0" />
                </div>
              </div>
            </div>
            <ModalFooter>
              <Button variant="outline" onClick={() => { setCreateStrategyOpen(false); resetStrategyForm(); }}>Cancel</Button>
              <Button onClick={handleCreateStrategy} disabled={actionLoading === 'createStrategy'}>
                {actionLoading === 'createStrategy' ? 'Creating...' : 'Create Strategy'}
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}

      {createInitiativeOpen && (
        <Modal open={createInitiativeOpen} onOpenChange={setCreateInitiativeOpen}>
          <ModalContent className="max-w-2xl">
            <ModalHeader>
              <ModalTitle>Create Initiative</ModalTitle>
              <ModalDescription>Add an initiative to execute a strategy</ModalDescription>
            </ModalHeader>
            <div className="grid gap-4 py-4">
              <div>
                <label className="text-sm font-medium">Strategy *</label>
                <Select value={initiativeForm.strategyId} onValueChange={(v) => setInitiativeForm({...initiativeForm, strategyId: v})}>
                  <SelectTrigger><SelectValue placeholder="Select strategy" /></SelectTrigger>
                  <SelectContent>
                    {strategies.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium">Name *</label>
                  <Input value={initiativeForm.name} onChange={(e) => setInitiativeForm({...initiativeForm, name: e.target.value})} placeholder="Initiative name" required />
                </div>
                <div>
                  <label className="text-sm font-medium">Type *</label>
                  <Select value={initiativeForm.type} onValueChange={(v) => setInitiativeForm({...initiativeForm, type: v})}>
                    <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sourcing">Sourcing</SelectItem>
                      <SelectItem value="negotiation">Negotiation</SelectItem>
                      <SelectItem value="supplier_development">Supplier Development</SelectItem>
                      <SelectItem value="supplier_rationalization">Supplier Rationalization</SelectItem>
                      <SelectItem value="contract_renegotiation">Contract Renegotiation</SelectItem>
                      <SelectItem value="process_improvement">Process Improvement</SelectItem>
                      <SelectItem value="demand_management">Demand Management</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium">Priority</label>
                  <Select value={initiativeForm.priority} onValueChange={(v) => setInitiativeForm({...initiativeForm, priority: v})}>
                    <SelectTrigger><SelectValue placeholder="Select priority" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="critical">Critical</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-sm font-medium">Budget</label>
                  <Input type="number" value={initiativeForm.budget} onChange={(e) => setInitiativeForm({...initiativeForm, budget: parseFloat(e.target.value) || 0})} placeholder="0" />
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium">Expected Savings</label>
                  <Input type="number" value={initiativeForm.expectedSavings} onChange={(e) => setInitiativeForm({...initiativeForm, expectedSavings: parseFloat(e.target.value) || 0})} placeholder="0" />
                </div>
                <div>
                  <label className="text-sm font-medium">Planned End Date</label>
                  <Input type="date" value={initiativeForm.plannedEndDate} onChange={(e) => setInitiativeForm({...initiativeForm, plannedEndDate: e.target.value})} />
                </div>
              </div>
            </div>
            <ModalFooter>
              <Button variant="outline" onClick={() => { setCreateInitiativeOpen(false); resetInitiativeForm(); }}>Cancel</Button>
              <Button onClick={handleCreateInitiative} disabled={actionLoading === 'createInitiative'}>
                {actionLoading === 'createInitiative' ? 'Creating...' : 'Create Initiative'}
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}

      {createSavingsOpen && (
        <Modal open={createSavingsOpen} onOpenChange={setCreateSavingsOpen}>
          <ModalContent className="max-w-2xl">
            <ModalHeader>
              <ModalTitle>Create Savings Tracker</ModalTitle>
              <ModalDescription>Track a savings opportunity from identification to realization</ModalDescription>
            </ModalHeader>
            <div className="grid gap-4 py-4">
              <div>
                <label className="text-sm font-medium">Category *</label>
                <Select value={savingsForm.categoryId} onValueChange={(v) => setSavingsForm({...savingsForm, categoryId: v})}>
                  <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name} ({c.code})</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium">Name *</label>
                  <Input value={savingsForm.name} onChange={(e) => setSavingsForm({...savingsForm, name: e.target.value})} placeholder="Tracker name" required />
                </div>
                <div>
                  <label className="text-sm font-medium">Type *</label>
                  <Select value={savingsForm.type} onValueChange={(v) => setSavingsForm({...savingsForm, type: v})}>
                    <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cost_reduction">Cost Reduction</SelectItem>
                      <SelectItem value="cost_avoidance">Cost Avoidance</SelectItem>
                      <SelectItem value="volume_consolidation">Volume Consolidation</SelectItem>
                      <SelectItem value="specification_optimization">Specification Optimization</SelectItem>
                      <SelectItem value="payment_terms">Payment Terms</SelectItem>
                      <SelectItem value="demand_management">Demand Management</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label className="text-sm font-medium">Identified Amount *</label>
                  <Input type="number" value={savingsForm.identifiedAmount} onChange={(e) => setSavingsForm({...savingsForm, identifiedAmount: parseFloat(e.target.value) || 0})} placeholder="0" required />
                </div>
                <div>
                  <label className="text-sm font-medium">Confidence Level %</label>
                  <Input type="number" min={0} max={100} value={savingsForm.confidenceLevel} onChange={(e) => setSavingsForm({...savingsForm, confidenceLevel: parseFloat(e.target.value) || 50})} placeholder="50" />
                </div>
              </div>
            </div>
            <ModalFooter>
              <Button variant="outline" onClick={() => { setCreateSavingsOpen(false); resetSavingsForm(); }}>Cancel</Button>
              <Button onClick={handleCreateSavings} disabled={actionLoading === 'createSavings'}>
                {actionLoading === 'createSavings' ? 'Creating...' : 'Create Tracker'}
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}

      {runBenchmarkOpen && (
        <Modal open={runBenchmarkOpen} onOpenChange={setRunBenchmarkOpen}>
          <ModalContent>
            <ModalHeader>
              <ModalTitle>Run Benchmarks</ModalTitle>
              <ModalDescription>Compare your categories against industry benchmarks</ModalDescription>
            </ModalHeader>
            <ModalContent className="py-4">
              <p>This will fetch latest industry benchmarks and compare your category performance.</p>
            </ModalContent>
            <ModalFooter>
              <Button variant="outline" onClick={() => setRunBenchmarkOpen(false)}>Cancel</Button>
              <Button onClick={handleRunBenchmarks} disabled={actionLoading === 'runBenchmarks'}>
                {actionLoading === 'runBenchmarks' ? 'Running...' : 'Run Benchmarks'}
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}

      {runRiskAssessmentOpen && (
        <Modal open={runRiskAssessmentOpen} onOpenChange={setRunRiskAssessmentOpen}>
          <ModalContent>
            <ModalHeader>
              <ModalTitle>Run Risk Assessment</ModalTitle>
              <ModalDescription>Select a category to run a comprehensive risk assessment</ModalDescription>
            </ModalHeader>
            <ModalContent className="py-4">
              <div className="space-y-2">
                {categories.map((cat) => (
                  <Button key={cat.id} variant="outline" className="w-full justify-start" onClick={() => handleRunRiskAssessment(cat.id)}>
                    {cat.name} ({cat.code})
                  </Button>
                ))}
              </div>
            </ModalContent>
            <ModalFooter>
              <Button variant="outline" onClick={() => setRunRiskAssessmentOpen(false)}>Cancel</Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      )}
    </div>
  );
}
