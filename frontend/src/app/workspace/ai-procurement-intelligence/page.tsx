'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Brain,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
  TrendingDown,
  Users,
  Zap,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiPut, apiDelete, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

const BASE = '/private/ai-procurement-intelligence';
const orgId = () => (typeof window !== 'undefined' ? localStorage.getItem('organization_id') ?? '' : '');

type TabId = 'dashboard' | 'insights' | 'spend-analysis' | 'supplier-scorecards' | 'savings' | 'forecasts' | 'risk' | 'benchmarks' | 'contracts' | 'demand';

interface Insight {
  id: string;
  type: string;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: string;
  categoryId?: string;
  supplierId?: string;
  confidenceScore: number;
  impactScore: number;
  urgencyScore: number;
  estimatedFinancialImpact: number;
  recommendedActions: Array<{ action: string; priority: string }>;
  createdAt: string;
  acknowledgedAt?: string;
  actionedAt?: string;
}

interface SpendAnalysis {
  id: string;
  analysisType: string;
  status: string;
  periodStart: string;
  periodEnd: string;
  totalSpend: number;
  managedSpend: number;
  unmanagedSpend: number;
  managedSpendPercentage: number;
  savingsIdentified: number;
  maverickSpendAmount: number;
  maverickSpendPercentage: number;
  tailSpendAmount: number;
  tailSpendPercentage: number;
  createdAt: string;
}

interface SavingsOpportunity {
  id: string;
  title: string;
  description: string;
  type: string;
  status: string;
  categoryId?: string;
  estimatedAnnualSavings: number;
  confidenceScore: number;
  implementationEffort: string;
  priority: string;
  createdAt: string;
}

interface SupplierRiskScore {
  id: string;
  supplierId: string;
  supplierName: string;
  overallScore: number;
  overallRiskLevel: string;
  keyRiskFactors: string[];
  mitigationRecommendations: string[];
  confidenceLevel: number;
  lastCalculatedAt: string;
}

interface DemandSignal {
  id: string;
  signalType: string;
  productId?: string;
  categoryId?: string;
  signalDate: string;
  strength: number;
  direction: 'up' | 'down' | 'stable';
  confidence: number;
  description: string;
  metadata: Record<string, unknown>;
}

interface Forecast {
  id: string;
  categoryId?: string;
  productId?: string;
  method: string;
  forecastDate: string;
  forecastHorizon: number;
  predictedQuantity: number;
  lowerBound: number;
  upperBound: number;
  confidenceInterval: number;
  status: string;
  mape?: number;
  createdAt: string;
}

interface Benchmark {
  id: string;
  benchmarkType: string;
  metric: string;
  organizationValue: number;
  benchmarkValue: number;
  gapPercentage: number;
  percentile: number;
  period: string;
}

const SEVERITY_STYLES: Record<string, string> = {
  critical: 'bg-rose-50 text-rose-700 border border-rose-200',
  high: 'bg-orange-50 text-orange-700 border border-orange-200',
  medium: 'bg-amber-50 text-amber-700 border border-amber-200',
  low: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
};

const STATUS_STYLES: Record<string, string> = {
  new: 'bg-sky-50 text-sky-700 border border-sky-200',
  acknowledged: 'bg-blue-50 text-blue-700 border border-blue-200',
  in_review: 'bg-amber-50 text-amber-700 border border-amber-200',
  actioned: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  dismissed: 'bg-slate-100 text-slate-600 border border-slate-200',
};

const RISK_LEVEL_STYLES: Record<string, string> = {
  critical: 'bg-rose-50 text-rose-700 border border-rose-200',
  high: 'bg-orange-50 text-orange-700 border border-orange-200',
  medium: 'bg-amber-50 text-amber-700 border border-amber-200',
  low: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
};

const humanize = (v?: string) => v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';
const formatDate = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(); };
const formatDateTime = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(); };
const money = (v?: number) => `$${(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const percent = (v?: number) => `${(v ?? 0).toFixed(1)}%`;

function SeverityBadge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${SEVERITY_STYLES[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{humanize(value)}</span>;
}

function StatusBadge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLES[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{humanize(value)}</span>;
}

function RiskBadge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${RISK_LEVEL_STYLES[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{humanize(value)}</span>;
}

function KPICard({ title, value, change, icon: Icon, trend }: { title: string; value: string | number; change?: { value: number; label: string }; icon: React.ComponentType<{ className?: string }>; trend?: 'up' | 'down' | 'neutral' }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">{title}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
            {change && (
              <div className="mt-2 flex items-center gap-1">
                <span className={`text-sm font-medium ${trend === 'up' ? 'text-emerald-600' : trend === 'down' ? 'text-rose-600' : 'text-slate-500'}`}>
                  {trend === 'up' ? <TrendingUp className="h-3.5 w-3.5" /> : trend === 'down' ? <TrendingDown className="h-3.5 w-3.5" /> : <Activity className="h-3.5 w-3.5" />}
                  {change.value >= 0 ? '+' : ''}{change.value.toFixed(1)}% {change.label}
                </span>
              </div>
            )}
          </div>
          <div className="p-2 rounded-lg bg-slate-100"><Icon className="h-5 w-5 text-slate-600" /></div>
        </div>
      </CardContent>
    </Card>
  );
}

function Dialog({ title, onClose, onSubmit, busy, children }: { title: string; onClose: () => void; onSubmit: () => void; busy: boolean; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3"><h2 className="text-sm font-semibold text-slate-900">{title}</h2><button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><ChevronRight className="h-4 w-4 rotate-90" /></button></div>
        <div className="space-y-3 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <Button size="sm" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button size="sm" onClick={onSubmit} disabled={busy}>{busy ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null} Save</Button>
        </div>
      </div>
    </div>
  );
}

export default function AiProcurementIntelligencePage() {
  const [tab, setTab] = useState<TabId>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Dashboard data
  const [dashboardStats, setDashboardStats] = useState<any>(null);
  
  // Insights
  const [insights, setInsights] = useState<Insight[]>([]);
  const [insightFilters, setInsightFilters] = useState({ type: '', severity: '', status: '' });
  const [selectedInsight, setSelectedInsight] = useState<Insight | null>(null);
  const [insightAction, setInsightAction] = useState<'acknowledge' | 'action' | null>(null);
  const [actionText, setActionText] = useState('');
  
  // Spend Analysis
  const [spendAnalyses, setSpendAnalyses] = useState<SpendAnalysis[]>([]);
  const [analysisFilters, setAnalysisFilters] = useState({ status: '', type: '' });
  const [createAnalysisOpen, setCreateAnalysisOpen] = useState(false);
  const [analysisForm, setAnalysisForm] = useState({ analysisType: 'category', periodDays: 30 });
  
  // Savings
  const [savings, setSavings] = useState<SavingsOpportunity[]>([]);
  const [savingsFilters, setSavingsFilters] = useState({ status: '', type: '' });
  const [savingsPipeline, setSavingsPipeline] = useState<any>(null);
  
  // Supplier Risk
  const [supplierRisks, setSupplierRisks] = useState<SupplierRiskScore[]>([]);
  const [riskFilters, setRiskFilters] = useState({ riskLevel: '' });
  
  // Demand Signals
  const [demandSignals, setDemandSignals] = useState<DemandSignal[]>([]);
  const [demandFilters, setDemandFilters] = useState({ type: '' });
  
  // Forecasts
  const [forecasts, setForecasts] = useState<Forecast[]>([]);
  const [forecastFilters, setForecastFilters] = useState({ status: '' });
  
  // Benchmarks
  const [benchmarks, setBenchmarks] = useState<Benchmark[]>([]);
  
  // Contracts
  const [contractAnalyses, setContractAnalyses] = useState<any[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        apiGet(`${BASE}/dashboard`),
        apiGet(`${BASE}/insights`),
        apiGet(`${BASE}/spend-analysis?limit=20`),
        apiGet(`${BASE}/savings-opportunities`),
        apiGet(`${BASE}/savings-opportunities/pipeline`),
        apiGet(`${BASE}/supplier-risk/scores`),
        apiGet(`${BASE}/demand-signals`),
        apiGet(`${BASE}/spend-forecasts`),
        apiGet(`${BASE}/benchmarks`),
        apiGet(`${BASE}/contracts/analyses`),
      ]);
      
      const pick = <T,>(i: number, fallback: T): T => results[i].status === 'fulfilled' ? (results[i] as PromiseFulfilledResult<T>).value : fallback;
      
      setDashboardStats(pick(0, null));
      setInsights(pick(1, []));
      setSpendAnalyses(pick(2, { data: [] }).data ?? []);
      setSavings(pick(3, []));
      setSavingsPipeline(pick(4, null));
      setSupplierRisks(pick(5, []));
      setDemandSignals(pick(6, []));
      setForecasts(pick(7, []));
      setBenchmarks(pick(8, []));
      setContractAnalyses(pick(9, []));
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load procurement intelligence workspace.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const runAction = async (id: string, work: () => Promise<unknown>, success: string) => {
    try {
      await work();
      toast.success(success);
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Action failed'));
    }
  };

  const handleCreateAnalysis = async () => {
    const periodEnd = new Date();
    const periodStart = new Date();
    periodStart.setDate(periodStart.getDate() - analysisForm.periodDays);
    
    await runAction('create-analysis', () => apiPost(`${BASE}/spend-analysis`, {
      analysisType: analysisForm.analysisType,
      periodStart: periodStart.toISOString().split('T')[0],
      periodEnd: periodEnd.toISOString().split('T')[0],
    }), 'Spend analysis started');
    setCreateAnalysisOpen(false);
  };

  const handleGenerateInsights = () => runAction('generate-insights', () => apiPost(`${BASE}/insights/generate`), 'Insights generated');
  const handleRunBenchmarks = () => runAction('run-benchmarks', () => apiPost(`${BASE}/benchmarks/run`), 'Benchmarks completed');
  const handleDetectDemand = () => runAction('detect-demand', () => apiPost(`${BASE}/demand-signals/detect`), 'Demand signals detected');
  const handleCalculateRisk = () => runAction('calculate-risk', () => apiPost(`${BASE}/supplier-risk/scores`), 'Risk scores calculated');

  const filteredInsights = insights.filter(i => 
    (!insightFilters.type || i.type === insightFilters.type) &&
    (!insightFilters.severity || i.severity === insightFilters.severity) &&
    (!insightFilters.status || i.status === insightFilters.status)
  );

  const filteredAnalyses = spendAnalyses.filter(a => 
    (!analysisFilters.status || a.status === analysisFilters.status) &&
    (!analysisFilters.type || a.analysisType === analysisFilters.type)
  );

  const filteredSavings = savings.filter(s => 
    (!savingsFilters.status || s.status === savingsFilters.status) &&
    (!savingsFilters.type || s.type === savingsFilters.type)
  );

  const filteredRisks = supplierRisks.filter(r => 
    !riskFilters.riskLevel || r.overallRiskLevel === riskFilters.riskLevel
  );

  const tabs = useMemo(() => [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'insights', label: 'AI Insights', count: insights.filter(i => i.status === 'new').length, icon: Sparkles },
    { id: 'spend-analysis', label: 'Spend Analysis', count: spendAnalyses.length, icon: BarChart3 },
    { id: 'supplier-scorecards', label: 'Supplier Scorecards', icon: Users },
    { id: 'savings', label: 'Savings Opportunities', count: savings.filter(s => ['identified', 'validating', 'approved'].includes(s.status)).length, icon: CircleDollarSign },
    { id: 'forecasts', label: 'Demand Forecasts', count: forecasts.length, icon: TrendingUp },
    { id: 'risk', label: 'Supplier Risk', count: supplierRisks.filter(r => ['high', 'critical'].includes(r.overallRiskLevel)).length, icon: AlertCircle },
    { id: 'benchmarks', label: 'Benchmarks', count: benchmarks.length, icon: Target },
    { id: 'contracts', label: 'Contract Intelligence', count: contractAnalyses.length, icon: Activity },
    { id: 'demand', label: 'Demand Signals', count: demandSignals.length, icon: Zap },
  ], [insights, spendAnalyses, savings, forecasts, supplierRisks, benchmarks, contractAnalyses, demandSignals]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">AI Procurement Intelligence</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            AI-powered spend analytics, supplier intelligence, demand forecasting, risk scoring, and automated savings identification.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>Refresh</Button>
          <Button size="sm" onClick={handleGenerateInsights} leftIcon={<Sparkles className="h-3.5 w-3.5" />}>Generate Insights</Button>
          <Button size="sm" onClick={handleRunBenchmarks} leftIcon={<Target className="h-3.5 w-3.5" />}>Run Benchmarks</Button>
        </div>
      </header>
      {error && <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</div>}

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {loading ? <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((n) => <Skeleton key={n} variant="card" />)}</div> : (
        <>
          {tab === 'dashboard' && dashboardStats && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KPICard title="Total Analyses" value={dashboardStats.analyses ?? 0} icon={BarChart3} />
                <KPICard title="Savings Pipeline" value={money(dashboardStats.savingsPipeline?.identified ?? 0)} icon={CircleDollarSign} />
                <KPICard title="High Risk Suppliers" value={dashboardStats.highRiskSuppliers ?? 0} icon={AlertCircle} change={{ value: 0, label: 'vs last week' }} trend="neutral" />
                <KPICard title="Active Insights" value={dashboardStats.recentInsights ?? 0} icon={Sparkles} />
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KPICard title="Validated Savings" value={money(dashboardStats.savingsPipeline?.validated ?? 0)} icon={CircleDollarSign} />
                <KPICard title="Approved Savings" value={money(dashboardStats.savingsPipeline?.approved ?? 0)} icon={CircleDollarSign} />
                <KPICard title="In Progress" value={money(dashboardStats.savingsPipeline?.inProgress ?? 0)} icon={Activity} />
                <KPICard title="Realized Savings" value={money(dashboardStats.savingsPipeline?.realized ?? 0)} icon={TrendingUp} />
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader className="p-4"><CardTitle className="text-sm">Risk Distribution</CardTitle></CardHeader>
                  <CardContent className="p-4 pt-0 space-y-2">
                    {['critical', 'high', 'medium', 'low'].map(level => {
                      const count = supplierRisks.filter(r => r.overallRiskLevel === level).length;
                      const total = supplierRisks.length || 1;
                      return (
                        <div key={level} className="flex items-center gap-3">
                          <RiskBadge value={level} />
                          <div className="flex-1"><Progress value={(count / total) * 100} className="h-2" /></div>
                          <span className="text-sm font-mono text-slate-600 w-12 text-right">{count}</span>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="p-4"><CardTitle className="text-sm">Savings by Status</CardTitle></CardHeader>
                  <CardContent className="p-4 pt-0 space-y-2">
                    {Object.entries(dashboardStats.savingsPipeline || {}).map(([status, value]) => (
                      <div key={status} className="flex items-center justify-between">
                        <StatusBadge value={status} />
                        <span className="font-mono text-slate-700">{money(value as number)}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader className="p-4"><CardTitle className="text-sm">Recent Insights</CardTitle></CardHeader>
                  <CardContent className="p-4 pt-0">
                    {insights.slice(0, 5).length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No insights yet. Click "Generate Insights" to start.</div>
                    ) : (
                      <div className="space-y-2">
                        {insights.slice(0, 5).map(insight => (
                          <div key={insight.id} className="flex items-start justify-between gap-3 p-3 rounded-lg border border-slate-100">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2"><SeverityBadge value={insight.severity} /><StatusBadge value={insight.status} /></div>
                              <h4 className="mt-1 text-sm font-semibold text-slate-900">{insight.title}</h4>
                              <p className="mt-1 text-xs text-slate-500 line-clamp-1">{insight.description}</p>
                              <div className="mt-2 flex gap-2 text-[10px] text-slate-400">
                                <span>Confidence: {insight.confidenceScore}%</span>
                                <span>Impact: {insight.impactScore}</span>
                                <span>{formatDateTime(insight.createdAt)}</span>
                              </div>
                            </div>
                            {insight.estimatedFinancialImpact > 0 && (
                              <span className="font-semibold text-emerald-600">{money(insight.estimatedFinancialImpact)}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="p-4"><CardTitle className="text-sm">Top Savings Opportunities</CardTitle></CardHeader>
                  <CardContent className="p-4 pt-0">
                    {savings.slice(0, 5).length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No savings opportunities identified.</div>
                    ) : (
                      <div className="space-y-2">
                        {savings.slice(0, 5).map(s => (
                          <div key={s.id} className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-100">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2"><StatusBadge value={s.status} /></div>
                              <h4 className="mt-1 text-sm font-semibold text-slate-900">{s.title}</h4>
                              <p className="mt-1 text-xs text-slate-500 line-clamp-1">{s.description}</p>
                            </div>
                            <div className="text-right">
                              <div className="font-semibold text-emerald-600">{money(s.estimatedAnnualSavings)}</div>
                              <div className="text-[10px] text-slate-400">Confidence: {s.confidenceScore}%</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {tab === 'insights' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex gap-2">
                  <Select value={insightFilters.type} onValueChange={v => setInsightFilters({...insightFilters, type: v})} placeholder="Type" options={[{value:'',label:'All'}, {value:'spend_analysis',label:'Spend Analysis'}, {value:'supplier_performance',label:'Supplier Performance'}, {value:'risk_alert',label:'Risk Alert'}, {value:'opportunity',label:'Opportunity'}]} />
                  <Select value={insightFilters.severity} onValueChange={v => setInsightFilters({...insightFilters, severity: v})} placeholder="Severity" options={[{value:'',label:'All'}, {value:'critical',label:'Critical'}, {value:'high',label:'High'}, {value:'medium',label:'Medium'}, {value:'low',label:'Low'}]} />
                  <Select value={insightFilters.status} onValueChange={v => setInsightFilters({...insightFilters, status: v})} placeholder="Status" options={[{value:'',label:'All'}, {value:'new',label:'New'}, {value:'acknowledged',label:'Acknowledged'}, {value:'in_review',label:'In Review'}, {value:'actioned',label:'Actioned'}]} />
                </div>
              </div>
              {filteredInsights.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No insights found.</div>
              ) : (
                <div className="space-y-3">
                  {filteredInsights.map(insight => (
                    <Card key={insight.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><SeverityBadge value={insight.severity} /><StatusBadge value={insight.status} /><span className="text-[10px] text-slate-400">{formatDateTime(insight.createdAt)}</span></div>
                            <h3 className="mt-2 text-base font-semibold text-slate-900">{insight.title}</h3>
                            <p className="mt-1 text-sm text-slate-600">{insight.description}</p>
                            <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
                              <span>Confidence: <span className="font-medium text-slate-700">{insight.confidenceScore}%</span></span>
                              <span>Impact: <span className="font-medium text-slate-700">{insight.impactScore}</span></span>
                              <span>Urgency: <span className="font-medium text-slate-700">{insight.urgencyScore}</span></span>
                              {insight.estimatedFinancialImpact > 0 && <span>Est. Impact: <span className="font-medium text-emerald-600">{money(insight.estimatedFinancialImpact)}</span></span>}
                            </div>
                            {insight.recommendedActions?.length && (
                              <div className="mt-3 space-y-1">
                                <p className="text-xs font-medium text-slate-500">Recommended Actions:</p>
                                {insight.recommendedActions.map((a, idx) => (
                                  <div key={idx} className="flex items-center gap-2 text-xs text-slate-600">
                                    <span className="text-emerald-500">→</span>
                                    <span>{a.action}</span>
                                    <StatusBadge value={a.priority} />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex gap-2">
                            {insight.status === 'new' && (
                              <Button size="sm" variant="outline" onClick={() => { setSelectedInsight(insight); setInsightAction('acknowledge'); }}>Acknowledge</Button>
                            )}
                            {(insight.status === 'new' || insight.status === 'acknowledged') && (
                              <Button size="sm" variant="outline" onClick={() => { setSelectedInsight(insight); setInsightAction('action'); setActionText(''); }}>Mark Actioned</Button>
                            )}
                            {insight.status === 'actioned' && <StatusBadge value="actioned" />}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'spend-analysis' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  <Select value={analysisFilters.status} onValueChange={v => setAnalysisFilters({...analysisFilters, status: v})} placeholder="Status" options={[{value:'',label:'All'}, {value:'completed',label:'Completed'}, {value:'in_progress',label:'In Progress'}, {value:'failed',label:'Failed'}]} />
                  <Select value={analysisFilters.type} onValueChange={v => setAnalysisFilters({...analysisFilters, type: v})} placeholder="Type" options={[{value:'',label:'All'}, {value:'category',label:'Category'}, {value:'supplier',label:'Supplier'}, {value:'department',label:'Department'}, {value:'full',label:'Full'}]} />
                </div>
                <Button onClick={() => setCreateAnalysisOpen(true)} leftIcon={<Plus className="h-3.5 w-3.5" />}>New Analysis</Button>
              </div>
              {filteredAnalyses.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No spend analyses found. Create one to get started.</div>
              ) : (
                <div className="space-y-3">
                  {filteredAnalyses.map(a => (
                    <Card key={a.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2"><StatusBadge value={a.status} /><Badge variant="outline">{humanize(a.analysisType)}</Badge><span className="text-xs text-slate-400">{formatDate(a.periodStart)} – {formatDate(a.periodEnd)}</span></div>
                          <div className="flex flex-wrap gap-4 text-sm text-slate-600">
                            <span className="flex items-center gap-1"><CircleDollarSign className="h-3.5 w-3.5" />{money(a.totalSpend)}</span>
                            <span className="flex items-center gap-1"><TrendingUp className="h-3.5 w-3.5" />{percent(a.managedSpendPercentage)} Managed</span>
                            <span className="flex items-center gap-1"><CircleDollarSign className="h-3.5 w-3.5 text-emerald-600" />{money(a.savingsIdentified)} Savings</span>
                          </div>
                          <div className="flex flex-wrap gap-4 text-sm text-slate-600">
                            <span className="flex items-center gap-1"><AlertCircle className="h-3.5 w-3.5 text-amber-600" />{percent(a.maverickSpendPercentage)} Maverick</span>
                            <span className="flex items-center gap-1"><TrendingDown className="h-3.5 w-3.5 text-amber-600" />{percent(a.tailSpendPercentage)} Tail Spend</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'supplier-scorecards' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                <Brain className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3">Supplier Scorecards - Coming Soon</p><p className="mt-1">AI-powered supplier evaluation with multi-dimensional scoring, benchmarking, and improvement tracking.</p>
              </div>
            </div>
          )}

          {tab === 'savings' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  <Select value={savingsFilters.status} onValueChange={v => setSavingsFilters({...savingsFilters, status: v})} placeholder="Status" options={[{value:'',label:'All'}, {value:'identified',label:'Identified'}, {value:'validating',label:'Validating'}, {value:'approved',label:'Approved'}, {value:'in_progress',label:'In Progress'}, {value:'implemented',label:'Implemented'}]} />
                  <Select value={savingsFilters.type} onValueChange={v => setSavingsFilters({...savingsFilters, type: v})} placeholder="Type" options={[{value:'',label:'All'}, {value:'consolidation',label:'Consolidation'}, {value:'negotiation',label:'Negotiation'}, {value:'specification',label:'Specification Change'}, {value:'maverick_control',label:'Maverick Control'}, {value:'payment_terms',label:'Payment Terms'}]} />
                </div>
                {savingsPipeline && (
                  <div className="flex gap-4 text-sm">
                    <span className="flex items-center gap-1 text-emerald-600"><CircleDollarSign className="h-3.5 w-3.5" /> Pipeline: {money(savingsPipeline.identified)}</span>
                    <span className="flex items-center gap-1 text-blue-600"><Target className="h-3.5 w-3.5" /> Approved: {money(savingsPipeline.approved)}</span>
                    <span className="flex items-center gap-1 text-sky-600"><TrendingUp className="h-3.5 w-3.5" /> Realized: {money(savingsPipeline.realized)}</span>
                  </div>
                )}
              </div>
              {filteredSavings.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No savings opportunities. Run "Identify Savings" from an analysis.</div>
              ) : (
                <div className="space-y-3">
                  {filteredSavings.map(s => (
                    <Card key={s.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><StatusBadge value={s.status} /><Badge variant="outline">{humanize(s.type)}</Badge><Badge variant="outline">{s.implementationEffort} Effort</Badge></div>
                            <h3 className="mt-2 text-base font-semibold text-slate-900">{s.title}</h3>
                            <p className="mt-1 text-sm text-slate-600">{s.description}</p>
                            <div className="mt-2 flex gap-4 text-xs text-slate-500">
                              <span>Confidence: <span className="font-medium">{s.confidenceScore}%</span></span>
                              <span>Priority: <span className="font-medium capitalize">{s.priority}</span></span>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xl font-bold text-emerald-600">{money(s.estimatedAnnualSavings)}</div>
                            <div className="text-xs text-slate-400">Annual Estimate</div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'forecasts' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Select value={forecastFilters.status} onValueChange={v => setForecastFilters({...forecastFilters, status: v})} placeholder="Status" options={[{value:'',label:'All'}, {value:'completed',label:'Completed'}, {value:'running',label:'Running'}, {value:'pending',label:'Pending'}, {value:'failed',label:'Failed'}]} />
              </div>
              {forecasts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No forecasts generated.</div>
              ) : (
                <div className="space-y-3">
                  {forecasts.map(f => (
                    <Card key={f.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2"><StatusBadge value={f.status} /><Badge variant="outline">{f.method}</Badge><span className="text-xs text-slate-400">{formatDate(f.forecastDate)}</span></div>
                          <div className="flex flex-wrap gap-4 text-sm text-slate-600">
                            <span className="flex items-center gap-1"><ArrowUpRight className="h-3.5 w-3.5" /> Qty: {(f.predictedQuantity ?? 0).toLocaleString()}</span>
                            <span className="flex items-center gap-1"><ArrowUpRight className="h-3.5 w-3.5" /> Range: {(f.lowerBound ?? 0).toLocaleString()} – {(f.upperBound ?? 0).toLocaleString()}</span>
                            <span className="flex items-center gap-1"><Target className="h-3.5 w-3.5" /> Confidence: {percent(f.confidenceInterval)}</span>
                            {f.mape && <span className="flex items-center gap-1"><Activity className="h-3.5 w-3.5" /> MAPE: {f.mape.toFixed(1)}%</span>}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'risk' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Select value={riskFilters.riskLevel} onValueChange={v => setRiskFilters({...riskFilters, riskLevel: v})} placeholder="Risk Level" options={[{value:'',label:'All'}, {value:'critical',label:'Critical'}, {value:'high',label:'High'}, {value:'medium',label:'Medium'}, {value:'low',label:'Low'}]} />
                <Button onClick={handleCalculateRisk} leftIcon={<Activity className="h-3.5 w-3.5" />}>Recalculate All</Button>
              </div>
              {filteredRisks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No supplier risk scores.</div>
              ) : (
                <div className="space-y-3">
                  {filteredRisks.map(r => (
                    <Card key={r.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><RiskBadge value={r.overallRiskLevel} /><span className="text-xs text-slate-400">Updated {formatDateTime(r.lastCalculatedAt)}</span></div>
                            <h3 className="mt-2 text-base font-semibold text-slate-900">{r.supplierName}</h3>
                            <div className="mt-2 flex gap-4 text-sm">
                              <div className="flex items-center gap-1"><Target className="h-3.5 w-3.5" /> Score: <span className="font-mono">{r.overallScore}/100</span></div>
                              <div className="flex items-center gap-1"><Shield className="h-3.5 w-3.5" /> Confidence: <span className="font-mono">{r.confidenceLevel}%</span></div>
                            </div>
                            {r.keyRiskFactors?.length && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {r.keyRiskFactors.map((factor, idx) => (
                                  <Badge key={idx} variant="outline" className="text-[10px]">{factor}</Badge>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="text-right">
                            <div className="text-2xl font-bold text-slate-900">{r.overallScore}</div>
                            <div className="text-xs text-slate-400">/100</div>
                          </div>
                        </div>
                        {r.mitigationRecommendations?.length && (
                          <div className="mt-3 pt-3 border-t border-slate-100">
                            <p className="text-xs font-medium text-slate-500">Mitigation:</p>
                            <ul className="mt-1 space-y-1 text-xs text-slate-600">
                              {r.mitigationRecommendations.map((rec, idx) => (
                                <li key={idx} className="flex items-center gap-1"><span className="text-emerald-500">→</span>{rec}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'benchmarks' && (
            <div className="space-y-4">
              {benchmarks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No benchmarks. Click "Run Benchmarks" to compare against industry standards.</div>
              ) : (
                <div className="space-y-3">
                  {benchmarks.map(b => {
                    const gapColor = b.gapPercentage > 0 ? 'text-rose-600' : 'text-emerald-600';
                    return (
                      <Card key={b.id}>
                        <CardContent className="p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{humanize(b.benchmarkType)}</Badge><Badge variant="outline">{humanize(b.metric)}</Badge></div>
                              <h3 className="mt-2 text-sm font-semibold text-slate-900">{b.metric}</h3>
                              <div className="mt-1 flex gap-4 text-xs text-slate-500">
                                <span>Period: <span className="font-medium">{b.period}</span></span>
                                <span>Percentile: <span className="font-medium">{b.percentile}th</span></span>
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-slate-700">{b.organizationValue.toLocaleString()}</span>
                                <span className="text-slate-400">vs</span>
                                <span className="font-mono text-slate-700">{b.benchmarkValue.toLocaleString()}</span>
                              </div>
                              <span className={`font-semibold ${gapColor}`}>{b.gapPercentage > 0 ? '+' : ''}{b.gapPercentage.toFixed(1)}% Gap</span>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'contracts' && (
            <div className="space-y-4">
              {contractAnalyses.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No contract analyses. Use "Analyze Contract" to upload and analyze contracts with AI.</div>
              ) : (
                <div className="space-y-3">
                  {contractAnalyses.map(c => (
                    <Card key={c.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><StatusBadge value={c.status} /><Badge variant="outline">{c.contractType}</Badge></div>
                            <h3 className="mt-2 text-base font-semibold text-slate-900">{c.contractName}</h3>
                            <p className="mt-1 text-sm text-slate-500">{c.contractReference}</p>
                            <div className="mt-2 flex gap-4 text-xs text-slate-500">
                              <span>Clauses: <span className="font-medium">{c.clauses?.length ?? 0}</span></span>
                              <span>Risks: <span className="font-medium">{c.risks?.length ?? 0}</span></span>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'demand' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Select value={demandFilters.type} onValueChange={v => setDemandFilters({...demandFilters, type: v})} placeholder="Signal Type" options={[{value:'',label:'All'}, {value:'trend',label:'Trend'}, {value:'seasonal',label:'Seasonal'}, {value:'anomaly',label:'Anomaly'}, {value:'promotion',label:'Promotion'}, {value:'external',label:'External'}]} />
                <Button onClick={handleDetectDemand} leftIcon={<Zap className="h-3.5 w-3.5" />}>Detect Signals</Button>
              </div>
              {demandSignals.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No demand signals detected.</div>
              ) : (
                <div className="space-y-3">
                  {demandSignals.map(d => (
                    <Card key={d.id}>
                      <CardContent className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{humanize(d.signalType)}</Badge><Badge variant="outline">{d.direction === 'up' ? 'Increasing' : d.direction === 'down' ? 'Decreasing' : 'Stable'}</Badge><span className="text-xs text-slate-400">{formatDate(d.signalDate)}</span></div>
                            <h3 className="mt-2 text-sm font-semibold text-slate-900">{d.description}</h3>
                            <div className="mt-2 flex gap-4 text-xs text-slate-500">
                              <span>Strength: <span className="font-medium">{percent(d.strength)}</span></span>
                              <span>Confidence: <span className="font-medium">{percent(d.confidence)}</span></span>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

        </>
      )}

      {selectedInsight && insightAction && (
        <Dialog
          title={insightAction === 'acknowledge' ? 'Acknowledge Insight' : 'Mark Action Taken'}
          onClose={() => { setSelectedInsight(null); setInsightAction(null); setActionText(''); }}
          onSubmit={() => {
            if (insightAction === 'acknowledge') {
              runAction(`ack-${selectedInsight.id}`, () => apiPut(`${BASE}/insights/${selectedInsight.id}/acknowledge`), 'Insight acknowledged');
            } else {
              runAction(`act-${selectedInsight.id}`, () => apiPut(`${BASE}/insights/${selectedInsight.id}/action`, { actionTaken: actionText }), 'Action recorded');
            }
            setSelectedInsight(null);
            setInsightAction(null);
            setActionText('');
          }}
          busy={false}
        >
          {insightAction === 'action' && (
            <div>
              <p className="text-sm text-slate-600">{selectedInsight.title}</p>
              <label className="flex flex-col gap-1 mt-3">
                <span className="text-xs font-medium text-slate-500">Action Taken</span>
                <textarea className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-slate-400 h-24" value={actionText} onChange={e => setActionText(e.target.value)} placeholder="Describe the action taken..." />
              </label>
            </div>
          )}
        </Dialog>
      )}

      {createAnalysisOpen && (
        <Dialog
          title="New Spend Analysis"
          onClose={() => setCreateAnalysisOpen(false)}
          onSubmit={handleCreateAnalysis}
          busy={false}
        >
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-500">Analysis Type</span>
              <Select value={analysisForm.analysisType} onValueChange={v => setAnalysisForm({...analysisForm, analysisType: v})} placeholder="Select type" options={[{value:'category',label:'Category Analysis'}, {value:'supplier',label:'Supplier Analysis'}, {value:'department',label:'Department Analysis'}, {value:'full',label:'Full Analysis'}]} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-500">Period (Days)</span>
              <Input type="number" value={analysisForm.periodDays} onChange={e => setAnalysisForm({...analysisForm, periodDays: parseInt(e.target.value)})} min="7" max="365" />
            </label>
          </div>
        </Dialog>
      )}

      <p className="text-[11px] text-slate-400">
        AI Procurement Intelligence continuously analyzes spend patterns, supplier performance, market signals, and contract terms to surface actionable insights and savings opportunities.
      </p>
    </div>
  );
}