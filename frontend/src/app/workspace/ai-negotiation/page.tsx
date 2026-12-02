'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Bot,
  BrainCircuit,
  Coins,
  Gavel,
  Handshake,
  LineChart,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  TrendingDown,
  Users,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

const BASE = '/private/negotiation';

const NEGOTIATION_TYPES = [
  { value: 'price', label: 'Price' },
  { value: 'volume_discount', label: 'Volume Discount' },
  { value: 'payment_terms', label: 'Payment Terms' },
  { value: 'delivery_terms', label: 'Delivery Terms' },
  { value: 'contract_renewal', label: 'Contract Renewal' },
  { value: 'new_contract', label: 'New Contract' },
  { value: 'dispute_resolution', label: 'Dispute Resolution' },
  { value: 'service_level', label: 'Service Level' },
  { value: 'warranty_terms', label: 'Warranty Terms' },
  { value: 'custom', label: 'Custom' },
];

const SESSION_STATUSES = [
  { value: 'draft', label: 'Draft', tone: 'default' },
  { value: 'pending_supplier', label: 'Pending Supplier', tone: 'warning' },
  { value: 'in_progress', label: 'In Progress', tone: ' info'.trim() },
  { value: 'paused', label: 'Paused', tone: 'default' },
  { value: 'completed', label: 'Completed', tone: 'success' },
  { value: 'failed', label: 'Failed', tone: 'danger' },
  { value: 'cancelled', label: 'Cancelled', tone: 'default' },
  { value: 'expired', label: 'Expired', tone: 'default' },
];

const STRATEGY_TYPES = [
  { value: 'competitive', label: 'Competitive' },
  { value: 'collaborative', label: 'Collaborative' },
  { value: 'principled', label: 'Principled' },
  { value: 'data_driven', label: 'Data Driven' },
  { value: 'relationship', label: 'Relationship' },
  { value: 'time_based', label: 'Time Based' },
  { value: 'anchoring', label: 'Anchoring' },
  { value: 'good_cop_bad_cop', label: 'Good Cop / Bad Cop' },
  { value: 'nibble', label: 'Nibble' },
  { value: 'bogie', label: 'Bogie' },
  { value: 'custom', label: 'Custom' },
];

const AGENT_PERSONAS = [
  { value: 'aggressive', label: 'Aggressive' },
  { value: 'collaborative', label: 'Collaborative' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'data_driven', label: 'Data Driven' },
  { value: 'relationship_focused', label: 'Relationship Focused' },
];

const MODES = [
  { value: 'autonomous', label: 'Autonomous' },
  { value: 'assisted', label: 'Assisted' },
  { value: 'manual', label: 'Manual' },
  { value: 'hybrid', label: 'Hybrid' },
];

type TabId = 'overview' | 'sessions' | 'suppliers' | 'pricing' | 'strategies';

interface Dashboard {
  sessions: {
    active: number;
    completed: number;
    totalSavings: number;
    averageSavingsPercentage: number;
    successRate: number;
  };
  opportunities: Array<{
    sessionId: string;
    sessionNumber: string;
    supplierName: string;
    type: string;
    savingsPotential: number;
    urgency: 'low' | 'medium' | 'high';
  }>;
  performance: {
    roundsAverage: number;
    durationAverage: number;
    aiEffectiveness: number;
    topCategories: Array<{ category: string; savings: number }>;
  };
  alerts: Array<{
    type: 'deadlock' | 'expiring' | 'overdue' | 'high_value';
    sessionId: string;
    message: string;
    severity: 'info' | 'warning' | 'critical';
  }>;
}

interface Session {
  id: string;
  session_number: string;
  supplier_id: string;
  type: string;
  status: string;
  mode: string;
  initiator: string;
  context: Record<string, any>;
  objectives: Record<string, any>;
  current_state: Record<string, any>;
  ai_configuration: Record<string, any>;
  total_rounds: number;
  messages_exchanged: number;
  estimated_savings: number | null;
  savings_percentage: number | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
}

interface Message {
  id: string;
  round_number: number;
  type: string;
  sender: string;
  content: string;
  is_ai_generated: boolean;
  ai_analysis: Record<string, any> | null;
  structured_data: Record<string, any> | null;
  created_at: string;
}

interface SupplierProfile {
  id: string;
  supplier_id: string;
  supplier_name: string | null;
  negotiation_style: string;
  style_confidence: number;
  responsiveness: string;
  average_response_time_hours: number | null;
  behavioral_patterns: Record<string, any>;
  historical_performance: Record<string, any>;
  risk_factors: Record<string, any>;
  ai_insights: Record<string, any>;
}

interface Strategy {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
  is_default: boolean;
  success_rate: number | null;
  usage_count: number;
  average_savings: number | null;
  average_rounds: number | null;
  configuration: Record<string, any>;
}

interface CategoryOptimization {
  category: string;
  totalSpend: number;
  optimizationPotential: number;
  optimizationPercentage: number;
  categoryBenchmarks: {
    averagePrice: number;
    medianPrice: number;
    priceRange: { min: number; max: number };
    benchmarkPrice: number;
  };
  recommendations: Array<{
    type: string;
    description: string;
    estimatedSavings: number;
    effortLevel: string;
    timeline: string;
  }>;
  topOpportunities: Array<{
    productId: string;
    productName: string;
    supplierName: string;
    currentPrice: number;
    optimizedPrice: number;
    savingsPotential: number;
    savingsPercentage: number;
    confidence: number;
    leveragePoints: string[];
  }>;
}

function formatMoney(v: number | null | undefined): string {
  if (v === null || v === undefined) return '-';
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(v);
}

function formatPct(v: number | null | undefined): string {
  if (v === null || v === undefined) return '-';
  return `${v.toFixed(1)}%`;
}

function statusTone(status: string): string {
  const found = SESSION_STATUSES.find((s) => s.value === status);
  return found?.tone || 'default';
}

function statusLabel(status: string): string {
  const found = SESSION_STATUSES.find((s) => s.value === status);
  return found?.label || status;
}

export default function AiNegotiationPage() {
  const [tab, setTab] = useState<TabId>('overview');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [profiles, setProfiles] = useState<SupplierProfile[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [optimization, setOptimization] = useState<CategoryOptimization | null>(null);

  // Session detail
  const [detailSession, setDetailSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [counterForm, setCounterForm] = useState({ total_amount: '', currency: 'USD' });
  const [counterSuggestion, setCounterSuggestion] = useState<Record<string, any> | null>(null);
  const [offerForm, setOfferForm] = useState({ total_amount: '', currency: 'USD' });

  // Filters & forms
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const [sessionModal, setSessionModal] = useState(false);
  const [sessionForm, setSessionForm] = useState({
    supplier_id: '',
    type: 'price',
    mode: 'assisted',
    category: '',
    current_price: '',
    target_price: '',
    estimated_volume: '',
    currency: 'USD',
    autonomy_level: '0.8',
    max_rounds: '10',
    expires_days: '14',
    payment_terms_days: '30',
  });

  const [strategyModal, setStrategyModal] = useState(false);
  const [strategyForm, setStrategyForm] = useState({
    name: '',
    type: 'principled',
    description: '',
    max_rounds: '10',
    concession_strategy: 'gradual',
    require_reciprocity: true,
    use_historical_data: true,
  });

  const [analyzeModal, setAnalyzeModal] = useState(false);
  const [analyzeForm, setAnalyzeForm] = useState({ supplier_id: '' });
  const [analysisResult, setAnalysisResult] = useState<Record<string, any> | null>(null);
  const [predictionResult, setPredictionResult] = useState<Record<string, any> | null>(null);

  const [optimizeModal, setOptimizeModal] = useState(false);
  const [optimizeForm, setOptimizeForm] = useState({ category: '', target_savings_percentage: '10' });
  const [anomalies, setAnomalies] = useState<Array<Record<string, any>>>([]);

  const tabs = useMemo(
    () => [
      { id: 'overview', label: 'Overview', icon: <BrainCircuit size={14} /> },
      { id: 'sessions', label: 'Negotiations', icon: <Handshake size={14} /> },
      { id: 'suppliers', label: 'Supplier Intelligence', icon: <Users size={14} /> },
      { id: 'pricing', label: 'Price Optimization', icon: <LineChart size={14} /> },
      { id: 'strategies', label: 'Strategies', icon: <Target size={14} /> },
    ],
    [],
  );

  const loadOverview = useCallback(async () => {
    const data = await apiGet<Dashboard>(`${BASE}/dashboard`);
    setDashboard(data);
  }, []);

  const loadSessions = useCallback(async () => {
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (typeFilter !== 'all') params.set('type', typeFilter);
    params.set('limit', '100');
    const data = await apiGet<{ sessions: Session[]; total: number }>(
      `${BASE}/sessions?${params.toString()}`,
    );
    setSessions(data?.sessions || []);
  }, [statusFilter, typeFilter]);

  const loadStrategies = useCallback(async () => {
    const data = await apiGet<{ strategies: Strategy[] }>(`${BASE}/strategies/analytics`);
    setStrategies(data?.strategies || []);
  }, []);

  const loadProfiles = useCallback(async () => {
    // Profiles are discovered through sessions; the dashboard gives us the active set.
    const data = await apiGet<Dashboard>(`${BASE}/dashboard`);
    const ids = Array.from(
      new Set((data?.opportunities || []).map((o) => o.supplierName).filter(Boolean)),
    ) as string[];
    const results: SupplierProfile[] = [];
    for (const id of ids.slice(0, 12)) {
      try {
        const profile = await apiGet<SupplierProfile>(`${BASE}/suppliers/${id}/profile`);
        if (profile) results.push(profile);
      } catch {
        // No profile yet for this supplier — that is a valid state.
      }
    }
    setProfiles(results);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadOverview(), loadSessions(), loadStrategies()]);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load negotiation workspace'));
    } finally {
      setLoading(false);
    }
  }, [loadOverview, loadSessions, loadStrategies]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (tab === 'suppliers') void loadProfiles();
  }, [tab, loadProfiles]);

  const openSession = async (session: Session) => {
    setDetailSession(session);
    setCounterSuggestion(null);
    setCounterForm({ total_amount: '', currency: session.context?.currency || 'USD' });
    setOfferForm({ total_amount: '', currency: session.context?.currency || 'USD' });
    setDetailLoading(true);
    try {
      const data = await apiGet<{ session: Session; messages: Message[] }>(
        `${BASE}/sessions/${session.id}/messages`,
      );
      setDetailSession(data?.session || session);
      setMessages(data?.messages || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load negotiation thread'));
      setMessages([]);
    } finally {
      setDetailLoading(false);
    }
  };

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(successMessage);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Action failed'));
    } finally {
      setBusy(false);
    }
  };

  const createSession = async () => {
    if (!sessionForm.supplier_id.trim()) {
      toast.error('Supplier ID is required');
      return;
    }
    await runAction(async () => {
      const body: Record<string, any> = {
        supplier_id: sessionForm.supplier_id.trim(),
        type: sessionForm.type,
        mode: sessionForm.mode,
        ai_configuration: {
          autonomy_level: Number(sessionForm.autonomy_level) || 0.8,
          max_rounds: Number(sessionForm.max_rounds) || 10,
          agent_persona: 'balanced',
          learning_enabled: true,
          response_strategy: 'calculated',
          concession_strategy: 'principled',
        },
        context: {
          category: sessionForm.category || undefined,
          current_price: Number(sessionForm.current_price) || undefined,
          target_price: Number(sessionForm.target_price) || undefined,
          estimated_volume: Number(sessionForm.estimated_volume) || undefined,
          currency: sessionForm.currency,
          payment_terms_days: Number(sessionForm.payment_terms_days) || undefined,
        },
      };
      if (Number(sessionForm.expires_days) > 0) {
        body.expires_at = new Date(
          Date.now() + Number(sessionForm.expires_days) * 86400000,
        ).toISOString();
      }
      await apiPost(`${BASE}/sessions`, body);
      setSessionModal(false);
      setSessionForm({
        supplier_id: '',
        type: 'price',
        mode: 'assisted',
        category: '',
        current_price: '',
        target_price: '',
        estimated_volume: '',
        currency: 'USD',
        autonomy_level: '0.8',
        max_rounds: '10',
        expires_days: '14',
        payment_terms_days: '30',
      });
    }, 'Negotiation session created');
  };

  const transitionSession = async (id: string, action: string, body?: Record<string, any>) => {
    await runAction(async () => {
      await apiPost(`${BASE}/sessions/${id}/${action}`, body || {});
    }, `Session ${action.replace(/-/g, ' ')} completed`);
  };

  const generateCounter = async () => {
    if (!detailSession) return;
    const amount = Number(counterForm.total_amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter the supplier offer amount to counter');
      return;
    }
    setBusy(true);
    try {
      const suggestion = await apiPost<Record<string, any>>(
        `${BASE}/sessions/${detailSession.id}/generate-counter`,
        {
          subtotal: amount,
          total_amount: amount,
          currency: counterForm.currency,
          items: detailSession.context?.estimated_volume
            ? [
                {
                  product_id: detailSession.context?.category || 'unknown',
                  product_name: detailSession.context?.category || 'Products',
                  quantity: Number(detailSession.context.estimated_volume),
                  uom: detailSession.context?.volume_uom || 'EA',
                  unit_price: amount,
                  total_price: amount,
                },
              ]
            : undefined,
        },
      );
      setCounterSuggestion(suggestion);
      toast.success('AI counter-offer generated');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Counter-offer generation failed'));
    } finally {
      setBusy(false);
    }
  };

  const submitOffer = async (isCounter: boolean) => {
    if (!detailSession) return;
    const amount = isCounter
      ? counterSuggestion?.suggestedCounter?.total_amount
      : Number(offerForm.total_amount);
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error(isCounter ? 'Generate a counter-offer first' : 'Enter an offer amount');
      return;
    }
    await runAction(async () => {
      await apiPost(`${BASE}/sessions/${detailSession.id}/offer`, {
        offer: {
          subtotal: value,
          total_amount: value,
          currency: detailSession.context?.currency || offerForm.currency,
          conditions: [],
        },
        is_counter_offer: isCounter,
      });
      setCounterSuggestion(null);
      setCounterForm({ ...counterForm, total_amount: '' });
      await openSession(detailSession);
    }, 'Offer submitted');
  };

  const createStrategy = async () => {
    if (!strategyForm.name.trim()) {
      toast.error('Strategy name is required');
      return;
    }
    await runAction(async () => {
      await apiPost(`${BASE}/strategies`, {
        name: strategyForm.name.trim(),
        type: strategyForm.type,
        description: strategyForm.description,
        configuration: {
          opening_position: { strategy: 'moderate', use_market_data: true },
          concession_strategy: {
            type: strategyForm.concession_strategy,
            require_reciprocity: strategyForm.require_reciprocity,
          },
          response_strategy: { type: 'calculated' },
          walk_away: { enabled: true },
          learning: {
            enabled: true,
            update_frequency: 'per_session',
            use_historical_data: strategyForm.use_historical_data,
          },
        },
        guardrails: { max_rounds: Number(strategyForm.max_rounds) || 10 },
      });
      setStrategyModal(false);
      setStrategyForm({
        name: '',
        type: 'principled',
        description: '',
        max_rounds: '10',
        concession_strategy: 'gradual',
        require_reciprocity: true,
        use_historical_data: true,
      });
    }, 'Strategy created');
  };

  const analyzeSupplier = async () => {
    if (!analyzeForm.supplier_id.trim()) {
      toast.error('Supplier ID is required');
      return;
    }
    setBusy(true);
    try {
      const [analysis, prediction] = await Promise.all([
        apiPost<Record<string, any>>(`${BASE}/suppliers/${analyzeForm.supplier_id.trim()}/analyze`, {}),
        apiPost<Record<string, any>>(`${BASE}/suppliers/${analyzeForm.supplier_id.trim()}/predict`, {
          category: optimizeForm.category || undefined,
        }),
      ]);
      setAnalysisResult(analysis);
      setPredictionResult(prediction);
      toast.success('Supplier analysis complete');
      await loadProfiles();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Supplier analysis failed'));
    } finally {
      setBusy(false);
    }
  };

  const optimizeCategory = async () => {
    if (!optimizeForm.category.trim()) {
      toast.error('Category is required');
      return;
    }
    setBusy(true);
    try {
      const [data, anom] = await Promise.all([
        apiGet<CategoryOptimization>(
          `${BASE}/categories/${encodeURIComponent(optimizeForm.category.trim())}/optimize`,
        ),
        apiGet<Array<Record<string, any>>>(`${BASE}/price-anomalies?threshold=2`),
      ]);
      setOptimization(data);
      setAnomalies(Array.isArray(anom) ? anom : []);
      toast.success('Category optimization calculated');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Price optimization failed'));
    } finally {
      setBusy(false);
    }
  };

  const strategyForSession = async (session: Session) => {
    setBusy(true);
    try {
      const analysis = await apiGet<Record<string, any>>(`${BASE}/sessions/${session.id}/analysis`);
      if (analysis?.recommendedStrategy) {
        toast.success(
          `Recommended: ${analysis.recommendedStrategy.strategyName} (match ${analysis.recommendedStrategy.matchScore})`,
        );
      } else {
        toast.info('No strategy recommendation available');
      }
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Strategy analysis failed'));
    } finally {
      setBusy(false);
    }
  };

  const renderOverview = () => {
    if (!dashboard) {
      return (
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      );
    }
    const kpis = [
      { label: 'Active Negotiations', value: dashboard.sessions.active, icon: <Handshake size={16} /> },
      { label: 'Completed', value: dashboard.sessions.completed, icon: <Gavel size={16} /> },
      {
        label: 'Total Savings',
        value: formatMoney(dashboard.sessions.totalSavings),
        icon: <Coins size={16} />,
      },
      {
        label: 'Avg Savings',
        value: formatPct(dashboard.sessions.averageSavingsPercentage),
        icon: <TrendingDown size={16} />,
      },
      { label: 'Success Rate', value: formatPct(dashboard.sessions.successRate), icon: <Target size={16} /> },
      { label: 'AI Effectiveness', value: formatPct(dashboard.performance.aiEffectiveness), icon: <Bot size={16} /> },
    ];
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {kpis.map((kpi) => (
            <Card key={kpi.label} className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wide text-slate-500">{kpi.label}</span>
                <span className="text-slate-400">{kpi.icon}</span>
              </div>
              <div className="mt-2 text-2xl font-semibold">{kpi.value}</div>
            </Card>
          ))}
        </div>

        {dashboard.alerts.length > 0 && (
          <Card className="p-4">
            <CardTitle className="mb-3 text-sm">Alerts</CardTitle>
            <ul className="space-y-2">
              {dashboard.alerts.slice(0, 8).map((alert, idx) => (
                <li key={`${alert.sessionId}-${idx}`} className="flex items-start gap-2 text-sm">
                  <Badge tone={alert.severity === 'critical' ? 'danger' : alert.severity === 'warning' ? 'warning' : 'default'}>
                    {alert.severity}
                  </Badge>
                  <span className="text-slate-600">{alert.message}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card className="p-4">
          <CardTitle className="mb-3 text-sm">Top Opportunities</CardTitle>
          {dashboard.opportunities.length === 0 ? (
            <EmptyState
              title="No open opportunities"
              description="Create a negotiation session to see savings potential here."
              action={<Button size="sm" onClick={() => setSessionModal(true)}>New negotiation</Button>}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2">Session</th>
                    <th className="py-2">Supplier</th>
                    <th className="py-2">Type</th>
                    <th className="py-2">Urgency</th>
                    <th className="py-2 text-right">Savings Potential</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {dashboard.opportunities.map((opp) => (
                    <tr key={opp.sessionId} className="border-t border-slate-100">
                      <td className="py-2 font-medium">{opp.sessionNumber}</td>
                      <td className="py-2">{opp.supplierName}</td>
                      <td className="py-2">{opp.type.replace(/_/g, ' ')}</td>
                      <td className="py-2">
                        <Badge tone={opp.urgency === 'high' ? 'danger' : opp.urgency === 'medium' ? 'warning' : 'default'}>
                          {opp.urgency}
                        </Badge>
                      </td>
                      <td className="py-2 text-right">{formatMoney(opp.savingsPotential)}</td>
                      <td className="py-2 text-right">
                        <Button size="sm" variant="ghost" onClick={() => openSession(sessions.find((s) => s.id === opp.sessionId) as Session)}>
                          Open
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {dashboard.performance.topCategories.length > 0 && (
          <Card className="p-4">
            <CardTitle className="mb-3 text-sm">Savings by Category</CardTitle>
            <div className="grid gap-2">
              {dashboard.performance.topCategories.map((cat) => (
                <div key={cat.category} className="flex items-center justify-between text-sm">
                  <span>{cat.category}</span>
                  <span className="font-medium">{formatMoney(cat.savings)}</span>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    );
  };

  const renderSessions = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
          <option value="all">All statuses</option>
          {SESSION_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </Select>
        <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-44">
          <option value="all">All types</option>
          {NEGOTIATION_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </Select>
        <Button variant="outline" onClick={() => void loadSessions()} disabled={loading}>
          <RefreshCw size={14} className="mr-2" /> Refresh
        </Button>
        <Button onClick={() => setSessionModal(true)}>
          <Plus size={14} className="mr-2" /> New negotiation
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : sessions.length === 0 ? (
        <EmptyState
          title="No negotiations found"
          description="Start an autonomous or assisted negotiation with a supplier."
          action={<Button onClick={() => setSessionModal(true)}>New negotiation</Button>}
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Session</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Rounds</th>
                <th className="px-4 py-3 text-right">Savings</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((session) => (
                <tr key={session.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{session.session_number}</td>
                  <td className="px-4 py-3">{session.supplier_id}</td>
                  <td className="px-4 py-3">{session.type.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3">{session.mode}</td>
                  <td className="px-4 py-3">
                    <Badge tone={statusTone(session.status) as any}>{statusLabel(session.status)}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">{session.total_rounds}</td>
                  <td className="px-4 py-3 text-right">
                    {formatMoney(session.estimated_savings)}
                    {session.savings_percentage !== null && (
                      <span className="ml-1 text-xs text-slate-500">({formatPct(session.savings_percentage)})</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => void openSession(session)}>Open</Button>
                      {session.status === 'draft' && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void transitionSession(session.id, 'start')}>
                          Start
                        </Button>
                      )}
                      {session.status === 'paused' && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void transitionSession(session.id, 'resume')}>
                          Resume
                        </Button>
                      )}
                      {['in_progress', 'pending_supplier'].includes(session.status) && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void strategyForSession(session)}>
                          Strategy
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );

  const renderSessionDetail = () => {
    if (!detailSession) return null;
    const analysis = counterSuggestion as Record<string, any> | null;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">{detailSession.session_number}</h3>
            <p className="text-sm text-slate-500">
              {detailSession.type.replace(/_/g, ' ')} &middot; {detailSession.mode} &middot;{' '}
              {statusLabel(detailSession.status)}
            </p>
          </div>
          <div className="flex gap-2">
            {detailSession.status === 'in_progress' && (
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void transitionSession(detailSession.id, 'pause', { reason: 'Manual review' })}>
                Pause
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => setDetailSession(null)}>Close</Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Target Price</div>
            <div className="text-lg font-semibold">{formatMoney(detailSession.context?.target_price)}</div>
          </Card>
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Current Price</div>
            <div className="text-lg font-semibold">{formatMoney(detailSession.context?.current_price)}</div>
          </Card>
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Rounds</div>
            <div className="text-lg font-semibold">{detailSession.total_rounds}</div>
          </Card>
          <Card className="p-3">
            <div className="text-xs uppercase text-slate-500">Messages</div>
            <div className="text-lg font-semibold">{detailSession.messages_exchanged}</div>
          </Card>
        </div>

        <Card className="p-4">
          <CardTitle className="mb-3 text-sm">Message thread</CardTitle>
          {detailLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : messages.length === 0 ? (
            <EmptyState title="No messages yet" description="Submit an opening offer to start the conversation." />
          ) : (
            <div className="max-h-80 space-y-3 overflow-y-auto">
              {messages.map((msg) => (
                <div key={msg.id} className="rounded-lg border border-slate-100 p-3 text-sm">
                  <div className="mb-1 flex items-center gap-2">
                    <Badge tone={msg.sender === 'supplier' ? 'warning' : 'info'}>{msg.sender}</Badge>
                    <span className="text-xs text-slate-500">Round {msg.round_number}</span>
                    <span className="text-xs text-slate-400">{msg.type.replace(/_/g, ' ')}</span>
                    {msg.is_ai_generated && (
                      <Badge tone="success">
                        <Sparkles size={10} className="mr-1" /> AI
                      </Badge>
                    )}
                  </div>
                  <p className="text-slate-700">{msg.content}</p>
                  {msg.ai_analysis?.key_points && (
                    <ul className="mt-2 list-disc pl-5 text-xs text-slate-500">
                      {msg.ai_analysis.key_points.map((point: string, idx: number) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <CardTitle className="mb-3 text-sm">Submit offer / counter-offer</CardTitle>
            <div className="space-y-3">
              <div>
                <label className="text-xs uppercase text-slate-500">Offer amount</label>
                <Input
                  type="number"
                  value={offerForm.total_amount}
                  onChange={(e) => setOfferForm({ ...offerForm, total_amount: e.target.value })}
                  placeholder="e.g. 95000"
                />
              </div>
              <div>
                <label className="text-xs uppercase text-slate-500">Currency</label>
                <Input
                  value={offerForm.currency}
                  onChange={(e) => setOfferForm({ ...offerForm, currency: e.target.value })}
                />
              </div>
              <Button disabled={busy} onClick={() => void submitOffer(false)}>
                Submit offer
              </Button>
            </div>
          </Card>

          <Card className="p-4">
            <CardTitle className="mb-3 text-sm">AI counter-offer assistant</CardTitle>
            <div className="space-y-3">
              <div>
                <label className="text-xs uppercase text-slate-500">Supplier offer amount</label>
                <Input
                  type="number"
                  value={counterForm.total_amount}
                  onChange={(e) => setCounterForm({ ...counterForm, total_amount: e.target.value })}
                  placeholder="e.g. 110000"
                />
              </div>
              <Button disabled={busy} onClick={() => void generateCounter()}>
                <Sparkles size={14} className="mr-2" /> Generate counter
              </Button>
              {analysis && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                  <div className="font-medium">
                    Recommended counter:{' '}
                    {formatMoney(analysis.suggestedCounter?.total_amount as number)} {analysis.suggestedCounter?.currency}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Confidence {Math.round(Number(analysis.confidence || 0) * 100)}% &middot; {analysis.rationale}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Concession: {formatMoney(analysis.concession?.conceded_amount as number)} (
                    {formatPct(analysis.concession?.concession_percentage as number)})
                  </div>
                  {analysis.humanApprovalRequired && (
                    <Badge tone="warning" className="mt-2">Human approval required</Badge>
                  )}
                  {analysis.complianceStatus?.violations?.length > 0 && (
                    <ul className="mt-2 list-disc pl-5 text-xs text-red-600">
                      {analysis.complianceStatus.violations.map((v: any, idx: number) => (
                        <li key={idx}>{v.rule}: {v.message}</li>
                      ))}
                    </ul>
                  )}
                  <Button
                    className="mt-3"
                    size="sm"
                    disabled={busy}
                    onClick={() => void submitOffer(true)}
                  >
                    Accept recommended counter
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    );
  };

  const renderSuppliers = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-64">
          <label className="text-xs uppercase text-slate-500">Supplier ID</label>
          <Input
            value={analyzeForm.supplier_id}
            onChange={(e) => setAnalyzeForm({ supplier_id: e.target.value })}
            placeholder="Supplier UUID"
          />
        </div>
        <Button disabled={busy} onClick={() => void analyzeSupplier()}>
          <BrainCircuit size={14} className="mr-2" /> Analyze behavior
        </Button>
      </div>

      {predictionResult && (
        <Card className="p-4">
          <CardTitle className="mb-3 text-sm">Predicted behavior</CardTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-xs uppercase text-slate-500">Likely opening</div>
              <div className="font-semibold">{formatMoney(predictionResult.predictedOpeningPosition as number)}</div>
            </div>
            <div>
              <div className="text-xs uppercase text-slate-500">Walk-away point</div>
              <div className="font-semibold">{formatMoney(predictionResult.predictedWalkAwayPoint as number)}</div>
            </div>
            <div>
              <div className="text-xs uppercase text-slate-500">Expected rounds</div>
              <div className="font-semibold">{predictionResult.expectedRounds}</div>
            </div>
            <div>
              <div className="text-xs uppercase text-slate-500">Agreement probability</div>
              <div className="font-semibold">
                {formatPct((predictionResult.probabilityOfAgreement as number) * 100)}
              </div>
            </div>
          </div>
          {predictionResult.keyRiskFactors?.length > 0 && (
            <div className="mt-3">
              <div className="text-xs uppercase text-slate-500">Risk factors</div>
              <ul className="mt-1 list-disc pl-5 text-sm text-slate-600">
                {predictionResult.keyRiskFactors.map((r: string, idx: number) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-3 text-sm">
            <span className="text-slate-500">Recommended approach: </span>
            <span className="font-medium">{predictionResult.recommendedApproach}</span>
          </div>
        </Card>
      )}

      {analysisResult && (
        <Card className="p-4">
          <CardTitle className="mb-3 text-sm">Behavior analysis</CardTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="text-xs uppercase text-slate-500">Style</div>
              <div className="font-semibold">{analysisResult.negotiationStyle?.detected}</div>
            </div>
            <div>
              <div className="text-xs uppercase text-slate-500">Confidence</div>
              <div className="font-semibold">{analysisResult.negotiationStyle?.confidence}%</div>
            </div>
            <div>
              <div className="text-xs uppercase text-slate-500">Responsiveness</div>
              <div className="font-semibold">{analysisResult.responsiveness?.level}</div>
            </div>
            <div>
              <div className="text-xs uppercase text-slate-500">Total negotiations</div>
              <div className="font-semibold">{analysisResult.historicalPerformance?.total_negotiations}</div>
            </div>
          </div>
          {analysisResult.negotiationStyle?.evidence?.length > 0 && (
            <ul className="mt-3 list-disc pl-5 text-xs text-slate-500">
              {analysisResult.negotiationStyle.evidence.slice(0, 6).map((e: string, idx: number) => (
                <li key={idx}>{e}</li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3">Supplier</th>
              <th className="px-4 py-3">Style</th>
              <th className="px-4 py-3">Confidence</th>
              <th className="px-4 py-3">Responsiveness</th>
              <th className="px-4 py-3 text-right">Avg response (h)</th>
              <th className="px-4 py-3 text-right">Negotiations</th>
              <th className="px-4 py-3 text-right">Success rate</th>
            </tr>
          </thead>
          <tbody>
            {profiles.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No supplier profiles yet. Analyze a supplier to build one.
                </td>
              </tr>
            ) : (
              profiles.map((profile) => (
                <tr key={profile.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium">{profile.supplier_name || profile.supplier_id}</td>
                  <td className="px-4 py-3">{profile.negotiation_style.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3">{profile.style_confidence}%</td>
                  <td className="px-4 py-3">{profile.responsiveness.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3 text-right">{profile.average_response_time_hours ?? '-'}</td>
                  <td className="px-4 py-3 text-right">{profile.historical_performance?.total_negotiations ?? 0}</td>
                  <td className="px-4 py-3 text-right">
                    {profile.historical_performance?.success_rate !== undefined
                      ? formatPct(profile.historical_performance.success_rate)
                      : '-'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );

  const renderPricing = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56">
          <label className="text-xs uppercase text-slate-500">Category</label>
          <Input
            value={optimizeForm.category}
            onChange={(e) => setOptimizeForm({ ...optimizeForm, category: e.target.value })}
            placeholder="e.g. electronics"
          />
        </div>
        <Button disabled={busy} onClick={() => void optimizeCategory()}>
          <LineChart size={14} className="mr-2" /> Analyze spend
        </Button>
      </div>

      {optimization && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-3">
              <div className="text-xs uppercase text-slate-500">Total spend</div>
              <div className="text-lg font-semibold">{formatMoney(optimization.totalSpend)}</div>
            </Card>
            <Card className="p-3">
              <div className="text-xs uppercase text-slate-500">Optimization potential</div>
              <div className="text-lg font-semibold">{formatMoney(optimization.optimizationPotential)}</div>
            </Card>
            <Card className="p-3">
              <div className="text-xs uppercase text-slate-500">Potential %</div>
              <div className="text-lg font-semibold">{formatPct(optimization.optimizationPercentage)}</div>
            </Card>
            <Card className="p-3">
              <div className="text-xs uppercase text-slate-500">Benchmark median</div>
              <div className="text-lg font-semibold">{formatMoney(optimization.categoryBenchmarks.medianPrice)}</div>
            </Card>
          </div>

          {optimization.recommendations.length > 0 && (
            <Card className="p-4">
              <CardTitle className="mb-3 text-sm">Recommendations</CardTitle>
              <ul className="space-y-2">
                {optimization.recommendations.map((rec, idx) => (
                  <li key={idx} className="rounded-lg border border-slate-100 p-3 text-sm">
                    <div className="font-medium capitalize">{rec.type.replace(/_/g, ' ')}</div>
                    <div className="text-slate-600">{rec.description}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      Estimated savings {formatMoney(rec.estimatedSavings)} &middot; Effort {rec.effortLevel} &middot; {rec.timeline}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {optimization.topOpportunities.length > 0 && (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3 text-right">Current</th>
                    <th className="px-4 py-3 text-right">Optimized</th>
                    <th className="px-4 py-3 text-right">Savings</th>
                    <th className="px-4 py-3 text-right">%</th>
                    <th className="px-4 py-3 text-right">Confidence</th>
                  </tr>
                </thead>
                <tbody>
                  {optimization.topOpportunities.map((opp) => (
                    <tr key={opp.productId} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-medium">{opp.productName}</td>
                      <td className="px-4 py-3">{opp.supplierName}</td>
                      <td className="px-4 py-3 text-right">{formatMoney(opp.currentPrice)}</td>
                      <td className="px-4 py-3 text-right">{formatMoney(opp.optimizedPrice)}</td>
                      <td className="px-4 py-3 text-right">{formatMoney(opp.savingsPotential)}</td>
                      <td className="px-4 py-3 text-right">{formatPct(opp.savingsPercentage)}</td>
                      <td className="px-4 py-3 text-right">{Math.round(opp.confidence * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {anomalies.length > 0 && (
        <Card className="p-4">
          <CardTitle className="mb-3 text-sm">Price anomalies detected</CardTitle>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2">Product</th>
                  <th className="py-2">Supplier</th>
                  <th className="py-2 text-right">Current</th>
                  <th className="py-2 text-right">Expected</th>
                  <th className="py-2 text-right">Deviation</th>
                  <th className="py-2">Severity</th>
                </tr>
              </thead>
              <tbody>
                {anomalies.slice(0, 15).map((a, idx) => (
                  <tr key={idx} className="border-t border-slate-100">
                    <td className="py-2">{a.productName}</td>
                    <td className="py-2">{a.supplierName}</td>
                    <td className="py-2 text-right">{formatMoney(a.currentPrice)}</td>
                    <td className="py-2 text-right">{formatMoney(a.expectedPrice)}</td>
                    <td className="py-2 text-right">{a.deviationStdDev} σ</td>
                    <td className="py-2">
                      <Badge tone={a.severity === 'critical' ? 'danger' : a.severity === 'high' ? 'warning' : 'default'}>
                        {a.severity}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {!optimization && anomalies.length === 0 && (
        <EmptyState
          title="No analysis run yet"
          description="Enter a category to see optimization potential and price anomalies."
        />
      )}
    </div>
  );

  const renderStrategies = () => (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setStrategyModal(true)}>
          <Plus size={14} className="mr-2" /> New strategy
        </Button>
      </div>
      {strategies.length === 0 ? (
        <EmptyState
          title="No strategies configured"
          description="Create a negotiation strategy to guide autonomous and assisted negotiations."
          action={<Button onClick={() => setStrategyModal(true)}>New strategy</Button>}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {strategies.map((strategy) => (
            <Card key={strategy.id} className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold">{strategy.name}</div>
                  <div className="text-xs uppercase text-slate-500">{strategy.type.replace(/_/g, ' ')}</div>
                </div>
                <div className="flex gap-1">
                  {strategy.is_default && <Badge tone="success">Default</Badge>}
                  {!strategy.is_active && <Badge>Inactive</Badge>}
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <div className="text-xs uppercase text-slate-500">Uses</div>
                  <div className="font-medium">{strategy.usage_count}</div>
                </div>
                <div>
                  <div className="text-xs uppercase text-slate-500">Success</div>
                  <div className="font-medium">{formatPct(strategy.success_rate)}</div>
                </div>
                <div>
                  <div className="text-xs uppercase text-slate-500">Avg savings</div>
                  <div className="font-medium">{formatMoney(strategy.average_savings)}</div>
                </div>
              </div>
              {strategy.configuration?.concession_strategy && (
                <div className="mt-3 text-xs text-slate-500">
                  Concession: {strategy.configuration.concession_strategy.type || 'n/a'}
                  {strategy.configuration.concession_strategy.require_reciprocity ? ' (reciprocal)' : ''}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">AI Procurement Negotiation</h1>
          <p className="text-sm text-slate-500">
            Autonomous and assisted supplier negotiations with price intelligence,
            supplier behavior modelling and strategy analytics.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw size={14} className="mr-2" /> Refresh
        </Button>
      </div>

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {detailSession ? renderSessionDetail() : (
        <>
          {tab === 'overview' && renderOverview()}
          {tab === 'sessions' && renderSessions()}
          {tab === 'suppliers' && renderSuppliers()}
          {tab === 'pricing' && renderPricing()}
          {tab === 'strategies' && renderStrategies()}
        </>
      )}

      <Modal open={sessionModal} onClose={() => setSessionModal(false)} title="New negotiation session">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="text-xs uppercase text-slate-500">Supplier ID *</label>
            <Input
              value={sessionForm.supplier_id}
              onChange={(e) => setSessionForm({ ...sessionForm, supplier_id: e.target.value })}
              placeholder="Supplier UUID"
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Type</label>
            <Select value={sessionForm.type} onChange={(e) => setSessionForm({ ...sessionForm, type: e.target.value })}>
              {NEGOTIATION_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Mode</label>
            <Select value={sessionForm.mode} onChange={(e) => setSessionForm({ ...sessionForm, mode: e.target.value })}>
              {MODES.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Category</label>
            <Input
              value={sessionForm.category}
              onChange={(e) => setSessionForm({ ...sessionForm, category: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Currency</label>
            <Input
              value={sessionForm.currency}
              onChange={(e) => setSessionForm({ ...sessionForm, currency: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Current price</label>
            <Input
              type="number"
              value={sessionForm.current_price}
              onChange={(e) => setSessionForm({ ...sessionForm, current_price: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Target price</label>
            <Input
              type="number"
              value={sessionForm.target_price}
              onChange={(e) => setSessionForm({ ...sessionForm, target_price: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Estimated volume</label>
            <Input
              type="number"
              value={sessionForm.estimated_volume}
              onChange={(e) => setSessionForm({ ...sessionForm, estimated_volume: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">AI autonomy level (0-1)</label>
            <Input
              type="number"
              step="0.1"
              value={sessionForm.autonomy_level}
              onChange={(e) => setSessionForm({ ...sessionForm, autonomy_level: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Max rounds</label>
            <Input
              type="number"
              value={sessionForm.max_rounds}
              onChange={(e) => setSessionForm({ ...sessionForm, max_rounds: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Expires in (days)</label>
            <Input
              type="number"
              value={sessionForm.expires_days}
              onChange={(e) => setSessionForm({ ...sessionForm, expires_days: e.target.value })}
            />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setSessionModal(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void createSession()}>Create session</Button>
        </div>
      </Modal>

      <Modal open={strategyModal} onClose={() => setStrategyModal(false)} title="New negotiation strategy">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="text-xs uppercase text-slate-500">Name *</label>
            <Input
              value={strategyForm.name}
              onChange={(e) => setStrategyForm({ ...strategyForm, name: e.target.value })}
            />
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Type</label>
            <Select value={strategyForm.type} onChange={(e) => setStrategyForm({ ...strategyForm, type: e.target.value })}>
              {STRATEGY_TYPES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Concession strategy</label>
            <Select
              value={strategyForm.concession_strategy}
              onChange={(e) => setStrategyForm({ ...strategyForm, concession_strategy: e.target.value })}
            >
              <option value="gradual">Gradual</option>
              <option value="anchored">Anchored</option>
              <option value="reciprocal">Reciprocal</option>
              <option value="principled">Principled</option>
              <option value="conditional">Conditional</option>
              <option value="bundled">Bundled</option>
              <option value="split_the_difference">Split the difference</option>
            </Select>
          </div>
          <div>
            <label className="text-xs uppercase text-slate-500">Max rounds</label>
            <Input
              type="number"
              value={strategyForm.max_rounds}
              onChange={(e) => setStrategyForm({ ...strategyForm, max_rounds: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs uppercase text-slate-500">Description</label>
            <Textarea
              value={strategyForm.description}
              onChange={(e) => setStrategyForm({ ...strategyForm, description: e.target.value })}
            />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setStrategyModal(false)}>Cancel</Button>
          <Button disabled={busy} onClick={() => void createStrategy()}>Create strategy</Button>
        </div>
      </Modal>
    </div>
  );
}