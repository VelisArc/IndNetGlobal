'use client';

import React, { useState, useEffect } from 'react';
import { useApiQuery, useApiMutation, queryKeys } from '@/lib/hooks/useQuery';
import { apiGet, apiPost } from '@/lib/api';
import {
  ESGScorecard,
  PillarScore,
  ESGMetricValue,
  ESGTarget,
  ESGInitiative,
  ESGMilestone,
  ESGRisk,
  ESGOpportunity,
  CarbonFootprint,
  SustainabilityReport,
  SupplierESGProfile,
  ESG_METRICS_CATALOG,
  getMetricsByCategory,
  calculateESGScore,
  getESGGrade,
} from '@/lib/esg/sustainability';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Target,
  Leaf,
  Users,
  Shield,
  BarChart3,
  PieChart as PieChartIcon,
  LineChart as LineChartIcon,
  Download,
  Upload,
  RefreshCw,
  Settings,
  AlertTriangle,
  Lightbulb,
  Flag,
  CheckCircle,
  XCircle,
  Clock,
  DollarSign,
  Globe,
  Zap,
  TreePine,
  Recycle,
  Wind,
  Sun,
  Droplets,
  Heart,
  Award,
  Building2,
  FileText,
  Search,
  Filter,
  ChevronRight,
  ExternalLink,
  Plus,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { format } from 'date-fns';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  AreaChart,
  Area,
} from 'recharts';

const COLORS = ['#0f172a', '#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#ea580c'];

interface ESGDashboardProps {
  organizationId?: string;
}

export function ESGDashboard({ organizationId }: ESGDashboardProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'environmental' | 'social' | 'governance' | 'carbon' | 'targets' | 'initiatives' | 'risks' | 'reports' | 'suppliers'>('overview');
  const [period, setPeriod] = useState('year');
  const [framework, setFramework] = useState<'GRI' | 'SASB' | 'TCFD' | 'CSRD' | 'Integrated'>('Integrated');

  const { data: scorecard, isLoading: scorecardLoading, refetch: refetchScorecard } = useApiQuery<ESGScorecard>(
    queryKeys.esg.dashboard(),
    `/private/esg/scorecard`,
    { period },
    { enabled: !!organizationId }
  );

  const { data: carbonFootprint, isLoading: carbonLoading } = useApiQuery<CarbonFootprint>(
    queryKeys.esg.carbonFootprint(),
    `/private/esg/carbon-footprint`,
    { period },
    { enabled: !!organizationId }
  );

  const { data: targets, isLoading: targetsLoading } = useApiQuery<ESGTarget[]>(
    queryKeys.esg.sustainability(),
    `/private/esg/targets`,
    { period },
    { enabled: !!organizationId }
  );

  const { data: initiatives, isLoading: initiativesLoading } = useApiQuery<ESGInitiative[]>(
    queryKeys.esg.sustainability(),
    `/private/esg/initiatives`,
    { period },
    { enabled: !!organizationId }
  );

  const { data: risks, isLoading: risksLoading } = useApiQuery<ESGRisk[]>(
    queryKeys.esg.compliance(),
    `/private/esg/risks`,
    { period },
    { enabled: !!organizationId }
  );

  const { data: opportunities, isLoading: opportunitiesLoading } = useApiQuery<ESGOpportunity[]>(
    queryKeys.esg.sustainability(),
    `/private/esg/opportunities`,
    { period },
    { enabled: !!organizationId }
  );

  const { data: reports, isLoading: reportsLoading } = useApiQuery<SustainabilityReport[]>(
    queryKeys.esg.sustainability(),
    `/private/esg/reports`,
    { period },
    { enabled: !!organizationId }
  );

  const { data: supplierProfiles, isLoading: suppliersLoading } = useApiQuery<SupplierESGProfile[]>(
    queryKeys.esg.sustainability(),
    `/private/esg/supplier-profiles`,
    { period },
    { enabled: !!organizationId }
  );

  const generateReportMutation = useApiMutation(
    `/private/esg/reports/generate`,
    'post',
    {
      onSuccess: () => {
        toast.success('Report generation started');
      },
      onError: () => toast.error('Failed to generate report'),
    }
  );

  if (scorecardLoading) {
    return <DashboardSkeleton />;
  }

  if (!scorecard) {
    return (
      <Card className="p-8 text-center">
        <Leaf className="h-12 w-12 mx-auto text-slate-400 mb-4" />
        <h3 className="text-lg font-semibold text-slate-900">ESG Data Not Available</h3>
        <p className="text-slate-500 mt-2">Configure ESG metrics and data sources to view your sustainability dashboard.</p>
        <Button className="mt-4" leftIcon={<Settings className="h-4 w-4" />}>Configure ESG</Button>
      </Card>
    );
  }

  const overallGrade = getESGGrade(scorecard.overallScore);
  const scores = calculateESGScore(scorecard.metrics);

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">ESG & Sustainability Dashboard</h2>
          <p className="mt-1 text-sm text-slate-500">Track environmental, social, and governance performance across frameworks.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Select value={period} onValueChange={setPeriod} className="w-40">
            <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="month">Last 30 Days</SelectItem>
              <SelectItem value="quarter">Last Quarter</SelectItem>
              <SelectItem value="year">Last 12 Months</SelectItem>
              <SelectItem value="all">All Time</SelectItem>
            </SelectContent>
          </Select>
          <Select value={framework} onValueChange={setFramework} className="w-40">
            <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Integrated">Integrated</SelectItem>
              <SelectItem value="GRI">GRI Standards</SelectItem>
              <SelectItem value="SASB">SASB</SelectItem>
              <SelectItem value="TCFD">TCFD</SelectItem>
              <SelectItem value="CSRD">CSRD/ESRS</SelectItem>
            </SelectContent>
          </Select>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />}>
                Export Report
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => generateReportMutation.mutate({ framework, period, format: 'pdf' })}>
                <FileText className="h-4 w-4 mr-2" /> PDF Report
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => generateReportMutation.mutate({ framework, period, format: 'excel' })}>
                <BarChart3 className="h-4 w-4 mr-2" /> Excel Data
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => generateReportMutation.mutate({ framework, period, format: 'json' })}>
                <ExternalLink className="h-4 w-4 mr-2" /> JSON
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={() => refetchScorecard()} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Overall ESG Score</p>
              <div className="flex items-baseline gap-3 mt-1">
                <span className="text-5xl font-black text-slate-900">{scorecard.overallScore.toFixed(1)}</span>
                <Badge className="bg-slate-900 text-white text-lg px-3 py-1">{overallGrade}</Badge>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm text-slate-500">Environmental</p>
              <p className="text-2xl font-bold text-emerald-600">{scores.environmental.toFixed(1)}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-slate-500">Social</p>
              <p className="text-2xl font-bold text-blue-600">{scores.social.toFixed(1)}</p>
            </div>
            <div>
              <p className="text-sm text-slate-500">Governance</p>
              <p className="text-2xl font-bold text-purple-600">{scores.governance.toFixed(1)}</p>
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Carbon Footprint</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{carbonFootprint?.total?.toLocaleString() || 'N/A'} tCO₂e</p>
            </div>
            <Globe className="h-10 w-10 text-emerald-500" />
          </div>
          <div className="mt-3 flex items-center gap-4 text-sm text-slate-500">
            <span>Scope 1: {carbonFootprint?.scope1?.toLocaleString() || 0}</span>
            <span>Scope 2: {carbonFootprint?.scope2?.toLocaleString() || 0}</span>
            <span>Scope 3: {carbonFootprint?.scope3?.total?.toLocaleString() || 0}</span>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Targets</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{targets?.filter(t => t.status === 'on_track' || t.status === 'at_risk').length || 0}</p>
            </div>
            <Target className="h-10 w-10 text-blue-500" />
          </div>
          <p className="mt-3 text-sm text-slate-500">{targets?.filter(t => t.status === 'achieved').length || 0} achieved</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Open Risks</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{risks?.filter(r => r.status !== 'closed').length || 0}</p>
            </div>
            <AlertTriangle className="h-10 w-10 text-red-500" />
          </div>
          <p className="mt-3 text-sm text-slate-500">{risks?.filter(r => r.likelihood === 'high' || r.likelihood === 'very_high').length || 0} high likelihood</p>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5 lg:grid-cols-10">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="environmental"><Leaf className="h-4 w-4 mr-1" /> Environmental</TabsTrigger>
          <TabsTrigger value="social"><Users className="h-4 w-4 mr-1" /> Social</TabsTrigger>
          <TabsTrigger value="governance"><Shield className="h-4 w-4 mr-1" /> Governance</TabsTrigger>
          <TabsTrigger value="carbon"><Globe className="h-4 w-4 mr-1" /> Carbon</TabsTrigger>
          <TabsTrigger value="targets"><Target className="h-4 w-4 mr-1" /> Targets</TabsTrigger>
          <TabsTrigger value="initiatives"><Lightbulb className="h-4 w-4 mr-1" /> Initiatives</TabsTrigger>
          <TabsTrigger value="risks"><Flag className="h-4 w-4 mr-1" /> Risks</TabsTrigger>
          <TabsTrigger value="reports"><FileText className="h-4 w-4 mr-1" /> Reports</TabsTrigger>
          <TabsTrigger value="suppliers"><Building2 className="h-4 w-4 mr-1" /> Suppliers</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><BarChart3 className="h-4 w-4" /> Pillar Scores</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {[
                    { label: 'Environmental', score: scores.environmental, color: 'bg-emerald-500', icon: Leaf },
                    { label: 'Social', score: scores.social, color: 'bg-blue-500', icon: Users },
                    { label: 'Governance', score: scores.governance, color: 'bg-purple-500', icon: Shield },
                  ].map((pillar) => (
                    <div key={pillar.label} className="flex items-center gap-4">
                      <div className={`h-10 w-10 rounded-lg ${pillar.color} flex items-center justify-center text-white`}>
                        <pillar.icon className="h-5 w-5" />
                      </div>
                      <div className="flex-1">
                        <div className="flex justify-between text-sm">
                          <span className="font-medium">{pillar.label}</span>
                          <span className="font-bold">{pillar.score.toFixed(1)}</span>
                        </div>
                        <Progress value={pillar.score} className="h-2 mt-1" />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><LineChart className="h-4 w-4" /> ESG Score Trend</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={scorecard.environmental.trends.concat(scorecard.social.trends).concat(scorecard.governance.trends)}>
                      <defs>
                        <linearGradient id="env" x1="0" y1="0" y2="1">
                          <stop offset="5%" stopColor="#059669" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="soc" x1="0" y1="0" y2="1">
                          <stop offset="5%" stopColor="#2563eb" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="gov" x1="0" y1="0" y2="1">
                          <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#7c3aed" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                      <XAxis dataKey="period" tick={{ fontSize: 11 }} tickLine={false} />
                      <YAxis tick={{ fontSize: 11 }} tickLine={false} domain={[0, 100]} />
                      <RechartsTooltip />
                      <Area type="monotone" dataKey="environmental" stroke="#059669" fillOpacity={1} fill="url(#env)" />
                      <Area type="monotone" dataKey="social" stroke="#2563eb" fillOpacity={1} fill="url(#soc)" />
                      <Area type="monotone" dataKey="governance" stroke="#7c3aed" fillOpacity={1} fill="url(#gov)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Target className="h-4 w-4" /> Target Progress</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {targets?.slice(0, 5).map((target) => (
                    <div key={target.id} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="font-medium truncate pr-2">{target.name}</span>
                        <span className="text-slate-500">{target.progress.toFixed(0)}%</span>
                      </div>
                      <Progress value={target.progress} className="h-1.5" />
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <Badge variant={target.status === 'on_track' ? 'success' : target.status === 'at_risk' ? 'warning' : 'destructive'} className="text-[9px]">
                          {target.status.replace('_', ' ')}
                        </Badge>
                        <span>Due: {format(new Date(target.targetDate), 'MMM yyyy')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Lightbulb className="h-4 w-4" /> Active Initiatives</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {initiatives?.filter(i => i.status === 'in_progress').slice(0, 5).map((init) => (
                    <div key={init.id} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="font-medium truncate pr-2">{init.name}</span>
                        <Badge variant="outline" className="text-[9px] capitalize">{init.status}</Badge>
                      </div>
                      <Progress value={(init.milestones.filter(m => m.status === 'completed').length / Math.max(1, init.milestones.length)) * 100} className="h-1.5" />
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>{init.milestones.filter(m => m.status === 'completed').length}/{init.milestones.length} milestones</span>
                        <span>{format(new Date(init.targetEndDate), 'MMM yyyy')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Flag className="h-4 w-4" /> Top Risks</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {risks?.filter(r => r.status !== 'closed').sort((a, b) => b.riskScore - a.riskScore).slice(0, 5).map((risk) => (
                    <div key={risk.id} className="p-3 border border-slate-200 rounded-lg bg-slate-50">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <Badge variant={risk.impact === 'severe' || risk.riskScore >= 16 ? 'destructive' : risk.impact === 'major' || risk.riskScore >= 10 ? 'warning' : 'outline'} className="text-xs">
                              {risk.category}
                            </Badge>
                            <Badge variant="outline" className="text-[9px]">{risk.likelihood} likelihood</Badge>
                          </div>
                          <p className="font-medium text-sm text-slate-900 truncate">{risk.name}</p>
                          <p className="text-[10px] text-slate-500 mt-0.5">{risk.description}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold text-red-600">{risk.riskScore}</p>
                          <p className="text-[10px] text-slate-500">Risk Score</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {['environmental', 'social', 'governance'].map((category) => (
          <TabsContent key={category} value={category} className="space-y-6">
            <CategoryDetail
              category={category as 'environmental' | 'social' | 'governance'}
              metrics={scorecard.metrics.filter(m => m.category === category)}
              scorecard={scorecard[category as keyof ESGScorecard] as PillarScore}
            />
          </TabsContent>
        ))}

        <TabsContent value="carbon" className="space-y-6">
          <CarbonDetail carbonFootprint={carbonFootprint} />
        </TabsContent>

        <TabsContent value="targets" className="space-y-6">
          <TargetsDetail targets={targets || []} />
        </TabsContent>

        <TabsContent value="initiatives" className="space-y-6">
          <InitiativesDetail initiatives={initiatives || []} />
        </TabsContent>

        <TabsContent value="risks" className="space-y-6">
          <RisksDetail risks={risks || []} opportunities={opportunities || []} />
        </TabsContent>

        <TabsContent value="reports" className="space-y-6">
          <ReportsDetail reports={reports || []} onGenerate={generateReportMutation.mutate} />
        </TabsContent>

        <TabsContent value="suppliers" className="space-y-6">
          <SuppliersDetail suppliers={supplierProfiles || []} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-8 bg-slate-200 rounded w-3/4 animate-pulse" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[1, 2, 3, 4, 5].map((i) => <Card key={i} className="h-32 animate-pulse" />)}
      </div>
      <Card className="h-96 animate-pulse" />
    </div>
  );
}

function CategoryDetail({
  category,
  metrics,
  scorecard,
}: {
  category: 'environmental' | 'social' | 'governance';
  metrics: ESGMetricValue[];
  scorecard: PillarScore;
}) {
  const categoryInfo = {
    environmental: { icon: Leaf, color: 'text-emerald-600 bg-emerald-50', label: 'Environmental' },
    social: { icon: Users, color: 'text-blue-600 bg-blue-50', label: 'Social' },
    governance: { icon: Shield, color: 'text-purple-600 bg-purple-50', label: 'Governance' },
  }[category];

  const Icon = categoryInfo.icon;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`h-10 w-10 rounded-lg ${categoryInfo.color} flex items-center justify-center`}>
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">{categoryInfo.label} Metrics</h3>
            <p className="text-sm text-slate-500">Score: {scorecard?.score?.toFixed(1) || 'N/A'} · {metrics.length} metrics tracked</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {metrics.map((metric) => (
          <Card key={metric.metricId} className="p-4 hover:border-slate-400 transition-colors">
            <div className="flex items-start justify-between">
              <div className="flex-1 min-w-0">
                <p className="font-medium text-slate-900">{metric.metricName}</p>
                <p className="text-sm text-slate-500 mt-0.5">{metric.value.toLocaleString()} {metric.unit}</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-slate-900">{metric.score.toFixed(0)}</p>
                <p className="text-xs text-slate-500">/100</p>
              </div>
            </div>
            <Progress value={metric.score} className="mt-3 h-1.5" />
            <div className="flex items-center justify-between mt-2 text-[10px] text-slate-500">
              <span className="flex items-center gap-1">
                {metric.trend === 'improving' && <TrendingUp className="h-3 w-3 text-emerald-600" />}
                {metric.trend === 'stable' && <Minus className="h-3 w-3 text-slate-400" />}
                {metric.trend === 'declining' && <TrendingDown className="h-3 w-3 text-red-600" />}
                {metric.trend}
              </span>
              <span className="flex items-center gap-1">
                <Badge variant="outline" className="text-[9px]">{metric.dataQuality}</Badge>
              </span>
            </div>
            {metric.target && (
              <div className="mt-2 text-xs text-slate-500">
                Target: {metric.target} {metric.unit} · {metric.baseline ? `Baseline: ${metric.baseline}` : ''}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

function CarbonDetail({ carbonFootprint }: { carbonFootprint: CarbonFootprint | undefined }) {
  if (!carbonFootprint) return <Card className="p-8 text-center"><p className="text-slate-500">Carbon footprint data not available</p></Card>;

  const scope3Total = carbonFootprint.scope3.total;
  const scope3Categories = [
    { name: 'Purchased Goods & Services', value: carbonFootprint.scope3.purchasedGoodsAndServices },
    { name: 'Capital Goods', value: carbonFootprint.scope3.capitalGoods },
    { name: 'Fuel & Energy Related', value: carbonFootprint.scope3.fuelAndEnergyRelated },
    { name: 'Upstream Transportation', value: carbonFootprint.scope3.upstreamTransportation },
    { name: 'Waste Generated', value: carbonFootprint.scope3.wasteGenerated },
    { name: 'Business Travel', value: carbonFootprint.scope3.businessTravel },
    { name: 'Employee Commuting', value: carbonFootprint.scope3.employeeCommuting },
    { name: 'Downstream Transportation', value: carbonFootprint.scope3.downstreamTransportation },
    { name: 'Use of Sold Products', value: carbonFootprint.scope3.useOfSoldProducts },
    { name: 'End of Life Treatment', value: carbonFootprint.scope3.endOfLifeTreatment },
  ].filter(c => c.value > 0).sort((a, b) => b.value - a.value);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Scope 1</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{carbonFootprint.scope1.toLocaleString()} tCO₂e</p>
            </div>
            <Zap className="h-10 w-10 text-orange-500" />
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Scope 2</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{carbonFootprint.scope2.toLocaleString()} tCO₂e</p>
            </div>
            <Sun className="h-10 w-10 text-yellow-500" />
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Scope 3</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{scope3Total.toLocaleString()} tCO₂e</p>
            </div>
            <Globe className="h-10 w-10 text-blue-500" />
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Total</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{carbonFootprint.total.toLocaleString()} tCO₂e</p>
            </div>
            <TreePine className="h-10 w-10 text-emerald-500" />
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><PieChart className="h-4 w-4" /> Scope 3 Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={scope3Categories}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(1)}%`}
                  >
                    {scope3Categories.map((_, index) => (
                      <Cell key={index} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip formatter={(value) => [`${(value ?? 0).toLocaleString()} tCO₂e`, 'Emissions']} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><BarChart3 className="h-4 w-4" /> Emissions by Source</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={carbonFootprint.breakdown || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip formatter={(value) => [`${(value ?? 0).toLocaleString()} tCO₂e`, 'Emissions']} />
                  <Bar dataKey="emissions" fill="#0f172a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Carbon Targets</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {carbonFootprint.targets.map((target) => (
              <div key={target.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
                <div className="flex-1">
                  <p className="font-medium">{target.name} ({target.type})</p>
                  <p className="text-sm text-slate-500">Baseline: {target.baselineValue} ({target.baselineYear}) → Target: {target.targetValue} by {target.targetYear}</p>
                </div>
                <div className="w-48">
                  <Progress value={target.progress} className="h-2" />
                </div>
                <Badge variant={target.status === 'achieved' ? 'success' : target.status === 'validated' ? 'default' : 'outline'} className="ml-3">
                  {target.status}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function TargetsDetail({ targets }: { targets: ESGTarget[] }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold">ESG Targets</h3>
        <Button variant="outline" size="sm" leftIcon={<Plus className="h-4 w-4" />}>Add Target</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-500">
              <th className="pb-2 font-semibold">Target</th>
              <th className="pb-2 font-semibold">Category</th>
              <th className="pb-2 font-semibold">Baseline</th>
              <th className="pb-2 font-semibold">Target</th>
              <th className="pb-2 font-semibold">Current</th>
              <th className="pb-2 font-semibold">Progress</th>
              <th className="pb-2 font-semibold">Due Date</th>
              <th className="pb-2 font-semibold">Status</th>
              <th className="pb-2 font-semibold">Owner</th>
            </tr>
          </thead>
          <tbody>
            {targets.map((target) => (
              <tr key={target.id} className="border-b border-slate-100">
                <td className="py-3 font-medium">{target.name}</td>
                <td className="py-3"><Badge variant="outline" className="text-xs capitalize">{target.category}</Badge></td>
                <td className="py-3">{target.baselineValue} {target.unit}</td>
                <td className="py-3">{target.targetValue} {target.unit}</td>
                <td className="py-3">{target.currentValue} {target.unit}</td>
                <td className="py-3">
                  <div className="w-32">
                    <Progress value={target.progress} className="h-1.5" />
                  </div>
                </td>
                <td className="py-3 text-slate-500">{format(new Date(target.targetDate), 'MMM yyyy')}</td>
                <td className="py-3">
                  <Badge variant={
                    target.status === 'achieved' ? 'success' :
                    target.status === 'on_track' ? 'default' :
                    target.status === 'at_risk' ? 'warning' : 'destructive'
                  } className="text-xs">
                    {target.status.replace('_', ' ')}
                  </Badge>
                </td>
                <td className="py-3 text-slate-500">{target.owner}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function InitiativesDetail({ initiatives }: { initiatives: ESGInitiative[] }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold">ESG Initiatives</h3>
        <Button variant="outline" size="sm" leftIcon={<Plus className="h-4 w-4" />}>Add Initiative</Button>
      </div>
      <div className="space-y-3">
        {initiatives.map((init) => (
          <Card key={init.id} className="p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h4 className="font-semibold text-slate-900">{init.name}</h4>
                  <Badge variant={init.status === 'completed' ? 'success' : init.status === 'in_progress' ? 'default' : init.status === 'planned' ? 'outline' : 'secondary'} className="text-xs capitalize">{init.status}</Badge>
                  <Badge variant="outline" className="text-xs capitalize">{init.priority} priority</Badge>
                  <Badge variant="outline" className="text-xs capitalize">{init.category}</Badge>
                </div>
                <p className="text-sm text-slate-600 mb-2">{init.description}</p>
                <div className="flex items-center gap-4 text-sm text-slate-500">
                  <span>Budget: {init.budget.toLocaleString()} | Spent: {init.spent.toLocaleString()}</span>
                  <span>CO₂e Reduction: {init.co2eReduction?.toLocaleString() || 'N/A'} tCO₂e</span>
                  <span>Owner: {init.owner}</span>
                </div>
                <div className="mt-2 h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500"
                    style={{ width: `${(init.milestones.filter(m => m.status === 'completed').length / Math.max(1, init.milestones.length)) * 100}%` }}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {init.milestones.filter(m => m.status === 'completed').length}/{init.milestones.length} milestones · Due: {format(new Date(init.targetEndDate), 'MMM yyyy')}
                </p>
              </div>
              <Button variant="ghost" size="sm">Details</Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function RisksDetail({ risks, opportunities }: { risks: ESGRisk[]; opportunities: ESGOpportunity[] }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Flag className="h-4 w-4" /> ESG Risks</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {risks.filter(r => r.status !== 'closed').sort((a, b) => b.riskScore - a.riskScore).map((risk) => (
                <div key={risk.id} className="p-3 border border-slate-200 rounded-lg">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant={risk.impact === 'severe' || risk.riskScore >= 16 ? 'destructive' : risk.impact === 'major' || risk.riskScore >= 10 ? 'warning' : 'outline'} className="text-xs">{risk.category}</Badge>
                        <Badge variant="outline" className="text-[9px]">{risk.likelihood} likelihood</Badge>
                        <Badge variant="outline" className="text-[9px]">{risk.impact} impact</Badge>
                      </div>
                      <p className="font-medium text-sm text-slate-900">{risk.name}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">{risk.description}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-red-600">{risk.riskScore}</p>
                      <p className="text-[10px] text-slate-500">Risk Score</p>
                    </div>
                  </div>
                  {risk.mitigation && (
                    <p className="mt-2 text-sm text-emerald-700 bg-emerald-50 p-2 rounded">
                      <Lightbulb className="h-3 w-3 inline mr-1" /> {risk.mitigation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Lightbulb className="h-4 w-4" /> ESG Opportunities</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {opportunities.sort((a, b) => {
                const impactOrder = { transformational: 4, high: 3, medium: 2, low: 1 };
                return impactOrder[b.potentialImpact] - impactOrder[a.potentialImpact];
              }).map((opp) => (
                <div key={opp.id} className="p-3 border border-slate-200 rounded-lg">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="outline" className="text-xs capitalize">{opp.category}</Badge>
                        <Badge variant={opp.potentialImpact === 'transformational' ? 'default' : opp.potentialImpact === 'high' ? 'warning' : 'outline'} className="text-xs">{opp.potentialImpact}</Badge>
                      </div>
                      <p className="font-medium text-sm text-slate-900">{opp.name}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">{opp.description}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-emerald-600">{opp.estimatedValue.toLocaleString()}</p>
                      <p className="text-[10px] text-slate-500">Est. Value</p>
                      <p className="text-[10px] text-slate-500">ROI: {(opp.estimatedValue / opp.investmentRequired).toFixed(1)}x</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ReportsDetail({ reports, onGenerate }: { reports: SustainabilityReport[]; onGenerate: (args: any) => void }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold">Sustainability Reports</h3>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="default" size="sm" leftIcon={<Plus className="h-4 w-4" />}>
              Generate Report
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {['GRI', 'SASB', 'TCFD', 'CSRD', 'Integrated', 'Custom'].map((fw) => (
              <DropdownMenuItem key={fw} onClick={() => onGenerate({ framework: fw, format: 'pdf' })}>
                {fw} Report
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="space-y-3">
        {reports.map((report) => (
          <Card key={report.id} className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h4 className="font-semibold text-slate-900">{report.name}</h4>
                  <Badge variant="outline" className="text-xs">{report.framework}</Badge>
                  <Badge variant={
                    report.status === 'published' ? 'success' :
                    report.status === 'approved' ? 'default' :
                    report.status === 'review' ? 'warning' : 'outline'
                  } className="text-xs capitalize">{report.status}</Badge>
                </div>
                <p className="text-sm text-slate-500">Period: {format(new Date(report.period.start), 'MMM yyyy')} - {format(new Date(report.period.end), 'MMM yyyy')}</p>
              </div>
              <div className="flex items-center gap-2">
                {report.downloadUrl && (
                  <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />}>Download</Button>
                )}
                <Button variant="ghost" size="sm">View</Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function SuppliersDetail({ suppliers }: { suppliers: SupplierESGProfile[] }) {
  return (
    <div className="space-y-4">
      <h3 className="text-lg font-bold">Supplier ESG Profiles</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-slate-500">
              <th className="pb-2 font-semibold">Supplier</th>
              <th className="pb-2 font-semibold">Overall</th>
              <th className="pb-2 font-semibold">Environmental</th>
              <th className="pb-2 font-semibold">Social</th>
              <th className="pb-2 font-semibold">Governance</th>
              <th className="pb-2 font-semibold">Carbon (tCO₂e)</th>
              <th className="pb-2 font-semibold">Assessment</th>
              <th className="pb-2 font-semibold">Risks</th>
              <th className="pb-2 font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((supplier) => (
              <tr key={supplier.supplierId} className="border-b border-slate-100">
                <td className="py-3 font-medium">{supplier.supplierName}</td>
                <td className="py-3 font-bold">{supplier.overallScore.toFixed(1)}</td>
                <td className="py-3">{supplier.environmental.score.toFixed(1)}</td>
                <td className="py-3">{supplier.social.score.toFixed(1)}</td>
                <td className="py-3">{supplier.governance.score.toFixed(1)}</td>
                <td className="py-3">{supplier.carbonFootprint.total.toLocaleString()}</td>
                <td className="py-3 text-slate-500">{supplier.assessmentMethod}</td>
                <td className="py-3">
                  <Badge variant={supplier.riskFlags.some(r => r.impact === 'severe' || r.riskScore >= 16) ? 'destructive' : supplier.riskFlags.some(r => r.impact === 'major' || r.riskScore >= 10) ? 'warning' : 'outline'} className="text-xs">
                    {supplier.riskFlags.length} flags
                  </Badge>
                </td>
                <td className="py-3">
                  <Button variant="ghost" size="sm">View</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}