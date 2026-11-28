'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, ColumnDef } from '@/components/ui/data-table';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import {
  Plus, Search, Filter, ChevronDown, ChevronUp,
  DollarSign, CreditCard, FileText, RefreshCw, Eye,
  Edit, Trash2, Download, ArrowUpRight, ArrowDownRight,
  Percent as Percentage, Calculator, Shield, Users, Building2,
  Clock, CheckCircle, XCircle, AlertTriangle,
  BarChart, TrendingUp, Wallet
} from 'lucide-react';

const API_BASE = '/private/scf';

interface FactoringArrangement {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  buyerId: string;
  buyerName: string;
  factorId: string;
  factorName: string;
  type: 'recourse' | 'non_recourse' | 'spot' | 'whole_ledger' | 'selective';
  status: 'draft' | 'submitted' | 'approved' | 'funded' | 'repaid' | 'defaulted' | 'cancelled';
  invoiceAmount: number;
  advanceRate: number;
  advanceAmount: number;
  feeRate: number;
  feeAmount: number;
  reserveAmount: number;
  currency: string;
  dueDate: string;
  fundedAt?: string;
  repaidAt?: string;
  createdAt: string;
  updatedAt: string;
  organizationId: string;
  organizationName: string;
}

interface DiscountingOffer {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  supplierId: string;
  supplierName: string;
  buyerId: string;
  buyerName: string;
  type: 'buyer_initiated' | 'supplier_initiated' | 'automatic' | 'scheduled';
  status: 'draft' | 'offered' | 'accepted' | 'settled' | 'expired' | 'cancelled';
  invoiceAmount: number;
  discountRate: number;
  discountAmount: number;
  netAmount: number;
  daysEarly: number;
  offerDate: string;
  expiryDate: string;
  acceptedAt?: string;
  settledAt?: string;
  createdAt: string;
  updatedAt: string;
  organizationId: string;
  organizationName: string;
}

interface SCFProgram {
  id: string;
  name: string;
  description: string;
  buyerId: string;
  buyerName: string;
  organizationId: string;
  organizationName: string;
  status: 'draft' | 'active' | 'paused' | 'closed';
  startDate: string;
  endDate?: string;
  pricingModel: 'fixed_rate' | 'tiered' | 'dynamic' | 'cost_plus';
  baseRate: number;
  riskAppetite: 'conservative' | 'moderate' | 'aggressive';
  complianceRequirements: string[];
  suppliers: Array<{ id: string; name: string; creditLimit: number; status: string }>;
  funders: Array<{ id: string; name: string; type: string; allocation: number; isPrimary: boolean }>;
  createdAt: string;
  updatedAt: string;
}

interface CreditInsurance {
  id: string;
  policyNumber: string;
  insurerId: string;
  insurerName: string;
  buyerId: string;
  buyerName: string;
  organizationId: string;
  organizationName: string;
  coverageLimit: number;
  premiumRate: number;
  premiumAmount: number;
  currency: string;
  startDate: string;
  endDate: string;
  coveredRisks: string[];
  exclusions: string[];
  status: 'active' | 'expired' | 'cancelled' | 'claim_pending';
  claimsHistory: Array<{ id: string; amount: number; status: string; date: string }>;
  createdAt: string;
  updatedAt: string;
}

interface PayablesFinance {
  id: string;
  buyerId: string;
  buyerName: string;
  supplierId: string;
  supplierName: string;
  invoiceId: string;
  invoiceNumber: string;
  originalDueDate: string;
  extendedDueDate: string;
  financeRate: number;
  financeAmount: number;
  status: 'proposed' | 'approved' | 'funded' | 'repaid' | 'defaulted';
  fundedAt?: string;
  repaidAt?: string;
  createdAt: string;
  updatedAt: string;
  organizationId: string;
  organizationName: string;
}

const FACTORING_STATUSES = ['draft', 'submitted', 'approved', 'funded', 'repaid', 'defaulted', 'cancelled'];
const DISCOUNTING_STATUSES = ['draft', 'offered', 'accepted', 'settled', 'expired', 'cancelled'];
const PROGRAM_STATUSES = ['draft', 'active', 'paused', 'closed'];
const INSURANCE_STATUSES = ['active', 'expired', 'cancelled', 'claim_pending'];
const PAYABLES_STATUSES = ['proposed', 'approved', 'funded', 'repaid', 'defaulted'];

function formatDate(dateStr: string) {
  return format(new Date(dateStr), 'MMM dd, yyyy');
}

function formatCurrency(amount: number, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 2 }).format(amount);
}

function StatusBadge({ status, type }: { status: string; type: 'factoring' | 'discounting' | 'program' | 'insurance' | 'payables' }) {
  const configs: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
    draft: { bg: 'bg-gray-100 text-gray-700', text: 'Draft', icon: <FileText className="w-3 h-3" /> },
    submitted: { bg: 'bg-blue-100 text-blue-700', text: 'Submitted', icon: <ArrowUpRight className="w-3 h-3" /> },
    approved: { bg: 'bg-green-100 text-green-700', text: 'Approved', icon: <CheckCircle className="w-3 h-3" /> },
    funded: { bg: 'bg-blue-100 text-blue-700', text: 'Funded', icon: <DollarSign className="w-3 h-3" /> },
    repaid: { bg: 'bg-green-100 text-green-700', text: 'Repaid', icon: <CheckCircle className="w-3 h-3" /> },
    defaulted: { bg: 'bg-red-100 text-red-700', text: 'Defaulted', icon: <XCircle className="w-3 h-3" /> },
    cancelled: { bg: 'bg-gray-100 text-gray-500', text: 'Cancelled', icon: <XCircle className="w-3 h-3" /> },
    offered: { bg: 'bg-yellow-100 text-yellow-700', text: 'Offered', icon: <CreditCard className="w-3 h-3" /> },
    accepted: { bg: 'bg-green-100 text-green-700', text: 'Accepted', icon: <CheckCircle className="w-3 h-3" /> },
    settled: { bg: 'bg-blue-100 text-blue-700', text: 'Settled', icon: <DollarSign className="w-3 h-3" /> },
    expired: { bg: 'bg-gray-100 text-gray-500', text: 'Expired', icon: <Clock className="w-3 h-3" /> },
    active: { bg: 'bg-green-100 text-green-700', text: 'Active', icon: <CheckCircle className="w-3 h-3" /> },
    paused: { bg: 'bg-yellow-100 text-yellow-700', text: 'Paused', icon: <Clock className="w-3 h-3" /> },
    closed: { bg: 'bg-gray-100 text-gray-500', text: 'Closed', icon: <XCircle className="w-3 h-3" /> },
    claim_pending: { bg: 'bg-yellow-100 text-yellow-700', text: 'Claim Pending', icon: <AlertTriangle className="w-3 h-3" /> },
    proposed: { bg: 'bg-blue-100 text-blue-700', text: 'Proposed', icon: <ArrowUpRight className="w-3 h-3" /> },
  };
  const config = configs[status] || { bg: 'bg-gray-100 text-gray-700', text: status, icon: <FileText className="w-3 h-3" /> };
  return (
    <Badge className={`${config.bg} gap-1`} variant="outline">
      {config.icon} {config.text}
    </Badge>
  );
}

export default function AdminSupplyChainFinancePage() {
  const [activeTab, setActiveTab] = useState('factoring');
  const [factoring, setFactoring] = useState<FactoringArrangement[]>([]);
  const [discounting, setDiscounting] = useState<DiscountingOffer[]>([]);
  const [programs, setPrograms] = useState<SCFProgram[]>([]);
  const [insurance, setInsurance] = useState<CreditInsurance[]>([]);
  const [payables, setPayables] = useState<PayablesFinance[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [orgFilter, setOrgFilter] = useState('');

  const fetchFactoring = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/factoring?${params}`);
      setFactoring(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch factoring arrangements');
    }
  }, [searchQuery, statusFilter, orgFilter]);

  const fetchDiscounting = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/discounting?${params}`);
      setDiscounting(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch discounting offers');
    }
  }, [searchQuery, statusFilter, orgFilter]);

  const fetchPrograms = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/programs?${params}`);
      setPrograms(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch SCF programs');
    }
  }, [searchQuery, orgFilter]);

  const fetchInsurance = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/credit-insurance?${params}`);
      setInsurance(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch credit insurance');
    }
  }, [searchQuery, orgFilter]);

  const fetchPayables = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/payables-finance?${params}`);
      setPayables(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch payables finance');
    }
  }, [searchQuery, orgFilter]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([
        fetchFactoring(),
        fetchDiscounting(),
        fetchPrograms(),
        fetchInsurance(),
        fetchPayables(),
      ]);
      setLoading(false);
    };
    loadData();
  }, [fetchFactoring, fetchDiscounting, fetchPrograms, fetchInsurance, fetchPayables]);

  const factoringColumns: ColumnDef<FactoringArrangement>[] = [
    { header: 'Invoice', accessorKey: 'invoiceNumber' },
    { header: 'Supplier', accessorKey: 'supplierName' },
    { header: 'Buyer', accessorKey: 'buyerName' },
    { header: 'Factor', accessorKey: 'factorName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Type', accessorKey: 'type', cell: ({ row }) => <Badge variant="outline">{row.getValue('type').replace('_', ' ')}</Badge> },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="factoring" /> },
    { header: 'Invoice Amt', accessorKey: 'invoiceAmount', cell: ({ row }) => formatCurrency(row.getValue('invoiceAmount'), row.getValue('currency')) },
    { header: 'Advance', accessorKey: 'advanceAmount', cell: ({ row }) => formatCurrency(row.getValue('advanceAmount'), row.getValue('currency')) },
    { header: 'Fee', accessorKey: 'feeAmount', cell: ({ row }) => formatCurrency(row.getValue('feeAmount'), row.getValue('currency')) },
    { header: 'Reserve', accessorKey: 'reserveAmount', cell: ({ row }) => formatCurrency(row.getValue('reserveAmount'), row.getValue('currency')) },
    { header: 'Due Date', accessorKey: 'dueDate', cell: ({ row }) => formatDate(row.getValue('dueDate')) },
  ];

  const discountingColumns: ColumnDef<DiscountingOffer>[] = [
    { header: 'Invoice', accessorKey: 'invoiceNumber' },
    { header: 'Supplier', accessorKey: 'supplierName' },
    { header: 'Buyer', accessorKey: 'buyerName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Type', accessorKey: 'type', cell: ({ row }) => <Badge variant="outline">{row.getValue('type').replace('_', ' ')}</Badge> },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="discounting" /> },
    { header: 'Invoice Amt', accessorKey: 'invoiceAmount', cell: ({ row }) => formatCurrency(row.getValue('invoiceAmount')) },
    { header: 'Discount Rate', accessorKey: 'discountRate', cell: ({ row }) => `${(row.getValue('discountRate') * 100).toFixed(2)}%` },
    { header: 'Discount Amt', accessorKey: 'discountAmount', cell: ({ row }) => formatCurrency(row.getValue('discountAmount')) },
    { header: 'Net Amount', accessorKey: 'netAmount', cell: ({ row }) => formatCurrency(row.getValue('netAmount')) },
    { header: 'Days Early', accessorKey: 'daysEarly' },
    { header: 'Expiry', accessorKey: 'expiryDate', cell: ({ row }) => formatDate(row.getValue('expiryDate')) },
  ];

  const programColumns: ColumnDef<SCFProgram>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Buyer', accessorKey: 'buyerName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="program" /> },
    { header: 'Pricing', accessorKey: 'pricingModel', cell: ({ row }) => row.getValue('pricingModel').replace('_', ' ') },
    { header: 'Base Rate', accessorKey: 'baseRate', cell: ({ row }) => `${(row.getValue('baseRate') * 100).toFixed(2)}%` },
    { header: 'Risk Appetite', accessorKey: 'riskAppetite' },
    { header: 'Suppliers', accessorKey: 'suppliers', cell: ({ row }) => row.getValue('suppliers')?.length || 0 },
    { header: 'Funders', accessorKey: 'funders', cell: ({ row }) => row.getValue('funders')?.length || 0 },
    { header: 'Start Date', accessorKey: 'startDate', cell: ({ row }) => formatDate(row.getValue('startDate')) },
  ];

  const insuranceColumns: ColumnDef<CreditInsurance>[] = [
    { header: 'Policy #', accessorKey: 'policyNumber' },
    { header: 'Insurer', accessorKey: 'insurerName' },
    { header: 'Buyer', accessorKey: 'buyerName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Coverage', accessorKey: 'coverageLimit', cell: ({ row }) => formatCurrency(row.getValue('coverageLimit'), row.getValue('currency')) },
    { header: 'Premium Rate', accessorKey: 'premiumRate', cell: ({ row }) => `${(row.getValue('premiumRate') * 100).toFixed(2)}%` },
    { header: 'Premium Amt', accessorKey: 'premiumAmount', cell: ({ row }) => formatCurrency(row.getValue('premiumAmount'), row.getValue('currency')) },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="insurance" /> },
    { header: 'Period', accessorKey: 'period', cell: ({ row }) => `${formatDate(row.getValue('startDate'))} - ${formatDate(row.getValue('endDate'))}` },
  ];

  const payablesColumns: ColumnDef<PayablesFinance>[] = [
    { header: 'Invoice', accessorKey: 'invoiceNumber' },
    { header: 'Buyer', accessorKey: 'buyerName' },
    { header: 'Supplier', accessorKey: 'supplierName' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="payables" /> },
    { header: 'Original Due', accessorKey: 'originalDueDate', cell: ({ row }) => formatDate(row.getValue('originalDueDate')) },
    { header: 'Extended Due', accessorKey: 'extendedDueDate', cell: ({ row }) => formatDate(row.getValue('extendedDueDate')) },
    { header: 'Finance Rate', accessorKey: 'financeRate', cell: ({ row }) => `${(row.getValue('financeRate') * 100).toFixed(2)}%` },
    { header: 'Finance Amt', accessorKey: 'financeAmount', cell: ({ row }) => formatCurrency(row.getValue('financeAmount')) },
  ];

  const getOverviewStats = () => {
    const totalFactoringVolume = factoring.reduce((sum, f) => sum + f.invoiceAmount, 0);
    const totalAdvances = factoring.reduce((sum, f) => sum + f.advanceAmount, 0);
    const totalDiscountingVolume = discounting.reduce((sum, d) => sum + d.invoiceAmount, 0);
    const totalNetDiscounted = discounting.reduce((sum, d) => sum + d.netAmount, 0);
    const activePrograms = programs.filter(p => p.status === 'active').length;
    const activeInsurance = insurance.filter(i => i.status === 'active').length;
    const totalCoverage = insurance.filter(i => i.status === 'active').reduce((sum, i) => sum + i.coverageLimit, 0);
    const activePayables = payables.filter(p => p.status === 'funded').length;
    const totalPayablesFinance = payables.reduce((sum, p) => sum + p.financeAmount, 0);

    return {
      totalFactoringVolume,
      totalAdvances,
      totalDiscountingVolume,
      totalNetDiscounted,
      activePrograms,
      activeInsurance,
      totalCoverage,
      activePayables,
      totalPayablesFinance,
    };
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Supply Chain Finance (Admin)</h1>
          <p className="text-gray-600">Platform-wide working capital optimization oversight</p>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {(() => {
            const stats = getOverviewStats();
            return (
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Factoring Volume</CardTitle>
                    <DollarSign className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{formatCurrency(stats.totalFactoringVolume)}</div>
                    <p className="text-xs text-muted-foreground">Across all organizations</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Advances</CardTitle>
                    <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{formatCurrency(stats.totalAdvances)}</div>
                    <p className="text-xs text-muted-foreground">Funded to suppliers</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Discounting Volume</CardTitle>
                    <Percentage className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{formatCurrency(stats.totalDiscountingVolume)}</div>
                    <p className="text-xs text-muted-foreground">Invoices discounted</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Active Programs</CardTitle>
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.activePrograms}</div>
                    <p className="text-xs text-muted-foreground">SCF programs running</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Insurance Coverage</CardTitle>
                    <Shield className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{formatCurrency(stats.totalCoverage)}</div>
                    <p className="text-xs text-muted-foreground">{stats.activeInsurance} active policies</p>
                  </CardContent>
                </Card>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>Factoring Status Distribution</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {FACTORING_STATUSES.map(status => {
                    const count = factoring.filter(f => f.status === status).length;
                    const configs: Record<string, { bg: string; text: string }> = {
                      draft: { bg: 'bg-gray-100 text-gray-700', text: 'Draft' },
                      submitted: { bg: 'bg-blue-100 text-blue-700', text: 'Submitted' },
                      approved: { bg: 'bg-green-100 text-green-700', text: 'Approved' },
                      funded: { bg: 'bg-blue-100 text-blue-700', text: 'Funded' },
                      repaid: { bg: 'bg-green-100 text-green-700', text: 'Repaid' },
                      defaulted: { bg: 'bg-red-100 text-red-700', text: 'Defaulted' },
                      cancelled: { bg: 'bg-gray-100 text-gray-500', text: 'Cancelled' },
                    };
                    const config = configs[status];
                    return (
                      <div key={status} className="flex items-center justify-between">
                        <Badge className={`${config.bg} gap-1`} variant="outline">{config.text}</Badge>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Discounting Status Distribution</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {DISCOUNTING_STATUSES.map(status => {
                    const count = discounting.filter(d => d.status === status).length;
                    const configs: Record<string, { bg: string; text: string }> = {
                      draft: { bg: 'bg-gray-100 text-gray-700', text: 'Draft' },
                      offered: { bg: 'bg-yellow-100 text-yellow-700', text: 'Offered' },
                      accepted: { bg: 'bg-green-100 text-green-700', text: 'Accepted' },
                      settled: { bg: 'bg-blue-100 text-blue-700', text: 'Settled' },
                      expired: { bg: 'bg-gray-100 text-gray-500', text: 'Expired' },
                      cancelled: { bg: 'bg-gray-100 text-gray-500', text: 'Cancelled' },
                    };
                    const config = configs[status];
                    return (
                      <div key={status} className="flex items-center justify-between">
                        <Badge className={`${config.bg} gap-1`} variant="outline">{config.text}</Badge>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>Recent Factoring Activity</CardTitle></CardHeader>
              <CardContent>
                <DataTable columns={factoringColumns} data={factoring.slice(0, 10)} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Recent Discounting Activity</CardTitle></CardHeader>
              <CardContent>
                <DataTable columns={discountingColumns} data={discounting.slice(0, 10)} />
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="overview"><TrendingUp className="w-4 h-4 mr-2" /> Overview</TabsTrigger>
          <TabsTrigger value="factoring"><FileText className="w-4 h-4 mr-2" /> Invoice Factoring</TabsTrigger>
          <TabsTrigger value="discounting"><Percentage className="w-4 h-4 mr-2" /> Dynamic Discounting</TabsTrigger>
          <TabsTrigger value="programs"><Building2 className="w-4 h-4 mr-2" /> SCF Programs</TabsTrigger>
          <TabsTrigger value="insurance"><Shield className="w-4 h-4 mr-2" /> Credit Insurance</TabsTrigger>
          <TabsTrigger value="payables"><Calculator className="w-4 h-4 mr-2" /> Payables Finance</TabsTrigger>
        </TabsList>

        <TabsContent value="factoring">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search factoring..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Statuses</SelectItem>
                  {FACTORING_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchFactoring}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={factoringColumns} data={factoring} />}
          </div>
        </TabsContent>

        <TabsContent value="discounting">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search discounting..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Statuses</SelectItem>
                  {DISCOUNTING_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchDiscounting}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={discountingColumns} data={discounting} />}
          </div>
        </TabsContent>

        <TabsContent value="programs">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search programs..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchPrograms}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={programColumns} data={programs} />}
          </div>
        </TabsContent>

        <TabsContent value="insurance">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search insurance..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchInsurance}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={insuranceColumns} data={insurance} />}
          </div>
        </TabsContent>

        <TabsContent value="payables">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search payables..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchPayables}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={payablesColumns} data={payables} />}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
