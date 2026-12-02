'use client';

import React, { useState, useEffect } from 'react';
import { useApiQuery, useApiMutation, queryKeys } from '@/lib/hooks/useQuery';
import { apiGet, apiPost } from '@/lib/api';
import {
  type SupplierScorecard,
  ScorecardDimension,
  RiskFlag,
  ScorecardRecommendation,
  DIMENSION_DEFINITIONS,
  getGrade,
  getGradeColor,
  getTrendIcon,
  getSeverityColor,
  type DimensionMetric,
} from '@/lib/supplier-scorecard';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Tooltip } from '@/components/ui/tooltip';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Info,
  Download,
  RefreshCw,
  Settings,
  Target,
  BarChart3,
  Flag,
  Lightbulb,
  ChevronRight,
  ChevronLeft,
  ExternalLink,
  FileText,
  Award,
  Shield,
  DollarSign,
  Truck,
  Package,
  Users,
  Leaf,
  Zap,
  Brain,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { format } from 'date-fns';

interface SupplierScorecardProps {
  supplierId: string;
  supplierName?: string;
  onRefresh?: () => void;
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  quality: <Package className="h-4 w-4" />,
  delivery: <Truck className="h-4 w-4" />,
  cost: <DollarSign className="h-4 w-4" />,
  service: <Users className="h-4 w-4" />,
  innovation: <Brain className="h-4 w-4" />,
  sustainability: <Leaf className="h-4 w-4" />,
  compliance: <Shield className="h-4 w-4" />,
  financial: <BarChart3 className="h-4 w-4" />,
};

const CATEGORY_COLORS: Record<string, string> = {
  quality: 'text-blue-600 bg-blue-50',
  delivery: 'text-indigo-600 bg-indigo-50',
  cost: 'text-emerald-600 bg-emerald-50',
  service: 'text-purple-600 bg-purple-50',
  innovation: 'text-orange-600 bg-orange-50',
  sustainability: 'text-green-600 bg-green-50',
  compliance: 'text-red-600 bg-red-50',
  financial: 'text-slate-600 bg-slate-50',
};

export function SupplierScorecard({ supplierId, supplierName, onRefresh }: SupplierScorecardProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'dimensions' | 'trends' | 'risks' | 'recommendations'>('overview');
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [showWeightEditor, setShowWeightEditor] = useState(false);

  const { data: scorecard, isLoading, error, refetch } = useApiQuery<SupplierScorecard>(
    queryKeys.suppliers.scorecard(supplierId),
    `/private/suppliers/${supplierId}/scorecard`,
    undefined,
    { enabled: !!supplierId }
  );

  const recalculateMutation = useApiMutation(
    `/private/suppliers/${supplierId}/scorecard/recalculate`,
    'post',
    {
      onSuccess: () => {
        refetch();
        toast.success('Scorecard recalculated');
      },
      onError: () => toast.error('Failed to recalculate'),
    }
  );

  const exportMutation = useApiMutation(
    `/private/suppliers/${supplierId}/scorecard/export`,
    'post',
    {
      onSuccess: (data: any) => {
        const url = window.URL.createObjectURL(new Blob([data]));
        const link = document.createElement('a');
        link.href = url;
        link.download = `scorecard-${supplierId}-${format(new Date(), 'yyyy-MM-dd')}.pdf`;
        link.click();
        window.URL.revokeObjectURL(url);
        toast.success('Scorecard exported');
      },
      onError: () => toast.error('Export failed'),
    }
  );

  const handleRecalculate = () => {
    recalculateMutation.mutate({ forceFullRecalculation: true });
    onRefresh?.();
  };

  const handleExport = (format: 'pdf' | 'excel' | 'csv') => {
    exportMutation.mutate({ format });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="h-32 animate-pulse" />
          ))}
        </div>
        <Card className="h-96 animate-pulse" />
      </div>
    );
  }

  if (error || !scorecard) {
    return (
      <Card className="p-8 text-center">
        <AlertTriangle className="h-12 w-12 mx-auto text-slate-400 mb-4" />
        <h3 className="text-lg font-semibold text-slate-900">Unable to load scorecard</h3>
        <p className="text-slate-500 mt-2">{error?.message || 'No scorecard data available'}</p>
        <Button onClick={() => refetch()} className="mt-4" leftIcon={<RefreshCw className="h-4 w-4" />}>
          Retry
        </Button>
      </Card>
    );
  }

  const overallGrade = getGrade(scorecard.overallScore);
  const gradeColor = getGradeColor(overallGrade);

  const sortedDimensions = [...scorecard.dimensions].sort((a, b) => b.weight - a.weight);

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Supplier Scorecard</h2>
          <p className="text-sm text-slate-500">{supplierName || scorecard.supplierName} · Last updated: {format(new Date(scorecard.lastCalculated), 'PPpp')}</p>
        </div>
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" leftIcon={<Settings className="h-4 w-4" />}>
                Weights
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72 p-4">
              <p className="text-sm font-semibold mb-3">Adjust Dimension Weights</p>
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {Object.entries(DIMENSION_DEFINITIONS).map(([key, def]) => (
                  <div key={key} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={CATEGORY_COLORS[def.category] + ' px-2 py-0.5 rounded text-xs font-medium'}>
                        {CATEGORY_ICONS[def.category]}
                        {def.name}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={Math.round((weights[key] || def.weight) * 100)}
                      onChange={(e) => setWeights({ ...weights, [key]: Number(e.target.value) / 100 })}
                      className="w-32"
                    />
                    <span className="text-sm font-mono w-10 text-right">{Math.round((weights[key] || def.weight) * 100)}%</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t border-slate-200 flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setWeights({})}>Reset</Button>
                <Button size="sm" onClick={() => { toast.success('Weights saved'); setShowWeightEditor(false); }}>Apply</Button>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={handleRecalculate} leftIcon={<RefreshCw className="h-4 w-4" />} disabled={recalculateMutation.isPending}>
            Recalculate
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />}>
                Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleExport('pdf')}>
                <FileText className="h-4 w-4 mr-2" /> PDF Report
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport('excel')}>
                <BarChart3 className="h-4 w-4 mr-2" /> Excel
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport('csv')}>
                <ExternalLink className="h-4 w-4 mr-2" /> CSV Data
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Overall Score</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-4xl font-black text-slate-900">{scorecard.overallScore.toFixed(1)}</span>
                <Badge className={gradeColor + ' text-xs px-2.5 py-1'}>
                  {overallGrade}
                </Badge>
              </div>
            </div>
            <Award className="h-12 w-12 text-slate-300" />
          </div>
          <p className="mt-3 text-sm text-slate-500">Weighted average across 8 dimensions</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Quality</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{scorecard.dimensions.find(d => d.id === 'quality')?.score.toFixed(1) || 'N/A'}</p>
            </div>
            <Package className="h-10 w-10 text-blue-500" />
          </div>
          <Progress value={scorecard.dimensions.find(d => d.id === 'quality')?.score || 0} className="mt-3 h-1.5" />
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Delivery</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{scorecard.dimensions.find(d => d.id === 'delivery')?.score.toFixed(1) || 'N/A'}</p>
            </div>
            <Truck className="h-10 w-10 text-indigo-500" />
          </div>
          <Progress value={scorecard.dimensions.find(d => d.id === 'delivery')?.score || 0} className="mt-3 h-1.5" />
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Risk Flags</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{scorecard.riskFlags.length}</p>
            </div>
            <Flag className="h-10 w-10 text-red-500" />
          </div>
          <p className="mt-3 text-sm text-slate-500">{scorecard.riskFlags.filter(f => f.severity === 'critical' || f.severity === 'high').length} high/critical</p>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="dimensions">Dimensions</TabsTrigger>
          <TabsTrigger value="trends">Trends</TabsTrigger>
          <TabsTrigger value="risks">Risk Flags</TabsTrigger>
          <TabsTrigger value="recommendations">Recommendations</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="h-4 w-4" /> Key Metrics at a Glance
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {sortedDimensions.slice(0, 4).map((dim) => (
                  <div key={dim.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <span className={CATEGORY_COLORS[dim.category] + ' p-2 rounded-lg'}>
                        {CATEGORY_ICONS[dim.category]}
                      </span>
                      <div>
                        <p className="font-medium text-slate-900">{dim.name}</p>
                        <p className="text-xs text-slate-500">Weight: {Math.round(dim.weight * 100)}%</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-right">
                      <div className="flex items-center gap-1">
                        {dim.trend === 'improving' && <TrendingUp className="h-4 w-4 text-emerald-600" />}
                        {dim.trend === 'stable' && <Minus className="h-4 w-4 text-slate-400" />}
                        {dim.trend === 'declining' && <TrendingDown className="h-4 w-4 text-red-600" />}
                        <span className={`text-sm font-bold ${dim.trend === 'improving' ? 'text-emerald-600' : dim.trend === 'declining' ? 'text-red-600' : 'text-slate-600'}`}>
                          {getTrendIcon(dim.trend)}
                        </span>
                      </div>
                      <span className="text-xl font-bold text-slate-900">{dim.score.toFixed(1)}</span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4" /> Benchmark Position
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {scorecard.benchmarks.slice(0, 4).map((bm) => (
                  <div key={bm.dimension} className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-900">{bm.dimension}</span>
                      <span className="text-slate-500">Percentile: {bm.percentile}th</span>
                    </div>
                    <div className="h-2 bg-slate-200 rounded-full overflow-hidden relative">
                      <div
                        className="absolute left-0 top-0 h-full bg-slate-300"
                        style={{ width: `${Math.max(0, bm.percentile - 25)}%` }}
                      />
                      <div
                        className="absolute left-0 top-0 h-full bg-emerald-500"
                        style={{ width: `${Math.min(50, Math.max(0, bm.percentile - 25))}%` }}
                      />
                      <div
                        className="absolute left-0 top-0 h-full bg-slate-300"
                        style={{ width: `${Math.max(0, 100 - bm.percentile - 25)}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-white shadow"
                        style={{ left: `${bm.percentile}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500">
                      <span>Bottom Quartile: {bm.industryBottomQuartile.toFixed(1)}</span>
                      <span>Median: {bm.industryMedian.toFixed(1)}</span>
                      <span>Top Quartile: {bm.industryTopQuartile.toFixed(1)}</span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Executive Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="prose prose-sm max-w-none text-slate-700">
                <p>
                  <strong>{scorecard.supplierName}</strong> achieved an overall score of{' '}
                  <strong>{scorecard.overallScore.toFixed(1)} ({overallGrade})</strong>, placing them in the{' '}
                  <strong>{scorecard.benchmarks[0]?.percentile || 'N/A'}th percentile</strong> compared to industry benchmarks.
                </p>
                <p className="mt-2">
                  Strengths: {sortedDimensions.filter(d => d.score >= 85).map(d => d.name).join(', ') || 'None identified'}.
                </p>
                <p>
                  Areas for improvement: {sortedDimensions.filter(d => d.score < 70).map(d => d.name).join(', ') || 'None identified'}.
                </p>
                {scorecard.riskFlags.filter(f => f.severity === 'critical' || f.severity === 'high').length > 0 && (
                  <p className="mt-2 text-red-600">
                    <AlertTriangle className="h-4 w-4 inline mr-1" />{' '}
                    {scorecard.riskFlags.filter(f => f.severity === 'critical' || f.severity === 'high').length} high/critical risk flags require immediate attention.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="dimensions" className="space-y-4">
          {sortedDimensions.map((dim) => (
            <Card key={dim.id} className="overflow-hidden">
              <CardHeader className="bg-slate-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className={CATEGORY_COLORS[dim.category] + ' p-3 rounded-lg'}>
                      {CATEGORY_ICONS[dim.category]}
                    </span>
                    <div>
                      <CardTitle className="text-lg">{dim.name}</CardTitle>
                      <p className="text-sm text-slate-500">
                        Score: <strong>{dim.score.toFixed(1)}/{dim.maxScore}</strong> · Weight: {Math.round(dim.weight * 100)}% · Percentile: {dim.percentile}th
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {dim.trend === 'improving' && <TrendingUp className="h-5 w-5 text-emerald-600" />}
                    {dim.trend === 'stable' && <Minus className="h-5 w-5 text-slate-400" />}
                    {dim.trend === 'declining' && <TrendingDown className="h-5 w-5 text-red-600" />}
                    <Badge variant="outline" className="text-xs">{dim.trend}</Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {dim.metrics.map((metric) => (
                    <div key={metric.id} className="p-3 border border-slate-200 rounded-lg bg-white">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-slate-900 text-sm">{metric.name}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">{metric.description}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xl font-bold text-slate-900">{metric.value.toLocaleString()}</p>
                          <p className="text-[10px] text-slate-500">{metric.unit}</p>
                        </div>
                      </div>
                      <div className="mt-3 space-y-1.5">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-slate-500">Target</span>
                          <span className="font-medium">{metric.target} {metric.unit}</span>
                        </div>
                        <Progress value={metric.score} className="h-1.5" />
                        <div className="flex justify-between text-[10px]">
                          <span className={metric.score >= 85 ? 'text-emerald-600' : metric.score >= 65 ? 'text-amber-600' : 'text-red-600'}>
                            Score: {metric.score.toFixed(0)}/100
                          </span>
                          <span className="text-slate-500">Weight: {Math.round(metric.weight * 100)}%</span>
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-slate-500">
                          <span className="flex items-center gap-0.5">
                            {metric.trend === 'improving' && <TrendingUp className="h-3 w-3 text-emerald-600" />}
                            {metric.trend === 'stable' && <Minus className="h-3 w-3 text-slate-400" />}
                            {metric.trend === 'declining' && <TrendingDown className="h-3 w-3 text-red-600" />}
                            {metric.trend}
                          </span>
                          <span>Source: {metric.dataSource}</span>
                          <span>Updated: {format(new Date(metric.lastUpdated), 'MMM d')}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="trends" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Historical Score Trends</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="pb-2 font-semibold">Period</th>
                      <th className="pb-2 font-semibold">Overall</th>
                      {sortedDimensions.map((d) => (
                        <th key={d.id} className="pb-2 font-semibold text-center">{d.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {scorecard.trends.slice().reverse().map((trend) => (
                      <tr key={trend.period} className="border-b border-slate-100">
                        <td className="py-2 font-medium">{trend.period}</td>
                        <td className="py-2 font-bold">{trend.overallScore.toFixed(1)}</td>
                        {sortedDimensions.map((d) => (
                          <td key={d.id} className="py-2 text-center">
                            {trend.dimensions[d.id]?.toFixed(1) || '-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="risks" className="space-y-4">
          {scorecard.riskFlags.length === 0 ? (
            <Card className="p-8 text-center">
              <CheckCircle className="h-12 w-12 mx-auto text-emerald-500 mb-4" />
              <h3 className="text-lg font-semibold text-slate-900">No Risk Flags</h3>
              <p className="text-slate-500 mt-1">No active risk flags detected for this supplier.</p>
            </Card>
          ) : (
            <div className="space-y-3">
              {scorecard.riskFlags
                .sort((a, b) => {
                  const severityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
                  return severityOrder[b.severity] - severityOrder[a.severity];
                })
                .map((flag) => (
                  <Card key={flag.id} className="border-l-4" style={{ borderLeftColor: getSeverityColor(flag.severity).includes('red') ? 'red' : getSeverityColor(flag.severity).includes('orange') ? 'orange' : getSeverityColor(flag.severity).includes('amber') ? 'amber' : 'blue' }}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <Badge className={getSeverityColor(flag.severity) + ' text-xs'}>{flag.severity.toUpperCase()}</Badge>
                            <Badge variant="outline" className="text-xs capitalize">{flag.type}</Badge>
                            <Badge variant="outline" className="text-xs capitalize">{flag.status}</Badge>
                          </div>
                          <h4 className="font-semibold text-slate-900">{flag.title}</h4>
                          <p className="text-sm text-slate-600 mt-1">{flag.description}</p>
                          {flag.evidence.length > 0 && (
                            <div className="mt-2 space-y-1">
                              {flag.evidence.map((e, i) => (
                                <p key={i} className="text-[11px] text-slate-500 flex items-center gap-1">
                                  <Info className="h-3 w-3" /> {e}
                                </p>
                              ))}
                            </div>
                          )}
                          {flag.mitigation && (
                            <p className="mt-2 text-sm text-emerald-700 bg-emerald-50 p-2 rounded">
                              <Lightbulb className="h-3 w-3 inline mr-1" /> Mitigation: {flag.mitigation}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <span className="text-[10px] text-slate-500">Detected: {format(new Date(flag.detectedAt), 'MMM d, yyyy')}</span>
                          <Button variant="ghost" size="sm" className="h-auto px-2 py-1">
                            Update Status
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="recommendations" className="space-y-4">
          {scorecard.recommendations.length === 0 ? (
            <Card className="p-8 text-center">
              <Lightbulb className="h-12 w-12 mx-auto text-amber-500 mb-4" />
              <h3 className="text-lg font-semibold text-slate-900">No Recommendations</h3>
              <p className="text-slate-500 mt-1">No active recommendations at this time.</p>
            </Card>
          ) : (
            <div className="space-y-3">
              {scorecard.recommendations
                .sort((a, b) => {
                  const priorityOrder = { high: 3, medium: 2, low: 1 };
                  return priorityOrder[b.priority] - priorityOrder[a.priority];
                })
                .map((rec) => (
                  <Card key={rec.id} className="border-l-4 border-slate-900">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <Badge variant={rec.priority === 'high' ? 'destructive' : rec.priority === 'medium' ? 'default' : 'outline'} className="text-xs">
                              {rec.priority.toUpperCase()} PRIORITY
                            </Badge>
                            <Badge variant="outline" className="text-xs">{rec.category}</Badge>
                            <Badge variant="outline" className="text-xs">{rec.effort} effort</Badge>
                          </div>
                          <h4 className="font-semibold text-slate-900">{rec.title}</h4>
                          <p className="text-sm text-slate-600 mt-1">{rec.description}</p>
                          <p className="text-sm text-slate-500 mt-2">
                            <strong>Expected Impact:</strong> {rec.expectedImpact}
                          </p>
                          {rec.actionItems.length > 0 && (
                            <div className="mt-3 space-y-1">
                              {rec.actionItems.map((item, i) => (
                                <p key={i} className="text-sm text-slate-700 flex items-center gap-2">
                                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" /> {item}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <Button variant="outline" size="sm">Create Task</Button>
                          <Button variant="ghost" size="sm">Details</Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}