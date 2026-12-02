'use client';

import React, { useState } from 'react';
import {
  Radar,
  Shield,
  AlertTriangle,
  CheckCircle,
  Clock,
  Globe,
  Network,
  Database,
  ShieldAlert,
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
  Lock,
  LockOpen,
  KeyRound,
  Code,
  GitBranch,
  Activity,
  Radar as RadarIcon,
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
  Sun,
  Moon,
  Eye,
  EyeOff,
  SortAsc,
  SortDesc,
  Grid,
  List,
  Columns,
  Rows,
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
  Dot,
  Circle,
  Arrow as ArrowIcon,
  ExternalLink,
  Login,
  Logout,
  User,
  User as UserIcon,
  Users as UsersIcon,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
  Shield as ShieldIcon,
  ShieldAlert as ShieldAlertIcon,
  ShieldX,
  ShieldLock,
  ShieldQuestion,
  Lock as LockIcon,
  LockClosed,
  LockKey,
  LockKey as LockKeyIcon,
  Key,
  KeyRound as KeyRoundIcon,
  Search as SearchIcon,
  Filter as FilterIcon,
  SortAsc as SortAscIcon,
  SortDesc as SortDescIcon,
  TrendingUp,
  TrendingDown,
  Brain,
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
interface RiskCategory {
  id: string;
  name: string;
  description: string;
  riskScore: number;
  trend: number;
  status: 'critical' | 'high' | 'medium' | 'low';
  indicators: Indicator[];
}

interface Indicator {
  id: string;
  name: string;
  value: number;
  threshold: number;
  unit: string;
  trend: number;
  riskImpact: number;
}

interface RiskEvent {
  id: string;
  category: string;
  description: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  status: 'active' | 'mitigating' | 'resolved';
  createdAt: string;
  predictedImpact: number;
  mitigationPlan: string;
  responsibleTeam: string;
}

interface EarlyWarning {
  id: string;
  type: 'supplier' | 'market' | 'operational' | 'financial' | 'regulatory' | 'geo-political';
  confidence: number;
  timeframe: 'immediate' | 'short_term' | 'medium_term' | 'long_term';
  description: string;
  affectedEntities: string[];
  recommendedActions: string[];
}

interface RiskMetric {
  name: string;
  value: number;
  previousValue: number;
  unit: string;
  trend: 'up' | 'down' | 'stable';
  color: string;
}

const RISK_CATEGORIES: RiskCategory[] = [
  {
    id: 'supply-chain',
    name: 'Supply Chain Risk',
    description: 'Supplier failures, port congestion, transportation disruptions',
    riskScore: 6.2,
    trend: -0.8,
    status: 'medium',
    indicators: [
      { id: 'SCR-001', name: 'Single-Supplier Dependency', value: 23, threshold: 30, unit: '% of spend', trend: -3.2, riskImpact: 8 },
      { id: 'SCR-002', name: 'Port Congestion Index', value: 7.2, threshold: 5.0, unit: 'index', trend: 1.5, riskImpact: 7 },
      { id: 'SCR-003', name: 'Transit Time Variability', value: 28, threshold: 20, unit: '% variance', trend: 4.1, riskImpact: 6 },
      { id: 'SCR-004', name: 'Carrier Performance', value: 89.5, threshold: 90, unit: '% on-time', trend: 0.8, riskImpact: 5 },
    ]
  },
  {
    id: 'financial',
    name: 'Financial Risk',
    description: 'Currency fluctuations, credit exposure, cash flow pressures',
    riskScore: 3.8,
    trend: -1.2,
    status: 'low',
    indicators: [
      { id: 'FIN-001', name: 'Accounts Receivable Aging', value: 32, threshold: 45, unit: 'days avg', trend: -2.1, riskImpact: 7 },
      { id: 'FIN-002', name: 'Currency Exposure', value: 1.8, threshold: 2.0, unit: 'M USD', trend: -0.5, riskImpact: 6 },
      { id: 'FIN-003', name: 'Credit Risk Score', value: 78, threshold: 85, unit: 'score', trend: 3.4, riskImpact: 8 },
      { id: 'FIN-004', name: 'Cash Flow Coverage', value: 2.3, threshold: 3.0, unit: 'ratio', trend: 0.8, riskImpact: 5 },
    ]
  },
  {
    id: 'operational',
    name: 'Operational Risk',
    description: 'Quality issues, compliance gaps, capacity constraints',
    riskScore: 4.5,
    trend: 0.3,
    status: 'medium',
    indicators: [
      { id: 'OP-001', name: 'Quality Defect Rate', value: 1.8, threshold: 2.5, unit: '%', trend: -1.2, riskImpact: 7 },
      { id: 'OP-002', name: 'Production Downtime', value: 4.2, threshold: 6.0, unit: 'hours/month', trend: -0.5, riskImpact: 6 },
      { id: 'OP-003', name: 'Inventory Turns', value: 8.7, threshold: 10, unit: 'turns', trend: -0.8, riskImpact: 5 },
      { id: 'OP-004', name: 'Order Fulfillment Time', value: 2.8, threshold: 3.0, unit: 'days', trend: -0.3, riskImpact: 4 },
    ]
  },
  {
    id: 'market',
    name: 'Market Risk',
    description: 'Price volatility, demand shifts, competitive threats',
    riskScore: 5.1,
    trend: 2.1,
    status: 'medium',
    indicators: [
      { id: 'MKT-001', name: 'Raw Material Price Volatility', value: 34, threshold: 30, unit: '% index', trend: 5.4, riskImpact: 9 },
      { id: 'MKT-002', name: 'Demand Forecast Error', value: 18, threshold: 15, unit: '%', trend: 3.2, riskImpact: 7 },
      { id: 'MKT-003', name: 'Competitive Share Shift', value: -2.3, threshold: -1.0, unit: '%', trend: -1.8, riskImpact: 6 },
      { id: 'MKT-004', name: 'Customer Churn Rate', value: 4.1, threshold: 5.0, unit: '%', trend: -0.9, riskImpact: 5 },
    ]
  },
  {
    id: 'regulatory',
    name: 'Regulatory & Compliance Risk',
    description: 'New regulations, audit findings, license expirations',
    riskScore: 2.9,
    trend: -1.5,
    status: 'low',
    indicators: [
      { id: 'REG-001', name: 'Compliance Violations', value: 0, threshold: 3, unit: 'count', trend: -2.1, riskImpact: 8 },
      { id: 'REG-002', name: 'License Expirations', value: 2, threshold: 3, unit: 'count', trend: -1.2, riskImpact: 7 },
      { id: 'REG-003', name: 'Audit Findings Open', value: 3, threshold: 5, unit: 'count', trend: -0.8, riskImpact: 6 },
      { id: 'REG-004', name: 'Regulatory Change Index', value: 1.2, threshold: 2.0, unit: 'index', trend: 1.1, riskImpact: 4 },
    ]
  }
];

const ACTIVE_RISK_EVENTS: RiskEvent[] = [
  {
    id: 'EV-1001',
    category: 'Supply Chain Risk',
    description: 'Inbound shipment disruption requiring contingency carrier activation',
    severity: 'high',
    status: 'active',
    createdAt: '2026-12-01T08:00:00Z',
    predictedImpact: 12.5,
    mitigationPlan: 'Activate contingency carriers, expedite inbound shipments, implement inventory buffer strategy',
    responsibleTeam: 'Supply Chain Management'
  },
  {
    id: 'EV-1002',
    category: 'Market Risk',
    description: 'Raw material price volatility across key procurement categories',
    severity: 'medium',
    status: 'mitigating',
    createdAt: '2026-11-28T14:30:00Z',
    predictedImpact: 8.2,
    mitigationPlan: 'Deploy dynamic pricing engine, diversify supplier base for raw materials, hedge 60% of exposure',
    responsibleTeam: 'Procurement & Finance'
  },
  {
    id: 'EV-1003',
    category: 'Operational Risk',
    description: 'Quality variance identified and resolved via corrective action plan',
    severity: 'low',
    status: 'resolved',
    createdAt: '2026-11-25T09:00:00Z',
    predictedImpact: 3.1,
    mitigationPlan: 'Quality improvement initiative completed, corrective actions implemented and verified',
    responsibleTeam: 'Quality Assurance'
  }
];

const EARLY_WARNINGS: EarlyWarning[] = [
  {
    id: 'EW-001',
    type: 'supplier',
    confidence: 0.85,
    timeframe: 'medium_term',
    description: 'Key supplier in Southeast Asia shows declining financial health indicators',
    affectedEntities: ['Supplier: ABC Electronics', 'Product: Component X'],
    recommendedActions: [
      'Initiate supplier scorecard review within 48 hours',
      'Identify and qualify 2 alternative suppliers',
      'Review contract terms for force majeure clauses',
      'Develop contingency production plan'
    ]
  },
  {
    id: 'EW-002',
    type: 'market',
    confidence: 0.78,
    timeframe: 'short_term',
    description: 'Raw material prices expected to spike following anticipated geopolitical developments',
    affectedEntities: ['Aluminum', 'Copper'],
    recommendedActions: [
      'Activate commodity hedging program',
      'Explore alternative materials with engineering team',
      'Negotiate price adjustment clauses',
      'Increase inventory buffer for critical components'
    ]
  },
  {
    id: 'EW-003',
    type: 'operational',
    confidence: 0.92,
    timeframe: 'immediate',
    description: 'Warehouse capacity approaching critical threshold during peak season',
    affectedEntities: ['Warehouse: WH-East-01', 'Warehouse: WH-West-02'],
    recommendedActions: [
      'Activate overflow storage at WH-East-02',
      'Prioritize high-margin SKUs for in-warehouse fulfillment',
      'Engage 3PL partner for overflow capacity',
      'Implement zone skipping strategy'
    ]
  },
  {
    id: 'EW-004',
    type: 'regulatory',
    confidence: 0.88,
    timeframe: 'long_term',
    description: 'New data privacy regulations upcoming in EU - impact on customer data',
    affectedEntities: ['Customer Database', 'Analytics Platform'],
    recommendedActions: [
      'Conduct data audit for GDPR compliance',
      'Update privacy policy documentation',
      'Implement data encryption at rest',
      'Train teams on new requirements'
    ]
  }
];

const RISK_METRICS: RiskMetric[] = [
  { name: 'Overall Risk Score', value: 47.6, previousValue: 51.2, unit: '', trend: 'down', color: 'text-emerald-600' },
  { name: 'Critical Risks', value: 3, previousValue: 5, unit: 'count', trend: 'down', color: 'text-emerald-600' },
  { name: 'High Priority Alerts', value: 12, previousValue: 18, unit: 'count', trend: 'down', color: 'text-amber-600' },
  { name: 'Mitigation Completion', value: 78, previousValue: 65, unit: '%', trend: 'up', color: 'text-blue-600' },
  { name: 'Risk Coverage', value: 94, previousValue: 92, unit: '%', trend: 'up', color: 'text-green-600' },
  { name: 'False Positive Rate', value: 8, previousValue: 12, unit: '%', trend: 'down', color: 'text-emerald-600' },
];

export function RiskRadarDashboard() {
  const [activeTab, setActiveTab] = useState('overview');
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState('30d');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const filteredEvents = ACTIVE_RISK_EVENTS.filter(e => {
    if (searchTerm) {
      return e.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
             e.responsibleTeam?.toLowerCase().includes(searchTerm.toLowerCase());
    }
    if (filter !== 'all' && e.severity !== filter) return false;
    return true;
  });

  return (
    <div className="h-full flex flex-col bg-slate-50">
      {/* Header */}
      <div className="border-b border-slate-200 bg-white px-4 py-3 sticky top-0 z-10">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-100 rounded-lg">
              <Radar className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Risk Radar</h1>
              <p className="text-sm text-slate-500">Unified risk intelligence, early warning system & threat analysis</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <Select value={dateRange} onValueChange={setDateRange}>
              <SelectTrigger className="w-[120px]">
                <SelectValue placeholder="Date Range" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7d">Last 7 Days</SelectItem>
                <SelectItem value="30d">Last 30 Days</SelectItem>
                <SelectItem value="90d">Last 90 Days</SelectItem>
                <SelectItem value="ytd">Year to Date</SelectItem>
              </SelectContent>
            </Select>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder="Search risk events..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-10 w-[200px]"
              />
            </div>

            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Filter Severity" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Severities</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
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

      {/* Risk Metrics */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {RISK_METRICS.map((metric) => (
            <RiskMetricCard key={metric.name} metric={metric} />
          ))}
        </div>
      </div>

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        <div className="border-b border-slate-200 bg-white">
          <TabsList className="mb-0">
            <TabsTrigger value="overview" className="data-[state=active]:bg-slate-100">Overview</TabsTrigger>
            <TabsTrigger value="events" className="data-[state=active]:bg-slate-100">Risk Events</TabsTrigger>
            <TabsTrigger value="warnings" className="data-[state=active]:bg-slate-100">Early Warnings</TabsTrigger>
            <TabsTrigger value="categories" className="data-[state=active]:bg-slate-100">Risk Categories</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="flex-1 overflow-y-auto p-4">
          <OverviewView categories={RISK_CATEGORIES} />
        </TabsContent>

        <TabsContent value="events" className="flex-1 overflow-y-auto p-4">
          <EventsView events={filteredEvents} />
        </TabsContent>

        <TabsContent value="warnings" className="flex-1 overflow-y-auto p-4">
          <WarningsView warnings={EARLY_WARNINGS} />
        </TabsContent>

        <TabsContent value="categories" className="flex-1 overflow-y-auto p-4">
          <CategoriesView categories={RISK_CATEGORIES} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function RiskMetricCard({ metric }: { metric: RiskMetric }) {
  const change = metric.value - metric.previousValue;
  const changePercent = ((change / metric.previousValue) * 100).toFixed(1);
  
  return (
    <Card className="p-3">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">{metric.name}</p>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {metric.unit === '%' ? `${metric.value}%` : metric.value}
          </p>
        </div>
        <div className={cn('p-2 rounded-lg', metric.trend === 'up' ? 'bg-red-100' : 'bg-green-100')}>
          {metric.trend === 'up' ? (
            <TrendingUp className="w-5 h-5 text-red-600" />
          ) : (
            <TrendingDown className="w-5 h-5 text-emerald-600" />
          )}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className={cn('text-xs font-medium', metric.trend === 'up' ? 'text-red-600' : 'text-emerald-600')}>
          {change > 0 ? '+' : ''}{changePercent}%
        </span>
        <span className="text-xs text-slate-400">vs previous</span>
      </div>
    </Card>
  );
}

function OverviewView({ categories }: { categories: RiskCategory[] }) {
  const highRiskCategories = categories.filter(c => c.status === 'high' || c.status === 'critical');
  const avgRiskScore = categories.reduce((sum, c) => sum + c.riskScore, 0) / categories.length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryCard 
          title="Overall Risk Score" 
          value={avgRiskScore.toFixed(1)} 
          unit="/10" 
          status={avgRiskScore > 7 ? 'critical' : avgRiskScore > 5 ? 'high' : 'medium'}
          description="Current aggregated risk across all domains"
        />
        <SummaryCard 
          title="High Severity Risks" 
          value={highRiskCategories.length.toString()} 
          status={highRiskCategories.length > 0 ? 'high' : 'low'}
          description="Categories requiring immediate attention"
        />
        <SummaryCard 
          title="Risk Trend" 
          value={categories.reduce((sum, c) => sum + c.trend, 0) / categories.length * 10} 
          unit="points" 
          status={categories.reduce((sum, c) => sum + c.trend, 0) / categories.length > 0 ? 'low' : 'high'}
          description="Overall risk trend direction"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {categories.map((category) => (
          <RiskCategoryCard key={category.id} category={category} />
        ))}
      </div>
    </div>
  );
}

function EventsView({ events }: { events: RiskEvent[] }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-slate-900">Active Risk Events</h3>
      <div className="space-y-3">
        {events.length === 0 ? (
          <div className="text-center py-8">
            <CheckCircle className="w-12 h-12 text-emerald-300 mx-auto mb-4" />
            <h4 className="text-lg font-medium text-slate-900 mb-2">No Active Risks</h4>
            <p className="text-slate-500">All risk events have been resolved</p>
          </div>
        ) : (
          events.map((event) => (
            <RiskEventCard key={event.id} event={event} />
          ))
        )}
      </div>
    </div>
  );
}

function WarningsView({ warnings }: { warnings: EarlyWarning[] }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-slate-900">Early Warning Signals</h3>
      <div className="space-y-3">
        {warnings.map((warning) => (
          <WarningCard key={warning.id} warning={warning} />
        ))}
      </div>
    </div>
  );
}

function CategoriesView({ categories }: { categories: RiskCategory[] }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-slate-900">Risk Categories</h3>
      <div className="space-y-4">
        {categories.map((category) => (
          <CategoryDetailCard key={category.id} category={category} />
        ))}
      </div>
    </div>
  );
}

// Sub-component implementations
function SummaryCard({ title, value, unit, status, description }: any) {
  const colorMap: Record<string, string> = {
    critical: 'text-red-600',
    high: 'text-amber-600',
    medium: 'text-blue-600',
    low: 'text-emerald-600'
  };
  
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{title}</CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold text-slate-900">
          {value}{unit}
        </div>
        <Badge className={cn('mt-2 text-xs', colorMap[status])}>
          {status.toUpperCase()}
        </Badge>
      </CardContent>
    </Card>
  );
}

function RiskCategoryCard({ category }: { category: RiskCategory }) {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'critical': return 'bg-red-500';
      case 'high': return 'bg-amber-500';
      case 'medium': return 'bg-blue-500';
      case 'low': return 'bg-green-500';
      default: return 'bg-slate-500';
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <CardTitle className="text-base">{category.name}</CardTitle>
          <div className={cn('w-2 h-2 rounded-full', getStatusColor(category.status))} />
        </div>
        <CardDescription className="text-xs">{category.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm text-slate-500">Risk Score</span>
          <span className="font-bold text-slate-900">{category.riskScore}/10</span>
        </div>
        <div className="flex items-center gap-2 mb-3">
          <Progress value={category.riskScore * 10} className="flex-1 h-2" />
          <span className={cn('text-xs font-medium', category.trend !== 0 ? 'text-emerald-600' : 'text-slate-500')}>
            {category.trend > 0 ? '+' : ''}{category.trend}
          </span>
        </div>
        <div className="text-xs text-slate-500">{category.indicators.length} indicators monitored</div>
      </CardContent>
    </Card>
  );
}

function RiskEventCard({ event }: { event: RiskEvent }) {
  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-100 text-red-800 border-red-200';
      case 'high': return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'medium': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'low': return 'bg-green-100 text-green-800 border-green-200';
      default: return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-red-50';
      case 'mitigating': return 'bg-amber-50';
      case 'resolved': return 'bg-green-50';
      default: return 'bg-slate-50';
    }
  };

  return (
    <Card className={cn('border-l-4', getStatusColor(event.status))}>
      <div className="px-4 pt-4">
        <div className="flex items-start justify-between">
          <div>
            <Badge className={cn('text-xs mb-2', getSeverityColor(event.severity))}>
              {event.severity.toUpperCase()} - {event.status.toUpperCase()}
            </Badge>
            <h4 className="font-medium text-slate-900">{event.category}</h4>
          </div>
          <span className="text-xs text-slate-500">{new Date(event.createdAt).toLocaleDateString()}</span>
        </div>
      </div>
      <CardContent className="pt-0">
        <p className="text-sm text-slate-600 mb-3">{event.description}</p>
        
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm mb-3">
          <div>
            <span className="text-slate-500">Predicted Impact</span>
            <p className="font-medium text-amber-600">{event.predictedImpact}%</p>
          </div>
          <div>
            <span className="text-slate-500">Responsible Team</span>
            <p className="font-medium">{event.responsibleTeam}</p>
          </div>
          <div>
            <span className="text-slate-500">Mitigation Plan</span>
            <p className="font-medium text-sm truncating">{event.mitigationPlan}</p>
          </div>
        </div>

        <div className="flex gap-2">
          <Button size="sm" variant="outline">
            View Details
          </Button>
          <Button size="sm" className={event.status === 'active' ? 'bg-amber-600 hover:bg-amber-700' : ''}>
            {event.status === 'active' ? 'Mitigate Risk' : 'Mark Resolved'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function WarningCard({ warning }: { warning: EarlyWarning }) {
  const getTypeColor = (type: string) => {
    switch (type) {
      case 'supplier': return 'bg-orange-100 text-orange-800';
      case 'market': return 'bg-blue-100 text-blue-800';
      case 'operational': return 'bg-green-100 text-green-800';
      case 'financial': return 'bg-purple-100 text-purple-800';
      case 'regulatory': return 'bg-red-100 text-red-800';
      case 'geo-political': return 'bg-amber-100 text-amber-800';
      default: return 'bg-slate-100 text-slate-800';
    }
  };

  const getFrameColor = (timeframe: string) => {
    switch (timeframe) {
      case 'immediate': return 'border-red-500';
      case 'short_term': return 'border-amber-500';
      case 'medium_term': return 'border-blue-500';
      case 'long_term': return 'border-slate-500';
      default: return 'border-slate-500';
    }
  };

  return (
    <div className={cn('p-4 bg-white rounded-lg border shadow-sm', getFrameColor(warning.timeframe))}>
      <div className="flex items-start gap-3">
        <div className={cn('p-2 rounded-lg', getTypeColor(warning.type))}>
          <Brain className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="outline" className="text-xs">{warning.type.replace('_', ' ')}</Badge>
            <Badge variant="outline" className="text-xs">{warning.timeframe.replace('_', ' ')}</Badge>
            <Badge className={cn('text-xs', getTypeColor(warning.type))}>{Math.round(warning.confidence * 100)}% confidence</Badge>
          </div>
          <p className="text-sm text-slate-900 mb-2">{warning.description}</p>
          {warning.affectedEntities.length > 0 && (
            <div className="mb-2">
              <span className="text-xs text-slate-500">Affected: </span>
              <div className="flex flex-wrap gap-1 mt-1">
                {warning.affectedEntities.map((entity) => (
                  <Badge key={entity} variant="outline" className="text-[10px]">{entity}</Badge>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="text-xs font-medium text-slate-700 mb-1">Recommended Actions:</p>
            <ul className="space-y-1">
              {warning.recommendedActions.slice(0, 3).map((action, i) => (
                <li key={i} className="text-xs text-slate-600 flex items-start gap-2">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-500 mt-0.5 flex-shrink-0" />
                  {action}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function CategoryDetailCard({ category }: { category: RiskCategory }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{category.name}</CardTitle>
        <CardDescription>{category.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-slate-500">Risk Score</span>
              <span className="font-bold text-slate-900">{category.riskScore}/10</span>
            </div>
            <Progress value={category.riskScore * 10} className="h-2" />
          </div>
          
          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">Key Indicators</p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">Indicator</TableHead>
                  <TableHead className="text-xs">Value</TableHead>
                  <TableHead className="text-xs">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {category.indicators.slice(0, 4).map((indicator) => (
                  <TableRow key={indicator.id}>
                    <TableCell className="text-xs">{indicator.name}</TableCell>
                    <TableCell className="text-xs font-mono">
                      {indicator.value}{indicator.unit}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">
                        {indicator.value > indicator.threshold ? 'Above Threshold' : 'Normal'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default RiskRadarDashboard;