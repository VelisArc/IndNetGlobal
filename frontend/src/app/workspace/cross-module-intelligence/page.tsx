'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Zap,
  GitBranch,
  Brain,
  Search,
  Filter,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  Eye,
  Settings,
  Plus,
  Download,
  RefreshCw,
  Network,
  Lightbulb,
  TrendingUp,
  Target,
  Bot,
  Layers,
  Activity,
  Shield,
  Database,
  Terminal,
  Box,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Bell,
  Flag,
  Star,
  Share2,
  Copy,
  Edit2,
  Trash2,
  Calendar,
  Users,
  FileText,
  PieChart,
  LineChart,
  BarChart2,
  ScatterChart,
  AlertCircle,
  Info,
  HelpCircle,
  ExternalLink,
  Maximize2,
  Minimize2,
  Grid,
  List,
  MapPin,
  Truck,
  Factory,
  DollarSign,
  CreditCard,
  Package,
  UserCheck,
  ShieldCheck,
  Award,
  Zap as ZapIcon,
  BrainCircuit,
  Globe,
  Lock,
  Key,
  Cloud,
  Server,
  Cpu,
  HardDrive,
  Monitor,
  Smartphone,
  Wifi,
  Bluetooth,
  Usb,
  Camera,
  Mic,
  Speaker,
  Headphones,
  Keyboard,
  Mouse,
  Printer,
  Phone,
  Mail,
  MessageSquare,
  Send,
  Inbox,
  Archive,
  Trash,
  Star as StarIcon,
  Heart,
  ThumbsUp,
  ThumbsDown,
  Flag as FlagIcon,
  Bookmark,
  Tag,
  Link2,
  Unlink,
  Lock as LockIcon,
  Unlock,
  Key as KeyIcon,
  Shield as ShieldIcon,
  AlertTriangle as AlertTriangleIcon,
  CheckCircle as CheckCircleIcon,
  XCircle as XCircleIcon,
  Info as InfoIcon,
  HelpCircle as HelpCircleIcon,
  Circle,
  Square,
  Triangle,
  Diamond,
  Hexagon,
  Octagon,
  Pentagon,
  Wrench,
  Leaf,
  Megaphone,
  Webhook,
  Radar,
  Gauge,
} from '@/components/icons/lucide-fallback';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { apiClient } from '@/lib/api-client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from '@/components/ui/command';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { ChartContainer, ChartTooltip, ChartLegend } from '@/components/ui/chart';
import {
  LineChart as RechartsLineChart,
  Line,
  AreaChart,
  Area,
  BarChart as RechartsBarChart,
  Bar,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend as RechartsLegend,
  ResponsiveContainer,
  ScatterChart as RechartsScatterChart,
  Scatter,
} from 'recharts';

// ============================================================
// Types
// ============================================================

interface Signal {
  id: string;
  sourceModule: string;
  signalType: string;
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical';
  status: 'active' | 'acknowledged' | 'investigating' | 'resolved' | 'suppressed' | 'escalated';
  title: string;
  description?: string;
  entityType?: string;
  entityId?: string;
  correlationId?: string;
  payload?: Record<string, any>;
  context?: Record<string, any>;
  metadata?: Record<string, any>;
  tags?: string[];
  triggeredByUserId?: string;
  acknowledgedByUserId?: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  escalationCount: number;
  lastEscalatedAt?: string;
  isCorrelated: boolean;
  correlatedSignalId?: string;
  correlationMetadata?: Record<string, any>;
  confidenceScore?: number;
  isAutomated: boolean;
  automationRuleId?: string;
  createdAt: string;
  updatedAt: string;
}

interface Correlation {
  id: string;
  sourceSignalId: string;
  targetSignalId: string;
  correlationId: string;
  correlationType: string;
  strength: 'weak' | 'moderate' | 'strong' | 'very_strong';
  direction: 'unidirectional' | 'bidirectional' | 'multidirectional';
  status: 'proposed' | 'validated' | 'rejected' | 'expired' | 'superseded';
  confidenceScore: number;
  statisticalSignificance?: number;
  timeLagMinutes?: number;
  evidence?: Record<string, any>;
  supportingData?: Record<string, any>;
  description?: string;
  businessImpact?: string;
  recommendedActions?: string[];
  detectedByUserId?: string;
  validatedByUserId?: string;
  validatedAt?: string;
  expiresAt?: string;
  isAutomated: boolean;
  detectionRuleId?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  sourceSignal?: Signal;
  targetSignal?: Signal;
}

interface Insight {
  id: string;
  insightType: string;
  category: string;
  priority: 'low' | 'medium' | 'high' | 'critical' | 'urgent';
  status: 'draft' | 'generated' | 'reviewed' | 'approved' | 'actioned' | 'dismissed' | 'expired' | 'archived';
  title: string;
  description: string;
  executiveSummary?: string;
  correlationId?: string;
  primarySignalId?: string;
  supportingSignalIds?: string[];
  affectedEntities?: Array<{ entityType: string; entityId: string; impactLevel: string; impactDescription: string }>;
  impactAssessment?: Record<string, any>;
  evidence?: Record<string, any>;
  methodology?: Record<string, any>;
  assumptions?: string[];
  limitations?: string[];
  recommendedActions?: Array<{ action: string; description: string; priority: string; estimatedEffort: string; estimatedImpact: string; ownerRole: string; deadline: string; dependencies: string[]; kpis: string[] }>;
  alternativeScenarios?: Array<{ name: string; description: string; probability: number; impact: Record<string, any> }>;
  benchmarks?: Array<{ metric: string; currentValue: number; benchmarkValue: number; source: string; period: string }>;
  confidenceScore?: number;
  accuracyScore?: number;
  generatedBy: string;
  generatedByUserId?: string;
  reviewedByUserId?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  approvedByUserId?: string;
  approvedAt?: string;
  expiresAt?: string;
  viewCount: number;
  actionCount: number;
  feedback?: Array<{ userId: string; rating: number; comment: string; createdAt: string }>;
  metadata?: Record<string, any>;
  isAutomated: boolean;
  generationRuleId?: string;
  createdAt: string;
  updatedAt: string;
}

interface DashboardStats {
  totalSignals: number;
  activeSignals: number;
  criticalSignals: number;
  totalCorrelations: number;
  validatedCorrelations: number;
  totalInsights: number;
  actionableInsights: number;
  knowledgeGraphNodes: number;
  knowledgeGraphEdges: number;
  deployedModels: number;
  activeAgents: number;
  recentActivity: Array<{ type: string; count: number; period: string }>;
}

interface SignalTrend {
  date: string;
  count: number;
  bySeverity: Record<string, number>;
}

interface CorrelationNetwork {
  nodes: Array<{ id: string; label: string; module: string; signalCount: number }>;
  edges: Array<{ source: string; target: string; weight: number; type: string }>;
}

interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ============================================================
// API Functions
// ============================================================

const unwrap = <T,>(request: Promise<{ data: T }>): Promise<T> =>
  request.then((response) => response.data);

const api = {
  getDashboardStats: () =>
    unwrap(apiClient.get<DashboardStats>('/private/cross-module-intelligence/dashboard/stats')),
  getSignalTrends: (days: number) =>
    unwrap(apiClient.get<SignalTrend[]>(`/private/cross-module-intelligence/dashboard/signal-trends?days=${days}`)),
  getCorrelationNetwork: (minConfidence: number) =>
    unwrap(apiClient.get<CorrelationNetwork>(`/private/cross-module-intelligence/dashboard/correlation-network?minConfidence=${minConfidence}`)),
  getSignals: (params: URLSearchParams) =>
    unwrap(apiClient.get<PaginatedResponse<Signal>>(`/private/cross-module-intelligence/signals?${params}`)),
  getCorrelations: (params: URLSearchParams) =>
    unwrap(apiClient.get<PaginatedResponse<Correlation>>(`/private/cross-module-intelligence/correlations?${params}`)),
  getInsights: (params: URLSearchParams) =>
    unwrap(apiClient.get<PaginatedResponse<Insight>>(`/private/cross-module-intelligence/insights?${params}`)),
  acknowledgeSignal: (id: string) => apiClient.patch(`/private/cross-module-intelligence/signals/${id}/acknowledge`, {}),
  resolveSignal: (id: string, notes?: string) => apiClient.patch(`/private/cross-module-intelligence/signals/${id}/resolve`, { notes }),
  validateCorrelation: (id: string, status: string) => apiClient.patch(`/private/cross-module-intelligence/correlations/${id}/validate`, { status }),
  updateInsightStatus: (id: string, status: string, notes?: string) => apiClient.patch(`/private/cross-module-intelligence/insights/${id}/status`, { status, notes }),
  generateInsights: (correlationIds: string[] = []) =>
    unwrap(apiClient.post<Insight[]>('/private/cross-module-intelligence/insights/generate', { correlationIds })),
  runBatchCorrelation: (timeWindowHours: number) =>
    unwrap(apiClient.post<Correlation[]>(`/private/cross-module-intelligence/signals/batch-correlation?timeWindowHours=${timeWindowHours}`, {})),
  rebuildKnowledgeGraph: () => apiClient.post('/private/cross-module-intelligence/knowledge-graph/rebuild', {}),
  getKnowledgeGraph: (params: URLSearchParams) => apiClient.get(`/private/cross-module-intelligence/knowledge-graph?${params}`),
  findPath: (sourceId: string, targetId: string) => apiClient.post('/private/cross-module-intelligence/knowledge-graph/path', { sourceNodeId: sourceId, targetNodeId: targetId }),
  computeCentrality: () => apiClient.get('/private/cross-module-intelligence/knowledge-graph/centrality'),
};

// ============================================================
// Utility Functions
// ============================================================

const severityColors: Record<string, string> = {
  info: 'bg-blue-100 text-blue-800',
  low: 'bg-green-100 text-green-800',
  medium: 'bg-yellow-100 text-yellow-800',
  high: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
};

const statusColors: Record<string, string> = {
  active: 'bg-blue-100 text-blue-800',
  acknowledged: 'bg-yellow-100 text-yellow-800',
  investigating: 'bg-purple-100 text-purple-800',
  resolved: 'bg-green-100 text-green-800',
  suppressed: 'bg-gray-100 text-gray-800',
  escalated: 'bg-red-100 text-red-800',
};

const priorityColors: Record<string, string> = {
  low: 'bg-gray-100 text-gray-800',
  medium: 'bg-blue-100 text-blue-800',
  high: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
  urgent: 'bg-purple-100 text-purple-800',
};

const insightStatusColors: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-800',
  generated: 'bg-blue-100 text-blue-800',
  reviewed: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  actioned: 'bg-purple-100 text-purple-800',
  dismissed: 'bg-gray-100 text-gray-800',
  expired: 'bg-gray-100 text-gray-800',
  archived: 'bg-gray-100 text-gray-800',
};

const correlationStrengthColors: Record<string, string> = {
  weak: 'bg-gray-100 text-gray-800',
  moderate: 'bg-blue-100 text-blue-800',
  strong: 'bg-orange-100 text-orange-800',
  very_strong: 'bg-red-100 text-red-800',
};

const correlationStatusColors: Record<string, string> = {
  proposed: 'bg-yellow-100 text-yellow-800',
  validated: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  expired: 'bg-gray-100 text-gray-800',
  superseded: 'bg-purple-100 text-purple-800',
};

function formatDate(dateString: string): string {
  return format(new Date(dateString), 'MMM d, yyyy HH:mm');
}

function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return format(date, 'MMM d, yyyy');
}

function getModuleIcon(module: string): React.ReactNode {
  const icons: Record<string, React.ReactNode> = {
    procurement: <Package className="h-4 w-4" />,
    inventory: <Box className="h-4 w-4" />,
    finance: <DollarSign className="h-4 w-4" />,
    supply_chain: <Truck className="h-4 w-4" />,
    quality: <ShieldCheck className="h-4 w-4" />,
    risk: <AlertTriangle className="h-4 w-4" />,
    supplier: <Users className="h-4 w-4" />,
    logistics: <Truck className="h-4 w-4" />,
    production: <Factory className="h-4 w-4" />,
    sales: <TrendingUp className="h-4 w-4" />,
    crm: <Users className="h-4 w-4" />,
    compliance: <Shield className="h-4 w-4" />,
    esg: <Leaf className="h-4 w-4" />,
    warehouse: <Box className="h-4 w-4" />,
    transport: <Truck className="h-4 w-4" />,
    customs: <Globe className="h-4 w-4" />,
    treasury: <CreditCard className="h-4 w-4" />,
    contracts: <FileText className="h-4 w-4" />,
    workforce: <Users className="h-4 w-4" />,
    maintenance: <Wrench className="h-4 w-4" />,
    fleet: <Truck className="h-4 w-4" />,
    asset: <Box className="h-4 w-4" />,
    project: <Target className="h-4 w-4" />,
    marketing: <Megaphone className="h-4 w-4" />,
    customer_success: <Heart className="h-4 w-4" />,
    ai_intelligence: <Brain className="h-4 w-4" />,
    analytics: <BarChart3 className="h-4 w-4" />,
    automation: <Zap className="h-4 w-4" />,
    integration: <Link2 className="h-4 w-4" />,
    webhook: <Webhook className="h-4 w-4" />,
    event_store: <Database className="h-4 w-4" />,
    audit: <FileText className="h-4 w-4" />,
    security: <Shield className="h-4 w-4" />,
    notification: <Bell className="h-4 w-4" />,
    document: <FileText className="h-4 w-4" />,
    chat: <MessageSquare className="h-4 w-4" />,
    iot: <Cpu className="h-4 w-4" />,
    blockchain: <Link2 className="h-4 w-4" />,
  };
  return icons[module] || <Box className="h-4 w-4" />;
}

function getModuleColor(module: string): string {
  const colors: Record<string, string> = {
    procurement: 'bg-blue-100 text-blue-800',
    inventory: 'bg-green-100 text-green-800',
    finance: 'bg-emerald-100 text-emerald-800',
    supply_chain: 'bg-orange-100 text-orange-800',
    quality: 'bg-purple-100 text-purple-800',
    risk: 'bg-red-100 text-red-800',
    supplier: 'bg-indigo-100 text-indigo-800',
    logistics: 'bg-amber-100 text-amber-800',
    production: 'bg-cyan-100 text-cyan-800',
    sales: 'bg-green-100 text-green-800',
    crm: 'bg-pink-100 text-pink-800',
    compliance: 'bg-red-100 text-red-800',
    esg: 'bg-green-100 text-green-800',
    warehouse: 'bg-blue-100 text-blue-800',
    transport: 'bg-orange-100 text-orange-800',
    customs: 'bg-violet-100 text-violet-800',
    treasury: 'bg-emerald-100 text-emerald-800',
    contracts: 'bg-indigo-100 text-indigo-800',
    workforce: 'bg-purple-100 text-purple-800',
    maintenance: 'bg-amber-100 text-amber-800',
    fleet: 'bg-cyan-100 text-cyan-800',
    asset: 'bg-blue-100 text-blue-800',
    project: 'bg-green-100 text-green-800',
    marketing: 'bg-pink-100 text-pink-800',
    customer_success: 'bg-red-100 text-red-800',
    ai_intelligence: 'bg-purple-100 text-purple-800',
    analytics: 'bg-blue-100 text-blue-800',
    automation: 'bg-yellow-100 text-yellow-800',
    integration: 'bg-green-100 text-green-800',
    webhook: 'bg-gray-100 text-gray-800',
    event_store: 'bg-gray-100 text-gray-800',
    audit: 'bg-gray-100 text-gray-800',
    security: 'bg-red-100 text-red-800',
    notification: 'bg-blue-100 text-blue-800',
    document: 'bg-indigo-100 text-indigo-800',
    chat: 'bg-green-100 text-green-800',
    iot: 'bg-cyan-100 text-cyan-800',
    blockchain: 'bg-amber-100 text-amber-800',
  };
  return colors[module] || 'bg-gray-100 text-gray-800';
}

// ============================================================
// Components
// ============================================================

function StatCard({ title, value, change, icon, color }: { title: string; value: string | number; change?: string; icon: React.ReactNode; color: string }) {
  return (
    <Card className="relative overflow-hidden">
      <div className="absolute top-0 right-0 h-full w-1/2 opacity-5" style={{ background: `linear-gradient(135deg, ${color} 0%, transparent 100%)` }} />
      <CardContent className="p-5 relative">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500">{title}</p>
            <p className="text-3xl font-bold text-slate-900 mt-1">{value}</p>
            {change && <p className="text-sm text-green-600 mt-1">{change}</p>}
          </div>
          <div className={`p-3 rounded-xl ${color}10`}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function SignalRow({ signal, onAcknowledge, onResolve, onView }: { signal: Signal; onAcknowledge: (id: string) => void; onResolve: (id: string) => void; onView: (id: string) => void }) {
  return (
    <TableRow className="hover:bg-slate-50 cursor-pointer" onClick={() => onView(signal.id)}>
      <TableCell className="font-mono text-xs text-slate-500">{signal.id.slice(0, 8)}...</TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <span className={getModuleColor(signal.sourceModule)}>{getModuleIcon(signal.sourceModule)}</span>
          <span className="text-sm font-medium capitalize">{signal.sourceModule.replace(/_/g, ' ')}</span>
        </div>
      </TableCell>
      <TableCell>
        <Badge variant="secondary" className="text-xs">{signal.signalType.replace(/_/g, ' ')}</Badge>
      </TableCell>
      <TableCell>
        <Badge className={severityColors[signal.severity]}>{signal.severity.toUpperCase()}</Badge>
      </TableCell>
      <TableCell>
        <Badge className={statusColors[signal.status]}>{signal.status.replace(/_/g, ' ')}</Badge>
      </TableCell>
      <TableCell className="max-w-xs truncate">{signal.title}</TableCell>
      <TableCell className="text-slate-500 text-sm">{formatRelativeTime(signal.createdAt)}</TableCell>
      <TableCell>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onView(signal.id)}>
              <Eye className="h-4 w-4 mr-2" /> View Details
            </DropdownMenuItem>
            {signal.status === 'active' && (
              <div className="flex gap-2">
                <DropdownMenuItem onClick={() => onAcknowledge(signal.id)}>
                  <CheckCircle className="h-4 w-4 mr-2" /> Acknowledge
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onResolve(signal.id)}>
                  <CheckCircleIcon className="h-4 w-4 mr-2" /> Resolve
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </div>
            )}
            <DropdownMenuItem>
              <Flag className="h-4 w-4 mr-2" /> Flag for Review
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Share2 className="h-4 w-4 mr-2" /> Share
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}

function CorrelationRow({ correlation, onValidate, onView }: { correlation: Correlation; onValidate: (id: string, status: string) => void; onView: (id: string) => void }) {
  return (
    <TableRow className="hover:bg-slate-50 cursor-pointer" onClick={() => onView(correlation.id)}>
      <TableCell className="font-mono text-xs text-slate-500">{correlation.correlationId.slice(0, 20)}...</TableCell>
      <TableCell>
        <Badge variant="secondary" className="text-xs capitalize">{correlation.correlationType.replace(/_/g, ' ')}</Badge>
      </TableCell>
      <TableCell>
        <Badge className={correlationStrengthColors[correlation.strength]}>{correlation.strength.replace(/_/g, ' ')}</Badge>
      </TableCell>
      <TableCell>
        <Badge variant="outline" className="text-xs capitalize">{correlation.direction.replace(/_/g, ' ')}</Badge>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Progress value={Math.round(correlation.confidenceScore * 100)} className="flex-1 h-2" />
          <span className="text-sm font-mono text-slate-600">{(correlation.confidenceScore * 100).toFixed(0)}%</span>
        </div>
      </TableCell>
      <TableCell>
        <Badge className={correlationStatusColors[correlation.status]}>{correlation.status}</Badge>
      </TableCell>
      <TableCell className="max-w-xs truncate">{correlation.description || 'No description'}</TableCell>
      <TableCell className="text-slate-500 text-sm">{formatRelativeTime(correlation.createdAt)}</TableCell>
      <TableCell>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onView(correlation.id)}>
              <Eye className="h-4 w-4 mr-2" /> View Details
            </DropdownMenuItem>
            {correlation.status === 'proposed' && (
              <div className="flex gap-2">
                <DropdownMenuItem onClick={() => onValidate(correlation.id, 'validated')}>
                  <CheckCircle className="h-4 w-4 mr-2" /> Validate
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onValidate(correlation.id, 'rejected')}>
                  <XCircle className="h-4 w-4 mr-2" /> Reject
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </div>
            )}
            <DropdownMenuItem>
              <Share2 className="h-4 w-4 mr-2" /> Share
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}

function InsightRow({ insight, onUpdateStatus, onView }: { insight: Insight; onUpdateStatus: (id: string, status: string) => void; onView: (id: string) => void }) {
  return (
    <TableRow className="hover:bg-slate-50 cursor-pointer" onClick={() => onView(insight.id)}>
      <TableCell>
        <Badge variant="secondary" className="text-xs capitalize">{insight.insightType.replace(/_/g, ' ')}</Badge>
      </TableCell>
      <TableCell>
        <Badge variant="outline" className="text-xs capitalize">{insight.category.replace(/_/g, ' ')}</Badge>
      </TableCell>
      <TableCell>
        <Badge className={priorityColors[insight.priority]}>{insight.priority.toUpperCase()}</Badge>
      </TableCell>
      <TableCell>
        <Badge className={insightStatusColors[insight.status]}>{insight.status.replace(/_/g, ' ')}</Badge>
      </TableCell>
      <TableCell className="max-w-xs truncate font-medium">{insight.title}</TableCell>
      <TableCell className="max-w-md truncate text-slate-600">{insight.executiveSummary || insight.description}</TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Progress value={Math.round((insight.confidenceScore || 0) * 100)} className="flex-1 h-2" />
          <span className="text-sm font-mono text-slate-600">{((insight.confidenceScore || 0) * 100).toFixed(0)}%</span>
        </div>
      </TableCell>
      <TableCell className="text-slate-500 text-sm">{formatRelativeTime(insight.createdAt)}</TableCell>
      <TableCell>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onView(insight.id)}>
              <Eye className="h-4 w-4 mr-2" /> View Details
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {insight.status === 'generated' && (
              <div className="flex gap-2">
                <DropdownMenuItem onClick={() => onUpdateStatus(insight.id, 'reviewed')}>
                  <Eye className="h-4 w-4 mr-2" /> Mark Reviewed
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onUpdateStatus(insight.id, 'approved')}>
                  <CheckCircle className="h-4 w-4 mr-2" /> Approve
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </div>
            )}
            {insight.status === 'reviewed' && (
              <div className="flex gap-2">
                <DropdownMenuItem onClick={() => onUpdateStatus(insight.id, 'approved')}>
                  <CheckCircle className="h-4 w-4 mr-2" /> Approve
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onUpdateStatus(insight.id, 'actioned')}>
                  <Zap className="h-4 w-4 mr-2" /> Mark Actioned
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </div>
            )}
            <DropdownMenuItem onClick={() => onUpdateStatus(insight.id, 'dismissed')}>
              <XCircle className="h-4 w-4 mr-2" /> Dismiss
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}

// ============================================================
// Charts
// ============================================================

function SignalTrendChart({ data }: { data: SignalTrend[] }) {
  if (!data.length) return <div className="h-64 flex items-center justify-center text-slate-400">No data available</div>;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Signal Trends (Last 30 Days)</CardTitle>
        <CardDescription>Daily signal volume by severity</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorInfo" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorLow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorMedium" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#eab308" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#eab308" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorHigh" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorCritical" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} tick={{ fill: '#94a3b8' }} interval="preserveStartEnd" />
              <YAxis stroke="#94a3b8" fontSize={11} tick={{ fill: '#94a3b8' }} />
              <RechartsTooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload) return null;
                  return (
                    <div className="bg-white p-3 rounded-lg shadow-lg border border-slate-200">
                      <p className="font-bold text-slate-900">{label}</p>
                      {payload.map((entry, index) => (
                        <p key={index} className="text-sm" style={{ color: entry.color }}>
                          {entry.name}: <strong>{entry.value}</strong>
                        </p>
                      ))}
                    </div>
                  );
                }}
              />
              <RechartsLegend />
              <Area type="monotone" dataKey="bySeverity.info" stackId="1" fill="url(#colorInfo)" name="Info" />
              <Area type="monotone" dataKey="bySeverity.low" stackId="1" fill="url(#colorLow)" name="Low" />
              <Area type="monotone" dataKey="bySeverity.medium" stackId="1" fill="url(#colorMedium)" name="Medium" />
              <Area type="monotone" dataKey="bySeverity.high" stackId="1" fill="url(#colorHigh)" name="High" />
              <Area type="monotone" dataKey="bySeverity.critical" stackId="1" fill="url(#colorCritical)" name="Critical" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

function CorrelationNetworkChart({ data }: { data: CorrelationNetwork }) {
  if (!data.nodes.length) return <div className="h-96 flex items-center justify-center text-slate-400">No correlation data available</div>;

  // Simple force-directed style visualization using HTML/CSS
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cross-Module Correlation Network</CardTitle>
        <CardDescription>Modules connected by validated correlations</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="relative h-96 overflow-auto">
          <div className="relative w-full h-full" style={{ position: 'relative' }}>
            {data.nodes.map((node, i) => {
              const angle = (i / data.nodes.length) * 2 * Math.PI;
              const radius = 280;
              const cx = 400 + radius * Math.cos(angle);
              const cy = 300 + radius * Math.sin(angle);
              return (
                <div
                  key={node.id}
                  className="absolute flex flex-col items-center transition-all duration-300 hover:z-50"
                  style={{
                    left: cx,
                    top: cy,
                    transform: 'translate(-50%, -50%)',
                  }}
                >
                  <div className={`w-16 h-16 rounded-full flex items-center justify-center border-2 border-slate-200 ${getModuleColor(node.module)} shadow-lg`}>
                    {getModuleIcon(node.module)}
                  </div>
                  <span className="text-xs font-medium text-slate-700 mt-1 text-center max-w-[100px] truncate">{node.label}</span>
                  <span className="text-xs text-slate-500">{node.signalCount} signals</span>
                </div>
              );
            })}
            {data.edges.map((edge, i) => {
              const sourceNode = data.nodes.find(n => `module_${n.module}` === edge.source);
              const targetNode = data.nodes.find(n => `module_${n.module}` === edge.target);
              if (!sourceNode || !targetNode) return null;

              const sourceIndex = data.nodes.indexOf(sourceNode);
              const targetIndex = data.nodes.indexOf(targetNode);
              const sourceAngle = (sourceIndex / data.nodes.length) * 2 * Math.PI;
              const targetAngle = (targetIndex / data.nodes.length) * 2 * Math.PI;
              const radius = 280;
              const sx = 400 + radius * Math.cos(sourceAngle);
              const sy = 300 + radius * Math.sin(sourceAngle);
              const tx = 400 + radius * Math.cos(targetAngle);
              const ty = 300 + radius * Math.sin(targetAngle);

              return (
                <svg key={edge.source + edge.target} className="absolute inset-0 pointer-events-none" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}>
                  <line
                    x1={sx}
                    y1={sy}
                    x2={tx}
                    y2={ty}
                    stroke="#94a3b8"
                    strokeWidth={Math.max(1, edge.weight * 3)}
                    strokeDasharray="5 5"
                    opacity={0.5}
                  />
                </svg>
              );
            })}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {data.nodes.map(node => (
            <Badge key={node.id} className={getModuleColor(node.module)} variant="secondary">
              {getModuleIcon(node.module)} {node.label} ({node.signalCount})
            </Badge>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function InsightPriorityChart({ insights }: { insights: Insight[] }) {
  const priorities = ['urgent', 'critical', 'high', 'medium', 'low'];
  const data = priorities.map(p => ({
    priority: p,
    count: insights.filter(i => i.priority === p).length,
  })).filter(d => d.count > 0);

  if (!data.length) return <div className="h-64 flex items-center justify-center text-slate-400">No insights available</div>;

  const COLORS = ['#7c3aed', '#ef4444', '#f97316', '#3b82f6', '#94a3b8'];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Insights by Priority</CardTitle>
        <CardDescription>Distribution of insight priorities</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <RechartsPieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                fill="#8884d8"
                dataKey="count"
                nameKey="priority"
                label={(props: any) => {
                  const priority = String(props?.priority ?? 'unknown');
                  const percent = typeof props?.percent === 'number' ? props.percent : 0;
                  return `${priority.toUpperCase()} ${(percent * 100).toFixed(0)}%`;
                }}
                labelLine={false}
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <RechartsTooltip formatter={((value: number) => [value, 'insights']) as any} />
              <RechartsLegend />
            </RechartsPieChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// Main Page Component
// ============================================================

export default function CrossModuleIntelligencePage() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'signals' | 'correlations' | 'insights' | 'knowledge-graph' | 'predictive' | 'agents'>('dashboard');
  const [signalFilters, setSignalFilters] = useState({ page: 1, limit: 20, severity: '', status: '', sourceModule: '' });
  const [correlationFilters, setCorrelationFilters] = useState({ page: 1, limit: 20, correlationType: '', status: '', minConfidence: 0.5 });
  const [insightFilters, setInsightFilters] = useState({ page: 1, limit: 20, insightType: '', category: '', priority: '', status: '' });
  const [selectedSignal, setSelectedSignal] = useState<Signal | null>(null);
  const [selectedCorrelation, setSelectedCorrelation] = useState<Correlation | null>(null);
  const [selectedInsight, setSelectedInsight] = useState<Insight | null>(null);
  const [showSignalDetail, setShowSignalDetail] = useState(false);
  const [showCorrelationDetail, setShowCorrelationDetail] = useState(false);
  const [showInsightDetail, setShowInsightDetail] = useState(false);
  const [resolveNotes, setResolveNotes] = useState('');

  const queryClient = useQueryClient();

  // Queries
  const { data: dashboardStats, isLoading: statsLoading, refetch: refetchStats } = useQuery({
    queryKey: ['crossModuleDashboardStats'],
    queryFn: api.getDashboardStats,
  });

  const { data: signalTrends, isLoading: trendsLoading } = useQuery({
    queryKey: ['crossModuleSignalTrends', 30],
    queryFn: () => api.getSignalTrends(30),
  });

  const { data: correlationNetwork, isLoading: networkLoading } = useQuery({
    queryKey: ['crossModuleCorrelationNetwork', 0.7],
    queryFn: () => api.getCorrelationNetwork(0.7),
  });

  const { data: signalsResponse, isLoading: signalsLoading, refetch: refetchSignals } = useQuery({
    queryKey: ['crossModuleSignals', signalFilters],
    queryFn: () => api.getSignals(new URLSearchParams(signalFilters as any)),
  });

  const { data: correlationsResponse, isLoading: correlationsLoading, refetch: refetchCorrelations } = useQuery({
    queryKey: ['crossModuleCorrelations', correlationFilters],
    queryFn: () => api.getCorrelations(new URLSearchParams(correlationFilters as any)),
  });

  const { data: insightsResponse, isLoading: insightsLoading, refetch: refetchInsights } = useQuery({
    queryKey: ['crossModuleInsights', insightFilters],
    queryFn: () => api.getInsights(new URLSearchParams(insightFilters as any)),
  });

  // Mutations
  const acknowledgeSignalMutation = useMutation({
    mutationFn: (id: string) => api.acknowledgeSignal(id),
    onSuccess: () => {
      toast.success('Signal acknowledged');
      refetchSignals();
      refetchStats();
    },
    onError: () => toast.error('Failed to acknowledge signal'),
  });

  const resolveSignalMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) => api.resolveSignal(id, notes),
    onSuccess: () => {
      toast.success('Signal resolved');
      refetchSignals();
      refetchStats();
      setShowSignalDetail(false);
      setResolveNotes('');
    },
    onError: () => toast.error('Failed to resolve signal'),
  });

  const validateCorrelationMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.validateCorrelation(id, status),
    onSuccess: () => {
      toast.success(`Correlation ${status}`);
      refetchCorrelations();
      refetchStats();
    },
    onError: () => toast.error('Failed to validate correlation'),
  });

  const updateInsightStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.updateInsightStatus(id, status),
    onSuccess: () => {
      toast.success(`Insight ${status}`);
      refetchInsights();
      refetchStats();
    },
    onError: () => toast.error('Failed to update insight status'),
  });

  const generateInsightsMutation = useMutation({
    mutationFn: (correlationIds: string[]) => api.generateInsights(correlationIds),
    onSuccess: (data) => {
      toast.success(`Generated ${data.length} insights`);
      refetchInsights();
      refetchStats();
    },
    onError: () => toast.error('Failed to generate insights'),
  });

  const runBatchCorrelationMutation = useMutation({
    mutationFn: (hours: number) => api.runBatchCorrelation(hours),
    onSuccess: (data) => {
      toast.success(`Found ${data.length} new correlations`);
      refetchCorrelations();
      refetchStats();
    },
    onError: () => toast.error('Failed to run correlation analysis'),
  });

  const rebuildKnowledgeGraphMutation = useMutation({
    mutationFn: () => api.rebuildKnowledgeGraph(),
    onSuccess: () => {
      toast.success('Knowledge graph rebuilt');
      refetchStats();
    },
    onError: () => toast.error('Failed to rebuild knowledge graph'),
  });

  // Handlers
  const handleAcknowledgeSignal = (id: string) => {
    acknowledgeSignalMutation.mutate(id);
  };

  const handleResolveSignal = (id: string) => {
    resolveSignalMutation.mutate({ id, notes: resolveNotes });
  };

  const handleValidateCorrelation = (id: string, status: string) => {
    validateCorrelationMutation.mutate({ id, status });
  };

  const handleUpdateInsightStatus = (id: string, status: string) => {
    updateInsightStatusMutation.mutate({ id, status });
  };

  const handleGenerateInsights = () => {
    const validatedCorrelationIds = correlationsResponse?.data
      .filter(c => c.status === 'validated')
      .map(c => c.id) || [];
    generateInsightsMutation.mutate(validatedCorrelationIds);
  };

  const handleRunBatchCorrelation = () => {
    runBatchCorrelationMutation.mutate(24);
  };

  const handleRebuildKnowledgeGraph = () => {
    rebuildKnowledgeGraphMutation.mutate();
  };

  // Render
  return (
    <div className="flex-1 p-6 space-y-6">
      
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
            <BrainCircuit className="h-6 w-6 text-purple-600" />
            Cross-Module Intelligence
          </h1>
          <p className="text-slate-500 mt-1">Unified signals, correlations, insights & predictive intelligence across all modules</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={handleRebuildKnowledgeGraph} disabled={rebuildKnowledgeGraphMutation.isPending}>
            <RefreshCw className="h-4 w-4 mr-2" /> Rebuild Knowledge Graph
          </Button>
          <Button onClick={handleGenerateInsights} disabled={generateInsightsMutation.isPending}>
            <Lightbulb className="h-4 w-4 mr-2" /> Generate Insights
          </Button>
          <Button variant="outline" onClick={handleRunBatchCorrelation} disabled={runBatchCorrelationMutation.isPending}>
            <Zap className="h-4 w-4 mr-2" /> Run Correlation Analysis
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-7">
          <TabsTrigger value="dashboard"><BarChart3 className="h-4 w-4 mr-2" /> Dashboard</TabsTrigger>
          <TabsTrigger value="signals"><Zap className="h-4 w-4 mr-2" /> Signals</TabsTrigger>
          <TabsTrigger value="correlations"><GitBranch className="h-4 w-4 mr-2" /> Correlations</TabsTrigger>
          <TabsTrigger value="insights"><Lightbulb className="h-4 w-4 mr-2" /> Insights</TabsTrigger>
          <TabsTrigger value="knowledge-graph"><Network className="h-4 w-4 mr-2" /> Knowledge Graph</TabsTrigger>
          <TabsTrigger value="predictive"><TrendingUp className="h-4 w-4 mr-2" /> Predictive</TabsTrigger>
          <TabsTrigger value="agents"><Bot className="h-4 w-4 mr-2" /> Agents</TabsTrigger>
        </TabsList>

        {/* Dashboard Tab */}
        <TabsContent value="dashboard">
          {statsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map(i => (
                <Card key={i}><CardContent className="p-5"><Skeleton className="h-8 w-24" /><Skeleton className="h-8 w-32 mt-2" /></CardContent></Card>
              ))}
            </div>
          ) : (
            <div className="flex gap-2">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Total Signals" value={dashboardStats?.totalSignals || 0} icon={<Zap className="h-6 w-6" />} color="#3b82f6" />
                <StatCard title="Active Signals" value={dashboardStats?.activeSignals || 0} icon={<Activity className="h-6 w-6" />} color="#22c55e" />
                <StatCard title="Critical Signals" value={dashboardStats?.criticalSignals || 0} icon={<AlertTriangle className="h-6 w-6" />} color="#ef4444" />
                <StatCard title="Validated Correlations" value={dashboardStats?.validatedCorrelations || 0} icon={<CheckCircle className="h-6 w-6" />} color="#8b5cf6" />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                <StatCard title="Total Insights" value={dashboardStats?.totalInsights || 0} icon={<Lightbulb className="h-6 w-6" />} color="#f97316" />
                <StatCard title="Actionable Insights" value={dashboardStats?.actionableInsights || 0} icon={<Target className="h-6 w-6" />} color="#ec4899" />
                <StatCard title="Knowledge Graph Nodes" value={dashboardStats?.knowledgeGraphNodes || 0} icon={<Database className="h-6 w-6" />} color="#06b6d4" />
                <StatCard title="Deployed Models" value={dashboardStats?.deployedModels || 0} icon={<Brain className="h-6 w-6" />} color="#8b5cf6" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
                <SignalTrendChart data={signalTrends || []} />
                <InsightPriorityChart insights={insightsResponse?.data || []} />
              </div>

              <div className="mt-6">
                <CorrelationNetworkChart data={correlationNetwork || { nodes: [], edges: [] }} />
              </div>
            </div>
          )}
        </TabsContent>

        {/* Signals Tab */}
        <TabsContent value="signals">
          <div className="flex flex-col gap-4">
            {/* Filters */}
            <Card>
              <CardContent className="p-4">
                <div className="flex flex-wrap gap-4 items-end">
                  <div className="flex-1 min-w-[200px]">
                    <Label htmlFor="signal-search" className="sr-only">Search signals</Label>
                    <Input id="signal-search" placeholder="Search signals..." className="w-full" />
                  </div>
                  <Select value={signalFilters.severity} onValueChange={v => setSignalFilters({ ...signalFilters, severity: v, page: 1 })}>
                    <SelectTrigger><SelectValue placeholder="All Severities" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Severities</SelectItem>
                      <SelectItem value="critical">Critical</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="info">Info</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={signalFilters.status} onValueChange={v => setSignalFilters({ ...signalFilters, status: v, page: 1 })}>
                    <SelectTrigger><SelectValue placeholder="All Statuses" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Statuses</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="acknowledged">Acknowledged</SelectItem>
                      <SelectItem value="investigating">Investigating</SelectItem>
                      <SelectItem value="resolved">Resolved</SelectItem>
                      <SelectItem value="suppressed">Suppressed</SelectItem>
                      <SelectItem value="escalated">Escalated</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={signalFilters.sourceModule} onValueChange={v => setSignalFilters({ ...signalFilters, sourceModule: v, page: 1 })}>
                    <SelectTrigger><SelectValue placeholder="All Modules" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Modules</SelectItem>
                      <SelectItem value="procurement">Procurement</SelectItem>
                      <SelectItem value="inventory">Inventory</SelectItem>
                      <SelectItem value="finance">Finance</SelectItem>
                      <SelectItem value="supply_chain">Supply Chain</SelectItem>
                      <SelectItem value="quality">Quality</SelectItem>
                      <SelectItem value="risk">Risk</SelectItem>
                      <SelectItem value="supplier">Supplier</SelectItem>
                      <SelectItem value="logistics">Logistics</SelectItem>
                      <SelectItem value="production">Production</SelectItem>
                      <SelectItem value="sales">Sales</SelectItem>
                      <SelectItem value="crm">CRM</SelectItem>
                      <SelectItem value="compliance">Compliance</SelectItem>
                      <SelectItem value="esg">ESG</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" onClick={() => refetchSignals()} disabled={signalsLoading}>
                    <RefreshCw className="h-4 w-4 mr-2" /> Refresh
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Table */}
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-24">ID</TableHead>
                      <TableHead className="w-40">Module</TableHead>
                      <TableHead className="w-40">Type</TableHead>
                      <TableHead className="w-24">Severity</TableHead>
                      <TableHead className="w-28">Status</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead className="w-32">Time</TableHead>
                      <TableHead className="w-16">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {signalsLoading ? (
                      [...Array(5)].map((_, i) => (
                        <TableRow key={i}>
                          {[1, 2, 3, 4, 5, 6, 7, 8].map(j => <TableCell key={j}><Skeleton className="h-4 w-full" /></TableCell>)}
                        </TableRow>
                      ))
                    ) : signalsResponse?.data.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-8 text-slate-500">No signals found</TableCell>
                      </TableRow>
                    ) : (
                      signalsResponse?.data.map(signal => (
                        <SignalRow
                          key={signal.id}
                          signal={signal}
                          onAcknowledge={handleAcknowledgeSignal}
                          onResolve={id => { setSelectedSignal(signal); setResolveNotes(''); setShowSignalDetail(true); }}
                          onView={id => { setSelectedSignal(signal); setShowSignalDetail(true); }}
                        />
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Pagination */}
            {signalsResponse && signalsResponse.totalPages > 1 && (
              <div className="flex items-center justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setSignalFilters({ ...signalFilters, page: signalFilters.page - 1 })} disabled={signalFilters.page <= 1}>Previous</Button>
                <span className="text-sm text-slate-600">Page {signalFilters.page} of {signalsResponse.totalPages}</span>
                <Button variant="outline" size="sm" onClick={() => setSignalFilters({ ...signalFilters, page: signalFilters.page + 1 })} disabled={signalFilters.page >= signalsResponse.totalPages}>Next</Button>
              </div>
            )}
          </div>
        </TabsContent>

        {/* Correlations Tab */}
        <TabsContent value="correlations">
          <div className="flex flex-col gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex flex-wrap gap-4 items-end">
                  <Select value={correlationFilters.correlationType} onValueChange={v => setCorrelationFilters({ ...correlationFilters, correlationType: v, page: 1 })}>
                    <SelectTrigger className="w-[200px]"><SelectValue placeholder="All Types" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Types</SelectItem>
                      <SelectItem value="temporal">Temporal</SelectItem>
                      <SelectItem value="causal">Causal</SelectItem>
                      <SelectItem value="spatial">Spatial</SelectItem>
                      <SelectItem value="entity_based">Entity Based</SelectItem>
                      <SelectItem value="pattern_based">Pattern Based</SelectItem>
                      <SelectItem value="statistical">Statistical</SelectItem>
                      <SelectItem value="semantic">Semantic</SelectItem>
                      <SelectItem value="workflow">Workflow</SelectItem>
                      <SelectItem value="supply_chain">Supply Chain</SelectItem>
                      <SelectItem value="financial">Financial</SelectItem>
                      <SelectItem value="risk_propagation">Risk Propagation</SelectItem>
                      <SelectItem value="dependency">Dependency</SelectItem>
                      <SelectItem value="user_action">User Action</SelectItem>
                      <SelectItem value="ai_inferred">AI Inferred</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={correlationFilters.status} onValueChange={v => setCorrelationFilters({ ...correlationFilters, status: v, page: 1 })}>
                    <SelectTrigger className="w-[180px]"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Statuses</SelectItem>
                      <SelectItem value="proposed">Proposed</SelectItem>
                      <SelectItem value="validated">Validated</SelectItem>
                      <SelectItem value="rejected">Rejected</SelectItem>
                      <SelectItem value="expired">Expired</SelectItem>
                      <SelectItem value="superseded">Superseded</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="flex items-center gap-2">
                    <Label className="text-sm text-slate-600">Min Confidence:</Label>
                    <Select value={correlationFilters.minConfidence.toString()} onValueChange={v => setCorrelationFilters({ ...correlationFilters, minConfidence: parseFloat(v), page: 1 })}>
                      <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0.3">30%</SelectItem>
                        <SelectItem value="0.5">50%</SelectItem>
                        <SelectItem value="0.7">70%</SelectItem>
                        <SelectItem value="0.8">80%</SelectItem>
                        <SelectItem value="0.9">90%</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button variant="outline" onClick={() => refetchCorrelations()} disabled={correlationsLoading}>
                    <RefreshCw className="h-4 w-4 mr-2" /> Refresh
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-40">Correlation ID</TableHead>
                      <TableHead className="w-32">Type</TableHead>
                      <TableHead className="w-24">Strength</TableHead>
                      <TableHead className="w-32">Direction</TableHead>
                      <TableHead className="w-32">Confidence</TableHead>
                      <TableHead className="w-24">Status</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead className="w-32">Time</TableHead>
                      <TableHead className="w-16">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {correlationsLoading ? (
                      [...Array(5)].map((_, i) => (
                        <TableRow key={i}>
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(j => <TableCell key={j}><Skeleton className="h-4 w-full" /></TableCell>)}
                        </TableRow>
                      ))
                    ) : correlationsResponse?.data.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-8 text-slate-500">No correlations found</TableCell>
                      </TableRow>
                    ) : (
                      correlationsResponse?.data.map(correlation => (
                        <CorrelationRow
                          key={correlation.id}
                          correlation={correlation}
                          onValidate={handleValidateCorrelation}
                          onView={id => { setSelectedCorrelation(correlation); setShowCorrelationDetail(true); }}
                        />
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {correlationsResponse && correlationsResponse.totalPages > 1 && (
              <div className="flex items-center justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setCorrelationFilters({ ...correlationFilters, page: correlationFilters.page - 1 })} disabled={correlationFilters.page <= 1}>Previous</Button>
                <span className="text-sm text-slate-600">Page {correlationFilters.page} of {correlationsResponse.totalPages}</span>
                <Button variant="outline" size="sm" onClick={() => setCorrelationFilters({ ...correlationFilters, page: correlationFilters.page + 1 })} disabled={correlationFilters.page >= correlationsResponse.totalPages}>Next</Button>
              </div>
            )}
          </div>
        </TabsContent>

        {/* Insights Tab */}
        <TabsContent value="insights">
          <div className="flex flex-col gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="flex flex-wrap gap-4 items-end">
                  <Select value={insightFilters.insightType} onValueChange={v => setInsightFilters({ ...insightFilters, insightType: v, page: 1 })}>
                    <SelectTrigger className="w-[200px]"><SelectValue placeholder="All Types" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Types</SelectItem>
                      <SelectItem value="trend">Trend</SelectItem>
                      <SelectItem value="anomaly">Anomaly</SelectItem>
                      <SelectItem value="pattern">Pattern</SelectItem>
                      <SelectItem value="prediction">Prediction</SelectItem>
                      <SelectItem value="recommendation">Recommendation</SelectItem>
                      <SelectItem value="risk_assessment">Risk Assessment</SelectItem>
                      <SelectItem value="opportunity">Opportunity</SelectItem>
                      <SelectItem value="correlation">Correlation</SelectItem>
                      <SelectItem value="causal_analysis">Causal Analysis</SelectItem>
                      <SelectItem value="scenario_simulation">Scenario Simulation</SelectItem>
                      <SelectItem value="optimization">Optimization</SelectItem>
                      <SelectItem value="benchmark">Benchmark</SelectItem>
                      <SelectItem value="alert">Alert</SelectItem>
                      <SelectItem value="summary">Summary</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={insightFilters.category} onValueChange={v => setInsightFilters({ ...insightFilters, category: v, page: 1 })}>
                    <SelectTrigger className="w-[200px]"><SelectValue placeholder="All Categories" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Categories</SelectItem>
                      <SelectItem value="operational">Operational</SelectItem>
                      <SelectItem value="financial">Financial</SelectItem>
                      <SelectItem value="strategic">Strategic</SelectItem>
                      <SelectItem value="risk">Risk</SelectItem>
                      <SelectItem value="compliance">Compliance</SelectItem>
                      <SelectItem value="supplier">Supplier</SelectItem>
                      <SelectItem value="customer">Customer</SelectItem>
                      <SelectItem value="inventory">Inventory</SelectItem>
                      <SelectItem value="procurement">Procurement</SelectItem>
                      <SelectItem value="logistics">Logistics</SelectItem>
                      <SelectItem value="production">Production</SelectItem>
                      <SelectItem value="quality">Quality</SelectItem>
                      <SelectItem value="esg">ESG</SelectItem>
                      <SelectItem value="technology">Technology</SelectItem>
                      <SelectItem value="workforce">Workforce</SelectItem>
                      <SelectItem value="market">Market</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={insightFilters.priority} onValueChange={v => setInsightFilters({ ...insightFilters, priority: v, page: 1 })}>
                    <SelectTrigger className="w-[160px]"><SelectValue placeholder="All Priorities" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Priorities</SelectItem>
                      <SelectItem value="urgent">Urgent</SelectItem>
                      <SelectItem value="critical">Critical</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="low">Low</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={insightFilters.status} onValueChange={v => setInsightFilters({ ...insightFilters, status: v, page: 1 })}>
                    <SelectTrigger className="w-[180px]"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Statuses</SelectItem>
                      <SelectItem value="generated">Generated</SelectItem>
                      <SelectItem value="reviewed">Reviewed</SelectItem>
                      <SelectItem value="approved">Approved</SelectItem>
                      <SelectItem value="actioned">Actioned</SelectItem>
                      <SelectItem value="dismissed">Dismissed</SelectItem>
                      <SelectItem value="expired">Expired</SelectItem>
                      <SelectItem value="archived">Archived</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" onClick={() => refetchInsights()} disabled={insightsLoading}>
                    <RefreshCw className="h-4 w-4 mr-2" /> Refresh
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-28">Type</TableHead>
                      <TableHead className="w-28">Category</TableHead>
                      <TableHead className="w-24">Priority</TableHead>
                      <TableHead className="w-24">Status</TableHead>
                      <TableHead className="w-48">Title</TableHead>
                      <TableHead>Summary</TableHead>
                      <TableHead className="w-28">Confidence</TableHead>
                      <TableHead className="w-32">Time</TableHead>
                      <TableHead className="w-16">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {insightsLoading ? (
                      [...Array(5)].map((_, i) => (
                        <TableRow key={i}>
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(j => <TableCell key={j}><Skeleton className="h-4 w-full" /></TableCell>)}
                        </TableRow>
                      ))
                    ) : insightsResponse?.data.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-8 text-slate-500">No insights found</TableCell>
                      </TableRow>
                    ) : (
                      insightsResponse?.data.map(insight => (
                        <InsightRow
                          key={insight.id}
                          insight={insight}
                          onUpdateStatus={handleUpdateInsightStatus}
                          onView={id => { setSelectedInsight(insight); setShowInsightDetail(true); }}
                        />
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {insightsResponse && insightsResponse.totalPages > 1 && (
              <div className="flex items-center justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setInsightFilters({ ...insightFilters, page: insightFilters.page - 1 })} disabled={insightFilters.page <= 1}>Previous</Button>
                <span className="text-sm text-slate-600">Page {insightFilters.page} of {insightsResponse.totalPages}</span>
                <Button variant="outline" size="sm" onClick={() => setInsightFilters({ ...insightFilters, page: insightFilters.page + 1 })} disabled={insightFilters.page >= insightsResponse.totalPages}>Next</Button>
              </div>
            )}
          </div>
        </TabsContent>

        {/* Knowledge Graph Tab */}
        <TabsContent value="knowledge-graph">
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Enterprise Knowledge Graph</CardTitle>
                <CardDescription>Explore entities and relationships across all modules</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-4 items-end mb-4">
                  <Select>
                    <SelectTrigger className="w-[200px]"><SelectValue placeholder="Node Types" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Types</SelectItem>
                      <SelectItem value="organization">Organization</SelectItem>
                      <SelectItem value="supplier">Supplier</SelectItem>
                      <SelectItem value="customer">Customer</SelectItem>
                      <SelectItem value="product">Product</SelectItem>
                      <SelectItem value="purchase_order">Purchase Order</SelectItem>
                      <SelectItem value="contract">Contract</SelectItem>
                      <SelectItem value="shipment">Shipment</SelectItem>
                      <SelectItem value="inventory_item">Inventory Item</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select>
                    <SelectTrigger className="w-[200px]"><SelectValue placeholder="Edge Types" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">All Types</SelectItem>
                      <SelectItem value="supplies_to">Supplies To</SelectItem>
                      <SelectItem value="has_purchase_order">Has PO</SelectItem>
                      <SelectItem value="correlates_with">Correlates With</SelectItem>
                      <SelectItem value="depends_on">Depends On</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" onClick={handleRebuildKnowledgeGraph} disabled={rebuildKnowledgeGraphMutation.isPending}>
                    <RefreshCw className="h-4 w-4 mr-2" /> Rebuild Graph
                  </Button>
                </div>
                <CorrelationNetworkChart data={correlationNetwork || { nodes: [], edges: [] }} />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Predictive Tab */}
        <TabsContent value="predictive">
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Predictive Intelligence</CardTitle>
                <CardDescription>ML models, forecasting & optimization across the ecosystem</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Card className="border-l-4 border-purple-500">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-slate-500">Deployed Models</p>
                          <p className="text-3xl font-bold text-slate-900">{dashboardStats?.deployedModels || 0}</p>
                        </div>
                        <Brain className="h-12 w-12 text-purple-500" />
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="border-l-4 border-blue-500">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-slate-500">Active Predictions</p>
                          <p className="text-3xl font-bold text-slate-900">â€”</p>
                        </div>
                        <TrendingUp className="h-12 w-12 text-blue-500" />
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="border-l-4 border-green-500">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-slate-500">Optimization Jobs</p>
                          <p className="text-3xl font-bold text-slate-900">â€”</p>
                        </div>
                        <Target className="h-12 w-12 text-green-500" />
                      </div>
                    </CardContent>
                  </Card>
                </div>
                <div className="mt-6 space-y-4">
                  <h3 className="text-lg font-semibold text-slate-900">Quick Actions</h3>
                  <div className="flex flex-wrap gap-3">
                    <Button variant="outline"><Plus className="h-4 w-4 mr-2" /> Create Model</Button>
                    <Button variant="outline"><TrendingUp className="h-4 w-4 mr-2" /> Run Forecast</Button>
                    <Button variant="outline"><Target className="h-4 w-4 mr-2" /> Run Optimization</Button>
                    <Button variant="outline"><BarChart3 className="h-4 w-4 mr-2" /> Scenario Analysis</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Agents Tab */}
        <TabsContent value="agents">
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Autonomous Agents</CardTitle>
                <CardDescription>AI agents for automated signal processing, correlation detection & insight generation</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Card className="border-l-4 border-orange-500">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-slate-500">Active Agents</p>
                          <p className="text-3xl font-bold text-slate-900">{dashboardStats?.activeAgents || 0}</p>
                        </div>
                        <Bot className="h-12 w-12 text-orange-500" />
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="border-l-4 border-cyan-500">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-slate-500">Agent Executions (24h)</p>
                          <p className="text-3xl font-bold text-slate-900">â€”</p>
                        </div>
                        <Zap className="h-12 w-12 text-cyan-500" />
                      </div>
                    </CardContent>
                  </Card>
                  <Card className="border-l-4 border-indigo-500">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm text-slate-500">Agent Chains</p>
                          <p className="text-3xl font-bold text-slate-900">â€”</p>
                        </div>
                        <GitBranch className="h-12 w-12 text-indigo-500" />
                      </div>
                    </CardContent>
                  </Card>
                </div>
                <div className="mt-6 space-y-4">
                  <h3 className="text-lg font-semibold text-slate-900">Agent Types Available</h3>
                  <div className="flex flex-wrap gap-2">
                    {[
                      'Signal Collector', 'Correlation Detector', 'Insight Generator', 'Predictive Analyst',
                      'Optimization Agent', 'Decision Support', 'Workflow Orchestrator', 'Automation Executor',
                      'Monitoring Agent', 'Alert Manager', 'Knowledge Curator', 'Data Quality Agent',
                    ].map(type => (
                      <Badge key={type} variant="secondary" className="text-xs">{type}</Badge>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button variant="outline"><Plus className="h-4 w-4 mr-2" /> Create Agent</Button>
                    <Button variant="outline"><GitBranch className="h-4 w-4 mr-2" /> Create Chain</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
    </Tabs>

    {/* Signal Detail Dialog */}
    <Dialog open={showSignalDetail} onOpenChange={setShowSignalDetail}>
      <DialogContent className="max-w-3xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>Signal Details</DialogTitle>
        </DialogHeader>
        {selectedSignal && (
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-4">
              <span className={getModuleColor(selectedSignal.sourceModule)}>{getModuleIcon(selectedSignal.sourceModule)}</span>
              <div>
                <p className="font-semibold capitalize">{selectedSignal.sourceModule.replace(/_/g, ' ')}</p>
                <p className="text-sm text-slate-500">{selectedSignal.signalType.replace(/_/g, ' ')}</p>
              </div>
              <Badge className={severityColors[selectedSignal.severity]} ml-auto>{selectedSignal.severity.toUpperCase()}</Badge>
              <Badge className={statusColors[selectedSignal.status]}>{selectedSignal.status.replace(/_/g, ' ')}</Badge>
            </div>
            <h3 className="text-lg font-medium">{selectedSignal.title}</h3>
            {selectedSignal.description && <p className="text-slate-600">{selectedSignal.description}</p>}
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><span className="text-slate-500">Entity:</span> <span className="font-mono ml-2">{selectedSignal.entityType || 'â€”'}: {selectedSignal.entityId || 'â€”'}</span></div>
              <div><span className="text-slate-500">Correlation ID:</span> <span className="font-mono ml-2">{selectedSignal.correlationId || 'â€”'}</span></div>
              <div><span className="text-slate-500">Confidence:</span> <span className="ml-2">{(selectedSignal.confidenceScore || 0) * 100}%</span></div>
              <div><span className="text-slate-500">Automated:</span> <span className="ml-2">{selectedSignal.isAutomated ? 'Yes' : 'No'}</span></div>
              <div><span className="text-slate-500">Created:</span> <span className="ml-2">{formatDate(selectedSignal.createdAt)}</span></div>
              <div><span className="text-slate-500">Updated:</span> <span className="ml-2">{formatDate(selectedSignal.updatedAt)}</span></div>
            </div>
            {selectedSignal.payload && (
              <div>
                <h4 className="font-medium mb-2">Payload</h4>
                <pre className="bg-slate-100 p-4 rounded text-xs overflow-auto max-h-64"><code>{JSON.stringify(selectedSignal.payload, null, 2)}</code></pre>
              </div>
            )}
            <DialogFooter>
              {selectedSignal.status === 'active' && (
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => handleAcknowledgeSignal(selectedSignal!.id)}>Acknowledge</Button>
                  <Button onClick={() => { setResolveNotes(''); setShowSignalDetail(true); }}>Resolve</Button>
                </div>
              )}
              <Button variant="outline" onClick={() => setShowSignalDetail(false)}>Close</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>

    {/* Correlation Detail Dialog */}
    <Dialog open={showCorrelationDetail} onOpenChange={setShowCorrelationDetail}>
      <DialogContent className="max-w-3xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>Correlation Details</DialogTitle>
        </DialogHeader>
        {selectedCorrelation && (
          <div className="space-y-4 py-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary" className="capitalize">{selectedCorrelation.correlationType.replace(/_/g, ' ')}</Badge>
              <Badge className={correlationStrengthColors[selectedCorrelation.strength]}>{selectedCorrelation.strength.replace(/_/g, ' ')}</Badge>
              <Badge variant="outline" className="capitalize">{selectedCorrelation.direction.replace(/_/g, ' ')}</Badge>
              <Badge className={correlationStatusColors[selectedCorrelation.status]}>{selectedCorrelation.status}</Badge>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex-1">
                <p className="text-sm text-slate-500">Confidence</p>
                <Progress value={Math.round(selectedCorrelation.confidenceScore * 100)} className="h-2" />
                <p className="text-sm font-mono text-slate-600 mt-1">{(selectedCorrelation.confidenceScore * 100).toFixed(1)}%</p>
              </div>
            </div>
            {selectedCorrelation.description && <p className="text-slate-600">{selectedCorrelation.description}</p>}
            {selectedCorrelation.businessImpact && (
              <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                <h4 className="font-medium text-blue-900 mb-1">Business Impact</h4>
                <p className="text-blue-800">{selectedCorrelation.businessImpact}</p>
              </div>
            )}
            {selectedCorrelation.recommendedActions?.length && (
              <div>
                <h4 className="font-medium mb-2">Recommended Actions</h4>
                <ul className="space-y-1">
                  {selectedCorrelation.recommendedActions.map((action, i) => (
                    <li key={i} className="text-sm text-slate-600 flex items-start gap-2">
                      <span className="text-green-500">â†’</span> {action}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4 text-sm pt-4 border-t">
              <div><span className="text-slate-500">Source Signal:</span> <span className="font-mono ml-2 block truncate">{selectedCorrelation.sourceSignalId}</span></div>
              <div><span className="text-slate-500">Target Signal:</span> <span className="font-mono ml-2 block truncate">{selectedCorrelation.targetSignalId}</span></div>
              <div><span className="text-slate-500">Time Lag:</span> <span className="ml-2">{selectedCorrelation.timeLagMinutes ? `${selectedCorrelation.timeLagMinutes} min` : 'â€”'}</span></div>
              <div><span className="text-slate-500">Statistical Sig:</span> <span className="ml-2">{selectedCorrelation.statisticalSignificance ? (selectedCorrelation.statisticalSignificance * 100).toFixed(1) + '%' : 'â€”'}</span></div>
              <div><span className="text-slate-500">Automated:</span> <span className="ml-2">{selectedCorrelation.isAutomated ? 'Yes' : 'No'}</span></div>
              <div><span className="text-slate-500">Detection Rule:</span> <span className="ml-2">{selectedCorrelation.detectionRuleId || 'â€”'}</span></div>
              <div><span className="text-slate-500">Created:</span> <span className="ml-2">{formatDate(selectedCorrelation.createdAt)}</span></div>
              <div><span className="text-slate-500">Updated:</span> <span className="ml-2">{formatDate(selectedCorrelation.updatedAt)}</span></div>
            </div>
            {selectedCorrelation.evidence && (
              <div>
                <h4 className="font-medium mb-2">Evidence</h4>
                <pre className="bg-slate-100 p-4 rounded text-xs overflow-auto max-h-64"><code>{JSON.stringify(selectedCorrelation.evidence, null, 2)}</code></pre>
              </div>
            )}
            <DialogFooter>
              {selectedCorrelation.status === 'proposed' && (
                <div className="flex gap-2">
                  <Button onClick={() => handleValidateCorrelation(selectedCorrelation!.id, 'validated')}>Validate</Button>
                  <Button variant="outline" onClick={() => handleValidateCorrelation(selectedCorrelation!.id, 'rejected')}>Reject</Button>
                </div>
              )}
              <Button variant="outline" onClick={() => setShowCorrelationDetail(false)}>Close</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>

    {/* Insight Detail Dialog */}
    <Dialog open={showInsightDetail} onOpenChange={setShowInsightDetail}>
      <DialogContent className="max-w-4xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>Insight Details</DialogTitle>
        </DialogHeader>
        {selectedInsight && (
          <div className="space-y-4 py-4 max-h-[70vh] overflow-y-auto">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary" className="capitalize">{selectedInsight.insightType.replace(/_/g, ' ')}</Badge>
              <Badge variant="outline" className="capitalize">{selectedInsight.category.replace(/_/g, ' ')}</Badge>
              <Badge className={priorityColors[selectedInsight.priority]}>{selectedInsight.priority.toUpperCase()}</Badge>
              <Badge className={insightStatusColors[selectedInsight.status]}>{selectedInsight.status.replace(/_/g, ' ')}</Badge>
            </div>
            <h3 className="text-lg font-medium">{selectedInsight.title}</h3>
            {selectedInsight.executiveSummary && (
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                <h4 className="font-medium text-slate-900 mb-1">Executive Summary</h4>
                <p className="text-slate-700">{selectedInsight.executiveSummary}</p>
              </div>
            )}
            <p className="text-slate-600">{selectedInsight.description}</p>

            {selectedInsight.impactAssessment && (
              <div>
                <h4 className="font-medium mb-2">Impact Assessment</h4>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {Object.entries(selectedInsight.impactAssessment).map(([dimension, impact]: [string, any]) => (
                    <div key={dimension} className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <p className="text-xs font-medium text-slate-500 capitalize">{dimension.replace(/_/g, ' ')}</p>
                      <p className="text-lg font-bold text-slate-900">{impact.score}</p>
                      <p className="text-xs text-slate-500">Confidence: {(impact.confidence * 100).toFixed(0)}%</p>
                      <p className="text-xs text-slate-500 mt-1">{impact.description}</p>
                      <p className="text-xs font-mono text-slate-500 mt-1">${impact.estimatedValue?.toLocaleString()} {impact.currency}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedInsight.recommendedActions?.length && (
              <div>
                <h4 className="font-medium mb-2">Recommended Actions</h4>
                <div className="space-y-2">
                  {selectedInsight.recommendedActions.map((action, i) => (
                    <div key={i} className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                      <div className="flex items-start gap-2">
                        <span className="text-green-500 font-bold">â†’</span>
                        <div className="flex-1">
                          <p className="font-medium">{action.action}</p>
                          <p className="text-sm text-slate-600">{action.description}</p>
                          <div className="flex flex-wrap gap-2 mt-2 text-xs">
                            <Badge variant="secondary">{action.priority}</Badge>
                            <Badge variant="outline">Effort: {action.estimatedEffort}</Badge>
                            <Badge variant="outline">Impact: {action.estimatedImpact}</Badge>
                            <Badge variant="outline">Owner: {action.ownerRole}</Badge>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 text-sm pt-4 border-t">
              <div><span className="text-slate-500">Generated By:</span> <span className="ml-2 capitalize">{selectedInsight.generatedBy}</span></div>
              <div><span className="text-slate-500">Confidence:</span> <span className="ml-2">{(selectedInsight.confidenceScore || 0) * 100}%</span></div>
              <div><span className="text-slate-500">Views:</span> <span className="ml-2">{selectedInsight.viewCount}</span></div>
              <div><span className="text-slate-500">Actions Taken:</span> <span className="ml-2">{selectedInsight.actionCount}</span></div>
              <div><span className="text-slate-500">Created:</span> <span className="ml-2">{formatDate(selectedInsight.createdAt)}</span></div>
              <div><span className="text-slate-500">Generation Rule:</span> <span className="ml-2">{selectedInsight.generationRuleId || 'â€”'}</span></div>
            </div>

            <DialogFooter>
              {selectedInsight.status === 'generated' && (
                <div className="flex gap-2">
                  <Button onClick={() => handleUpdateInsightStatus(selectedInsight!.id, 'reviewed')}>Mark Reviewed</Button>
                  <Button onClick={() => handleUpdateInsightStatus(selectedInsight!.id, 'approved')}>Approve</Button>
                </div>
              )}
              {selectedInsight.status === 'reviewed' && (
                <div className="flex gap-2">
                  <Button onClick={() => handleUpdateInsightStatus(selectedInsight!.id, 'approved')}>Approve</Button>
                  <Button onClick={() => handleUpdateInsightStatus(selectedInsight!.id, 'actioned')}>Mark Actioned</Button>
                </div>
              )}
              {['generated', 'reviewed', 'approved'].includes(selectedInsight.status) && (
                <Button variant="outline" onClick={() => handleUpdateInsightStatus(selectedInsight!.id, 'dismissed')}>Dismiss</Button>
              )}
              <Button variant="outline" onClick={() => setShowInsightDetail(false)}>Close</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>

    {/* Resolve Signal Dialog */}
    <Dialog open={showSignalDetail && selectedSignal?.status === 'active' && resolveNotes !== undefined} onOpenChange={setShowSignalDetail}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resolve Signal</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <p className="text-slate-600">Add resolution notes for signal: <strong>{selectedSignal?.title}</strong></p>
          <Textarea
            placeholder="Describe the resolution actions taken..."
            value={resolveNotes}
            onChange={e => setResolveNotes(e.target.value)}
            rows={4}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveNotes('')}>Cancel</Button>
            <Button onClick={() => handleResolveSignal(selectedSignal!.id)} disabled={!resolveNotes.trim()}>Resolve</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
    </div>
  );
}





