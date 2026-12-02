'use client';

import React, { useState, useEffect } from 'react';
import { DollarSign, Battery } from 'lucide-react';
import {
  Brain,
  BarChart3,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle,
  Clock,
  Globe,
  Network,
  Database,
  Shield,
  Target,
  Zap,
  Lightbulb,
  Users,
  Bot,
  Cpu,
  Gauge,
  Layers,
  Play,
  Pause,
  RefreshCw,
  Filter,
  Search,
  Download,
  Upload,
  Share2,
  Settings,
  History,
  Bookmark,
  Star,
  Crown,
  ArrowUpRight,
  ArrowDownRight,
  Calculator,
  Percent,
  FileText,
  Calendar,
  BadgeCheck,
  BadgeX,
  ShieldCheck,
  ShieldAlert,
  Lock,
  LockOpen,
  KeyRound,
  Code,
  GitBranch,
  Activity,
  Radar,
  Command,
  Hexagon,
  SdCard,
  HardDrive,
  MemoryStick,
  Power,
  Timer,
  Speedometer,
  Thermometer,
  Radio,
  Signal,
  Wifi,
  Bluetooth,
  Cloud,
  CloudSnow,
  CloudLightning,
  Sun,
  Moon,
  CloudRain,
  Fog,
  Snowflakes,
  Wind,
  Rain,
  Hurricane,
  Tornado,
  Umbrella,
  UmbrellaOff,
  Eye,
  EyeOff,
  Search as SearchIcon,
  Filter as FilterIcon,
  SortAsc,
  SortDesc,
  Grid,
  List,
  Columns,
  Rows,
  Shuffle,
  Repeat,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Rotate,
  Maximize,
  Minimize,
  Fold,
  Unfold,
  CornerDownLeft,
  CornerLeftDown,
  CornerDownRight,
  CornerRightDown,
  Minus,
  Plus,
  Divide,
  Multiply,
  Equal,
  NotEqual,
  GreaterThan,
  LessThan,
  GreaterThanOrEqual,
  LessThanOrEqual,
  And,
  Or,
  X as XIcon,
  Circle,
  Square,
  Triangle,
  CheckSquare,
  CheckCircle as CheckCircleIcon,
  XCircle,
  AlertCircle,
  AlertTriangle as AlertTriangleIcon,
  InformationCircle,
  QuestionCircle,
  HelpCircle,
  ExclamationMark,
  ExclamationTriangle,
  Dot,
  Circle as CircleIcon,
  Arrow as ArrowIcon,
  Arrows as ArrowsIcon,
  Backspace,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Code2,
  Quote,
  QuoteDouble,
  QuoteAlt,
  QuoteDoubleAlt,
  QuoteSingle,
  QuoteDoubleAlt as QuoteDoubleAltIcon,
  Quote as QuoteIcon,
  QuoteDouble as QuoteDoubleIcon,
  QuoteAlt as QuoteAltIcon,
  QuoteSingle as QuoteSingleIcon,
  Clipboard,
  ClipboardCopy,
  ClipboardPaste,
  ClipboardInput,
  ClipboardOutput,
  ClipboardList,
  Scissors,
  Pickaxe,
  Eraser,
  Printer,
  Save,
  SaveAll,
  SaveAs,
  ReSave,
  Rewind,
  FastForward,
  SkipBack,
  SkipForward,
  StopCircle,
  Square as SquareIcon,
  Circle as CircleIcon2,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  ChevronsDown,
  ChevronsLeft,
  ChevronsRight,
  GripVertical,
  GripHorizontal,
  Layout,
  Layout as LayoutIcon,
  Outlet,
  Panel,
  Panels,
  Columns as ColumnsIcon,
  Row,
  Rows as RowsIcon,
  Box,
  Boxes,
  Corner,
  Corners,
  Segment,
  Segments,
  Frame,
  Frames,
  Slice,
  Slices,
  Branch,
  Branches,
  Branch as BranchIcon,
  Merge,
  Merge as MergeIcon,
  Split,
  Splits,
  Connect,
  Disconnect,
  Nodes,
  Node,
  Link,
  Links,
  Chain,
  Chains,
  ArrowRight as ArrowRightIcon,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ChevronRight as ChevronRightIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronUp as ChevronUpIcon,
  ChevronDown as ChevronDownIcon,
  ExternalLink as ExternalLinkIcon,
  ExternalLink as ExternalLinkIcon2,
  Login,
  Logout,
  User,
  User as UserIcon,
  Users as UsersIcon,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
  User as UserIcon2,
  Users as UsersIcon2,
  UserCircle,
  UserSquare,
  UserShield,
  UserX as UserXIcon,
  UserPlus as UserPlusIcon,
  UserMinus as UserMinusIcon,
  UserCheck as UserCheckIcon,
  Shield as ShieldIcon,
  ShieldX,
  ShieldLock,
  ShieldQuestion,
  ShieldZ,
  ShieldZ as ShieldZIcon,
  Lock as LockIcon,
  LockClosed,
  LockKey,
  LockKey as LockKeyIcon,
  LockKeyhole,
  LockKeyhole as LockKeyholeIcon,
  Key,
  Key as KeyIcon,
  KeyRound as KeyRoundIcon,
  Key as KeyIcon2,
  KeyRound as KeyRoundIcon2,
  Search as SearchIcon2,
  Filter as FilterIcon2,
  SortAsc as SortAscIcon,
  SortDesc as SortDescIcon,
} from '@/components/icons/lucide-fallback';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { useToast } from '@/components/ui/use-toaster';

// Types
interface DecisionInsight {
  id: string;
  createdAt: string;
  insightType: 'procurement' | 'inventory' | 'finance' | 'risk' | 'supply_chain' | 'sales';
  confidenceScore: number;
  predictedImpact: number;
  actionRequired: boolean;
  recommendedAction: string;
  evidenceSummary: string[];
  dataSources: string[];
}

interface ModelPerformance {
  modelId: string;
  modelName: string;
  version: string;
  lastRun: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1Score: number;
  isActive: boolean;
}

interface DecisionRequest {
  id: string;
  createdAt: string;
  decisionType: string;
  inputs: Record<string, any>;
  predictedOutcome: string;
  confidence: number;
  alternativeOptions: AlternativeOption[];
  explanation: string;
  similarHistoricalDecisions: string[];
}

interface AlternativeOption {
  optionId: string;
  label: string;
  predictedOutcome: string;
  confidence: number;
  expectedValue: number;
}

interface KPIMetric {
  name: string;
  value: number;
  change: number;
  trend: 'up' | 'down' | 'stable';
  color: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface ModelCardProps {
  model: ModelPerformance;
}

interface DecisionInsightCardProps {
  insight: DecisionInsight;
}

interface DecisionRequestCardProps {
  request: DecisionRequest;
}

const DECISION_INSIGHTS: DecisionInsight[] = [
  {
    id: 'DS-001',
    createdAt: '2026-12-01T10:00:00Z',
    insightType: 'procurement',
    confidenceScore: 0.94,
    predictedImpact: 12.5,
    actionRequired: true,
    recommendedAction: 'Switch supplier for Component X to Vendor Y. Estimated savings: 18%',
    evidenceSummary: [
      'Current supplier quality score: 82/100',
      'New supplier has 96/100 quality score',
      'Price comparison: 15% lower cost',
      'Delivery time improvement: 3 days faster'
    ],
    dataSources: ['Supplier Quality Database', 'Historical Performance', 'Price Benchmarking']
  },
  {
    id: 'DS-002',
    createdAt: '2026-12-01T08:30:00Z',
    insightType: 'inventory',
    confidenceScore: 0.88,
    predictedImpact: 8.3,
    actionRequired: true,
    recommendedAction: 'Reduce safety stock for Item A by 20% due to improved supplier reliability',
    evidenceSummary: [
      'On-time delivery rate improved to 97%',
      'Lead time variability reduced by 40%',
      'Stockout events decreased 60% this quarter',
      'Current safety stock: 14 days vs optimal: 11 days'
    ],
    dataSources: ['Inventory Movement History', 'Supplier Performance', 'Demand Forecast']
  },
  {
    id: 'DS-003',
    createdAt: '2026-12-01T09:15:00Z',
    insightType: 'finance',
    confidenceScore: 0.82,
    predictedImpact: 5.7,
    actionRequired: false,
    recommendedAction: 'Monitor cash flow position. Forecast shows tightening in 30 days',
    evidenceSummary: [
      'Accounts receivable aging: 32 days avg',
      'Payment terms extended by suppliers: 2.1 days',
      'Seasonal demand increase expected: 15%',
      'Current cash buffer: 45 days of operating expenses'
    ],
    dataSources: ['Financial Statements', 'Cash Flow Forecast', 'AR Aging Report']
  }
];

const MODELS: ModelPerformance[] = [
  {
    modelId: 'PROCURE-AI-2026',
    modelName: 'Procurement Intelligence',
    version: 'v2.3.1',
    lastRun: '2026-12-02T02:15:00Z',
    accuracy: 94.2,
    precision: 91.8,
    recall: 96.1,
    f1Score: 93.9,
    isActive: true
  },
  {
    modelId: 'INVENTORY-PREDICT-2026',
    modelName: 'Inventory Demand Predictor',
    version: 'v1.8.4',
    lastRun: '2026-12-02T02:00:00Z',
    accuracy: 89.5,
    precision: 87.2,
    recall: 91.8,
    f1Score: 89.4,
    isActive: true
  },
  {
    modelId: 'RISK-SCORING-2026',
    modelName: 'Supplier Risk Scorer',
    version: 'v3.0.0',
    lastRun: '2026-12-02T01:45:00Z',
    accuracy: 92.1,
    precision: 89.5,
    recall: 94.7,
    f1Score: 92.0,
    isActive: true
  },
  {
    modelId: 'COST-OPT-2026',
    modelName: 'Cost Optimization Engine',
    version: 'v1.5.2',
    lastRun: '2026-12-01T23:00:00Z',
    accuracy: 87.8,
    precision: 85.3,
    recall: 90.2,
    f1Score: 87.7,
    isActive: true
  },
  {
    modelId: 'FIN-DIAGNOSTIC-2026',
    modelName: 'Financial Diagnosis',
    version: 'v2.1.0',
    lastRun: '2026-12-01T22:30:00Z',
    accuracy: 91.3,
    precision: 88.9,
    recall: 93.7,
    f1Score: 91.2,
    isActive: false
  }
];

const DECISION_REQUESTS: DecisionRequest[] = [
  {
    id: 'DR-1001',
    createdAt: '2026-12-02T08:00:00Z',
    decisionType: 'Strategic Sourcing',
    inputs: {
      item: 'Component X',
      currentSupplier: 'Vendor A',
      budget: 150000,
      timeline: '60 days'
    },
    predictedOutcome: 'Recommend switching to Vendor Y with 85% confidence',
    confidence: 0.85,
    alternativeOptions: [
      {
        optionId: 'opt-1',
        label: 'Stay with Vendor A',
        predictedOutcome: 'Maintain current cost structure',
        confidence: 0.65,
        expectedValue: -45000
      },
      {
        optionId: 'opt-2',
        label: 'Switch to Vendor Y',
        predictedOutcome: 'Reduce costs by $27,000 (18%) and improve quality',
        confidence: 0.85,
        expectedValue: 27000
      },
      {
        optionId: 'opt-3',
        label: 'Multi-source with Vendor Z',
        predictedOutcome: 'Reduce costs by $18,500 (12.3%) with risk mitigation',
        confidence: 0.78,
        expectedValue: 18500
      }
    ],
    explanation: 'Analysis of 3 years of procurement data, vendor performance metrics, and cost benchmarking shows Vendor Y provides superior quality at lower cost with proven capacity. Risk of disruption is mitigated by Vendor Z as backup.',
    similarHistoricalDecisions: ['DR-0876', 'DR-0923', 'DR-0955']
  },
  {
    id: 'DR-1002',
    createdAt: '2026-12-02T07:30:00Z',
    decisionType: 'Inventory Replenishment',
    inputs: {
      item: 'Raw Material B',
      currentStock: 450,
      leadTime: 14,
      demandForecast: 320,
      seasonality: 1.3
    },
    predictedOutcome: 'Place order for 850 units within 48 hours',
    confidence: 0.92,
    alternativeOptions: [
      {
        optionId: 'opt-1',
        label: 'Order 850 units',
        predictedOutcome: 'Optimal inventory level maintained with minimal holding cost',
        confidence: 0.92,
        expectedValue: 15800
      },
      {
        optionId: 'opt-2',
        label: 'Order 1200 units (bulk discount)',
        predictedOutcome: 'Save $1,800 but overstock by 350 units',
        confidence: 0.75,
        expectedValue: 14200
      },
      {
        optionId: 'opt-3',
        label: 'Order 600 units',
        predictedOutcome: 'Risk stockout in 7 days due to seasonality spike',
        confidence: 0.88,
        expectedValue: 8900
      }
    ],
    explanation: 'Demand forecast adjusted for 30% seasonal increase next month. Current stock will last 1.4 days. Recommended order quantity balances holding cost against stockout risk based on ABC analysis.',
    similarHistoricalDecisions: ['DR-0982', 'DR-0999']
  }
];

export function DecisionIntelligenceDashboard() {
  const [activeTab, setActiveTab] = useState('insights');
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState('7d');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState(30000);
  const { toast } = useToast();

  const filteredInsights = DECISION_INSIGHTS.filter(i => {
    if (filter !== 'all' && i.insightType !== filter) return false;
    return i.recommendedAction.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const filteredRequests = DECISION_REQUESTS.filter(r => {
    if (searchTerm) {
      return r.decisionType.toLowerCase().includes(searchTerm.toLowerCase()) ||
             r.predictedOutcome.toLowerCase().includes(searchTerm.toLowerCase());
    }
    return true;
  });

  const KPI_METRICS: KPIMetric[] = [
    { name: 'Decision Accuracy', value: 91.4, change: 2.3, trend: 'up', color: 'text-green-600', icon: Target },
    { name: 'Automation Coverage', value: 67.8, change: 5.1, trend: 'up', color: 'text-blue-600', icon: Zap },
    { name: 'Time Saved (hrs)', value: 142, change: 18, trend: 'up', color: 'text-amber-600', icon: Clock },
    { name: 'Cost Avoidance ($)', value: 285000, change: 35000, trend: 'up', color: 'text-emerald-600', icon: DollarSign },
    { name: 'Model Uptime', value: 99.7, change: 0.2, trend: 'up', color: 'text-purple-600', icon: Battery },
    { name: 'Recommendations Acted On', value: 73.2, change: 4.1, trend: 'up', color: 'text-rose-600', icon: CheckCircle },
  ];

  return (
    <div className="h-full flex flex-col bg-slate-50">
      {/* Header */}
      <div className="border-b border-slate-200 bg-white px-4 py-3 sticky top-0 z-10">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-lg">
              <Brain className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">AI Decision Intelligence Hub</h1>
              <p className="text-sm text-slate-500">Machine learning-powered insights, predictions, and automated recommendations</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <Select value={dateRange} onValueChange={setDateRange}>
              <SelectTrigger className="w-[120px]">
                <SelectValue placeholder="Date Range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="24h">Last 24 Hours</SelectItem>
                <SelectItem value="7d">Last 7 Days</SelectItem>
                <SelectItem value="30d">Last 30 Days</SelectItem>
                <SelectItem value="90d">Last 90 Days</SelectItem>
                <SelectItem value="ytd">Year to Date</SelectItem>
              </SelectContent>
            </Select>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Search insights or decisions..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-10 w-[300px]"
              />
            </div>

            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Filter Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Insights</SelectItem>
                <SelectItem value="procurement">Procurement</SelectItem>
                <SelectItem value="inventory">Inventory</SelectItem>
                <SelectItem value="finance">Finance</SelectItem>
                <SelectItem value="risk">Risk</SelectItem>
                <SelectItem value="supply_chain">Supply Chain</SelectItem>
                <SelectItem value="sales">Sales</SelectItem>
              </SelectContent>
            </Select>

            <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} />
            <span className="text-xs text-slate-500">Auto-refresh</span>

            <Button variant="outline" size="sm">
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </Button>

            <Button variant="ghost" size="icon">
              <Settings className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {KPI_METRICS.map((metric) => (
            <KPICard key={metric.name} metric={metric} />
          ))}
        </div>
      </div>

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        <div className="border-b border-slate-200 bg-white">
          <TabsList className="mb-0">
            <TabsTrigger value="insights" className="data-[state=active]:bg-slate-100">AI Insights</TabsTrigger>
            <TabsTrigger value="models" className="data-[state=active]:bg-slate-100">Model Performance</TabsTrigger>
            <TabsTrigger value="requests" className="data-[state=active]:bg-slate-100">Decision Requests</TabsTrigger>
            <TabsTrigger value="analytics" className="data-[state=active]:bg-slate-100">AI Analytics</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="insights" className="flex-1 overflow-y-auto p-4">
          <div className="space-y-4">
            {filteredInsights.length === 0 ? (
              <div className="text-center py-12">
                <Brain className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-slate-900 mb-2">No insights found</h3>
                <p className="text-slate-500">Search or adjust filters to find decision insights</p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredInsights.map((insight) => (
                  <InsightCard key={insight.id} insight={insight} />
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="models" className="flex-1 overflow-y-auto p-4">
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Active Models</h3>
            <div className="grid gap-4">
              {MODELS.map((model) => (
                <ModelCard key={model.modelId} model={model} />
              ))}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="requests" className="flex-1 overflow-y-auto p-4">
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Decision Requests</h3>
            <div className="grid gap-4">
              {filteredRequests.map((request) => (
                <RequestCard key={request.id} request={request} />
              ))}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="analytics" className="flex-1 overflow-y-auto p-4">
          <AnalyticsView />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function KPICard({ metric }: { metric: KPIMetric }) {
  const Icon = metric.icon;
  return (
    <Card className="p-3">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">{metric.name}</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {metric.name === 'Cost Avoidance ($)' ? `$${(metric.value / 1000).toFixed(1)}K` : 
             metric.name === 'Time Saved (hrs)' ? `${metric.value}h` :
             metric.name === 'Decision Accuracy' ? `${metric.value}%` :
             metric.value}
          </p>
        </div>
        <div className={cn('p-2 rounded-lg', metric.change > 0 ? 'bg-green-100' : 'bg-red-100')}>
          <Icon className={cn('w-5 h-5', metric.change > 0 ? 'text-green-600' : 'text-red-600')} />
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className={cn('text-xs font-medium', metric.trend === 'up' ? 'text-green-600' : 'text-red-600')}>
          {metric.change > 0 ? '+' : ''}{metric.change}{metric.name.includes('%') ? '%' : ''}
        </span>
        <span className="text-xs text-slate-400">vs last period</span>
      </div>
    </Card>
  );
}

function InsightCard({ insight }: { insight: DecisionInsight }) {
  const getColor = (score: number) => {
    if (score >= 0.9) return 'bg-green-500';
    if (score >= 0.7) return 'bg-blue-500';
    if (score >= 0.5) return 'bg-amber-500';
    return 'bg-red-500';
  };

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <Badge variant="outline" className="text-xs">{insight.insightType.replace('_', ' ')}</Badge>
          <Badge variant="secondary" className="text-xs">{Math.round(insight.confidenceScore * 100)}% confidence</Badge>
        </div>
        <CardTitle className="text-base">{insight.recommendedAction}</CardTitle>
        <CardDescription className="text-xs">{insight.evidenceSummary.slice(0, 2).join(' ')}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500">Predicted Impact</span>
            <span className="font-medium text-emerald-600">{insight.predictedImpact}%</span>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-700 mb-1">Data Sources:</p>
            <div className="flex flex-wrap gap-1">
              {insight.dataSources.map((source) => (
                <Badge key={source} variant="outline" className="text-[10px]">{source}</Badge>
              ))}
            </div>
          </div>
        </div>
      </CardContent>
      {insight.actionRequired && (
        <div className="px-4 pb-3">
          <Button size="sm" className="w-full">
            Take Action
          </Button>
        </div>
      )}
    </Card>
  );
}

function ModelCard({ model }: { model: ModelPerformance }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">{model.modelName}</CardTitle>
            <CardDescription>v{model.version} • {model.isActive ? 'Active' : 'Inactive'}</CardDescription>
          </div>
          {model.isActive ? (
            <Badge className="bg-green-500/10 text-green-600">Live</Badge>
          ) : (
            <Badge variant="secondary">Paused</Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div>
            <p className="text-sm text-slate-500 mb-2">Last Run: {new Date(model.lastRun).toLocaleString()}</p>
            <div className="grid grid-cols-4 gap-4 text-center">
              <MetricGrid value={model.accuracy} label="Accuracy" unit="%" />
              <MetricGrid value={model.precision} label="Precision" unit="%" />
              <MetricGrid value={model.recall} label="Recall" unit="%" />
              <MetricGrid value={model.f1Score} label="F1 Score" unit="%" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
              <div 
                className="h-full rounded-full" 
                style={{ width: `${model.accuracy}%`, backgroundColor: model.accuracy > 90 ? '#22c55e' : model.accuracy > 80 ? '#3b82f6' : '#f59e0b' }}
              />
            </div>
            <span className="text-sm font-medium">{model.accuracy}%</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function RequestCard({ request }: { request: DecisionRequest }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle>{request.decisionType}</CardTitle>
            <CardDescription>Created: {new Date(request.createdAt).toLocaleString()}</CardDescription>
          </div>
          <Badge variant="outline">{Math.round(request.confidence * 100)}% Confidence</Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div>
            <p className="text-sm font-medium text-slate-900 mb-2">AI Prediction</p>
            <p className="text-sm text-slate-600">{request.predictedOutcome}</p>
          </div>
          
          <div>
            <p className="text-sm font-medium text-slate-900 mb-2">Alternative Options</p>
            <div className="space-y-2">
              {request.alternativeOptions.map((opt, i) => (
                <div key={opt.optionId} className="border rounded-lg p-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-medium text-slate-900">{opt.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{opt.predictedOutcome}</p>
                    </div>
                    <div className="text-right">
                      <Badge variant="outline" className="text-[10px] mb-1">{Math.round(opt.confidence * 100)}% confidence</Badge>
                      <p className="text-xs font-medium" style={{ color: opt.expectedValue > 0 ? '#22c55e' : '#ef4444' }}>
                        {opt.expectedValue > 0 ? '+' : ''}${opt.expectedValue.toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs text-slate-500">{request.explanation}</p>
          </div>
        </div>
      </CardContent>
      <div className="px-4 pb-3">
        <Button variant="outline" size="sm" className="w-full">
          Review Decision
        </Button>
      </div>
    </Card>
  );
}

function AnalyticsView() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <MetricChart title="Decision Accuracy Over Time" icon={Target} />
        <MetricChart title="AI Cost Savings" icon={DollarSign} />
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Model Performance Matrix</CardTitle>
            <CardDescription>Cross-model accuracy and efficiency comparison</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 bg-white rounded border flex items-center justify-center">
              <BarChart3 className="w-12 h-12 text-slate-300" />
              <span className="ml-3 text-slate-500">Performance visualization would appear here</span>
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
            <CardTitle>Decision Impact Analysis</CardTitle>
            <CardDescription>Value generated by AI decisions</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 bg-white rounded border flex items-center justify-center">
              <TrendingUp className="w-12 h-12 text-slate-300" />
              <span className="ml-3 text-slate-500">Impact analysis visualization</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MetricGrid({ value, label, unit }: { value: number; label: string; unit: string }) {
  return (
    <div className="text-center">
      <p className="text-2xl font-bold text-slate-900">{value}{unit}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </div>
  );
}

function MetricChart({ title, icon: Icon }: { title: string; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Icon className="w-5 h-5 text-purple-600" />
          <CardTitle className="text-base">{title}</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-48 bg-slate-50 rounded-lg flex items-center justify-center">
          <div className="text-center">
            <BarChart3 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-500">Chart visualization</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}


export default DecisionIntelligenceDashboard;