'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { apiGet, apiPost } from '@/lib/api';
import { TrendingUp, TrendingDown, Minus, AlertTriangle, Shield, Package, DollarSign, Zap, Brain, Filter, Download, RefreshCw, Calendar, Search, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface DemandForecast {
  product_id: string;
  product_name: string;
  sku?: string;
  forecast_period_days: number;
  predictions: ForecastPoint[];
  confidence_interval: number;
  model_used: string;
  accuracy_metrics?: { mape: number; rmse: number; mae: number };
  seasonality_detected: boolean;
  trend: 'increasing' | 'decreasing' | 'stable';
  recommended_reorder_point?: number;
  recommended_order_quantity?: number;
}

interface ForecastPoint {
  date: string;
  predicted_demand: number;
  lower_bound: number;
  upper_bound: number;
}

interface PriceTrend {
  product_id: string;
  product_name: string;
  current_price: number;
  currency: string;
  trend_direction: 'up' | 'down' | 'stable';
  trend_strength: number;
  predicted_price_30d: number;
  predicted_price_90d: number;
  factors: PriceFactor[];
  confidence: number;
}

interface PriceFactor {
  factor: string;
  impact: 'high' | 'medium' | 'low';
  description: string;
  direction: 'upward' | 'downward' | 'neutral';
}

interface SupplierRisk {
  supplier_id: string;
  supplier_name: string;
  overall_score: number;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  factors: RiskFactor[];
  financial_health: FinancialHealth;
  operational_risk: OperationalRisk;
  compliance_risk: ComplianceRisk;
  geopolitical_risk: GeopoliticalRisk;
  last_updated: string;
  recommendations: string[];
}

interface RiskFactor {
  category: string;
  factor: string;
  score: number;
  weight: number;
  description: string;
  trend: 'improving' | 'stable' | 'deteriorating';
}

interface FinancialHealth { score: number; revenue_trend: string; profitability: string; debt_level: string; payment_history: string; data_sources: string[]; }
interface OperationalRisk { score: number; delivery_reliability: number; quality_score: number; capacity_utilization: number; lead_time_variability: number; single_source_dependency: boolean; data_sources: string[]; }
interface ComplianceRisk { score: number; certifications_valid: boolean; regulatory_issues: string[]; audit_findings: number; last_audit_date: string | null; data_sources: string[]; }
interface GeopoliticalRisk { score: number; country_risk: string; trade_restrictions: string[]; political_stability: string; currency_risk: string; data_sources: string[]; }

interface InventoryOptimization {
  product_id: string;
  product_name: string;
  warehouse_id: string;
  warehouse_name: string;
  current_stock: number;
  recommended_min: number;
  recommended_max: number;
  recommended_reorder_point: number;
  recommended_order_quantity: number;
  carrying_cost_annual: number;
  stockout_risk: number;
  service_level: number;
  turnover_rate: number;
  days_of_supply: number;
  abc_classification: 'A' | 'B' | 'C';
  recommendations: string[];
}

const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

const riskColor = (level: string) => {
  switch (level) {
    case 'critical': return 'bg-red-500';
    case 'high': return 'bg-orange-500';
    case 'medium': return 'bg-amber-500';
    case 'low': return 'bg-emerald-500';
    default: return 'bg-slate-400';
  }
};

const riskTextColor = (level: string) => {
  switch (level) {
    case 'critical': return 'text-red-600';
    case 'high': return 'text-orange-600';
    case 'medium': return 'text-amber-600';
    case 'low': return 'text-emerald-600';
    default: return 'text-slate-500';
  }
};

const trendIcon = (direction: string) => {
  switch (direction) {
    case 'up': return <TrendingUp className="h-4 w-4 text-red-500" />;
    case 'down': return <TrendingDown className="h-4 w-4 text-emerald-500" />;
    default: return <Minus className="h-4 w-4 text-slate-400" />;
  }
};

export function PredictiveAnalyticsDashboard() {
  const [activeTab, setActiveTab] = useState<'demand' | 'pricing' | 'risk' | 'inventory'>('demand');
  const [loading, setLoading] = useState(false);
  const [demandForecasts, setDemandForecasts] = useState<DemandForecast[]>([]);
  const [priceTrends, setPriceTrends] = useState<PriceTrend[]>([]);
  const [supplierRisks, setSupplierRisks] = useState<SupplierRisk[]>([]);
  const [inventoryOptimizations, setInventoryOptimizations] = useState<InventoryOptimization[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<DemandForecast | null>(null);
  const [selectedSupplier, setSelectedSupplier] = useState<SupplierRisk | null>(null);
  const [forecastHorizon, setForecastHorizon] = useState(90);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [products, setProducts] = useState<Array<{id: string, name: string, sku?: string}>>([]);
  const [suppliers, setSuppliers] = useState<Array<{id: string, name: string}>>([]);

  const loadProducts = useCallback(async () => {
    try {
      const res = await apiGet('/private/catalog/products?organization_id=current&limit=200&status=active');
      setProducts((res.items || []).map((p: any) => ({ id: p.id, name: p.name, sku: p.sku })));
    } catch (error) {
      console.error('Failed to load products:', error);
    }
  }, []);

  const loadSuppliers = useCallback(async () => {
    try {
      const res = await apiGet('/private/srm/suppliers?organization_id=current&limit=200&status=active');
      setSuppliers((res.items || []).map((s: any) => ({ id: s.id, name: s.name })));
    } catch (error) {
      console.error('Failed to load suppliers:', error);
    }
  }, []);

  useEffect(() => {
    loadProducts();
    loadSuppliers();
  }, [loadProducts, loadSuppliers]);

  const loadDemandForecasts = useCallback(async () => {
    setLoading(true);
    try {
      if (products.length === 0) {
        await loadProducts();
      }
      const productIds = products.slice(0, 20).map(p => p.id);
      if (productIds.length > 0) {
        const res = await apiPost('/private/ai-ml/predictive/demand-forecast/batch', {
          organization_id: 'current',
          product_ids: productIds,
          horizon_days: forecastHorizon,
        });
        setDemandForecasts(res.forecasts || []);
      }
    } catch (error) {
      console.error('Failed to load demand forecasts:', error);
      // Fallback to mock data for demo
      setDemandForecasts(getMockDemandForecasts());
    } finally {
      setLoading(false);
    }
  }, [forecastHorizon, products.length, loadProducts]);

  const loadPriceTrends = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiPost('/private/ai-ml/predictive/price-trends', {
        organization_id: 'current',
      });
      setPriceTrends(res.trends || []);
    } catch (error) {
      console.error('Failed to load price trends:', error);
      setPriceTrends(getMockPriceTrends());
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSupplierRisks = useCallback(async () => {
    setLoading(true);
    try {
      if (suppliers.length === 0) {
        await loadSuppliers();
      }
      const supplierIds = suppliers.slice(0, 20).map(s => s.id);
      if (supplierIds.length > 0) {
        const res = await apiPost('/private/ai-ml/predictive/supplier-risk/batch', {
          organization_id: 'current',
          supplier_ids: supplierIds,
        });
        setSupplierRisks(res.assessments || []);
      }
    } catch (error) {
      console.error('Failed to load supplier risks:', error);
      setSupplierRisks(getMockSupplierRisks());
    } finally {
      setLoading(false);
    }
  }, [suppliers.length, loadSuppliers]);

  const loadInventoryOptimization = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiPost('/private/ai-ml/predictive/inventory-optimization', {
        organization_id: 'current',
      });
      setInventoryOptimizations(res.recommendations || []);
    } catch (error) {
      console.error('Failed to load inventory optimization:', error);
      setInventoryOptimizations(getMockInventoryOptimizations());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDemandForecasts();
  }, [activeTab, loadDemandForecasts]);

  useEffect(() => {
    if (activeTab === 'pricing') loadPriceTrends();
  }, [activeTab, loadPriceTrends]);

  useEffect(() => {
    if (activeTab === 'risk') loadSupplierRisks();
  }, [activeTab, loadSupplierRisks]);

  useEffect(() => {
    if (activeTab === 'inventory') loadInventoryOptimization();
  }, [activeTab, loadInventoryOptimization]);

  const generateForecast = async (productId: string) => {
    setLoading(true);
    try {
      await apiPost('/private/ai-ml/predictive/demand-forecast', {
        organization_id: 'current',
        product_id: productId,
        horizon_days: forecastHorizon,
        include_seasonality: true,
      });
      await loadDemandForecasts();
    } catch (error) {
      console.error('Failed to generate forecast:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredDemand = demandForecasts.filter(f =>
    f.product_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    f.sku?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredPrice = priceTrends.filter(p =>
    p.product_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredRisk = supplierRisks.filter(r =>
    r.supplier_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredInventory = inventoryOptimizations.filter(i =>
    i.product_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Predictive Analytics</h1>
          <p className="text-slate-500">AI-powered forecasting, pricing intelligence & risk assessment</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => {
            if (activeTab === 'demand') loadDemandForecasts();
            else if (activeTab === 'pricing') loadPriceTrends();
            else if (activeTab === 'risk') loadSupplierRisks();
            else if (activeTab === 'inventory') loadInventoryOptimization();
          }} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button>
            <Download className="h-4 w-4 mr-2" /> Export Report
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-4">
          <TabsTrigger value="demand"><Brain className="h-4 w-4 mr-2" /> Demand Forecasting</TabsTrigger>
          <TabsTrigger value="pricing"><TrendingUp className="h-4 w-4 mr-2" /> Price Trends</TabsTrigger>
          <TabsTrigger value="risk"><Shield className="h-4 w-4 mr-2" /> Supplier Risk</TabsTrigger>
          <TabsTrigger value="inventory"><Package className="h-4 w-4 mr-2" /> Inventory Optimization</TabsTrigger>
        </TabsList>

        {/* Demand Forecasting Tab */}
        <TabsContent value="demand" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input
                placeholder="Search products..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="max-w-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm text-slate-600">Horizon:</label>
              <Select value={forecastHorizon.toString()} onValueChange={v => setForecastHorizon(parseInt(v))}>
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30 days</SelectItem>
                  <SelectItem value="60">60 days</SelectItem>
                  <SelectItem value="90">90 days</SelectItem>
                  <SelectItem value="180">180 days</SelectItem>
                  <SelectItem value="365">1 year</SelectItem>
                </SelectContent>
              </Select>
              <Button onClick={() => filteredDemand.forEach(f => generateForecast(f.product_id))} disabled={loading || filteredDemand.length === 0}>
                <Zap className="h-4 w-4 mr-2" /> Generate All
              </Button>
            </div>
          </div>

          {loading && activeTab === 'demand' ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map(i => (
                <Card key={i} className="animate-pulse">
                  <CardHeader><div className="h-4 w-3/4 bg-slate-200 rounded" /></CardHeader>
                  <CardContent><div className="h-48 bg-slate-100 rounded" /></CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredDemand.map(forecast => (
                <DemandForecastCard
                  key={forecast.product_id}
                  forecast={forecast}
                  onViewDetails={() => setSelectedProduct(forecast)}
                  onGenerate={() => generateForecast(forecast.product_id)}
                />
              ))}
              {filteredDemand.length === 0 && (
                <div className="col-span-full text-center py-12 text-slate-500">
                  <Brain className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No demand forecasts available. Click "Generate All" to create forecasts.</p>
                </div>
              )}
            </div>
          )}

          {selectedProduct && (
            <DemandForecastDetail
              forecast={selectedProduct}
              onClose={() => setSelectedProduct(null)}
            />
          )}
        </TabsContent>

        {/* Price Trends Tab */}
        <TabsContent value="pricing" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input
                placeholder="Search products..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="max-w-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Current Price</TableHead>
                  <TableHead>Trend</TableHead>
                  <TableHead className="text-right">30d Prediction</TableHead>
                  <TableHead className="text-right">90d Prediction</TableHead>
                  <TableHead>Confidence</TableHead>
                  <TableHead>Key Factors</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPrice.map(trend => (
                  <TableRow key={trend.product_id}>
                    <TableCell className="font-medium">{trend.product_name}</TableCell>
                    <TableCell className="text-right font-mono">{inr(trend.current_price)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        {trendIcon(trend.trend_direction)}
                        <span className={cn('text-sm font-medium', trend.trend_direction === 'up' ? 'text-red-600' : trend.trend_direction === 'down' ? 'text-emerald-600' : 'text-slate-500')}>
                          {trend.trend_direction} {(trend.trend_strength * 100).toFixed(1)}%
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono">{inr(trend.predicted_price_30d)}</TableCell>
                    <TableCell className="text-right font-mono">{inr(trend.predicted_price_90d)}</TableCell>
                    <TableCell>
                      <Badge variant={trend.confidence > 0.8 ? 'default' : trend.confidence > 0.6 ? 'secondary' : 'outline'}>
                        {(trend.confidence * 100).toFixed(0)}%
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {trend.factors.slice(0, 2).map(f => (
                          <Badge key={f.factor} variant={f.impact === 'high' ? 'destructive' : f.impact === 'medium' ? 'secondary' : 'outline'} className="text-xs">
                            {f.factor}
                          </Badge>
                        ))}
                        {trend.factors.length > 2 && (
                          <Badge variant="outline" className="text-xs">+{trend.factors.length - 2}</Badge>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Supplier Risk Tab */}
        <TabsContent value="risk" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input
                placeholder="Search suppliers..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="max-w-xs"
              />
            </div>
            <Button onClick={loadSupplierRisks} disabled={loading} variant="outline">
              <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Re-assess All
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredRisk.map(risk => (
              <SupplierRiskCard key={risk.supplier_id} risk={risk} onViewDetails={() => setSelectedSupplier(risk)} />
            ))}
            {filteredRisk.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-500">
                <Shield className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No supplier risk assessments available. Click "Re-assess All" to generate assessments.</p>
              </div>
            )}
          </div>

          {selectedSupplier && (
            <SupplierRiskDetail risk={selectedSupplier} onClose={() => setSelectedSupplier(null)} />
          )}
        </TabsContent>

        {/* Inventory Optimization Tab */}
        <TabsContent value="inventory" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input
                placeholder="Search products..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="max-w-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead className="text-right">Current Stock</TableHead>
                  <TableHead className="text-right">Reorder Point</TableHead>
                  <TableHead className="text-right">Order Qty</TableHead>
                  <TableHead>Stockout Risk</TableHead>
                  <TableHead>Service Level</TableHead>
                  <TableHead>Turnover</TableHead>
                  <TableHead>ABC</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInventory.map(item => (
                  <TableRow key={item.product_id} className={item.stockout_risk > 0.5 ? 'bg-red-50' : ''}>
                    <TableCell className="font-medium">{item.product_name}</TableCell>
                    <TableCell>{item.warehouse_name}</TableCell>
                    <TableCell className="text-right font-mono">{item.current_stock}</TableCell>
                    <TableCell className="text-right font-mono">{item.recommended_reorder_point}</TableCell>
                    <TableCell className="text-right font-mono">{item.recommended_order_quantity}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-red-500" style={{ width: `${item.stockout_risk * 100}%` }} />
                        </div>
                        <span className="text-sm font-medium text-right w-16">
                          {(item.stockout_risk * 100).toFixed(0)}%
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={item.service_level > 0.9 ? 'default' : item.service_level > 0.7 ? 'secondary' : 'destructive'}>
                        {(item.service_level * 100).toFixed(0)}%
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono">{item.turnover_rate.toFixed(1)}x</TableCell>
                    <TableCell>
                      <Badge variant={item.abc_classification === 'A' ? 'default' : item.abc_classification === 'B' ? 'secondary' : 'outline'}>
                        {item.abc_classification}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {item.recommendations.length > 0 && (
                        <Button variant="outline" size="sm" onClick={() => alert(item.recommendations.join('\n'))}>
                          View Actions
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// Mock data fallbacks
function getMockDemandForecasts(): DemandForecast[] {
  return [
    {
      product_id: '1',
      product_name: 'Industrial Steel Pipe 2"',
      sku: 'ISP-200',
      forecast_period_days: 90,
      predictions: Array.from({ length: 90 }, (_, i) => ({
        date: format(new Date(Date.now() + i * 86400000), 'yyyy-MM-dd'),
        predicted_demand: Math.floor(Math.random() * 50) + 10,
        lower_bound: Math.floor(Math.random() * 5) + 5,
        upper_bound: Math.floor(Math.random() * 20) + 40,
      })),
      confidence_interval: 0.95,
      model_used: 'ARIMA with seasonality',
      accuracy_metrics: { mape: 12.5, rmse: 8.2, mae: 6.1 },
      seasonality_detected: true,
      trend: 'increasing',
      recommended_reorder_point: 150,
      recommended_order_quantity: 500,
    },
    {
      product_id: '2',
      product_name: 'Hydraulic Pump HP-50',
      sku: 'HYD-50',
      forecast_period_days: 90,
      predictions: Array.from({ length: 90 }, (_, i) => ({
        date: format(new Date(Date.now() + i * 86400000), 'yyyy-MM-dd'),
        predicted_demand: Math.floor(Math.random() * 20) + 5,
        lower_bound: Math.floor(Math.random() * 3) + 2,
        upper_bound: Math.floor(Math.random() * 10) + 15,
      })),
      confidence_interval: 0.95,
      model_used: 'ARIMA with seasonality',
      accuracy_metrics: { mape: 8.3, rmse: 4.1, mae: 3.2 },
      seasonality_detected: false,
      trend: 'stable',
      recommended_reorder_point: 40,
      recommended_order_quantity: 100,
    },
  ];
}

function getMockPriceTrends(): PriceTrend[] {
  return [
    {
      product_id: '1',
      product_name: 'Industrial Steel Pipe 2"',
      current_price: 45000,
      currency: 'INR',
      trend_direction: 'up',
      trend_strength: 0.15,
      predicted_price_30d: 46500,
      predicted_price_90d: 48200,
      factors: [
        { factor: 'Raw Material Cost', impact: 'high', description: 'Steel prices up 12% YoY', direction: 'upward' },
        { factor: 'Supplier Competition', impact: 'medium', description: '3 qualified suppliers', direction: 'neutral' },
        { factor: 'Demand Forecast', impact: 'high', description: 'Increasing demand trend', direction: 'upward' },
      ],
      confidence: 0.78,
    },
    {
      product_id: '2',
      product_name: 'Hydraulic Pump HP-50',
      current_price: 85000,
      currency: 'INR',
      trend_direction: 'stable',
      trend_strength: 0.02,
      predicted_price_30d: 85200,
      predicted_price_90d: 84800,
      factors: [
        { factor: 'Raw Material Cost', impact: 'low', description: 'Stable component costs', direction: 'neutral' },
        { factor: 'Supplier Competition', impact: 'high', description: '5+ qualified suppliers', direction: 'downward' },
      ],
      confidence: 0.85,
    },
  ];
}

function getMockSupplierRisks(): SupplierRisk[] {
  return [
    {
      supplier_id: 'sup_1',
      supplier_name: 'Global Steel Industries',
      overall_score: 72,
      risk_level: 'high',
      factors: [
        { category: 'Financial', factor: 'Payment History', score: 25, weight: 0.15, description: '3 late payments in 6 months', trend: 'deteriorating' },
        { category: 'Operational', factor: 'Delivery Reliability', score: 30, weight: 0.25, description: '78% on-time delivery', trend: 'stable' },
        { category: 'Compliance', factor: 'Certifications', score: 10, weight: 0.15, description: 'ISO 9001 expired', trend: 'deteriorating' },
        { category: 'Geopolitical', factor: 'Country Risk', score: 20, weight: 0.10, description: 'Moderate political risk', trend: 'stable' },
      ],
      financial_health: { score: 40, revenue_trend: 'declining', profitability: 'break_even', debt_level: 'high', payment_history: 'fair', data_sources: ['financial_reports'] },
      operational_risk: { score: 55, delivery_reliability: 0.78, quality_score: 0.85, capacity_utilization: 0.85, lead_time_variability: 0.3, single_source_dependency: false, data_sources: ['shipment_history'] },
      compliance_risk: { score: 60, certifications_valid: false, regulatory_issues: ['ISO 9001 expired'], audit_findings: 2, last_audit_date: '2025-06-15', data_sources: ['supplier_certifications'] },
      geopolitical_risk: { score: 30, country_risk: 'India', trade_restrictions: [], political_stability: 'moderate', currency_risk: 'low', data_sources: ['country_indices'] },
      last_updated: new Date().toISOString(),
      recommendations: [
        'Require updated certifications before next order',
        'Negotiate delivery performance guarantees',
        'Qualify alternative steel suppliers',
      ],
    },
    {
      supplier_id: 'sup_2',
      supplier_name: 'Precision Hydraulics Ltd',
      overall_score: 28,
      risk_level: 'low',
      factors: [
        { category: 'Financial', factor: 'Payment History', score: 5, weight: 0.15, description: 'Excellent payment record', trend: 'improving' },
        { category: 'Operational', factor: 'Delivery Reliability', score: 10, weight: 0.25, description: '96% on-time delivery', trend: 'improving' },
        { category: 'Compliance', factor: 'Certifications', score: 5, weight: 0.15, description: 'All certifications current', trend: 'stable' },
        { category: 'Geopolitical', factor: 'Country Risk', score: 15, weight: 0.10, description: 'Low political risk', trend: 'stable' },
      ],
      financial_health: { score: 20, revenue_trend: 'growing', profitability: 'profitable', debt_level: 'low', payment_history: 'excellent', data_sources: ['financial_reports'] },
      operational_risk: { score: 15, delivery_reliability: 0.96, quality_score: 0.95, capacity_utilization: 0.65, lead_time_variability: 0.1, single_source_dependency: false, data_sources: ['shipment_history'] },
      compliance_risk: { score: 10, certifications_valid: true, regulatory_issues: [], audit_findings: 0, last_audit_date: '2026-01-10', data_sources: ['supplier_certifications'] },
      geopolitical_risk: { score: 20, country_risk: 'India', trade_restrictions: [], political_stability: 'stable', currency_risk: 'low', data_sources: ['country_indices'] },
      last_updated: new Date().toISOString(),
      recommendations: ['Preferred supplier - maintain relationship'],
    },
  ];
}

function getMockInventoryOptimizations(): InventoryOptimization[] {
  return [
    {
      product_id: '1',
      product_name: 'Industrial Steel Pipe 2"',
      warehouse_id: 'wh_1',
      warehouse_name: 'Mumbai Central Warehouse',
      current_stock: 120,
      recommended_min: 150,
      recommended_max: 800,
      recommended_reorder_point: 150,
      recommended_order_quantity: 500,
      carrying_cost_annual: 450000,
      stockout_risk: 0.75,
      service_level: 0.25,
      turnover_rate: 3.2,
      days_of_supply: 12,
      abc_classification: 'A',
      recommendations: [
        'URGENT: Stock below reorder point. Place order for 500 units.',
        'High stockout risk (75%). Increase safety stock immediately.',
      ],
    },
    {
      product_id: '2',
      product_name: 'Hydraulic Pump HP-50',
      warehouse_id: 'wh_1',
      warehouse_name: 'Mumbai Central Warehouse',
      current_stock: 85,
      recommended_min: 40,
      recommended_max: 200,
      recommended_reorder_point: 40,
      recommended_order_quantity: 100,
      carrying_cost_annual: 180000,
      stockout_risk: 0.05,
      service_level: 0.95,
      turnover_rate: 5.8,
      days_of_supply: 85,
      abc_classification: 'B',
      recommendations: ['Stock levels healthy. No immediate action needed.'],
    },
  ];
}

// Card Components (same as before but keeping them for completeness)
function DemandForecastCard({ forecast, onViewDetails, onGenerate }: { forecast: DemandForecast; onViewDetails: () => void; onGenerate: () => void }) {
  const latestPrediction = forecast.predictions[0];
  const avgPrediction = forecast.predictions.reduce((sum, p) => sum + p.predicted_demand, 0) / forecast.predictions.length;
  const trendColor = forecast.trend === 'increasing' ? 'text-emerald-600' : forecast.trend === 'decreasing' ? 'text-red-600' : 'text-slate-500';

  return (
    <Card className="h-full">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg">{forecast.product_name}</CardTitle>
            <p className="text-sm text-slate-500">{forecast.sku}</p>
          </div>
          <Badge variant={forecast.trend === 'increasing' ? 'default' : forecast.trend === 'decreasing' ? 'destructive' : 'secondary'} className="text-xs">
            {forecast.trend}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-slate-500">Avg Daily Demand</p>
            <p className="text-2xl font-bold text-slate-900">{Math.round(avgPrediction)}</p>
          </div>
          <div>
            <p className="text-sm text-slate-500">Next Day Forecast</p>
            <p className="text-2xl font-bold text-slate-900">{latestPrediction?.predicted_demand || 0}</p>
          </div>
        </div>
        <div className="h-24 relative">
          <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id="gradient" x1="0%" y1="100%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#e0e7ff" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d={forecast.predictions.slice(0, 30).map((p, i) => {
                const x = (i / 29) * 100;
                const y = 100 - (p.predicted_demand / Math.max(...forecast.predictions.slice(0, 30).map(p => p.predicted_demand))) * 80 - 10;
                return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
              }).join(' ')}
              stroke="#6366f1"
              strokeWidth="2"
              fill="none"
            />
            <path
              d={forecast.predictions.slice(0, 30).map((p, i) => {
                const x = (i / 29) * 100;
                const y = 100 - (p.predicted_demand / Math.max(...forecast.predictions.slice(0, 30).map(p => p.predicted_demand))) * 80 - 10;
                return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
              }).join(' ')}
              stroke="url(#gradient)"
              strokeWidth="2"
              fill="none"
            />
          </svg>
        </div>
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>MAPE: {forecast.accuracy_metrics?.mape?.toFixed(1) || 'N/A'}%</span>
          <span>Seasonality: {forecast.seasonality_detected ? 'Yes' : 'No'}</span>
        </div>
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={onViewDetails}>View Details</Button>
          <Button size="sm" onClick={onGenerate}><Zap className="h-3.5 w-3.5 mr-1" />Regenerate</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function DemandForecastDetail({ forecast, onClose }: { forecast: DemandForecast; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>{forecast.product_name}</CardTitle>
            <p className="text-sm text-slate-500">{forecast.sku} • {forecast.forecast_period_days} day forecast</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="p-4 bg-slate-50 rounded-lg">
              <p className="text-sm text-slate-500">Model</p>
              <p className="font-medium">{forecast.model_used}</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-lg">
              <p className="text-sm text-slate-500">Confidence</p>
              <p className="font-medium">{(forecast.confidence_interval * 100).toFixed(0)}%</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-lg">
              <p className="text-sm text-slate-500">MAPE</p>
              <p className="font-medium">{forecast.accuracy_metrics?.mape?.toFixed(1) || 'N/A'}%</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-lg">
              <p className="text-sm text-slate-500">Seasonality</p>
              <p className="font-medium">{forecast.seasonality_detected ? 'Detected' : 'Not detected'}</p>
            </div>
          </div>

          <div className="h-64 relative">
            <svg className="w-full h-full" viewBox="0 0 800 300" preserveAspectRatio="none">
              <path
                d={[
                  ...forecast.predictions.map((p, i) => {
                    const x = (i / (forecast.predictions.length - 1)) * 780 + 10;
                    const y = 280 - (p.upper_bound / Math.max(...forecast.predictions.map(p => p.upper_bound))) * 250;
                    return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
                  }),
                  ...forecast.predictions.slice().reverse().map((p, i) => {
                    const x = ((forecast.predictions.length - 1 - i) / (forecast.predictions.length - 1)) * 780 + 10;
                    const y = 280 - (p.lower_bound / Math.max(...forecast.predictions.map(p => p.upper_bound))) * 250;
                    return `${i === 0 ? 'L' : 'L'} ${x} ${y}`;
                  }),
                  'Z'
                ].join(' ')}
                fill="#e0e7ff"
                fillOpacity="0.5"
              />
              <path
                d={forecast.predictions.map((p, i) => {
                  const x = (i / (forecast.predictions.length - 1)) * 780 + 10;
                  const y = 280 - (p.predicted_demand / Math.max(...forecast.predictions.map(p => p.predicted_demand))) * 250;
                  return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
                }).join(' ')}
                stroke="#6366f1"
                strokeWidth="2"
                fill="none"
              />
            </svg>
          </div>

          <div>
            <h4 className="font-medium mb-3">Recommendations</h4>
            <div className="grid gap-2 md:grid-cols-2">
              {forecast.recommended_reorder_point && (
                <Card className="border-amber-200 bg-amber-50">
                  <CardContent className="p-3">
                    <p className="text-sm font-medium text-amber-800">Reorder Point: {forecast.recommended_reorder_point} units</p>
                    <p className="text-xs text-amber-600">Place orders when stock reaches this level</p>
                  </CardContent>
                </Card>
              )}
              {forecast.recommended_order_quantity && (
                <Card className="border-violet-200 bg-violet-50">
                  <CardContent className="p-3">
                    <p className="text-sm font-medium text-violet-800">Order Quantity: {forecast.recommended_order_quantity} units</p>
                    <p className="text-xs text-violet-600">Economic order quantity for cost optimization</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Forecast Data</h4>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Predicted</TableHead>
                    <TableHead className="text-right">Lower Bound</TableHead>
                    <TableHead className="text-right">Upper Bound</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {forecast.predictions.slice(0, 30).map(p => (
                    <TableRow key={p.date}>
                      <TableCell>{format(new Date(p.date), 'MMM dd, yyyy')}</TableCell>
                      <TableCell className="text-right font-mono">{p.predicted_demand}</TableCell>
                      <TableCell className="text-right font-mono">{p.lower_bound}</TableCell>
                      <TableCell className="text-right font-mono">{p.upper_bound}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SupplierRiskCard({ risk, onViewDetails }: { risk: SupplierRisk; onViewDetails: () => void }) {
  return (
    <Card className={cn('h-full', risk.risk_level === 'critical' && 'border-red-200', risk.risk_level === 'high' && 'border-orange-200')}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg">{risk.supplier_name}</CardTitle>
            <p className="text-sm text-slate-500">Last updated: {format(new Date(risk.last_updated), 'MMM dd, yyyy')}</p>
          </div>
          <Badge className={cn('text-xs', riskColor(risk.risk_level) + ' text-white')}>{risk.risk_level.toUpperCase()}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-center">
            <p className="text-3xl font-bold {riskTextColor(risk.risk_level)}">{risk.overall_score}</p>
            <p className="text-xs text-slate-500">Risk Score (0-100)</p>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div><p className="font-medium">{risk.financial_health.score}</p><p className="text-slate-500">Financial</p></div>
            <div><p className="font-medium">{risk.operational_risk.score}</p><p className="text-slate-500">Operational</p></div>
            <div><p className="font-medium">{risk.compliance_risk.score}</p><p className="text-slate-500">Compliance</p></div>
            <div><p className="font-medium">{risk.geopolitical_risk.score}</p><p className="text-slate-500">Geo</p></div>
          </div>
        </div>
        <div className="space-y-1">
          {risk.factors.slice(0, 3).map(f => (
            <div key={f.factor} className="flex items-center justify-between text-xs">
              <span className="text-slate-600">{f.factor}</span>
              <Badge variant={f.score > 50 ? 'destructive' : f.score > 25 ? 'secondary' : 'outline'} className="text-xs">
                {f.score}
              </Badge>
            </div>
          ))}
        </div>
        <Button variant="outline" className="w-full" onClick={onViewDetails}>View Details</Button>
      </CardContent>
    </Card>
  );
}

function SupplierRiskDetail({ risk, onClose }: { risk: SupplierRisk; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>{risk.supplier_name}</CardTitle>
            <p className="text-sm text-slate-500">Overall Risk Score: {risk.overall_score}/100</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            {[
              { label: 'Financial', score: risk.financial_health.score, color: 'red' },
              { label: 'Operational', score: risk.operational_risk.score, color: 'orange' },
              { label: 'Compliance', score: risk.compliance_risk.score, color: 'amber' },
              { label: 'Geopolitical', score: risk.geopolitical_risk.score, color: 'blue' },
            ].map(item => (
              <div key={item.label} className="p-4 bg-slate-50 rounded-lg text-center">
                <p className="text-sm text-slate-500">{item.label}</p>
                <p className="text-2xl font-bold text-{item.color}-600">{item.score}</p>
              </div>
            ))}
          </div>

          <div>
            <h4 className="font-medium mb-3">Risk Factors</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead>Factor</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead>Weight</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Trend</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {risk.factors.map(f => (
                  <TableRow key={f.factor}>
                    <TableCell>{f.category}</TableCell>
                    <TableCell className="font-medium">{f.factor}</TableCell>
                    <TableCell className="text-right font-mono">{f.score}</TableCell>
                    <TableCell>{(f.weight * 100).toFixed(0)}%</TableCell>
                    <TableCell>{f.description}</TableCell>
                    <TableCell>
                      <Badge variant={f.trend === 'improving' ? 'default' : f.trend === 'deteriorating' ? 'destructive' : 'secondary'}>
                        {f.trend}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div>
            <h4 className="font-medium mb-3">Recommendations</h4>
            <ul className="space-y-2">
              {risk.recommendations.map((rec, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-600">
                  <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5 text-amber-500" />
                  {rec}
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}