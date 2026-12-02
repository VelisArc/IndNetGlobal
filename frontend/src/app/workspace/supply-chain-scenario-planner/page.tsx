'use client';

import React, { useState, useEffect } from 'react';
import {
  Brain,
  TrendingUp,
  Shield,
  AlertTriangle,
  CheckCircle,
  Clock,
  Plus,
  Play,
  Pause,
  RefreshCw,
  Edit,
  Trash2,
  Download,
  Upload,
  Calendar,
  Users,
  Building2,
  MapPin,
  Truck,
  Factory,
  BarChart3,
  LineChart,
  PieChart,
  Globe,
  Target,
  Sparkles,
  FileText,
  ClipboardList,
  GitBranch,
  Lightbulb,
  Gauge,
  Eye,
  Settings,
  X,
} from '@/components/icons/lucide-fallback';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHead } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';

// ============================================================
// Types
// ============================================================

type ScenarioType = 'supply_disruption' | 'demand_spike' | 'cost_increase' | 'new_market' | 'regulatory' | 'sustainability';
type ScenarioStatus = 'draft' | 'planning' | 'running' | 'completed' | 'failed' | 'archived';
type ScenarioSeverity = 'low' | 'medium' | 'high' | 'critical';
type TimeHorizon = 'short_term' | 'medium_term' | 'long_term';

interface Scenario {
  id: string;
  name: string;
  description: string;
  scenarioType: ScenarioType;
  status: ScenarioStatus;
  severity: ScenarioSeverity;
  timeHorizon: TimeHorizon;
  confidenceScore: number;
  predictedImpact: number;
  actualImpact?: number;
  startDate: string;
  endDate: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  parameters: Record<string, any>;
  constraints: string[];
  mitigationStrategies: string[];
}

interface ScenarioRun {
  id: string;
  scenarioId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  startTime: string;
  endTime?: string;
  durationSeconds?: number;
  results?: Record<string, any>;
  error?: string;
}

interface Template {
  id: string;
  name: string;
  scenarioType: ScenarioType;
  isPublic: boolean;
  isActive: boolean;
  createdAt: string;
  parameters: Record<string, any>;
}

interface DashboardStats {
  totalScenarios: number;
  activeScenarios: number;
  runningSimulations: number;
  avgConfidence: number;
  totalTemplates: number;
  recentRuns: ScenarioRun[];
  scenarioTypeDistribution: Record<string, number>;
  severityDistribution: Record<string, number>;
}

// ============================================================
// Icons mapping
// ============================================================

const SCENARIO_TYPE_ICONS: Record<ScenarioType, React.ReactNode> = {
  supply_disruption: <Shield className="h-4 w-4" />,
  demand_spike: <TrendingUp className="h-4 w-4" />,
  cost_increase: <Gauge className="h-4 w-4" />,
  new_market: <Globe className="h-4 w-4" />,
  regulatory: <FileText className="h-4 w-4" />,
  sustainability: <Sparkles className="h-4 w-4" />,
};

const SCENARIO_STATUS_COLORS: Record<ScenarioStatus, string> = {
  draft: 'bg-gray-100 text-gray-800',
  planning: 'bg-blue-100 text-blue-800',
  running: 'bg-yellow-100 text-yellow-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  archived: 'bg-purple-100 text-purple-800',
};

const SEVERITY_COLORS: Record<ScenarioSeverity, string> = {
  low: 'bg-green-100 text-green-800',
  medium: 'bg-yellow-100 text-yellow-800',
  high: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
};

const TYPE_LABELS: Record<ScenarioType, string> = {
  supply_disruption: 'Supply Disruption',
  demand_spike: 'Demand Spike',
  cost_increase: 'Cost Increase',
  new_market: 'New Market Entry',
  regulatory: 'Regulatory Change',
  sustainability: 'Sustainability Initiative',
};

const SEVERITY_LABELS: Record<ScenarioSeverity, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

// ============================================================
// Main Page Component
// ============================================================

export default function SupplyChainScenarioPlannerPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'scenarios' | 'templates' | 'what-if'>('overview');
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);
  const [selectedScenario, setSelectedScenario] = useState<Scenario | null>(null);
  const [showScenarioDialog, setShowScenarioDialog] = useState(false);
  const [loading, setLoading] = useState(true);

  // Fetch data
  useEffect(() => {
    fetchData();
  }, [activeTab]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // In a real app, these would be API calls
      // const stats = await apiClient.get<DashboardStats>('/api/v1/private/supply-chain-scenario-planner/dashboard/stats');
      // const scenariosData = await apiClient.get<Scenario[]>('/api/v1/private/supply-chain-scenario-planner/scenarios');
      // const templatesData = await apiClient.get<Template[]>('/api/v1/private/supply-chain-scenario-planner/templates');
      
      // Placeholder data for now
      setDashboardStats({
        totalScenarios: 0,
        activeScenarios: 0,
        runningSimulations: 0,
        avgConfidence: 0,
        totalTemplates: 0,
        recentRuns: [],
        scenarioTypeDistribution: {},
        severityDistribution: {},
      });
      setScenarios([]);
      setTemplates([]);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // Render
  // ============================================================

  return (
    <div className="flex-1 p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-3">
            <Brain className="h-6 w-6 text-purple-600" />
            Supply Chain Scenario Planner
          </h1>
          <p className="text-slate-500 mt-1">Model, simulate, and prepare for supply chain disruptions and opportunities</p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline">
            <Upload className="h-4 w-4 mr-2" /> Import Template
          </Button>
          <Button>
            <Plus className="h-4 w-4 mr-2" /> Create Scenario
          </Button>
        </div>
      </div>

      {/* Stats Overview */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {[0, 1, 2, 3, 4].map((_, i) => (
            <Card key={i}>
              <CardContent className="p-5">
                <Skeleton className="h-4 w-24 mb-2" />
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <Card>
            <CardContent className="p-5">
              <p className="text-sm text-slate-500">Total Scenarios</p>
              <p className="text-3xl font-bold text-slate-900">{dashboardStats?.totalScenarios || 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-sm text-slate-500">Active Scenarios</p>
              <p className="text-3xl font-bold text-slate-900">{dashboardStats?.activeScenarios || 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-sm text-slate-500">Running Simulations</p>
              <p className="text-3xl font-bold text-slate-900">{dashboardStats?.runningSimulations || 0}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-sm text-slate-500">Avg Confidence</p>
              <p className="text-3xl font-bold text-slate-900">{dashboardStats?.avgConfidence?.toFixed(1) || 0}%</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5">
              <p className="text-sm text-slate-500">Templates</p>
              <p className="text-3xl font-bold text-slate-900">{dashboardStats?.totalTemplates || 0}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab as any} className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview"><BarChart3 className="h-4 w-4 mr-2" /> Overview</TabsTrigger>
          <TabsTrigger value="scenarios"><FileText className="h-4 w-4 mr-2" /> Scenarios</TabsTrigger>
          <TabsTrigger value="templates"><Shield className="h-4 w-4 mr-2" /> Templates</TabsTrigger>
          <TabsTrigger value="what-if"><GitBranch className="h-4 w-4 mr-2" /> What-If Analysis</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Scenario Type Distribution</CardTitle>
                <CardDescription>Breakdown by scenario category</CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <div className="h-64 flex items-center justify-center">
                    <p className="text-slate-500">No scenarios data available</p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Severity Distribution</CardTitle>
                <CardDescription>Impact severity breakdown</CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <Skeleton className="h-64 w-full" />
                ) : (
                  <div className="h-64 flex items-center justify-center">
                    <p className="text-slate-500">No data available</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Scenarios Tab */}
        <TabsContent value="scenarios">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Time Horizon</TableHead>
                    <TableHead>Confidence</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="w-16">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    [...Array(5)].map((_, i) => (
                      <TableRow key={i}>
                        {[1, 2, 3, 4, 5, 6, 7].map(j => (
                          <TableCell key={j}><Skeleton className="h-4 w-full" /></TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : scenarios.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-slate-500">
                        No scenarios found. Create your first scenario to get started.
                      </TableCell>
                    </TableRow>
                  ) : (
                    scenarios.map(scenario => (
                      <TableRow key={scenario.id}>
                        <TableCell className="font-medium">{scenario.name}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="flex items-center gap-1">
                            {SCENARIO_TYPE_ICONS[scenario.scenarioType]}
                            <span>{TYPE_LABELS[scenario.scenarioType]}</span>
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge className={SEVERITY_COLORS[scenario.severity]}>
                            {SEVERITY_LABELS[scenario.severity]}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge className={SCENARIO_STATUS_COLORS[scenario.status]}>
                            {scenario.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{scenario.timeHorizon.replace('_', ' ')}</Badge>
                        </TableCell>
                        <TableCell>
                          <Progress value={scenario.confidenceScore * 100} className="h-2 w-20" />
                          <span className="text-xs text-slate-500 ml-1">{(scenario.confidenceScore * 100).toFixed(0)}%</span>
                        </TableCell>
                        <TableCell className="text-slate-500 text-sm">
                          {new Date(scenario.createdAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <AlertTriangle className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => { setSelectedScenario(scenario); setShowScenarioDialog(true); }}>
                                <Eye className="h-4 w-4 mr-2" /> View
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <Edit className="h-4 w-4 mr-2" /> Edit
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <Play className="h-4 w-4 mr-2" /> Run
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <Trash2 className="h-4 w-4 mr-2" /> Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Templates Tab */}
        <TabsContent value="templates">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {loading ? (
              [0, 1, 2].map((_, i) => (
                <Card key={i}>
                  <CardHeader>
                    <CardTitle><Skeleton className="h-5 w-32 mb-2" /></CardTitle>
                    <CardDescription><Skeleton className="h-4 w-48" /></CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Skeleton className="h-32 w-full mb-4" />
                    <Skeleton className="h-8 w-24 mb-2" />
                    <Skeleton className="h-8 w-24" />
                  </CardContent>
                </Card>
              ))
            ) : (
              templates.map(template => (
                <Card key={template.id}>
                  <CardHeader>
                    <CardTitle>{template.name}</CardTitle>
                    <CardDescription>{SCENARIO_TYPE_ICONS[template.scenarioType]} {TYPE_LABELS[template.scenarioType]}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-slate-600 mb-4">{template.isActive ? 'Active Template' : 'Inactive'}</p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline">Use Template</Button>
                      <Button size="sm" variant="ghost">
                        <Settings className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* What-If Analysis Tab */}
        <TabsContent value="what-if">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>What-If Analysis Engine</CardTitle>
                <CardDescription>Test hypotheses and explore alternative scenarios</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div>
                    <h3 className="font-medium mb-3">Create New What-If Analysis</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <Label htmlFor="what-if-name">Analysis Name</Label>
                        <Input id="what-if-name" placeholder="Enter analysis name" />
                      </div>
                      <div>
                        <Label htmlFor="what-if-type">Scenario Type</Label>
                        <Select>
                          <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                          <SelectContent>
                            {Object.entries(TYPE_LABELS).map(([value, label]) => (
                              <SelectItem key={value} value={value}>{label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="what-if-horizon">Time Horizon</Label>
                        <Select>
                          <SelectTrigger><SelectValue placeholder="Select horizon" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="short_term">Short Term (0-12 months)</SelectItem>
                            <SelectItem value="medium_term">Medium Term (1-3 years)</SelectItem>
                            <SelectItem value="long_term">Long Term (3+ years)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="mt-4">
                      <Label htmlFor="what-if-description">Description</Label>
                      <Textarea
                        id="what-if-description"
                        placeholder="Describe your what-if hypothesis..."
                        rows={3}
                      />
                    </div>
                    <div className="mt-4">
                      <Button>Run Analysis</Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent What-If Analyses</CardTitle>
                <CardDescription>Quick access to recent analyses</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-slate-500">No recent analyses.</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Scenario Dialog */}
      <Dialog open={showScenarioDialog} onOpenChange={setShowScenarioDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{selectedScenario ? 'Edit Scenario' : 'Create Scenario'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {/* Form content would go here */}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowScenarioDialog(false)}>
              Cancel
            </Button>
            <Button>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}