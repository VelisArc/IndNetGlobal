'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Calendar,
  Clock,
  Download,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Truck,
  PlusCircle,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Toaster, toast } from 'sonner';

interface PolicyItem {
  id: string;
  sku: string;
  location_code: string;
  policy_type: string;
  safety_stock_method: string;
  safety_stock_qty: number;
  reorder_point: number;
  reorder_quantity: number;
  max_stock_qty: number;
  service_level: number;
  lead_time_days: number;
  next_review_due: string | null;
}

interface RecommendationItem {
  id: string;
  reorder_number: string;
  sku: string;
  location_code: string;
  current_stock: number;
  reorder_point: number;
  recommended_qty: number;
  estimated_cost: number;
  priority: string;
  status: string;
  reason: string;
  lead_time_days: number;
}

interface RiskItem {
  id: string;
  sku: string;
  location_code: string;
  current_stock: number;
  daily_demand_rate: number;
  days_until_stockout: number;
  risk_level: string;
  recommended_action: string;
}

interface Summary {
  total_policies: number;
  policies_by_type: Record<string, number>;
  total_recommendations: number;
  pending_recommendations: number;
  approved_recommendations: number;
  total_stockout_risks: number;
  critical_stockout_risks: number;
  high_stockout_risks: number;
  estimated_reorder_value: number;
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: ShieldAlert },
  { id: 'policies', label: 'Inventory Policies', icon: Package },
  { id: 'recommendations', label: 'Reorder Recommendations', icon: Truck },
  { id: 'risks', label: 'Stockout Risks', icon: AlertTriangle },
];

const emptyPolicy = {
  sku: '',
  location_code: '',
  policy_type: 'reorder_point',
  safety_stock_method: 'service_level',
  safety_stock_qty: '0',
  reorder_point: '0',
  reorder_quantity: '0',
  max_stock_qty: '0',
  service_level: '95',
  lead_time_days: '7',
  review_period_days: '30',
  notes: '',
};

function num(value: unknown, digits = 2): string {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '0';
  return Number(parsed.toFixed(digits)).toLocaleString('en-IN', { maximumFractionDigits: digits });
}

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['cancelled'].includes(status)) return 'destructive';
  if (['approved', 'ordered', 'received'].includes(status)) return 'default';
  if (['recommended'].includes(status)) return 'secondary';
  return 'outline';
}

function priorityVariant(priority: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (priority === 'critical') return 'destructive';
  if (priority === 'high') return 'secondary';
  return 'outline';
}

function riskVariant(level: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (level === 'critical') return 'destructive';
  if (level === 'high') return 'secondary';
  if (level === 'medium') return 'outline';
  return 'default';
}

export default function InventoryOptimizationPage() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [policies, setPolicies] = useState<PolicyItem[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([]);
  const [risks, setRisks] = useState<RiskItem[]>([]);
  const [query, setQuery] = useState('');
  const [showPolicy, setShowPolicy] = useState(false);
  const [selectedRecommendation, setSelectedRecommendation] = useState<RecommendationItem | null>(null);
  const [policyForm, setPolicyForm] = useState(emptyPolicy);
  const [safetyStockInputs, setSafetyStockInputs] = useState({
    method: 'service_level',
    avg_daily_demand: '10',
    demand_std_dev: '3',
    lead_time_days: '7',
    service_level: '95',
    fixed_qty: '0',
    percentage: '20',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, p, r, k] = await Promise.all([
        apiGet<Summary>('/private/inventory-optimization/summary'),
        apiGet<PolicyItem[]>('/private/inventory-optimization/policies'),
        apiGet<RecommendationItem[]>('/private/inventory-optimization/recommendations'),
        apiPost<RiskItem[] | { risks?: RiskItem[] }>('/private/inventory-optimization/calculate-stockout-risks', {}),
      ]);
      setSummary(s);
      setPolicies(p || []);
      setRecommendations(r || []);
      setRisks(Array.isArray(k) ? k : (k?.risks || []));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load inventory optimization data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredPolicies = useMemo(() => {
    return policies.filter((p) => `${p.sku} ${p.location_code}`.toLowerCase().includes(query.toLowerCase()));
  }, [policies, query]);

  const createPolicy = async () => {
    try {
      await apiPost('/private/inventory-optimization/policies', {
        ...policyForm,
        safety_stock_qty: Number(policyForm.safety_stock_qty),
        reorder_point: Number(policyForm.reorder_point),
        reorder_quantity: Number(policyForm.reorder_quantity),
        max_stock_qty: Number(policyForm.max_stock_qty),
        service_level: Number(policyForm.service_level),
        lead_time_days: Number(policyForm.lead_time_days),
        review_period_days: Number(policyForm.review_period_days),
      });
      toast.success('Inventory policy created');
      setShowPolicy(false);
      setPolicyForm(emptyPolicy);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to create inventory policy'));
    }
  };

  const calculateSafetyStock = async () => {
    try {
      const result = await apiPost<{
        safety_stock_qty: number;
        reorder_point: number;
        calculation: Record<string, unknown>;
      }>('/private/inventory-optimization/calculate-safety-stock', {
        sku: policyForm.sku,
        method: safetyStockInputs.method,
        avg_daily_demand: Number(safetyStockInputs.avg_daily_demand),
        demand_std_dev: Number(safetyStockInputs.demand_std_dev),
        lead_time_days: Number(safetyStockInputs.lead_time_days),
        service_level: Number(safetyStockInputs.service_level),
        fixed_qty: Number(safetyStockInputs.fixed_qty),
        percentage: Number(safetyStockInputs.percentage),
      });
      setPolicyForm({
        ...policyForm,
        safety_stock_method: safetyStockInputs.method,
        safety_stock_qty: result.safety_stock_qty.toString(),
        reorder_point: result.reorder_point.toString(),
      });
      toast.success(`Safety stock calculated: ${num(result.safety_stock_qty)} units`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to calculate safety stock'));
    }
  };

  const calculateEoq = async () => {
    try {
      const result = await apiPost<{
        eoq_quantity: number;
        total_annual_cost: number;
        orders_per_year: number;
        time_between_orders_days: number;
      }>('/private/inventory-optimization/calculate-eoq', {
        sku: policyForm.sku,
        annual_demand: policyForm.reorder_quantity,
        ordering_cost: '50',
        holding_cost_per_unit: '5',
        unit_cost: '100',
        location_code: policyForm.location_code,
      });
      setPolicyForm({
        ...policyForm,
        reorder_quantity: result.eoq_quantity.toString(),
      });
      toast.success(`EOQ calculated: ${num(result.eoq_quantity)} units per order`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to calculate EOQ'));
    }
  };

  const generateRecommendations = async () => {
    try {
      await apiPost('/private/inventory-optimization/recommendations/generate');
      toast.success('Reorder recommendations generated');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to generate recommendations'));
    }
  };

  const approveRecommendation = (id: string) => {
    void apiPost(`/private/inventory-optimization/recommendations/${id}/approve`)
      .then(() => { toast.success('Recommendation approved'); void load(); })
      .catch((error) => toast.error(apiErrorMessage(error, 'Unable to approve recommendation')));
  };

  const openDetail = (id: string) => {
    const rec = recommendations.find((r) => r.id === id) ?? null;
    setSelectedRecommendation(rec);
  };

  if (loading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-4"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster richColors position="top-right" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Inventory Optimization</h1>
          <p className="text-sm text-muted-foreground">Safety stock, EOQ, reorder recommendations and stockout risk analysis.</p>
        </div>
        <Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
      </div>

      <Tabs tabs={TABS} activeTab={tab} onChange={setTab} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
            <Card className="p-4"><p className="text-xs text-muted-foreground">Inventory policies</p><p className="text-2xl font-semibold">{num(summary?.total_policies)}</p><p className="text-xs text-muted-foreground">active policies</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Reorder recommendations</p><p className="text-2xl font-semibold">{num(summary?.total_recommendations)}</p><p className="text-xs text-muted-foreground">{num(summary?.pending_recommendations)} pending</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Stockout risks</p><p className="text-2xl font-semibold">{num(summary?.total_stockout_risks)}</p><p className="text-xs text-muted-foreground">{num(summary?.critical_stockout_risks)} critical</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Estimated reorder value</p><p className="text-2xl font-semibold">₹{num(summary?.estimated_reorder_value)}</p><p className="text-xs text-muted-foreground">approved: {num(summary?.approved_recommendations)}</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Critical risks</p><p className="text-2xl font-semibold">{num(summary?.critical_stockout_risks)}</p><p className="text-xs text-muted-foreground">need immediate action</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">High risks</p><p className="text-2xl font-semibold">{num(summary?.high_stockout_risks)}</p><p className="text-xs text-muted-foreground">expedite reorder</p></Card>
          </div>
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Inventory policies</h2>
              <Button size="sm" onClick={() => setShowPolicy(true)}><Plus className="mr-2 h-4 w-4" />New policy</Button>
            </div>
            {filteredPolicies.length === 0 ? <EmptyState title="No inventory policies defined." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">SKU</th><th>Location</th><th>Policy</th><th>Safety Stock</th><th>Reorder Point</th><th>Service Level</th></tr></thead>
                  <tbody>
                    {filteredPolicies.map((p) => (
                      <tr key={p.id} className="border-b last:border-0">
                        <td className="py-2 font-medium">{p.sku}</td>
                        <td>{p.location_code}</td>
                        <td>{p.policy_type}</td>
                        <td>{num(p.safety_stock_qty)}</td>
                        <td>{num(p.reorder_point)}</td>
                        <td>{p.service_level}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'policies' && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Inventory policies</h2>
            <Button size="sm" onClick={() => setShowPolicy(true)}><Plus className="mr-2 h-4 w-4" />New policy</Button>
          </div>
          <div className="relative w-full max-w-sm"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search SKU or location..." value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          {filteredPolicies.length === 0 ? <EmptyState title="No policies match this view." /> : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">SKU</th><th>Location</th><th>Policy type</th><th>Safety method</th><th>Safety stock</th><th>Reorder point</th><th>Reorder qty</th><th>Service level</th><th>Lead time</th></tr></thead>
                <tbody>
                  {filteredPolicies.map((p) => (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{p.sku}</td><td>{p.location_code}</td><td>{p.policy_type}</td><td>{p.safety_stock_method}</td><td>{num(p.safety_stock_qty)}</td><td>{num(p.reorder_point)}</td><td>{num(p.reorder_quantity)}</td><td>{p.service_level}%</td><td>{p.lead_time_days} days</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'recommendations' && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-semibold">Reorder recommendations</h2>
            <Button size="sm" onClick={() => void generateRecommendations()}><Calculator className="mr-2 h-4 w-4" />Generate recommendations</Button>
          </div>
          {recommendations.length === 0 ? <EmptyState title="No reorder recommendations. Generate recommendations to see items needing reorder." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Reorder</th><th>SKU</th><th>Location</th><th>Current stock</th><th>Reorder point</th><th>Recommended qty</th><th>Est. cost</th><th>Priority</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {recommendations.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{r.reorder_number}</td>
                      <td>{r.sku}</td>
                      <td>{r.location_code}</td>
                      <td>{num(r.current_stock)}</td>
                      <td>{num(r.reorder_point)}</td>
                      <td>{num(r.recommended_qty)}</td>
                      <td>₹{num(r.estimated_cost)}</td>
                      <td><Badge variant={priorityVariant(r.priority)}>{r.priority}</Badge></td>
                      <td><Badge variant={statusVariant(r.status)}>{r.status}</Badge></td>
                      <td className="flex gap-1 py-2">
                        {r.status === 'draft' && <Button size="sm" onClick={() => void approveRecommendation(r.id)}>Approve</Button>}
                        <Button size="sm" variant="outline" onClick={() => void openDetail(r.id)}>View</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'risks' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Stockout risk analysis</h2>
          <p className="text-sm text-muted-foreground mb-4">Items at risk of stockout based on current stock and demand rates.</p>
          {risks.length === 0 ? <EmptyState title="No stockout risks identified." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">SKU</th><th>Location</th><th>Current stock</th><th>Daily demand</th><th>Days until stockout</th><th>Risk level</th><th>Recommended action</th></tr></thead>
                <tbody>
                  {risks.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{r.sku}</td>
                      <td>{r.location_code}</td>
                      <td>{num(r.current_stock)}</td>
                      <td>{num(r.daily_demand_rate)}</td>
                      <td>{r.days_until_stockout}</td>
                      <td><Badge variant={riskVariant(r.risk_level)}>{r.risk_level}</Badge></td>
                      <td>{r.recommended_action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <Modal isOpen={showPolicy} onClose={() => setShowPolicy(false)} title="Create inventory policy">
        <div className="space-y-3">
          <Input placeholder="SKU" value={policyForm.sku} onChange={(e) => setPolicyForm({ ...policyForm, sku: e.target.value })} />
          <Input placeholder="Location code" value={policyForm.location_code} onChange={(e) => setPolicyForm({ ...policyForm, location_code: e.target.value })} />
          <Select value={policyForm.policy_type} onChange={(e) => setPolicyForm({ ...policyForm, policy_type: e.target.value })}>
            <option value="reorder_point">Reorder Point</option><option value="min_max">Min-Max</option><option value="eoq">EOQ</option><option value="periodic_review">Periodic Review</option><option value="continuous_review">Continuous Review</option><option value="jit">JIT</option>
          </Select>
          <Select value={policyForm.safety_stock_method} onChange={(e) => setPolicyForm({ ...policyForm, safety_stock_method: e.target.value })}>
            <option value="service_level">Service Level</option><option value="fixed">Fixed Quantity</option><option value="percentage_of_demand">% of Demand</option><option value="demand_variability">Demand Variability</option><option value="lead_time_variability">Lead Time Variability</option><option value="combined">Combined</option>
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="Safety stock qty" value={policyForm.safety_stock_qty} onChange={(e) => setPolicyForm({ ...policyForm, safety_stock_qty: e.target.value })} />
            <Input placeholder="Reorder point" value={policyForm.reorder_point} onChange={(e) => setPolicyForm({ ...policyForm, reorder_point: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="Reorder quantity" value={policyForm.reorder_quantity} onChange={(e) => setPolicyForm({ ...policyForm, reorder_quantity: e.target.value })} />
            <Input placeholder="Max stock qty" value={policyForm.max_stock_qty} onChange={(e) => setPolicyForm({ ...policyForm, max_stock_qty: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="Service level (%)" value={policyForm.service_level} onChange={(e) => setPolicyForm({ ...policyForm, service_level: e.target.value })} />
            <Input placeholder="Lead time (days)" value={policyForm.lead_time_days} onChange={(e) => setPolicyForm({ ...policyForm, lead_time_days: e.target.value })} />
          </div>
          <Input placeholder="Review period (days)" value={policyForm.review_period_days} onChange={(e) => setPolicyForm({ ...policyForm, review_period_days: e.target.value })} />
          <Textarea placeholder="Notes" rows={3} value={policyForm.notes} onChange={(e) => setPolicyForm({ ...policyForm, notes: e.target.value })} />
          <div className="pt-4 border-t">
            <h3 className="text-sm font-semibold mb-3">Quick safety stock calculator</h3>
            <Select value={safetyStockInputs.method} onChange={(e) => setSafetyStockInputs({ ...safetyStockInputs, method: e.target.value })}>
              <option value="service_level">Service Level</option><option value="fixed">Fixed Quantity</option><option value="percentage_of_demand">% of Demand</option><option value="combined">Combined</option>
            </Select>
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Avg daily demand" value={safetyStockInputs.avg_daily_demand} onChange={(e) => setSafetyStockInputs({ ...safetyStockInputs, avg_daily_demand: e.target.value })} />
              <Input placeholder="Demand std dev" value={safetyStockInputs.demand_std_dev} onChange={(e) => setSafetyStockInputs({ ...safetyStockInputs, demand_std_dev: e.target.value })} />
            </div>
            <Input placeholder="Lead time days" value={safetyStockInputs.lead_time_days} onChange={(e) => setSafetyStockInputs({ ...safetyStockInputs, lead_time_days: e.target.value })} />
            <Button className="w-full" onClick={() => void calculateSafetyStock()}>Calculate safety stock</Button>
            <Button variant="outline" className="w-full" onClick={() => void calculateEoq()}>Calculate EOQ</Button>
          </div>
          <Button className="w-full" onClick={() => void createPolicy()}>Create policy</Button>
        </div>
      </Modal>

      <Modal open={!!selectedRecommendation} onClose={() => setSelectedRecommendation(null)} title={`Reorder Recommendation: ${selectedRecommendation?.reorder_number ?? ''}`}>
        {selectedRecommendation && (
          <div className="space-y-2 text-sm">
            <div><span className="text-muted-foreground">SKU:</span> {selectedRecommendation.sku}</div>
            <div><span className="text-muted-foreground">Location:</span> {selectedRecommendation.location_code}</div>
            <div><span className="text-muted-foreground">Current Stock:</span> {num(selectedRecommendation.current_stock)}</div>
            <div><span className="text-muted-foreground">Reorder Point:</span> {num(selectedRecommendation.reorder_point)}</div>
            <div><span className="text-muted-foreground">Recommended Qty:</span> {num(selectedRecommendation.recommended_qty)}</div>
            <div><span className="text-muted-foreground">Estimated Cost:</span> ₹{num(selectedRecommendation.estimated_cost)}</div>
            <div><span className="text-muted-foreground">Priority:</span> {selectedRecommendation.priority}</div>
            <div><span className="text-muted-foreground">Status:</span> {selectedRecommendation.status}</div>
          </div>
        )}
      </Modal>

      <div className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldAlert className="h-3 w-3" />Inventory optimization uses statistical models for safety stock, EOQ, and stockout risk prediction.</div>
    </div>
  );
}
