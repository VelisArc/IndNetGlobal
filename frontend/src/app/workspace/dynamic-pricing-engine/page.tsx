'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { apiErrorMessage } from '@/lib/api';
import {
  dpListRules,
  dpCreateRule,
  dpGetRule,
  dpToggleRule,
  dpListRecommendations,
  dpGenerateRecommendations,
  dpApplyRecommendation,
  dpListCompetitors,
  dpAddCompetitorSnapshot,
  dpListChangeLogs,
  dpGetDashboard,
  PricingRule,
  PriceRecommendation,
  PriceCompetitorSnapshot,
  PricingDashboard,
  GenerateRecommendationsResult,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

const STRATEGY_LABELS: Record<string, string> = {
  cost_plus: 'Cost-Plus',
  market_based: 'Market-Based',
  competitor_based: 'Competitor-Based',
  demand_based: 'Demand-Based',
  value_based: 'Value-Based',
  penetration: 'Penetration',
  skimming: 'Skimming',
  dynamic_real_time: 'Dynamic Real-Time',
};

const RULE_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  active: { label: 'Active', color: 'bg-emerald-100 text-emerald-700 border border-emerald-200' },
  draft: { label: 'Draft', color: 'bg-slate-100 text-slate-700 border border-slate-200' },
  inactive: { label: 'Inactive', color: 'bg-slate-50 text-slate-500 border border-slate-200' },
  archived: { label: 'Archived', color: 'bg-slate-100 text-slate-500 border border-slate-200' },
};

const CHANGE_TYPE_LABELS: Record<string, string> = {
  percentage: 'Percentage',
  fixed_amount: 'Fixed Amount',
  absolute_price: 'Absolute Price',
};

const REC_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pending: { label: 'Pending', color: 'bg-amber-100 text-amber-700 border border-amber-200' },
  applied: { label: 'Applied', color: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
  rejected: { label: 'Rejected', color: 'bg-red-50 text-red-700 border border-red-200' },
  expired: { label: 'Expired', color: 'bg-slate-50 text-slate-500 border border-slate-200' },
};

function formatMoney(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export default function DynamicPricingPage() {
  const orgId =
    typeof localStorage !== 'undefined'
      ? localStorage.getItem('organization_id') || ''
      : '';

  const [rules, setRules] = useState<PricingRule[]>([]);
  const [rulePagination, setRulePagination] = useState({
    page: 1,
    limit: 50,
    total: 0,
    total_pages: 1,
  });
  const [recommendations, setRecommendations] = useState<PriceRecommendation[]>([]);
  const [recPagination, setRecPagination] = useState({
    page: 1,
    limit: 50,
    total: 0,
    total_pages: 1,
  });
  const [competitors, setCompetitors] = useState<PriceCompetitorSnapshot[]>([]);
  const [dashboard, setDashboard] = useState<PricingDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [ruleLoading, setRuleLoading] = useState(false);
  const [genLoading, setGenLoading] = useState(false);
  const [openRuleDialog, setOpenRuleDialog] = useState(false);
  const [openGenDialog, setOpenGenDialog] = useState(false);
  const [openCompDialog, setOpenCompDialog] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    rule_name: '',
    description: '',
    strategy: 'market_based',
    status: 'draft',
    change_type: 'percentage',
    change_value: '0',
    min_price: '',
    max_price: '',
    target_margin_percent: '',
    effective_from: '',
    effective_to: '',
    priority: '0',
    product_scope: '',
    conditions: '',
  });
  const [strategyFilter, setStrategyFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [recStatusFilter, setRecStatusFilter] = useState<string>('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rulesRes, recRes, compRes, dashRes] = await Promise.all([
        dpListRules(orgId, {
          strategy: strategyFilter || undefined,
          status: statusFilter || undefined,
          page: rulePagination.page,
          limit: rulePagination.limit,
        }),
        dpListRecommendations(orgId, {
          status: recStatusFilter || undefined,
          page: recPagination.page,
          limit: recPagination.limit,
        }),
        dpListCompetitors(orgId),
        dpGetDashboard(orgId),
      ]);
      setRules(Array.isArray(rulesRes.data) ? rulesRes.data : []);
      setRulePagination((p) => ({
        ...p,
        total: rulesRes.total,
        total_pages: rulesRes.total_pages,
      }));
      setRecommendations(Array.isArray(recRes.data) ? recRes.data : []);
      setRecPagination((p) => ({
        ...p,
        total: recRes.total,
        total_pages: recRes.total_pages,
      }));
      setCompetitors(Array.isArray(compRes) ? compRes : []);
      setDashboard(dashRes);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load pricing data.'));
      toast.error(apiErrorMessage(caught, 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  }, [orgId, strategyFilter, statusFilter, recStatusFilter, rulePagination.page, rulePagination.limit, recPagination.page, recPagination.limit]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const handleCreateRule = async () => {
    setRuleLoading(true);
    try {
      await dpCreateRule(orgId, {
        rule_name: ruleForm.rule_name,
        description: ruleForm.description || undefined,
        strategy: ruleForm.strategy,
        status: ruleForm.status,
        change_type: ruleForm.change_type,
        change_value: Number(ruleForm.change_value),
        min_price: ruleForm.min_price ? Number(ruleForm.min_price) : undefined,
        max_price: ruleForm.max_price ? Number(ruleForm.max_price) : undefined,
        target_margin_percent: ruleForm.target_margin_percent
          ? Number(ruleForm.target_margin_percent)
          : undefined,
        effective_from: ruleForm.effective_from || new Date().toISOString().slice(0, 10),
        effective_to: ruleForm.effective_to || undefined,
        priority: Number(ruleForm.priority),
        product_scope: ruleForm.product_scope ? JSON.parse(ruleForm.product_scope) : undefined,
        conditions: ruleForm.conditions ? JSON.parse(ruleForm.conditions) : undefined,
      });
      toast.success('Pricing rule created');
      setOpenRuleDialog(false);
      setRuleForm({
        rule_name: '',
        description: '',
        strategy: 'market_based',
        status: 'draft',
        change_type: 'percentage',
        change_value: '0',
        min_price: '',
        max_price: '',
        target_margin_percent: '',
        effective_from: '',
        effective_to: '',
        priority: '0',
        product_scope: '',
        conditions: '',
      });
      void loadAll();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to create pricing rule'));
    } finally {
      setRuleLoading(false);
    }
  };

  const handleGenerate = async () => {
    setGenLoading(true);
    try {
      const result: GenerateRecommendationsResult = await dpGenerateRecommendations(orgId, {
        strategy: undefined,
      });
      toast.success(`Generated ${result.recommendations_generated} recommendations`);
      setOpenGenDialog(false);
      void loadAll();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Recommendation generation failed'));
    } finally {
      setGenLoading(false);
    }
  };

  const handleAddCompetitor = async () => {
    const competitorName = window.prompt('Competitor name');
    if (!competitorName) return;
    const productId = window.prompt('Product ID');
    if (!productId) return;
    const price = window.prompt('Price');
    if (!price) return;
    try {
      await dpAddCompetitorSnapshot(orgId, {
        competitor_name: competitorName,
        product_id: productId,
        price: Number(price),
        currency: 'USD',
      });
      toast.success('Competitor snapshot added');
      void loadAll();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to add competitor snapshot'));
    }
  };

  const handleToggleRule = async (id: string, status: string) => {
    try {
      await dpToggleRule(orgId, id, status === 'active' ? 'inactive' : 'active');
      toast.success(`Rule ${status === 'active' ? 'deactivated' : 'activated'}`);
      void loadAll();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to toggle rule'));
    }
  };

  const handleApplyRec = async (id: string, approvedPrice?: number) => {
    const price = approvedPrice !== undefined ? approvedPrice : window.prompt('Approved price');
    if (price === null || price === '') return;
    try {
      await dpApplyRecommendation(orgId, id, { approved_price: Number(price) });
      toast.success('Recommendation applied');
      void loadAll();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to apply recommendation'));
    }
  };

  const strategyOrder: Record<string, number> = {
    dynamic_real_time: 0,
    competitor_based: 1,
    demand_based: 2,
    market_based: 3,
    cost_plus: 4,
    value_based: 5,
    penetration: 6,
    skimming: 7,
  };

  const rulesSorted = useMemo(() => {
    return [...rules].sort(
      (a, b) => (strategyOrder[a.strategy] || 99) - (strategyOrder[b.strategy] || 99),
    );
  }, [rules]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Dynamic Pricing Engine</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Strategy-driven pricing rules, competitor price monitoring, AI-powered
            price recommendations and one-click application across your catalog.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void loadAll()}
            disabled={loading}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
          <Button size="sm" onClick={() => setOpenRuleDialog(true)} leftIcon={<ArrowRight className="h-3.5 w-3.5" />}>
            Add Rule
          </Button>
          <Button size="sm" onClick={() => setOpenGenDialog(true)} leftIcon={<ShieldAlert className="h-3.5 w-3.5" />}>
            Generate Recommendations
          </Button>
          <Button size="sm" onClick={handleAddCompetitor} leftIcon={<Copy className="h-3.5 w-3.5" />}>
            Add Competitor
          </Button>
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>
      )}

      {/* Dashboard cards */}
      {dashboard && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Pricing Rules</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{dashboard.total_rules}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Active Rules</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-700">{dashboard.active_rules}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Pending Recs</p>
              <p className="mt-1 text-2xl font-semibold text-amber-700">{dashboard.pending_recommendations}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Price Changes</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{dashboard.total_price_changes}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Select value={strategyFilter} onValueChange={(v) => { setStrategyFilter(v); setRulePagination((p) => ({ ...p, page: 1 })); }}>
          <SelectTrigger className="w-44"><SelectValue placeholder="Strategy" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All</SelectItem>
            {Object.entries(STRATEGY_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setRulePagination((p) => ({ ...p, page: 1 })); }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All</SelectItem>
            {Object.entries(RULE_STATUS_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Pricing Rules */}
      <section className="border border-slate-200 rounded-lg bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Pricing Rules</h2>
          <p className="text-[10px] text-slate-500">{rulePagination.total} rules</p>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[10px] font-medium text-slate-500">Rule Name</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Strategy</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Change Type</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Change Value</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Status</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Priority</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Effective From</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rulesSorted.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="pb-8 text-center text-slate-400 text-xs">
                    No pricing rules configured. Add your first rule to begin generating recommendations.
                  </TableCell>
                </TableRow>
              ) : (
                rulesSorted.map((r) => (
                  <TableRow key={r.id} className="group hover:bg-slate-50">
                    <TableCell className="pb-3 font-medium text-slate-900 text-xs">{r.rule_name}</TableCell>
                    <TableCell className="pb-3 text-slate-500 text-xs">{STRATEGY_LABELS[r.strategy] || r.strategy}</TableCell>
                    <TableCell className="pb-3 text-right text-slate-500 text-xs">{CHANGE_TYPE_LABELS[r.change_type] || r.change_type}</TableCell>
                    <TableCell className="pb-3 text-right font-mono text-slate-900 text-xs">{r.change_value}</TableCell>
                    <TableCell className="pb-3">
                      <Badge variant="outline" className={RULE_STATUS_LABELS[r.status]?.color}>
                        {RULE_STATUS_LABELS[r.status]?.label ?? r.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="pb-3 text-right font-mono text-slate-500 text-xs">{r.priority}</TableCell>
                    <TableCell className="pb-3 text-right text-slate-500 text-xs">
                      {new Date(r.effective_from).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </TableCell>
                    <TableCell className="pb-3 text-right">
                      <Button
                        size="sm"
                        onClick={() => handleToggleRule(r.id, r.status)}
                        variant="outline"
                        className="h-6 min-w-[64px] p-1"
                      >
                        {r.status === 'active' ? 'Deactivate' : 'Activate'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {rulePagination.total > rules.length && (
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {rules.length} of {rulePagination.total} rules</span>
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={rulePagination.page === 1} onClick={() => setRulePagination((p) => ({ ...p, page: p.page - 1 }))}>Prev</Button>
              <Button size="sm" disabled={rulePagination.page >= rulePagination.total_pages} onClick={() => setRulePagination((p) => ({ ...p, page: p.page + 1 }))}>Next</Button>
            </div>
          </div>
        )}
      </section>

      {/* Price Recommendations */}
      <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Price Recommendations</h2>
          <p className="text-[10px] text-slate-500">{recPagination.total} recommendations</p>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[10px] font-medium text-slate-500">Product</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Current Price</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Recommended</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Change</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Confidence</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Status</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recommendations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="pb-8 text-center text-slate-400 text-xs">
                    No recommendations yet. Generate recommendations from active pricing rules.
                  </TableCell>
                </TableRow>
              ) : (
                recommendations.map((r) => (
                  <TableRow key={r.id} className="group hover:bg-slate-50">
                    <TableCell className="pb-3 font-medium text-slate-900 text-xs">
                      {r.product_name || r.product_id}
                    </TableCell>
                    <TableCell className="pb-3 text-right font-mono text-slate-900 text-xs">
                      {formatMoney(r.current_price)}
                    </TableCell>
                    <TableCell className="pb-3 text-right font-mono text-slate-900 text-xs">
                      {formatMoney(r.recommended_price)}
                    </TableCell>
                    <TableCell className="pb-3 text-right">
                      <span className={`text-xs font-medium ${r.change_percent! >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                        {r.change_percent! >= 0 ? '+' : ''}{r.change_percent}%
                      </span>
                    </TableCell>
                    <TableCell className="pb-3 text-right text-slate-500 text-xs">
                      {(r.confidence_score * 100).toFixed(0)}%
                    </TableCell>
                    <TableCell className="pb-3">
                      <Badge variant="outline" className={REC_STATUS_LABELS[r.status]?.color}>
                        {REC_STATUS_LABELS[r.status]?.label ?? r.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="pb-3 text-right">
                      {r.status === 'pending' && (
                        <>
                          <Button size="sm" onClick={() => handleApplyRec(r.id)} variant="outline" className="h-6 min-w-[56px] p-1">Apply</Button>
                          <Button size="sm" onClick={() => handleApplyRec(r.id, Number(window.prompt('Custom price') || r.recommended_price))} variant="ghost" className="h-6 p-1 ml-1" title="Custom price">
                            <X className="h-3 w-3" />
                          </Button>
                        </>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {recPagination.total > recommendations.length && (
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {recommendations.length} of {recPagination.total} recommendations</span>
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={recPagination.page === 1} onClick={() => setRecPagination((p) => ({ ...p, page: p.page - 1 }))}>Prev</Button>
              <Button size="sm" disabled={recPagination.page >= recPagination.total_pages} onClick={() => setRecPagination((p) => ({ ...p, page: p.page + 1 }))}>Next</Button>
            </div>
          </div>
        )}
      </section>

      {/* Competitor Snapshots */}
      <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Competitor Price Snapshots</h2>
          <p className="text-[10px] text-slate-500">{competitors.length} snapshots</p>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[10px] font-medium text-slate-500">Competitor</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Product</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Price</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Currency</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Captured</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {competitors.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="pb-8 text-center text-slate-400 text-xs">
                    No competitor snapshots. Add competitor prices to power market-based recommendations.
                  </TableCell>
                </TableRow>
              ) : (
                competitors.map((c) => (
                  <TableRow key={c.id} className="group hover:bg-slate-50">
                    <TableCell className="pb-3 font-medium text-slate-900 text-xs">{c.competitor_name}</TableCell>
                    <TableCell className="pb-3 text-slate-500 text-xs">{c.product_name || c.product_id}</TableCell>
                    <TableCell className="pb-3 text-right font-mono text-slate-900 text-xs">{formatMoney(c.price)}</TableCell>
                    <TableCell className="pb-3 text-slate-500 text-xs">{c.currency || 'USD'}</TableCell>
                    <TableCell className="pb-3 text-right text-slate-500 text-xs">
                      {new Date(c.captured_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Add Rule dialog */}
      {openRuleDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setOpenRuleDialog(false)} />
          <Card className="relative w-full max-w-md mx-4 p-0">
            <CardHeader><CardTitle>Add Pricing Rule</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Rule Name</Label>
                  <Input value={ruleForm.rule_name} onChange={(e) => setRuleForm({ ...ruleForm, rule_name: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Strategy</Label>
                  <Select value={ruleForm.strategy} onValueChange={(v) => setRuleForm({ ...ruleForm, strategy: v })}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(STRATEGY_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Change Type</Label>
                  <Select value={ruleForm.change_type} onValueChange={(v) => setRuleForm({ ...ruleForm, change_type: v })}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(CHANGE_TYPE_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Change Value</Label>
                  <Input value={ruleForm.change_value} onChange={(e) => setRuleForm({ ...ruleForm, change_value: e.target.value })} type="number" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Min Price</Label>
                  <Input value={ruleForm.min_price} onChange={(e) => setRuleForm({ ...ruleForm, min_price: e.target.value })} type="number" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Max Price</Label>
                  <Input value={ruleForm.max_price} onChange={(e) => setRuleForm({ ...ruleForm, max_price: e.target.value })} type="number" />
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700">Description</Label>
                <Input value={ruleForm.description} onChange={(e) => setRuleForm({ ...ruleForm, description: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700">Status</Label>
                <Select value={ruleForm.status} onValueChange={(v) => setRuleForm({ ...ruleForm, status: v })}>
                  <SelectTrigger><SelectValue placeholder="draft" /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(RULE_STATUS_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
            <div className="border-t border-slate-200 p-4 flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setOpenRuleDialog(false)}>Cancel</Button>
              <Button size="sm" onClick={handleCreateRule} disabled={ruleLoading}>{ruleLoading ? 'Creating...' : 'Create Rule'}</Button>
            </div>
          </Card>
        </div>
      )}

      {/* Generate Recommendations dialog */}
      {openGenDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setOpenGenDialog(false)} />
          <Card className="relative w-full max-w-md mx-4 p-0">
            <CardHeader><CardTitle>Generate Price Recommendations</CardTitle></CardHeader>
            <CardContent className="p-6">
              <p className="text-sm text-slate-600">
                Runs all active pricing rules against your product catalog and
                competitor snapshots to produce price change recommendations.
              </p>
              <div className="mt-6 flex justify-end">
                <Button size="sm" variant="outline" onClick={() => setOpenGenDialog(false)}>Cancel</Button>
                <Button size="sm" onClick={handleGenerate} disabled={genLoading}>{genLoading ? 'Generating...' : 'Generate Recommendations'}</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        Pricing strategies include cost-plus, market-based, competitor-based,
        demand-based, value-based, penetration, skimming and dynamic real-time.
        Rules support percentage, fixed-amount and absolute price changes with
        min/max clamps. Confidence scores reflect competitor data availability.
      </p>
    </div>
  );
}
