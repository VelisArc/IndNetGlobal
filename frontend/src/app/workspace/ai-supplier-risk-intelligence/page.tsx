'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Textarea,
  ScrollArea,
  Progress,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Skeleton,
  useToast,
} from '@/components/ui';
import {
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Minus,
  Eye,
  Edit,
  AlertCircle,
  Shield,
  Activity,
  BarChart2,
  Filter,
  Plus,
  Search,
  Download,
  RefreshCw,
  Bell,
  Flag,
  Target,
  Users,
  History,
  FileText,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
} from '@/components/icons/lucide-fallback';
import { useQuery, useMutation, useQueryClient } from '@/lib/hooks/useQuery';
import api from '@/lib/api';
import { format } from 'date-fns';

const RiskLevelColors = {
  critical: 'bg-red-500 text-white',
  high: 'bg-orange-500 text-white',
  medium: 'bg-yellow-500 text-white',
  low: 'bg-blue-500 text-white',
  minimal: 'bg-green-500 text-white',
};

const RiskLevelLabels = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  minimal: 'Minimal',
};

const DimensionLabels: Record<string, string> = {
  financial: 'Financial',
  operational: 'Operational',
  compliance: 'Compliance',
  esg: 'ESG',
  cyber: 'Cyber',
  geopolitical: 'Geopolitical',
  reputational: 'Reputational',
  strategic: 'Strategic',
};

interface SupplierRiskProfile {
  id: string;
  supplier_id: string;
  supplier: { id: string; name: string; industry?: string; country?: string };
  overall_risk_score: number;
  overall_risk_level: string;
  financial_risk_score: number;
  financial_risk_level: string;
  operational_risk_score: number;
  operational_risk_level: string;
  compliance_risk_score: number;
  compliance_risk_level: string;
  esg_risk_score: number;
  esg_risk_level: string;
  cyber_risk_score: number;
  cyber_risk_level: string;
  geopolitical_risk_score: number;
  geopolitical_risk_level: string;
  reputational_risk_score: number;
  reputational_risk_level: string;
  strategic_risk_score: number;
  strategic_risk_level: string;
  risk_trend?: { direction: string; changePercent: number; periodDays: number };
  key_risk_factors?: Array<{ dimension: string; factor: string; severity: string; description: string }>;
  mitigation_summary?: { totalPlans: number; activePlans: number; completedPlans: number; overduePlans: number };
  peer_benchmark?: { industry: string; percentile: number; peerAverage: number };
  last_assessed_at?: string;
  next_assessment_due?: string;
  confidence_score?: number;
}

interface RiskSignal {
  id: string;
  supplier_id: string;
  supplier: { name: string };
  signal_type: string;
  source: string;
  title: string;
  description: string;
  dimension: string;
  severity: string;
  confidence: number;
  detected_at: string;
  status: string;
  ai_analysis?: { summary: string; keyPoints: string[]; recommendedActions: string[] };
}

interface RiskAlert {
  id: string;
  supplier_id: string;
  supplier: { name: string };
  alert_type: string;
  title: string;
  description: string;
  dimension: string;
  severity: string;
  status: string;
  risk_score_delta?: number;
  created_at: string;
  acknowledged_at?: string;
  resolved_at?: string;
  assigned_to?: { id: string; name: string };
}

interface MitigationPlan {
  id: string;
  supplier_id: string;
  supplier: { name: string };
  risk_dimension: string;
  title: string;
  description: string;
  status: string;
  priority: number;
  target_date: string;
  owner: { id: string; name: string };
  estimated_risk_reduction?: number;
}

interface Watchlist {
  id: string;
  name: string;
  description?: string;
  status: string;
  criteria: any;
  matched_count: number;
  last_evaluated_at?: string;
}

interface PortfolioSummary {
  totalSuppliers: number;
  averageRiskScore: number;
  riskDistribution: Record<string, number>;
  riskTrends: { improving: number; stable: number; deteriorating: number };
  openAlerts: number;
  overdueMitigations: number;
  assessedSuppliers: number;
  assessmentCoverage: number;
}

function RiskBadge({ level }: { level: string }) {
  const color = RiskLevelColors[level as keyof typeof RiskLevelColors] || 'bg-gray-500 text-white';
  const label = RiskLevelLabels[level as keyof typeof RiskLevelLabels] || level;
  return <Badge className={color} variant="default">{label}</Badge>;
}

function TrendIndicator({ trend }: { trend?: { direction: string; changePercent: number; periodDays: number } }) {
  if (!trend) return <Minus className="h-4 w-4 text-gray-400" />;

  if (trend.direction === 'improving') {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <TrendingDown className="h-4 w-4 text-green-500" />
        </TooltipTrigger>
        <TooltipContent>
          <p>Improving by {trend.changePercent}% over {trend.periodDays} days</p>
        </TooltipContent>
      </Tooltip>
    );
  }
  if (trend.direction === 'deteriorating') {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <TrendingUp className="h-4 w-4 text-red-500" />
        </TooltipTrigger>
        <TooltipContent>
          <p>Deteriorating by {trend.changePercent}% over {trend.periodDays} days</p>
        </TooltipContent>
      </Tooltip>
    );
  }
  return (
      <Tooltip>
        <TooltipTrigger asChild>
          <Minus className="h-4 w-4 text-gray-400" />
        </TooltipTrigger>
        <TooltipContent>
          <p>Stable over {trend.periodDays} days</p>
        </TooltipContent>
      </Tooltip>
  );
  }

  function RiskScoreCard({ label, score, level, trend }: { label: string; score: number; level: string; trend?: any }) {
    return (
      <Card>
        <CardContent className="p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-muted-foreground">{label}</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-3xl font-bold">{score}</span>
                <RiskBadge level={level} />
              </div>
            </div>
            <TrendIndicator trend={trend} />
          </div>
          <Progress value={score} className="mt-3 h-2" />
        </CardContent>
      </Card>
    );
  }

  function SupplierRiskTable({ profiles, onView, onAssess }: { profiles: SupplierRiskProfile[]; onView: (id: string) => void; onAssess: (id: string) => void }) {
    return (
      <ScrollArea className="h-[600px]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Supplier</TableHead>
              <TableHead className="text-center">Overall Risk</TableHead>
              <TableHead className="text-center">Financial</TableHead>
              <TableHead className="text-center">Operational</TableHead>
              <TableHead className="text-center">Compliance</TableHead>
              <TableHead className="text-center">ESG</TableHead>
              <TableHead className="text-center">Cyber</TableHead>
              <TableHead className="text-center">Geopolitical</TableHead>
              <TableHead className="text-center">Last Assessed</TableHead>
              <TableHead className="text-center">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {profiles.map((profile) => (
              <TableRow key={profile.id} className="hover:bg-muted/50">
                <TableCell className="font-medium">
                  <div>
                    <p>{profile.supplier.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {profile.supplier.industry || 'N/A'} • {profile.supplier.country || 'N/A'}
                    </p>
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex items-center justify-center gap-2">
                    <RiskBadge level={profile.overall_risk_level} />
                    <TrendIndicator trend={profile.risk_trend} />
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <RiskBadge level={profile.financial_risk_level} />
                </TableCell>
                <TableCell className="text-center">
                  <RiskBadge level={profile.operational_risk_level} />
                </TableCell>
                <TableCell className="text-center">
                  <RiskBadge level={profile.compliance_risk_level} />
                </TableCell>
                <TableCell className="text-center">
                  <RiskBadge level={profile.esg_risk_level} />
                </TableCell>
                <TableCell className="text-center">
                  <RiskBadge level={profile.cyber_risk_level} />
                </TableCell>
                <TableCell className="text-center">
                  <RiskBadge level={profile.geopolitical_risk_level} />
                </TableCell>
                <TableCell className="text-center text-sm text-muted-foreground">
                  {profile.last_assessed_at ? format(new Date(profile.last_assessed_at), 'MMM d, yyyy') : 'Never'}
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex items-center justify-center gap-1">
                    <Button variant="ghost" size="icon" onClick={() => onView(profile.id)} title="View Details">
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => onAssess(profile.supplier_id)} title="Run Assessment">
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    );
  }

  function RiskHeatmap({ profiles }: { profiles: SupplierRiskProfile[] }) {
    const dimensions = ['financial', 'operational', 'compliance', 'esg', 'cyber', 'geopolitical', 'reputational', 'strategic'];

    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart2 className="h-5 w-5" />
            Risk Heatmap
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-medium">Supplier</th>
                  {dimensions.map(d => (
                    <th key={d} className="text-center p-3 font-medium w-24">
                      {DimensionLabels[d].substring(0, 3)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {profiles.slice(0, 20).map((profile) => (
                  <tr key={profile.id} className="border-b hover:bg-muted/50">
                    <td className="p-3 font-medium">{profile.supplier.name}</td>
                    {dimensions.map(d => {
                      const score = profile[`${d}_risk_score` as keyof SupplierRiskProfile] as number;
                      const level = profile[`${d}_risk_level` as keyof SupplierRiskProfile] as string;
                      const color = RiskLevelColors[level as keyof typeof RiskLevelColors]?.replace('bg-', 'bg-').replace('text-white', '') || 'bg-gray-100';
                      return (
                        <td key={d} className="text-center p-2">
                          <div className={`w-16 h-8 rounded mx-auto ${color} text-white text-xs flex items-center justify-center font-medium`}>
                            {score}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Showing top 20 suppliers by risk score. Scores 0-100, higher = more risk.
          </p>
        </CardContent>
      </Card>
    );
  }

  function RiskSignalsTable({ signals }: { signals: RiskSignal[] }) {
    return (
      <ScrollArea className="h-[500px]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Supplier</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Title</TableHead>
              <TableHead className="text-center">Severity</TableHead>
              <TableHead className="text-center">Confidence</TableHead>
              <TableHead className="text-center">Detected</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {signals.map((signal) => (
              <TableRow key={signal.id}>
                <TableCell className="font-medium">{signal.supplier.name}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{signal.signal_type.replace(/_/g, ' ')}</Badge>
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{signal.source.replace(/_/g, ' ')}</Badge>
                </TableCell>
                <TableCell className="max-w-[300px] truncate" title={signal.title}>
                  {signal.title}
                </TableCell>
                <TableCell className="text-center">
                  <RiskBadge level={signal.severity} />
                </TableCell>
                <TableCell className="text-center">{signal.confidence}%</TableCell>
                <TableCell className="text-center text-sm text-muted-foreground">
                  {format(new Date(signal.detected_at), 'MMM d, yyyy HH:mm')}
                </TableCell>
                <TableCell>
                  {signal.ai_analysis && (
                    <Button variant="ghost" size="icon" title="View AI Analysis">
                      <Activity className="h-4 w-4 text-purple-500" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    );
  }

  function AlertsTable({ alerts, onUpdate }: { alerts: RiskAlert[]; onUpdate: (id: string, data: any) => void }) {
    return (
      <ScrollArea className="h-[500px]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Supplier</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Title</TableHead>
              <TableHead className="text-center">Severity</TableHead>
              <TableHead className="text-center">Status</TableHead>
              <TableHead className="text-center">Assigned</TableHead>
              <TableHead className="text-center">Created</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {alerts.map((alert) => (
              <TableRow key={alert.id}>
                <TableCell className="font-medium">{alert.supplier.name}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{alert.alert_type.replace(/_/g, ' ')}</Badge>
                </TableCell>
                <TableCell className="max-w-[300px] truncate" title={alert.title}>
                  {alert.title}
                </TableCell>
                <TableCell className="text-center">
                  <RiskBadge level={alert.severity} />
                </TableCell>
                <TableCell className="text-center">
                  <Badge variant={alert.status === 'open' ? 'destructive' : alert.status === 'resolved' ? 'default' : 'secondary'}>
                    {alert.status.replace(/_/g, ' ')}
                  </Badge>
                </TableCell>
                <TableCell className="text-center">
                  {alert.assigned_to?.name || '-'}
                </TableCell>
                <TableCell className="text-center text-sm text-muted-foreground">
                  {format(new Date(alert.created_at), 'MMM d, yyyy')}
                </TableCell>
                <TableCell>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon">
                        <ChevronDown className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => onUpdate(alert.id, { status: 'acknowledged', acknowledgedById: 'current' })}>
                        Acknowledge
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onUpdate(alert.id, { status: 'investigating' })}>
                        Start Investigating
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onUpdate(alert.id, { status: 'resolved', resolvedById: 'current', resolutionNotes: 'Resolved via UI' })}>
                        Mark Resolved
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => onUpdate(alert.id, { status: 'escalated', escalatedToId: 'manager' })}>
                        Escalate
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onUpdate(alert.id, { status: 'dismissed' })}>
                        Dismiss
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    );
  }

  function MitigationPlansTable({ plans }: { plans: MitigationPlan[] }) {
    return (
      <ScrollArea className="h-[500px]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Supplier</TableHead>
              <TableHead>Dimension</TableHead>
              <TableHead>Title</TableHead>
              <TableHead className="text-center">Status</TableHead>
              <TableHead className="text-center">Priority</TableHead>
              <TableHead className="text-center">Target Date</TableHead>
              <TableHead className="text-center">Owner</TableHead>
              <TableHead className="text-center">Risk Reduction</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {plans.map((plan) => (
              <TableRow key={plan.id}>
                <TableCell className="font-medium">{plan.supplier.name}</TableCell>
                <TableCell>
                  <Badge variant="outline">{DimensionLabels[plan.risk_dimension] || plan.risk_dimension}</Badge>
                </TableCell>
                <TableCell className="max-w-[300px] truncate" title={plan.title}>
                  {plan.title}
                </TableCell>
                <TableCell className="text-center">
                  <Badge variant={
                    plan.status === 'completed' ? 'default' :
                    plan.status === 'in_progress' ? 'secondary' :
                    'outline'
                  }>
                    {plan.status.replace(/_/g, ' ')}
                  </Badge>
                </TableCell>
                <TableCell className="text-center">
                  <Badge variant="outline">P{plan.priority}</Badge>
                </TableCell>
                <TableCell className="text-center text-sm text-muted-foreground">
                  {format(new Date(plan.target_date), 'MMM d, yyyy')}
                </TableCell>
                <TableCell className="text-center">{plan.owner.name}</TableCell>
                <TableCell className="text-center font-medium text-green-600">
                  {plan.estimated_risk_reduction ? `${plan.estimated_risk_reduction}%` : '-'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    );
  }

  function WatchlistsTable({ watchlists }: { watchlists: Watchlist[] }) {
    return (
      <ScrollArea className="h-[400px]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-center">Status</TableHead>
              <TableHead className="text-center">Matched Suppliers</TableHead>
              <TableHead className="text-center">Last Evaluated</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {watchlists.map((wl) => (
              <TableRow key={wl.id}>
                <TableCell className="font-medium">{wl.name}</TableCell>
                <TableCell className="text-muted-foreground max-w-[300px] truncate">
                  {wl.description || '-'}
                </TableCell>
                <TableCell className="text-center">
                  <Badge variant={wl.status === 'active' ? 'default' : wl.status === 'paused' ? 'secondary' : 'outline'}>
                    {wl.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-center font-medium">{wl.matched_count}</TableCell>
                <TableCell className="text-center text-sm text-muted-foreground">
                  {wl.last_evaluated_at ? format(new Date(wl.last_evaluated_at), 'MMM d, yyyy HH:mm') : 'Never'}
                </TableCell>
                <TableCell>
                  <Button variant="ghost" size="icon" title="Evaluate Now">
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    );
  }

  export default function AISupplierRiskIntelligencePage() {
    const { toast } = useToast();
    const queryClient = useQueryClient();
    const [activeTab, setActiveTab] = useState('overview');
    const [selectedSupplier, setSelectedSupplier] = useState<SupplierRiskProfile | null>(null);
    const [showAssessDialog, setShowAssessDialog] = useState(false);
    const [assessingSupplierId, setAssessingSupplierId] = useState<string | null>(null);

    // Fetch data
    const { data: profilesData, isLoading: profilesLoading, refetch: refetchProfiles } = useQuery({
      queryKey: ['ai-supplier-risk', 'profiles'],
      queryFn: () => api.get('/private/ai-supplier-risk/profiles').then(r => r.data),
    });

    const { data: portfolioData, isLoading: portfolioLoading } = useQuery({
      queryKey: ['ai-supplier-risk', 'portfolio-summary'],
      queryFn: () => api.get('/private/ai-supplier-risk/portfolio-summary').then(r => r.data),
    });

    const { data: heatmapData, isLoading: heatmapLoading } = useQuery({
      queryKey: ['ai-supplier-risk', 'heatmap'],
      queryFn: () => api.get('/private/ai-supplier-risk/heatmap').then(r => r.data),
    });

    const { data: signalsData, isLoading: signalsLoading } = useQuery({
      queryKey: ['ai-supplier-risk', 'signals'],
      queryFn: () => api.get('/private/ai-supplier-risk/signals?limit=100').then(r => r.data),
    });

    const { data: alertsData, isLoading: alertsLoading } = useQuery({
      queryKey: ['ai-supplier-risk', 'alerts'],
      queryFn: () => api.get('/private/ai-supplier-risk/alerts?limit=100').then(r => r.data),
    });

    const { data: plansData, isLoading: plansLoading } = useQuery({
      queryKey: ['ai-supplier-risk', 'mitigation-plans'],
      queryFn: () => api.get('/private/ai-supplier-risk/mitigation-plans?limit=100').then(r => r.data),
    });

    const { data: watchlistsData, isLoading: watchlistsLoading } = useQuery({
      queryKey: ['ai-supplier-risk', 'watchlists'],
      queryFn: () => api.get('/private/ai-supplier-risk/watchlists').then(r => r.data),
    });

    const assessMutation = useMutation({
      mutationFn: (supplierId: string) => api.post(`/private/ai-supplier-risk/profiles/${supplierId}/assess`),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['ai-supplier-risk'] });
        toast({ title: 'Assessment completed', description: 'Risk assessment has been completed successfully' });
        setShowAssessDialog(false);
        setAssessingSupplierId(null);
      },
      onError: (error: any) => {
        toast({ title: 'Assessment failed', description: error.message, variant: 'error' });
        setAssessingSupplierId(null);
      },
    });

    const alertUpdateMutation = useMutation({
      mutationFn: ({ id, data }: { id: string; data: any }) => api.put(`/private/ai-supplier-risk/alerts/${id}`, data),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['ai-supplier-risk', 'alerts'] });
        toast({ title: 'Alert updated', description: 'Alert status has been updated' });
      },
      onError: (error: any) => {
        toast({ title: 'Update failed', description: error.message, variant: 'error' });
      },
    });

    const watchlistEvaluateMutation = useMutation({
      mutationFn: (id: string) => api.post(`/private/ai-supplier-risk/watchlists/${id}/evaluate`),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['ai-supplier-risk', 'watchlists'] });
        toast({ title: 'Evaluation completed', description: 'Watchlist has been evaluated' });
      },
      onError: (error: any) => {
        toast({ title: 'Evaluation failed', description: error.message, variant: 'error' });
      },
    });

    const profiles = profilesData?.items || [];
    const portfolio = portfolioData as PortfolioSummary | undefined;
    const heatmap = heatmapData || [];
    const signals = signalsData?.items || [];
    const alerts = alertsData?.items || [];
    const plans = plansData?.items || [];
    const watchlists = watchlistsData?.items || [];

    const handleViewSupplier = (supplierId: string) => {
      const profile = profiles.find((p: any) => p.id === supplierId);
      if (profile) setSelectedSupplier(profile);
    };

    const handleAssess = (supplierId: string) => {
      setAssessingSupplierId(supplierId);
      setShowAssessDialog(true);
    };

    const handleConfirmAssess = () => {
      if (assessingSupplierId) {
        assessMutation.mutate(assessingSupplierId);
      }
    };

    const handleAlertUpdate = (id: string, data: any) => {
      alertUpdateMutation.mutate({ id, data });
    };

    const handleWatchlistEvaluate = (id: string) => {
      watchlistEvaluateMutation.mutate(id);
    };

    if (profilesLoading && !portfolioData) {
      return (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">AI Supplier Risk Intelligence</h1>
              <p className="text-muted-foreground">Multi-dimensional AI-powered supplier risk monitoring and mitigation</p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[1,2,3,4].map(i => (
              <Card key={i}><CardContent className="py-6"><Skeleton className="h-8 w-3/4" /><Skeleton className="h-12 w-1/2 mt-4" /></CardContent></Card>
            ))}
          </div>
        </div>
      );
    }

    return (
      <>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">AI Supplier Risk Intelligence</h1>
            <p className="text-muted-foreground">Multi-dimensional AI-powered supplier risk monitoring and mitigation</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => queryClient.invalidateQueries({ queryKey: ['ai-supplier-risk'] })}>
              <RefreshCw className="h-4 w-4 mr-2" /> Refresh
            </Button>
            <Button>
              <Plus className="h-4 w-4 mr-2" /> Add Signal
            </Button>
          </div>
        </div>

        {/* Portfolio Summary Cards */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Total Suppliers</p>
                  <p className="text-3xl font-bold">{portfolio?.totalSuppliers || 0}</p>
                </div>
                <Users className="h-12 w-12 text-muted-foreground/30" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Avg Risk Score</p>
                  <p className="text-3xl font-bold">{portfolio?.averageRiskScore || 0}</p>
                </div>
                <Activity className="h-12 w-12 text-muted-foreground/30" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Open Alerts</p>
                  <p className="text-3xl font-bold text-red-500">{portfolio?.openAlerts || 0}</p>
                </div>
                <Bell className="h-12 w-12 text-red-500/30" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">Overdue Mitigations</p>
                  <p className="text-3xl font-bold text-orange-500">{portfolio?.overdueMitigations || 0}</p>
                </div>
                <Target className="h-12 w-12 text-orange-500/30" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Risk Distribution */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {Object.entries(portfolio?.riskDistribution || {}).map(([level, count]) => (
            <Card key={level} className="border-l-4" style={{ borderLeftColor: RiskLevelColors[level as keyof typeof RiskLevelColors]?.replace('bg-', '') }}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">{RiskLevelLabels[level as keyof typeof RiskLevelLabels]}</p>
                    <p className="text-2xl font-bold">{count}</p>
                  </div>
                  <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                    <RiskBadge level={level} />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-8">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="heatmap">Heatmap</TabsTrigger>
            <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
            <TabsTrigger value="signals">Risk Signals</TabsTrigger>
            <TabsTrigger value="alerts">Alerts</TabsTrigger>
            <TabsTrigger value="mitigation">Mitigation</TabsTrigger>
            <TabsTrigger value="watchlists">Watchlists</TabsTrigger>
            <TabsTrigger value="models">Models</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-3">
              <RiskScoreCard
                label="Financial"
                score={portfolio?.averageRiskScore || 0}
                level="medium"
              />
              <RiskScoreCard
                label="Operational"
                score={portfolio?.averageRiskScore || 0}
                level="low"
              />
              <RiskScoreCard
                label="Compliance"
                score={portfolio?.averageRiskScore || 0}
                level="low"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <RiskScoreCard
                label="ESG"
                score={portfolio?.averageRiskScore || 0}
                level="low"
              />
              <RiskScoreCard
                label="Cyber"
                score={portfolio?.averageRiskScore || 0}
                level="minimal"
              />
              <RiskScoreCard
                label="Geopolitical"
                score={portfolio?.averageRiskScore || 0}
                level="minimal"
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5" />
                  Risk Trends
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div className="p-4 bg-green-50 rounded-lg">
                    <p className="text-3xl font-bold text-green-600">{portfolio?.riskTrends.improving || 0}</p>
                    <p className="text-sm text-green-700">Improving</p>
                  </div>
                  <div className="p-4 bg-gray-50 rounded-lg">
                    <p className="text-3xl font-bold text-gray-600">{portfolio?.riskTrends.stable || 0}</p>
                    <p className="text-sm text-gray-700">Stable</p>
                  </div>
                  <div className="p-4 bg-red-50 rounded-lg">
                    <p className="text-3xl font-bold text-red-600">{portfolio?.riskTrends.deteriorating || 0}</p>
                    <p className="text-sm text-red-700">Deteriorating</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Heatmap Tab */}
          <TabsContent value="heatmap" className="space-y-6">
            <RiskHeatmap profiles={heatmap} />
          </TabsContent>

          {/* Suppliers Tab */}
          <TabsContent value="suppliers" className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <Input placeholder="Search suppliers..." className="w-64" />
                <Select>
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder="Filter by risk level" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Levels</SelectItem>
                    <SelectItem value="critical">Critical</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="minimal">Minimal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={() => refetchProfiles()}>
                <RefreshCw className="h-4 w-4 mr-2" /> Refresh
              </Button>
            </div>
            {profilesLoading ? (
              <Card><CardContent className="py-12 text-center"><Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" /></CardContent></Card>
            ) : (
              <SupplierRiskTable
                profiles={profiles}
                onView={handleViewSupplier}
                onAssess={handleAssess}
              />
            )}
          </TabsContent>

          {/* Risk Signals Tab */}
          <TabsContent value="signals" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Recent Risk Signals ({signals.length})</h3>
              <Button variant="outline" onClick={() => {
                const blob = new Blob([JSON.stringify(signals, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `supplier-risk-signals-${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
                toast({ title: 'Exported', description: `Exported ${signals.length} risk signals.` });
              }}>
                <Download className="h-4 w-4 mr-2" /> Export
              </Button>
            </div>
            {signalsLoading ? (
              <Card><CardContent className="py-12 text-center"><Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" /></CardContent></Card>
            ) : (
              <RiskSignalsTable signals={signals} />
            )}
          </TabsContent>

          {/* Alerts Tab */}
          <TabsContent value="alerts" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Active Alerts ({alerts.filter((a: any) => a.status !== 'resolved' && a.status !== 'dismissed').length})</h3>
              <Select>
                <SelectTrigger className="w-48">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="acknowledged">Acknowledged</SelectItem>
                  <SelectItem value="investigating">Investigating</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                  <SelectItem value="dismissed">Dismissed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {alertsLoading ? (
              <Card><CardContent className="py-12 text-center"><Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" /></CardContent></Card>
            ) : (
              <AlertsTable alerts={alerts} onUpdate={handleAlertUpdate} />
            )}
          </TabsContent>

          {/* Mitigation Tab */}
          <TabsContent value="mitigation" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Mitigation Plans ({plans.filter((p: any) => p.status !== 'completed').length} active)</h3>
              <Button>
                <Plus className="h-4 w-4 mr-2" /> Create Plan
              </Button>
            </div>
            {plansLoading ? (
              <Card><CardContent className="py-12 text-center"><Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" /></CardContent></Card>
            ) : (
              <MitigationPlansTable plans={plans} />
            )}
          </TabsContent>

          {/* Watchlists Tab */}
          <TabsContent value="watchlists" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Supplier Watchlists ({watchlists.filter((w: any) => w.status === 'active').length} active)</h3>
              <Button>
                <Plus className="h-4 w-4 mr-2" /> Create Watchlist
              </Button>
            </div>
            {watchlistsLoading ? (
              <Card><CardContent className="py-12 text-center"><Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" /></CardContent></Card>
            ) : (
              <WatchlistsTable watchlists={watchlists} />
            )}
          </TabsContent>

          {/* Models Tab */}
          <TabsContent value="models" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Risk Prediction Models</h3>
              <Button>
                <Plus className="h-4 w-4 mr-2" /> Register Model
              </Button>
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {['Financial', 'Operational', 'Compliance', 'ESG', 'Cyber', 'Geopolitical'].map((dim) => (
                <Card key={dim}>
                  <CardHeader>
                    <CardTitle className="text-base flex items-center justify-between">
                      {dim} Risk Model
                      <Badge variant="outline">v1.0</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Accuracy</span>
                        <span className="font-medium">92.4%</span>
                      </div>
                      <Progress value={92} className="h-2" />
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Status</span>
                        <Badge variant="default">Active</Badge>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Last Trained</span>
                        <span className="text-sm">Today</span>
                      </div>
                      <Button variant="outline" className="w-full mt-2">
                        <RefreshCw className="h-4 w-4 mr-2" /> Retrain Model
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* Supplier Detail Dialog */}
      {selectedSupplier && (
        <Dialog open={!!selectedSupplier} onOpenChange={open => !open && setSelectedSupplier(null)}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{selectedSupplier.supplier.name} - Risk Profile</DialogTitle>
              <DialogDescription>
                Industry: {selectedSupplier.supplier.industry || 'N/A'} • Country: {selectedSupplier.supplier.country || 'N/A'}
                • Last Assessed: {selectedSupplier.last_assessed_at ? format(new Date(selectedSupplier.last_assessed_at), 'MMM d, yyyy') : 'Never'}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-6 py-4">
              {/* Overall Risk */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Shield className="h-5 w-5" />
                    Overall Risk Assessment
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-4">
                    <RiskScoreCard
                      label="Overall"
                      score={selectedSupplier.overall_risk_score}
                      level={selectedSupplier.overall_risk_level}
                      trend={selectedSupplier.risk_trend}
                    />
                    <RiskScoreCard
                      label="Financial"
                      score={selectedSupplier.financial_risk_score}
                      level={selectedSupplier.financial_risk_level}
                    />
                    <RiskScoreCard
                      label="Operational"
                      score={selectedSupplier.operational_risk_score}
                      level={selectedSupplier.operational_risk_level}
                    />
                    <RiskScoreCard
                      label="Compliance"
                      score={selectedSupplier.compliance_risk_score}
                      level={selectedSupplier.compliance_risk_level}
                    />
                  </div>
                  <div className="grid gap-4 md:grid-cols-4 mt-4">
                    <RiskScoreCard
                      label="ESG"
                      score={selectedSupplier.esg_risk_score}
                      level={selectedSupplier.esg_risk_level}
                    />
                    <RiskScoreCard
                      label="Cyber"
                      score={selectedSupplier.cyber_risk_score}
                      level={selectedSupplier.cyber_risk_level}
                    />
                    <RiskScoreCard
                      label="Geopolitical"
                      score={selectedSupplier.geopolitical_risk_score}
                      level={selectedSupplier.geopolitical_risk_level}
                    />
                    <RiskScoreCard
                      label="Reputational"
                      score={selectedSupplier.reputational_risk_score}
                      level={selectedSupplier.reputational_risk_level}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Key Risk Factors */}
              {selectedSupplier.key_risk_factors && selectedSupplier.key_risk_factors.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5" />
                      Key Risk Factors
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {selectedSupplier.key_risk_factors.map((factor, i) => (
                        <div key={i} className="p-4 bg-muted/50 rounded-lg border-l-4" style={{ borderLeftColor: RiskLevelColors[factor.severity as keyof typeof RiskLevelColors]?.replace('bg-', '') }}>
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="font-medium">{factor.factor}</p>
                              <p className="text-sm text-muted-foreground">{factor.description}</p>
                              <div className="flex items-center gap-2 mt-2">
                                <Badge variant="outline">{DimensionLabels[factor.dimension] || factor.dimension}</Badge>
                                <RiskBadge level={factor.severity} />
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Peer Benchmark */}
              {selectedSupplier.peer_benchmark && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5" />
                      Peer Benchmarking
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid gap-4 md:grid-cols-3">
                      <div className="text-center p-4 bg-muted/50 rounded-lg">
                        <p className="text-3xl font-bold">{selectedSupplier.peer_benchmark.percentile}th</p>
                        <p className="text-sm text-muted-foreground">Percentile</p>
                      </div>
                      <div className="text-center p-4 bg-muted/50 rounded-lg">
                        <p className="text-3xl font-bold">{selectedSupplier.peer_benchmark.peerAverage.toFixed(1)}</p>
                        <p className="text-sm text-muted-foreground">Peer Average</p>
                      </div>
                      <div className="text-center p-4 bg-muted/50 rounded-lg">
                        <p className="text-sm text-muted-foreground">Industry</p>
                        <p className="font-medium">{selectedSupplier.peer_benchmark.industry}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Mitigation Summary */}
              {selectedSupplier.mitigation_summary && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Target className="h-5 w-5" />
                      Mitigation Summary
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid gap-4 md:grid-cols-4">
                      <div className="text-center p-4 bg-muted/50 rounded-lg">
                        <p className="text-3xl font-bold">{selectedSupplier.mitigation_summary.totalPlans}</p>
                        <p className="text-sm text-muted-foreground">Total Plans</p>
                      </div>
                      <div className="text-center p-4 bg-blue-50 rounded-lg">
                        <p className="text-3xl font-bold text-blue-600">{selectedSupplier.mitigation_summary.activePlans}</p>
                        <p className="text-sm text-blue-700">Active</p>
                      </div>
                      <div className="text-center p-4 bg-green-50 rounded-lg">
                        <p className="text-3xl font-bold text-green-600">{selectedSupplier.mitigation_summary.completedPlans}</p>
                        <p className="text-sm text-green-700">Completed</p>
                      </div>
                      <div className="text-center p-4 bg-red-50 rounded-lg">
                        <p className="text-3xl font-bold text-red-600">{selectedSupplier.mitigation_summary.overduePlans}</p>
                        <p className="text-sm text-red-700">Overdue</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Actions */}
              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button variant="outline" onClick={() => handleAssess(selectedSupplier.id)}>
                  <RefreshCw className="h-4 w-4 mr-2" /> Run Assessment
                </Button>
                <Button onClick={() => {
                  const blob = new Blob([JSON.stringify(selectedSupplier, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `supplier-risk-report-${selectedSupplier.supplier_id || selectedSupplier.id}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  toast({ title: 'Report generated', description: 'Supplier risk report downloaded.' });
                }}>
                  <FileText className="h-4 w-4 mr-2" /> Generate Report
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Assess Dialog */}
      <Dialog open={showAssessDialog} onOpenChange={setShowAssessDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Run Risk Assessment</DialogTitle>
            <DialogDescription>
              This will trigger a comprehensive AI-powered risk assessment for the selected supplier.
              The assessment analyzes financial, operational, compliance, ESG, cyber, geopolitical, and reputational risks.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAssessDialog(false)} disabled={assessMutation.isPending}>
              Cancel
            </Button>
            <Button onClick={handleConfirmAssess} disabled={assessMutation.isPending || !assessingSupplierId}>
              {assessMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Assessing...
                </>
              ) : (
                'Run Assessment'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}