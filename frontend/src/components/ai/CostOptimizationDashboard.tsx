'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { apiGet, apiPost } from '@/lib/api';
import { DollarSign, TrendingDown, TrendingUp, Package, Truck, FileText, Zap, Shield, Search, Download, RefreshCw, AlertTriangle, Lightbulb, Calculator, PieChart, BarChart2, ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SpendAnalysis {
  total_spend: number;
  currency: string;
  by_category: CategorySpend[];
  by_supplier: SupplierSpend[];
  by_month: MonthlySpend[];
  top_cost_drivers: CostDriver[];
  savings_opportunities: SavingsOpportunity[];
}

interface CategorySpend {
  category_id: string;
  category_name: string;
  spend: number;
  percentage: number;
  order_count: number;
  supplier_count: number;
  avg_order_value: number;
}

interface SupplierSpend {
  supplier_id: string;
  supplier_name: string;
  spend: number;
  percentage: number;
  order_count: number;
  product_count: number;
  avg_lead_time: number;
  on_time_rate: number;
}

interface MonthlySpend {
  month: string;
  spend: number;
  order_count: number;
  invoice_count: number;
}

interface CostDriver {
  driver: string;
  impact: number;
  description: string;
  trend: 'increasing' | 'decreasing' | 'stable';
}

interface SavingsOpportunity {
  id: string;
  type: 'volume_discount' | 'supplier_consolidation' | 'substitution' | 'spec_optimization' | 'payment_terms' | 'demand_management';
  title: string;
  description: string;
  estimated_annual_savings: number;
  currency: string;
  confidence: number;
  effort: 'low' | 'medium' | 'high';
  timeline: string;
  affected_products: string[];
  affected_suppliers: string[];
  implementation_steps: string[];
  risks: string[];
}

interface SubstitutionOpportunity {
  product_id: string;
  product_name: string;
  current_supplier_id: string;
  current_supplier_name: string;
  current_price: number;
  current_currency: string;
  alternatives: SubstitutionAlternative[];
  total_annual_savings: number;
  risk_assessment: SubstitutionRisk;
}

interface SubstitutionAlternative {
  supplier_id: string;
  supplier_name: string;
  product_id: string;
  product_name: string;
  price: number;
  currency: string;
  price_difference_pct: number;
  quality_score: number;
  lead_time_days: number;
  moq: number;
  certifications: string[];
  compatibility_score: number;
  specifications_match: SpecificationMatch[];
}

interface SpecificationMatch {
  spec_name: string;
  current_value: string;
  alternative_value: string;
  match: boolean;
  critical: boolean;
}

interface SubstitutionRisk {
  level: 'low' | 'medium' | 'high';
  factors: string[];
  mitigation: string[];
}

interface VolumeDiscountOpportunity {
  supplier_id: string;
  supplier_name: string;
  product_id: string;
  product_name: string;
  current_volume: number;
  current_price: number;
  current_spend: number;
  tiers: VolumeDiscountTier[];
  recommended_tier: VolumeDiscountTier;
  estimated_annual_savings: number;
  additional_volume_needed: number;
}

interface VolumeDiscountTier {
  min_quantity: number;
  max_quantity: number | null;
  unit_price: number;
  discount_pct: number;
}

interface PaymentTermsOpportunity {
  supplier_id: string;
  supplier_name: string;
  current_terms: string;
  current_dpo: number;
  proposed_terms: string;
  proposed_dpo: number;
  cash_flow_impact: number;
  annual_interest_savings: number;
  supplier_acceptance_probability: number;
  negotiation_points: string[];
}

const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

const typeIcon = (type: string) => {
  switch (type) {
    case 'volume_discount': return <Package className="h-4 w-4" />;
    case 'supplier_consolidation': return <Shield className="h-4 w-4" />;
    case 'substitution': return <ArrowRight className="h-4 w-4" />;
    case 'spec_optimization': return <Calculator className="h-4 w-4" />;
    case 'payment_terms': return <DollarSign className="h-4 w-4" />;
    case 'demand_management': return <TrendingDown className="h-4 w-4" />;
    default: return <Lightbulb className="h-4 w-4" />;
  }
};

const typeLabel = (type: string) => {
  switch (type) {
    case 'volume_discount': return 'Volume Discount';
    case 'supplier_consolidation': return 'Supplier Consolidation';
    case 'substitution': return 'Product Substitution';
    case 'spec_optimization': return 'Spec Optimization';
    case 'payment_terms': return 'Payment Terms';
    case 'demand_management': return 'Demand Management';
    default: return type;
  }
};

const effortColor = (effort: string) => {
  switch (effort) {
    case 'low': return 'bg-emerald-100 text-emerald-700';
    case 'medium': return 'bg-amber-100 text-amber-700';
    case 'high': return 'bg-red-100 text-red-700';
    default: return 'bg-slate-100 text-slate-700';
  }
};

const riskColor = (level: string) => {
  switch (level) {
    case 'high': return 'text-red-600';
    case 'medium': return 'text-amber-600';
    case 'low': return 'text-emerald-600';
    default: return 'text-slate-500';
  }
};

export function CostOptimizationDashboard() {
  const [activeTab, setActiveTab] = useState<'overview' | 'opportunities' | 'substitution' | 'volume' | 'payment' | 'specs'>('overview');
  const [loading, setLoading] = useState(false);
  const [spendAnalysis, setSpendAnalysis] = useState<SpendAnalysis | null>(null);
  const [savingsOpportunities, setSavingsOpportunities] = useState<SavingsOpportunity[]>([]);
  const [substitutionOpportunities, setSubstitutionOpportunities] = useState<SubstitutionOpportunity[]>([]);
  const [volumeDiscounts, setVolumeDiscounts] = useState<VolumeDiscountOpportunity[]>([]);
  const [paymentTerms, setPaymentTerms] = useState<PaymentTermsOpportunity[]>([]);
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOpportunity, setSelectedOpportunity] = useState<SavingsOpportunity | null>(null);
  const [selectedSubstitution, setSelectedSubstitution] = useState<SubstitutionOpportunity | null>(null);

  useEffect(() => {
    loadData();
  }, [activeTab]);

  const loadData = async () => {
    setLoading(true);
    try {
      // Mock data for demonstration
      await new Promise(resolve => setTimeout(resolve, 500));

      const mockSpendAnalysis: SpendAnalysis = {
        total_spend: 125000000,
        currency: 'INR',
        by_category: [
          { category_id: 'cat_1', category_name: 'Raw Materials', spend: 52000000, percentage: 41.6, order_count: 245, supplier_count: 12, avg_order_value: 212244 },
          { category_id: 'cat_2', category_name: 'Machinery & Equipment', spend: 31000000, percentage: 24.8, order_count: 89, supplier_count: 8, avg_order_value: 348314 },
          { category_id: 'cat_3', category_name: 'MRO Supplies', spend: 18500000, percentage: 14.8, order_count: 567, supplier_count: 24, avg_order_value: 32627 },
          { category_id: 'cat_4', category_name: 'Electronics', spend: 12500000, percentage: 10.0, order_count: 134, supplier_count: 6, avg_order_value: 93283 },
          { category_id: 'cat_5', category_name: 'Packaging', spend: 11000000, percentage: 8.8, order_count: 234, supplier_count: 15, avg_order_value: 47008 },
        ],
        by_supplier: [
          { supplier_id: 'sup_1', supplier_name: 'Global Steel Industries', spend: 28500000, percentage: 22.8, order_count: 67, product_count: 12, avg_lead_time: 21, on_time_rate: 0.78 },
          { supplier_id: 'sup_2', supplier_name: 'Precision Hydraulics Ltd', spend: 18200000, percentage: 14.6, order_count: 45, product_count: 8, avg_lead_time: 14, on_time_rate: 0.96 },
          { supplier_id: 'sup_3', supplier_name: 'ElectroTech Components', spend: 12500000, percentage: 10.0, order_count: 89, product_count: 15, avg_lead_time: 10, on_time_rate: 0.92 },
          { supplier_id: 'sup_4', supplier_name: 'Packaging Solutions Inc', spend: 9800000, percentage: 7.8, order_count: 156, product_count: 24, avg_lead_time: 7, on_time_rate: 0.89 },
          { supplier_id: 'sup_5', supplier_name: 'Chemical Supply Co', spend: 7600000, percentage: 6.1, order_count: 34, product_count: 6, avg_lead_time: 28, on_time_rate: 0.82 },
        ],
        by_month: [
          { month: '2026-01', spend: 9800000, order_count: 124, invoice_count: 118 },
          { month: '2026-02', spend: 10200000, order_count: 131, invoice_count: 125 },
          { month: '2026-03', spend: 11500000, order_count: 145, invoice_count: 138 },
          { month: '2026-04', spend: 10800000, order_count: 138, invoice_count: 132 },
          { month: '2026-05', spend: 12100000, order_count: 152, invoice_count: 146 },
          { month: '2026-06', spend: 11800000, order_count: 149, invoice_count: 142 },
          { month: '2026-07', spend: 13200000, order_count: 161, invoice_count: 154 },
          { month: '2026-08', spend: 12500000, order_count: 155, invoice_count: 149 },
          { month: '2026-09', spend: 11900000, order_count: 148, invoice_count: 141 },
          { month: '2026-10', spend: 13800000, order_count: 167, invoice_count: 159 },
          { month: '2026-11', spend: 14200000, order_count: 172, invoice_count: 165 },
        ],
        top_cost_drivers: [
          { driver: 'Supplier Concentration', impact: 22.8, description: 'Top supplier (Global Steel) accounts for 22.8% of total spend', trend: 'stable' },
          { driver: 'Category Concentration', impact: 41.6, description: 'Raw Materials category represents 41.6% of spend', trend: 'increasing' },
          { driver: 'Tail Spend Fragmentation', impact: 18.5, description: '18.5% of spend across 35+ small suppliers', trend: 'increasing' },
        ],
        savings_opportunities: [],
      };

      setSpendAnalysis(mockSpendAnalysis);

      const mockOpportunities: SavingsOpportunity[] = [
        {
          id: 'vol_1',
          type: 'volume_discount',
          title: 'Volume Discount: Steel Pipe from Global Steel',
          description: 'Increase order volume by 400 units to reach next price tier (20% discount)',
          estimated_annual_savings: 8400000,
          currency: 'INR',
          confidence: 0.85,
          effort: 'low',
          timeline: '1-2 months',
          affected_products: ['prod_1'],
          affected_suppliers: ['sup_1'],
          implementation_steps: [
            'Analyze demand forecast to justify volume increase',
            'Negotiate volume commitment with supplier',
            'Update purchase order quantities',
            'Monitor delivery performance at higher volumes',
          ],
          risks: [
            'Demand may not materialize',
            'Inventory carrying costs may increase',
            'Supplier capacity constraints',
          ],
        },
        {
          id: 'vol_2',
          type: 'volume_discount',
          title: 'Volume Discount: Hydraulic Pumps from Precision Hydraulics',
          description: 'Consolidate quarterly orders into semi-annual for 15% volume discount',
          estimated_annual_savings: 3200000,
          currency: 'INR',
          confidence: 0.75,
          effort: 'medium',
          timeline: '2-3 months',
          affected_products: ['prod_2', 'prod_3'],
          affected_suppliers: ['sup_2'],
          implementation_steps: [
            'Review inventory policy for hydraulic pumps',
            'Negotiate blanket PO with semi-annual releases',
            'Adjust safety stock levels',
            'Set up automated release schedule',
          ],
          risks: [
            'Longer lead time for releases',
            'Capital tied up in inventory',
          ],
        },
        {
          id: 'cons_1',
          type: 'supplier_consolidation',
          title: 'Consolidate MRO Tail Spend Suppliers',
          description: '15 suppliers account for 8.2% of spend. Consolidate to 3 preferred vendors.',
          estimated_annual_savings: 2100000,
          currency: 'INR',
          confidence: 0.7,
          effort: 'medium',
          timeline: '3-6 months',
          affected_products: [],
          affected_suppliers: ['sup_6', 'sup_7', 'sup_8', 'sup_9', 'sup_10', 'sup_11', 'sup_12', 'sup_13', 'sup_14', 'sup_15', 'sup_16', 'sup_17', 'sup_18', 'sup_18', 'sup_20'],
          implementation_steps: [
            'Identify preferred suppliers for each MRO category',
            'Run mini-RFQs for consolidated volumes',
            'Negotiate master agreements with volume pricing',
            'Phase out small suppliers over 6 months',
            'Update approved supplier lists in system',
          ],
          risks: [
            'Loss of supplier diversity',
            'Single point of failure risk',
            'Transition disruption',
          ],
        },
        {
          id: 'sub_1',
          type: 'substitution',
          title: 'Substitution: Industrial Bearings - SKF to NSK',
          description: 'NSK offers 18% lower price with equivalent specifications and quality certifications',
          estimated_annual_savings: 4500000,
          currency: 'INR',
          confidence: 0.65,
          effort: 'high',
          timeline: '6-12 months',
          affected_products: ['prod_4'],
          affected_suppliers: ['sup_3'],
          implementation_steps: [
            'Detailed specification comparison',
            'Request samples from NSK',
            'Conduct quality testing and validation',
            'Qualify NSK as approved supplier',
            'Negotiate commercial terms',
            'Plan phased transition over 6 months',
          ],
          risks: [
            'Quality differences in extreme conditions',
            'Specification mismatches on tolerances',
            'Existing supplier relationship impact',
            'Qualification time and cost (~₹500K)',
          ],
        },
        {
          id: 'terms_1',
          type: 'payment_terms',
          title: 'Extend Payment Terms: Global Steel Industries',
          description: 'Extend from Net 30 to Net 60 based on ₹2.85Cr annual spend',
          estimated_annual_savings: 1240000,
          currency: 'INR',
          confidence: 0.6,
          effort: 'low',
          timeline: '1-2 months',
          affected_products: [],
          affected_suppliers: ['sup_1'],
          implementation_steps: [
            'Analyze supplier financial health',
            'Prepare business case for terms extension',
            'Negotiate with supplier account manager',
            'Update contract and PO terms',
            'Monitor supplier relationship metrics',
          ],
          risks: [
            'Supplier may request price increase',
            'Strained supplier relationship',
            'Supply priority may decrease',
          ],
        },
        {
          id: 'spec_1',
          type: 'spec_optimization',
          title: 'Spec Optimization: Hydraulic Pump Tolerances',
          description: 'Relax surface finish from Ra 0.8 to Ra 1.6 - saves 12% with minimal performance impact',
          estimated_annual_savings: 1800000,
          currency: 'INR',
          confidence: 0.7,
          effort: 'medium',
          timeline: '3-4 months',
          affected_products: ['prod_2'],
          affected_suppliers: ['sup_2'],
          implementation_steps: [
            'Engineering review of tolerance requirements',
            'Supplier consultation on manufacturability',
            'Prototype testing with relaxed specs',
            'Update technical drawings and BOM',
            'Qualify first article with new specs',
          ],
          risks: [
            'Potential wear increase in high-cycle applications',
            'Customer specification compliance',
            'Re-validation required for certified products',
          ],
        },
      ];

      setSavingsOpportunities(mockOpportunities);

      const mockSubstitutions: SubstitutionOpportunity[] = [
        {
          product_id: 'prod_4',
          product_name: 'Deep Groove Ball Bearing 6205',
          current_supplier_id: 'sup_3',
          current_supplier_name: 'SKF Bearings',
          current_price: 850,
          current_currency: 'INR',
          alternatives: [
            {
              supplier_id: 'sup_alt_1',
              supplier_name: 'NSK Bearings',
              product_id: 'prod_4_alt',
              product_name: 'Deep Groove Ball Bearing 6205',
              price: 695,
              currency: 'INR',
              price_difference_pct: 18.2,
              quality_score: 0.92,
              lead_time_days: 14,
              moq: 100,
              certifications: ['ISO 9001', 'ISO 14001', 'IATF 16949'],
              compatibility_score: 0.95,
              specifications_match: [
                { spec_name: 'Inner Diameter', current_value: '25mm', alternative_value: '25mm', match: true, critical: true },
                { spec_name: 'Outer Diameter', current_value: '52mm', alternative_value: '52mm', match: true, critical: true },
                { spec_name: 'Width', current_value: '15mm', alternative_value: '15mm', match: true, critical: true },
                { spec_name: 'Dynamic Load Rating', current_value: '14.8 kN', alternative_value: '14.0 kN', match: false, critical: true },
                { spec_name: 'Static Load Rating', current_value: '7.85 kN', alternative_value: '7.85 kN', match: true, critical: true },
                { spec_name: 'Max Speed', current_value: '13,000 rpm', alternative_value: '12,000 rpm', match: false, critical: false },
              ],
            },
            {
              supplier_id: 'sup_alt_2',
              supplier_name: 'NTN Bearings',
              product_id: 'prod_4_alt2',
              product_name: 'Deep Groove Ball Bearing 6205',
              price: 720,
              currency: 'INR',
              price_difference_pct: 15.3,
              quality_score: 0.88,
              lead_time_days: 21,
              moq: 50,
              certifications: ['ISO 9001', 'ISO 14001'],
              compatibility_score: 0.90,
              specifications_match: [
                { spec_name: 'Inner Diameter', current_value: '25mm', alternative_value: '25mm', match: true, critical: true },
                { spec_name: 'Outer Diameter', current_value: '52mm', alternative_value: '52mm', match: true, critical: true },
                { spec_name: 'Dynamic Load Rating', current_value: '14.8 kN', alternative_value: '14.5 kN', match: false, critical: true },
              ],
            },
          ],
          total_annual_savings: 4500000,
          risk_assessment: {
            level: 'medium',
            factors: ['5% lower dynamic load rating on best alternative', 'Max speed 8% lower'],
            mitigation: ['Validate in application testing', 'Maintain safety stock during transition', 'Negotiate warranty terms'],
          },
        },
      ];

      setSubstitutionOpportunities(mockSubstitutions);

      const mockVolumeDiscounts: VolumeDiscountOpportunity[] = [
        {
          supplier_id: 'sup_1',
          supplier_name: 'Global Steel Industries',
          product_id: 'prod_1',
          product_name: 'Steel Pipe 2" Schedule 40',
          current_volume: 1200,
          current_price: 4200,
          current_spend: 5040000,
          tiers: [
            { min_quantity: 0, max_quantity: 500, unit_price: 4500, discount_pct: 0 },
            { min_quantity: 501, max_quantity: 2000, unit_price: 4200, discount_pct: 6.7 },
            { min_quantity: 2001, max_quantity: 5000, unit_price: 3800, discount_pct: 15.6 },
            { min_quantity: 5001, max_quantity: null, unit_price: 3500, discount_pct: 22.2 },
          ],
          recommended_tier: { min_quantity: 2001, max_quantity: 5000, unit_price: 3800, discount_pct: 15.6 },
          estimated_annual_savings: 840000,
          additional_volume_needed: 801,
        },
      ];

      setVolumeDiscounts(mockVolumeDiscounts);

      const mockPaymentTerms: PaymentTermsOpportunity[] = [
        {
          supplier_id: 'sup_1',
          supplier_name: 'Global Steel Industries',
          current_terms: 'Net 30',
          current_dpo: 30,
          proposed_terms: 'Net 60',
          proposed_dpo: 60,
          cash_flow_impact: 4680000,
          annual_interest_savings: 1240000,
          supplier_acceptance_probability: 0.6,
          negotiation_points: [
            '₹2.85Cr annual spend justifies better terms',
            'Long-term partnership (5+ years)',
            'Volume commitment for 2 years',
            'Early payment discount option (2% 10/Net 60)',
          ],
        },
        {
          supplier_id: 'sup_2',
          supplier_name: 'Precision Hydraulics Ltd',
          current_terms: 'Net 45',
          current_dpo: 45,
          proposed_terms: 'Net 60',
          proposed_dpo: 60,
          cash_flow_impact: 2980000,
          annual_interest_savings: 790000,
          supplier_acceptance_probability: 0.75,
          negotiation_points: [
            '₹1.82Cr annual spend',
            '96% on-time delivery rate',
            'Strategic supplier for hydraulic systems',
          ],
        },
      ];

      setPaymentTerms(mockPaymentTerms);
    } catch (error) {
      console.error('Failed to load cost optimization data:', error);
    } finally {
      setLoading(false);
    }
  };

  const totalSavings = savingsOpportunities.reduce((sum, o) => sum + o.estimated_annual_savings, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Cost Optimization</h1>
          <p className="text-slate-500">AI-powered spend analysis & savings identification</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={loadData} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button>
            <Download className="h-4 w-4 mr-2" /> Export Report
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      {spendAnalysis && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-500">Total Annual Spend</p>
                  <p className="text-2xl font-bold text-slate-900">{inr(spendAnalysis.total_spend)}</p>
                </div>
                <div className="p-3 bg-violet-100 rounded-full">
                  <DollarSign className="h-6 w-6 text-violet-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-500">Identified Savings</p>
                  <p className="text-2xl font-bold text-emerald-600">{inr(totalSavings)}</p>
                </div>
                <div className="p-3 bg-emerald-100 rounded-full">
                  <TrendingDown className="h-6 w-6 text-emerald-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-500">Savings % of Spend</p>
                  <p className="text-2xl font-bold text-slate-900">{(totalSavings / spendAnalysis.total_spend * 100).toFixed(1)}%</p>
                </div>
                <div className="p-3 bg-amber-100 rounded-full">
                  <Calculator className="h-6 w-6 text-amber-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-500">Opportunities Found</p>
                  <p className="text-2xl font-bold text-slate-900">{savingsOpportunities.length}</p>
                </div>
                <div className="p-3 bg-blue-100 rounded-full">
                  <Lightbulb className="h-6 w-6 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-500">Quick Wins (Low Effort)</p>
                  <p className="text-2xl font-bold text-slate-900">
                    {savingsOpportunities.filter(o => o.effort === 'low').length}
                  </p>
                </div>
                <div className="p-3 bg-emerald-100 rounded-full">
                  <Zap className="h-6 w-6 text-emerald-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-6">
          <TabsTrigger value="overview"><PieChart className="h-4 w-4 mr-2" /> Overview</TabsTrigger>
          <TabsTrigger value="opportunities"><Lightbulb className="h-4 w-4 mr-2" /> Opportunities</TabsTrigger>
          <TabsTrigger value="substitution"><ArrowRight className="h-4 w-4 mr-2" /> Substitution</TabsTrigger>
          <TabsTrigger value="volume"><Package className="h-4 w-4 mr-2" /> Volume Discounts</TabsTrigger>
          <TabsTrigger value="payment"><DollarSign className="h-4 w-4 mr-2" /> Payment Terms</TabsTrigger>
          <TabsTrigger value="specs"><Calculator className="h-4 w-4 mr-2" /> Spec Optimization</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          {spendAnalysis && (
            <>
              {/* Spend by Category */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Spend by Category</CardTitle>
                  <Badge variant="outline">{spendAnalysis.by_category.length} categories</Badge>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Category</TableHead>
                          <TableHead className="text-right">Spend</TableHead>
                          <TableHead className="text-right">% of Total</TableHead>
                          <TableHead className="text-right">Orders</TableHead>
                          <TableHead className="text-right">Suppliers</TableHead>
                          <TableHead className="text-right">Avg Order</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {spendAnalysis.by_category.map(cat => (
                          <TableRow key={cat.category_id}>
                            <TableCell className="font-medium">{cat.category_name}</TableCell>
                            <TableCell className="text-right font-mono">{inr(cat.spend)}</TableCell>
                            <TableCell className="text-right">{cat.percentage.toFixed(1)}%</TableCell>
                            <TableCell className="text-right">{cat.order_count}</TableCell>
                            <TableCell className="text-right">{cat.supplier_count}</TableCell>
                            <TableCell className="text-right font-mono">{inr(cat.avg_order_value)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>

              {/* Top Cost Drivers */}
              <Card>
                <CardHeader>
                  <CardTitle>Top Cost Drivers</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {spendAnalysis.top_cost_drivers.map((driver, i) => (
                      <div key={i} className="flex items-center gap-4 p-3 bg-slate-50 rounded-lg">
                        <div className="w-8 h-8 rounded-full bg-violet-100 flex items-center justify-center text-violet-600 font-bold">
                          {i + 1}
                        </div>
                        <div className="flex-1">
                          <p className="font-medium">{driver.driver}</p>
                          <p className="text-sm text-slate-500">{driver.description}</p>
                        </div>
                        <Badge variant={driver.trend === 'increasing' ? 'destructive' : driver.trend === 'decreasing' ? 'default' : 'secondary'}>
                          {driver.trend}
                        </Badge>
                        <div className="text-right ml-auto">
                          <p className="text-2xl font-bold text-slate-900">{driver.impact.toFixed(1)}%</p>
                          <p className="text-xs text-slate-500">Impact</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Monthly Spend Trend */}
              <Card>
                <CardHeader>
                  <CardTitle>Monthly Spend Trend</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64 relative">
                    <svg className="w-full h-full" viewBox="0 0 800 300" preserveAspectRatio="none">
                      {/* Area */}
                      <path
                        d={[
                          ...spendAnalysis.by_month.map((m, i) => {
                            const x = (i / (spendAnalysis.by_month.length - 1)) * 780 + 10;
                            const y = 280 - (m.spend / Math.max(...spendAnalysis.by_month.map(m => m.spend))) * 250;
                            return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
                          }),
                          'L 790 290',
                          'L 10 290',
                          'Z'
                        ].join(' ')}
                        fill="#6366f1"
                        fillOpacity="0.1"
                      />
                      {/* Line */}
                      <path
                        d={spendAnalysis.by_month.map((m, i) => {
                          const x = (i / (spendAnalysis.by_month.length - 1)) * 780 + 10;
                          const y = 280 - (m.spend / Math.max(...spendAnalysis.by_month.map(m => m.spend))) * 250;
                          return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
                        }).join(' ')}
                        stroke="#6366f1"
                        strokeWidth="2"
                        fill="none"
                      />
                      {/* Points */}
                      {spendAnalysis.by_month.map((m, i) => (
                        <circle
                          key={i}
                          cx={(i / (spendAnalysis.by_month.length - 1)) * 780 + 10}
                          cy={280 - (m.spend / Math.max(...spendAnalysis.by_month.map(m => m.spend))) * 250}
                          r="4"
                          fill="#6366f1"
                        />
                      ))}
                    </svg>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* Opportunities Tab */}
        <TabsContent value="opportunities" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search opportunities..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Select value={''} onValueChange={() => {}} placeholder="Filter by type" className="w-48">
              <SelectTrigger><SelectValue placeholder="All Types" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="volume_discount">Volume Discount</SelectItem>
                <SelectItem value="supplier_consolidation">Supplier Consolidation</SelectItem>
                <SelectItem value="substitution">Substitution</SelectItem>
                <SelectItem value="spec_optimization">Spec Optimization</SelectItem>
                <SelectItem value="payment_terms">Payment Terms</SelectItem>
                <SelectItem value="demand_management">Demand Management</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            {savingsOpportunities
              .filter(o => o.title.toLowerCase().includes(searchQuery.toLowerCase()))
              .map(opp => (
                <OpportunityCard key={opp.id} opportunity={opp} onViewDetails={() => setSelectedOpportunity(opp)} />
              ))}
          </div>

          {selectedOpportunity && (
            <OpportunityDetail opportunity={selectedOpportunity} onClose={() => setSelectedOpportunity(null)} />
          )}
        </TabsContent>

        {/* Substitution Tab */}
        <TabsContent value="substitution" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search products..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
          </div>

          <div className="space-y-3">
            {substitutionOpportunities
              .filter(s => s.product_name.toLowerCase().includes(searchQuery.toLowerCase()))
              .map(sub => (
                <SubstitutionCard key={sub.product_id} substitution={sub} onViewDetails={() => setSelectedSubstitution(sub)} />
              ))}
          </div>

          {selectedSubstitution && (
            <SubstitutionDetail substitution={selectedSubstitution} onClose={() => setSelectedSubstitution(null)} />
          )}
        </TabsContent>

        {/* Volume Discounts Tab */}
        <TabsContent value="volume" className="space-y-4">
          <div className="space-y-3">
            {volumeDiscounts.map(vd => (
              <VolumeDiscountCard key={`${vd.supplier_id}-${vd.product_id}`} discount={vd} />
            ))}
          </div>
        </TabsContent>

        {/* Payment Terms Tab */}
        <TabsContent value="payment" className="space-y-4">
          <div className="space-y-3">
            {paymentTerms.map(pt => (
              <PaymentTermsCard key={pt.supplier_id} terms={pt} />
            ))}
          </div>
        </TabsContent>

        {/* Spec Optimization Tab */}
        <TabsContent value="specs" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Specification Optimization Opportunities</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-slate-500 mb-4">Analyze product specifications for over-engineering and cost reduction opportunities.</p>
              <Button onClick={() => alert('Spec optimization analysis would run here')}>
                <Calculator className="h-4 w-4 mr-2" /> Run Spec Analysis
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function OpportunityCard({ opportunity, onViewDetails }: { opportunity: SavingsOpportunity; onViewDetails: () => void }) {
  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              {typeIcon(opportunity.type)}
              <Badge variant="outline" className="text-xs">{typeLabel(opportunity.type)}</Badge>
              <Badge variant={effortColor(opportunity.effort).replace('bg-', 'bg-').replace('text-', 'text-')} className="text-xs capitalize">{opportunity.effort} effort</Badge>
              <Badge variant={opportunity.confidence > 0.8 ? 'default' : opportunity.confidence > 0.6 ? 'secondary' : 'outline'} className="text-xs">
                {(opportunity.confidence * 100).toFixed(0)}% confidence
              </Badge>
            </div>
            <h4 className="font-medium text-slate-900 mb-1">{opportunity.title}</h4>
            <p className="text-sm text-slate-500 mb-2">{opportunity.description}</p>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="secondary">Timeline: {opportunity.timeline}</Badge>
              <Badge variant="outline">{opportunity.affected_suppliers.length} suppliers</Badge>
              <Badge variant="outline">{opportunity.affected_products.length} products</Badge>
            </div>
          </div>
          <div className="text-right flex-shrink-0 ml-4">
            <p className="text-2xl font-bold text-emerald-600">{inr(opportunity.estimated_annual_savings)}</p>
            <p className="text-sm text-slate-500">Annual Savings</p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 mt-4 pt-4 border-t">
          <Button variant="outline" size="sm" onClick={onViewDetails}>View Details</Button>
          <Button size="sm"><Zap className="h-3.5 w-3.5 mr-1" /> Implement</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function OpportunityDetail({ opportunity, onClose }: { opportunity: SavingsOpportunity; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>{opportunity.title}</CardTitle>
            <p className="text-sm text-slate-500">{typeLabel(opportunity.type)} • {opportunity.effort} effort</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="p-4 bg-emerald-50 rounded-lg text-center border border-emerald-200">
              <p className="text-sm text-emerald-600">Estimated Annual Savings</p>
              <p className="text-3xl font-bold text-emerald-800">{inr(opportunity.estimated_annual_savings)}</p>
            </div>
            <div className="p-4 bg-violet-50 rounded-lg text-center border border-violet-200">
              <p className="text-sm text-violet-600">Confidence</p>
              <p className="text-3xl font-bold text-violet-800">{(opportunity.confidence * 100).toFixed(0)}%</p>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg text-center border border-amber-200">
              <p className="text-sm text-amber-600">Timeline</p>
              <p className="text-3xl font-bold text-amber-800">{opportunity.timeline}</p>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Description</h4>
            <p className="text-slate-600">{opportunity.description}</p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="font-medium mb-3">Implementation Steps</h4>
              <ol className="space-y-2">
                {opportunity.implementation_steps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-slate-600">
                    <span className="flex-shrink-0 w-5 h-5 rounded-full bg-violet-100 text-violet-600 flex items-center justify-center text-xs font-bold">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h4 className="font-medium mb-3">Risks & Mitigations</h4>
              <ul className="space-y-2">
                {opportunity.risks.map((risk, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-slate-600">
                    <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5 text-amber-500" />
                    {risk}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button><Zap className="h-4 w-4 mr-2" /> Start Implementation</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SubstitutionCard({ substitution, onViewDetails }: { substitution: SubstitutionOpportunity; onViewDetails: () => void }) {
  const bestAlt = substitution.alternatives[0];
  const savings = bestAlt ? substitution.current_price - bestAlt.price : 0;

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <h4 className="font-medium text-slate-900 mb-1">{substitution.product_name}</h4>
            <p className="text-sm text-slate-500 mb-2">Current: {substitution.current_supplier_name} @ {inr(substitution.current_price)}/unit</p>
            {bestAlt && (
              <div className="flex items-center gap-2 text-sm">
                <Badge variant="secondary">Best Alternative</Badge>
                <span className="font-medium text-emerald-600">{bestAlt.supplier_name}</span>
                <span className="text-slate-500">@</span>
                <span className="font-mono font-medium">{inr(bestAlt.price)}/unit</span>
                <Badge variant="default" className="text-emerald-600 bg-emerald-50 border-emerald-200">
                  {bestAlt.price_difference_pct.toFixed(1)}% cheaper
                </Badge>
                <Badge variant="outline" className="ml-2">Compatibility: {(bestAlt.compatibility_score * 100).toFixed(0)}%</Badge>
              </div>
            )}
            <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
              <span>Annual Savings: <span className="font-medium text-emerald-600">{inr(substitution.total_annual_savings)}</span></span>
              <Badge variant={riskColor(substitution.risk_assessment.level)}>{substitution.risk_assessment.level} risk</Badge>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onViewDetails}>Analyze</Button>
            <Button size="sm"><ArrowRight className="h-3.5 w-3.5 mr-1" /> Compare</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function SubstitutionDetail({ substitution, onClose }: { substitution: SubstitutionOpportunity; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle>{substitution.product_name}</CardTitle>
            <p className="text-sm text-slate-500">Current: {substitution.current_supplier_name} @ {inr(substitution.current_price)}/unit</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="p-4 bg-slate-50 rounded-lg text-center border border-slate-200">
              <p className="text-sm text-slate-500">Current Price</p>
              <p className="text-2xl font-bold text-slate-900">{inr(substitution.current_price)}</p>
              <p className="text-xs text-slate-500">{substitution.current_supplier_name}</p>
            </div>
            <div className="p-4 bg-emerald-50 rounded-lg text-center border border-emerald-200">
              <p className="text-sm text-emerald-600">Best Alternative</p>
              <p className="text-2xl font-bold text-emerald-800">{inr(substitution.alternatives[0]?.price || 0)}</p>
              <p className="text-xs text-emerald-600">{(substitution.alternatives[0]?.price_difference_pct || 0).toFixed(1)}% savings</p>
            </div>
            <div className="p-4 bg-violet-50 rounded-lg text-center border border-violet-200">
              <p className="text-sm text-violet-600">Annual Savings</p>
              <p className="text-2xl font-bold text-violet-800">{inr(substitution.total_annual_savings)}</p>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Alternative Suppliers</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Supplier</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Savings</TableHead>
                  <TableHead>Quality</TableHead>
                  <TableHead>Lead Time</TableHead>
                  <TableHead>MOQ</TableHead>
                  <TableHead>Compatibility</TableHead>
                  <TableHead>Risk</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {substitution.alternatives.map(alt => (
                  <TableRow key={alt.supplier_id}>
                    <TableCell className="font-medium">{alt.supplier_name}</TableCell>
                    <TableCell className="text-right font-mono">{inr(alt.price)}</TableCell>
                    <TableCell className="text-right text-emerald-600 font-medium">{alt.price_difference_pct.toFixed(1)}%</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <div className="w-16 h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500" style={{ width: `${alt.quality_score * 100}%` }} />
                        </div>
                        <span className="text-sm">{(alt.quality_score * 100).toFixed(0)}%</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">{alt.lead_time_days}d</TableCell>
                    <TableCell className="text-right">{alt.moq}</TableCell>
                    <TableCell>
                      <Badge variant={alt.compatibility_score > 0.9 ? 'default' : alt.compatibility_score > 0.8 ? 'secondary' : 'outline'}>
                        {(alt.compatibility_score * 100).toFixed(0)}%
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={riskColor(substitution.risk_assessment.level)}>
                        {substitution.risk_assessment.level}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div>
            <h4 className="font-medium mb-3">Specification Comparison (Best Alternative)</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Specification</TableHead>
                  <TableHead>Current (SKF)</TableHead>
                  <TableHead>Alternative (NSK)</TableHead>
                  <TableHead>Match</TableHead>
                  <TableHead>Critical</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {substitution.alternatives[0]?.specifications_match.map(spec => (
                  <TableRow key={spec.spec_name} className={!spec.match && spec.critical ? 'bg-red-50' : ''}>
                    <TableCell className="font-medium">{spec.spec_name}</TableCell>
                    <TableCell className="font-mono">{spec.current_value}</TableCell>
                    <TableCell className="font-mono">{spec.alternative_value}</TableCell>
                    <TableCell>
                      <Badge variant={spec.match ? 'default' : 'destructive'}>
                        {spec.match ? '✓ Match' : '✗ Mismatch'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {spec.critical ? (
                        <Badge variant="destructive">Critical</Badge>
                      ) : (
                        <Badge variant="secondary">Standard</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div>
            <h4 className="font-medium mb-3">Risk Assessment</h4>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="p-4 bg-slate-50 rounded-lg">
                <h5 className="font-medium mb-2">Risk Factors</h5>
                <ul className="space-y-1 text-sm text-slate-600">
                  {substitution.risk_assessment.factors.map((f, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5 text-amber-500" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="p-4 bg-emerald-50 rounded-lg">
                <h5 className="font-medium mb-2 text-emerald-800">Mitigation Strategies</h5>
                <ul className="space-y-1 text-sm text-emerald-700">
                  {substitution.risk_assessment.mitigation.map((m, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <ChevronDown className="h-4 w-4 flex-shrink-0 mt-0.5 text-emerald-600" />
                      {m}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function VolumeDiscountCard({ discount }: { discount: VolumeDiscountOpportunity }) {
  const currentTier = discount.tiers.find(t => discount.current_volume >= t.min_quantity && (!t.max_quantity || discount.current_volume <= t.max_quantity));
  const nextTier = discount.tiers.find(t => t.min_quantity > discount.current_volume);

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h4 className="font-medium text-slate-900">{discount.product_name}</h4>
            <p className="text-sm text-slate-500">{discount.supplier_name}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-emerald-600">{inr(discount.estimated_annual_savings)}</p>
            <p className="text-sm text-slate-500">Annual Savings</p>
          </div>
        </div>

        <div className="overflow-x-auto mb-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tier</TableHead>
                <TableHead className="text-right">Min Qty</TableHead>
                <TableHead className="text-right">Max Qty</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Discount</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {discount.tiers.map((tier, i) => (
                <TableRow key={i} className={tier === currentTier ? 'bg-violet-50' : tier === nextTier ? 'bg-emerald-50' : ''}>
                  <TableCell className="font-medium">{i === 0 ? 'Base' : `Tier ${i}`} {tier === currentTier && <Badge variant="default" className="ml-1 text-xs">Current</Badge>} {tier === nextTier && <Badge variant="success" className="ml-1 text-xs">Recommended</Badge>}</TableCell>
                  <TableCell className="text-right font-mono">{tier.min_quantity.toLocaleString()}</TableCell>
                  <TableCell className="text-right font-mono">{tier.max_quantity ? tier.max_quantity.toLocaleString() : '∞'}</TableCell>
                  <TableCell className="text-right font-mono">{inr(tier.unit_price)}</TableCell>
                  <TableCell className="text-right font-medium">{tier.discount_pct.toFixed(1)}%</TableCell>
                  <TableCell>
                    {tier === currentTier ? <Badge variant="default">Current</Badge> : tier === nextTier ? <Badge variant="success">Next Target</Badge> : <Badge variant="outline">Available</Badge>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {nextTier && (
          <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
            <p className="text-sm font-medium text-emerald-800">
              Order <strong>{nextTier.min_quantity - discount.current_volume} more units</strong> to reach next tier ({nextTier.discount_pct.toFixed(1)}% discount)
            </p>
            <p className="text-xs text-emerald-600 mt-1">Estimated annual savings: {inr(discount.estimated_annual_savings)}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function PaymentTermsCard({ terms }: { terms: PaymentTermsOpportunity }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h4 className="font-medium text-slate-900">{terms.supplier_name}</h4>
            <p className="text-sm text-slate-500">Current: {terms.current_terms} • Proposed: {terms.proposed_terms}</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-emerald-600">{inr(terms.annual_interest_savings)}</p>
            <p className="text-sm text-slate-500">Interest Savings</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-4">
          <div className="p-3 bg-slate-50 rounded-lg">
            <p className="text-sm text-slate-500">Current DPO</p>
            <p className="text-2xl font-bold text-slate-900">{terms.current_dpo} days</p>
          </div>
          <div className="p-3 bg-violet-50 rounded-lg">
            <p className="text-sm text-violet-600">Proposed DPO</p>
            <p className="text-2xl font-bold text-violet-800">{terms.proposed_dpo} days</p>
          </div>
          <div className="p-3 bg-emerald-50 rounded-lg">
            <p className="text-sm text-emerald-600">Cash Flow Impact</p>
            <p className="text-2xl font-bold text-emerald-800">{inr(terms.cash_flow_impact)}</p>
          </div>
          <div className="p-3 bg-amber-50 rounded-lg">
            <p className="text-sm text-amber-600">Acceptance Probability</p>
            <p className="text-2xl font-bold text-amber-800">{(terms.supplier_acceptance_probability * 100).toFixed(0)}%</p>
          </div>
        </div>

        <div>
          <h5 className="font-medium mb-2">Negotiation Points</h5>
          <ul className="space-y-1 text-sm text-slate-600">
            {terms.negotiation_points.map((point, i) => (
              <li key={i} className="flex items-start gap-2">
                <ChevronDown className="h-4 w-4 flex-shrink-0 mt-0.5 text-violet-600" />
                {point}
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}