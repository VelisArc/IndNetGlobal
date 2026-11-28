'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, ColumnDef } from '@/components/ui/data-table';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import {
  Plus, Search, Filter, ChevronDown, ChevronUp,
  DollarSign, CreditCard, FileText, RefreshCw, Eye,
  Edit, Trash2, Download, ArrowUpRight, ArrowDownRight,
  Percent as Percentage, Calculator, Shield, Users, Building2,
  Clock, CheckCircle, XCircle, AlertTriangle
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
}

interface SCFProgram {
  id: string;
  name: string;
  description: string;
  buyerId: string;
  buyerName: string;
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
}

const FACTORING_TYPES = ['recourse', 'non_recourse', 'spot', 'whole_ledger', 'selective'];
const FACTORING_STATUSES = ['draft', 'submitted', 'approved', 'funded', 'repaid', 'defaulted', 'cancelled'];
const DISCOUNTING_TYPES = ['buyer_initiated', 'supplier_initiated', 'automatic', 'scheduled'];
const DISCOUNTING_STATUSES = ['draft', 'offered', 'accepted', 'settled', 'expired', 'cancelled'];
const PROGRAM_STATUSES = ['draft', 'active', 'paused', 'closed'];
const PRICING_MODELS = ['fixed_rate', 'tiered', 'dynamic', 'cost_plus'];
const RISK_APPETITES = ['conservative', 'moderate', 'aggressive'];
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

export default function SupplyChainFinancePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('factoring');
  const [factoring, setFactoring] = useState<FactoringArrangement[]>([]);
  const [discounting, setDiscounting] = useState<DiscountingOffer[]>([]);
  const [programs, setPrograms] = useState<SCFProgram[]>([]);
  const [insurance, setInsurance] = useState<CreditInsurance[]>([]);
  const [payables, setPayables] = useState<PayablesFinance[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState<'factoring' | 'discounting' | 'program' | 'insurance' | 'payables'>('factoring');
  const [editingItem, setEditingItem] = useState<any>(null);
  const [formData, setFormData] = useState<any>({});

  const fetchFactoring = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/factoring?${params}`);
      setFactoring(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch factoring arrangements');
    }
  }, [searchQuery, statusFilter]);

  const fetchDiscounting = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/discounting?${params}`);
      setDiscounting(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch discounting offers');
    }
  }, [searchQuery, statusFilter]);

  const fetchPrograms = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/programs?${params}`);
      setPrograms(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch SCF programs');
    }
  }, [searchQuery]);

  const fetchInsurance = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/credit-insurance?${params}`);
      setInsurance(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch credit insurance');
    }
  }, [searchQuery]);

  const fetchPayables = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/payables-finance?${params}`);
      setPayables(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch payables finance');
    }
  }, [searchQuery]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let endpoint = '';
      let successMsg = '';
      if (modalType === 'factoring') {
        endpoint = editingItem ? `${API_BASE}/factoring/${editingItem.id}` : `${API_BASE}/factoring`;
        successMsg = editingItem ? 'Factoring arrangement updated' : 'Factoring arrangement created';
      } else if (modalType === 'discounting') {
        endpoint = editingItem ? `${API_BASE}/discounting/${editingItem.id}` : `${API_BASE}/discounting`;
        successMsg = editingItem ? 'Discounting offer updated' : 'Discounting offer created';
      } else if (modalType === 'program') {
        endpoint = editingItem ? `${API_BASE}/programs/${editingItem.id}` : `${API_BASE}/programs`;
        successMsg = editingItem ? 'SCF program updated' : 'SCF program created';
      } else if (modalType === 'insurance') {
        endpoint = editingItem ? `${API_BASE}/credit-insurance/${editingItem.id}` : `${API_BASE}/credit-insurance`;
        successMsg = editingItem ? 'Credit insurance updated' : 'Credit insurance created';
      } else if (modalType === 'payables') {
        endpoint = editingItem ? `${API_BASE}/payables-finance/${editingItem.id}` : `${API_BASE}/payables-finance`;
        successMsg = editingItem ? 'Payables finance updated' : 'Payables finance created';
      }

      if (editingItem) {
        await api.patch(endpoint, formData);
      } else {
        await api.post(endpoint, formData);
      }
      toast.success(successMsg);
      setShowModal(false);
      setEditingItem(null);
      setFormData({});
      if (modalType === 'factoring') fetchFactoring();
      else if (modalType === 'discounting') fetchDiscounting();
      else if (modalType === 'program') fetchPrograms();
      else if (modalType === 'insurance') fetchInsurance();
      else if (modalType === 'payables') fetchPayables();
    } catch (error) {
      toast.error('Failed to save');
    }
  };

  const handleAction = async (item: any, action: string) => {
    try {
      let endpoint = '';
      if (modalType === 'factoring') endpoint = `${API_BASE}/factoring/${item.id}/${action}`;
      else if (modalType === 'discounting') endpoint = `${API_BASE}/discounting/${item.id}/${action}`;
      await api.post(endpoint);
      toast.success(`${action.charAt(0).toUpperCase() + action.slice(1)} successful`);
      if (modalType === 'factoring') fetchFactoring();
      else if (modalType === 'discounting') fetchDiscounting();
    } catch (error) {
      toast.error(`Failed to ${action}`);
    }
  };

  const handleEdit = (item: any) => {
    setEditingItem(item);
    setFormData({ ...item });
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this item?')) return;
    try {
      let endpoint = '';
      if (modalType === 'factoring') endpoint = `${API_BASE}/factoring/${id}`;
      else if (modalType === 'discounting') endpoint = `${API_BASE}/discounting/${id}`;
      else if (modalType === 'program') endpoint = `${API_BASE}/programs/${id}`;
      else if (modalType === 'insurance') endpoint = `${API_BASE}/credit-insurance/${id}`;
      else if (modalType === 'payables') endpoint = `${API_BASE}/payables-finance/${id}`;
      await api.delete(endpoint);
      toast.success('Deleted successfully');
      if (modalType === 'factoring') fetchFactoring();
      else if (modalType === 'discounting') fetchDiscounting();
      else if (modalType === 'program') fetchPrograms();
      else if (modalType === 'insurance') fetchInsurance();
      else if (modalType === 'payables') fetchPayables();
    } catch (error) {
      toast.error('Failed to delete');
    }
  };

  const factoringColumns: ColumnDef<FactoringArrangement>[] = [
    { header: 'Invoice', accessorKey: 'invoiceNumber' },
    { header: 'Supplier', accessorKey: 'supplierName' },
    { header: 'Buyer', accessorKey: 'buyerName' },
    { header: 'Factor', accessorKey: 'factorName' },
    { header: 'Type', accessorKey: 'type', cell: ({ row }) => <Badge variant="outline">{row.getValue('type').replace('_', ' ')}</Badge> },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="factoring" /> },
    { header: 'Invoice Amt', accessorKey: 'invoiceAmount', cell: ({ row }) => formatCurrency(row.getValue('invoiceAmount'), row.getValue('currency')) },
    { header: 'Advance', accessorKey: 'advanceAmount', cell: ({ row }) => formatCurrency(row.getValue('advanceAmount'), row.getValue('currency')) },
    { header: 'Fee', accessorKey: 'feeAmount', cell: ({ row }) => formatCurrency(row.getValue('feeAmount'), row.getValue('currency')) },
    { header: 'Reserve', accessorKey: 'reserveAmount', cell: ({ row }) => formatCurrency(row.getValue('reserveAmount'), row.getValue('currency')) },
    { header: 'Due Date', accessorKey: 'dueDate', cell: ({ row }) => formatDate(row.getValue('dueDate')) },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/supply-chain-finance/factoring/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        {row.getValue('status') === 'submitted' && (
          <>
            <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'approve')}>Approve</Button>
          </>
        )}
        {row.getValue('status') === 'approved' && (
          <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'fund')}>Fund</Button>
        )}
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const discountingColumns: ColumnDef<DiscountingOffer>[] = [
    { header: 'Invoice', accessorKey: 'invoiceNumber' },
    { header: 'Supplier', accessorKey: 'supplierName' },
    { header: 'Buyer', accessorKey: 'buyerName' },
    { header: 'Type', accessorKey: 'type', cell: ({ row }) => <Badge variant="outline">{row.getValue('type').replace('_', ' ')}</Badge> },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="discounting" /> },
    { header: 'Invoice Amt', accessorKey: 'invoiceAmount', cell: ({ row }) => formatCurrency(row.getValue('invoiceAmount')) },
    { header: 'Discount Rate', accessorKey: 'discountRate', cell: ({ row }) => `${(row.getValue('discountRate') * 100).toFixed(2)}%` },
    { header: 'Discount Amt', accessorKey: 'discountAmount', cell: ({ row }) => formatCurrency(row.getValue('discountAmount')) },
    { header: 'Net Amount', accessorKey: 'netAmount', cell: ({ row }) => formatCurrency(row.getValue('netAmount')) },
    { header: 'Days Early', accessorKey: 'daysEarly' },
    { header: 'Expiry', accessorKey: 'expiryDate', cell: ({ row }) => formatDate(row.getValue('expiryDate')) },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/supply-chain-finance/discounting/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        {row.getValue('status') === 'offered' && (
          <>
            <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'accept')}>Accept</Button>
          </>
        )}
        {row.getValue('status') === 'accepted' && (
          <Button variant="outline" size="sm" onClick={() => handleAction(row.original, 'settle')}>Settle</Button>
        )}
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const programColumns: ColumnDef<SCFProgram>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Buyer', accessorKey: 'buyerName' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="program" /> },
    { header: 'Pricing', accessorKey: 'pricingModel', cell: ({ row }) => row.getValue('pricingModel').replace('_', ' ') },
    { header: 'Base Rate', accessorKey: 'baseRate', cell: ({ row }) => `${(row.getValue('baseRate') * 100).toFixed(2)}%` },
    { header: 'Risk Appetite', accessorKey: 'riskAppetite' },
    { header: 'Suppliers', accessorKey: 'suppliers', cell: ({ row }) => row.getValue('suppliers')?.length || 0 },
    { header: 'Funders', accessorKey: 'funders', cell: ({ row }) => row.getValue('funders')?.length || 0 },
    { header: 'Start Date', accessorKey: 'startDate', cell: ({ row }) => formatDate(row.getValue('startDate')) },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/supply-chain-finance/programs/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const insuranceColumns: ColumnDef<CreditInsurance>[] = [
    { header: 'Policy #', accessorKey: 'policyNumber' },
    { header: 'Insurer', accessorKey: 'insurerName' },
    { header: 'Buyer', accessorKey: 'buyerName' },
    { header: 'Coverage', accessorKey: 'coverageLimit', cell: ({ row }) => formatCurrency(row.getValue('coverageLimit'), row.getValue('currency')) },
    { header: 'Premium Rate', accessorKey: 'premiumRate', cell: ({ row }) => `${(row.getValue('premiumRate') * 100).toFixed(2)}%` },
    { header: 'Premium Amt', accessorKey: 'premiumAmount', cell: ({ row }) => formatCurrency(row.getValue('premiumAmount'), row.getValue('currency')) },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="insurance" /> },
    { header: 'Period', accessorKey: 'period', cell: ({ row }) => `${formatDate(row.getValue('startDate'))} - ${formatDate(row.getValue('endDate'))}` },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/supply-chain-finance/insurance/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const payablesColumns: ColumnDef<PayablesFinance>[] = [
    { header: 'Invoice', accessorKey: 'invoiceNumber' },
    { header: 'Buyer', accessorKey: 'buyerName' },
    { header: 'Supplier', accessorKey: 'supplierName' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="payables" /> },
    { header: 'Original Due', accessorKey: 'originalDueDate', cell: ({ row }) => formatDate(row.getValue('originalDueDate')) },
    { header: 'Extended Due', accessorKey: 'extendedDueDate', cell: ({ row }) => formatDate(row.getValue('extendedDueDate')) },
    { header: 'Finance Rate', accessorKey: 'financeRate', cell: ({ row }) => `${(row.getValue('financeRate') * 100).toFixed(2)}%` },
    { header: 'Finance Amt', accessorKey: 'financeAmount', cell: ({ row }) => formatCurrency(row.getValue('financeAmount')) },
    { header: 'Actions', accessorKey: 'actions', cell: ({ row }) => (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => handleEdit(row.original)}><Edit className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/supply-chain-finance/payables/${row.original.id}`)}><Eye className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" onClick={() => handleDelete(row.original.id)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    )},
  ];

  const renderFormFields = () => {
    switch (modalType) {
      case 'factoring':
        return (
          <div className="grid grid-cols-2 gap-4">
            <div><Label>Invoice Number *</Label><Input value={formData.invoiceNumber || ''} onChange={(e) => setFormData({...formData, invoiceNumber: e.target.value})} required /></div>
            <div><Label>Supplier Name *</Label><Input value={formData.supplierName || ''} onChange={(e) => setFormData({...formData, supplierName: e.target.value})} required /></div>
            <div><Label>Buyer Name *</Label><Input value={formData.buyerName || ''} onChange={(e) => setFormData({...formData, buyerName: e.target.value})} required /></div>
            <div><Label>Factor Name *</Label><Input value={formData.factorName || ''} onChange={(e) => setFormData({...formData, factorName: e.target.value})} required /></div>
            <div><Label>Type *</Label><Select value={formData.type || ''} onValueChange={(v) => setFormData({...formData, type: v})} required><SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger><SelectContent>{FACTORING_TYPES.map(t => <SelectItem key={t} value={t}>{t.replace('_', ' ')}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Invoice Amount *</Label><Input type="number" step="0.01" value={formData.invoiceAmount || ''} onChange={(e) => setFormData({...formData, invoiceAmount: parseFloat(e.target.value)})} required /></div>
            <div><Label>Advance Rate (%) *</Label><Input type="number" step="0.1" value={formData.advanceRate || ''} onChange={(e) => setFormData({...formData, advanceRate: parseFloat(e.target.value)})} required /></div>
            <div><Label>Fee Rate (%) *</Label><Input type="number" step="0.1" value={formData.feeRate || ''} onChange={(e) => setFormData({...formData, feeRate: parseFloat(e.target.value)})} required /></div>
            <div><Label>Currency</Label><Input value={formData.currency || 'USD'} onChange={(e) => setFormData({...formData, currency: e.target.value})} /></div>
            <div><Label>Due Date *</Label><Input type="date" value={formData.dueDate || ''} onChange={(e) => setFormData({...formData, dueDate: e.target.value})} required /></div>
          </div>
        );
      case 'discounting':
        return (
          <div className="grid grid-cols-2 gap-4">
            <div><Label>Invoice Number *</Label><Input value={formData.invoiceNumber || ''} onChange={(e) => setFormData({...formData, invoiceNumber: e.target.value})} required /></div>
            <div><Label>Supplier Name *</Label><Input value={formData.supplierName || ''} onChange={(e) => setFormData({...formData, supplierName: e.target.value})} required /></div>
            <div><Label>Buyer Name *</Label><Input value={formData.buyerName || ''} onChange={(e) => setFormData({...formData, buyerName: e.target.value})} required /></div>
            <div><Label>Type *</Label><Select value={formData.type || ''} onValueChange={(v) => setFormData({...formData, type: v})} required><SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger><SelectContent>{DISCOUNTING_TYPES.map(t => <SelectItem key={t} value={t}>{t.replace('_', ' ')}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Invoice Amount *</Label><Input type="number" step="0.01" value={formData.invoiceAmount || ''} onChange={(e) => setFormData({...formData, invoiceAmount: parseFloat(e.target.value)})} required /></div>
            <div><Label>Discount Rate (%) *</Label><Input type="number" step="0.01" value={formData.discountRate || ''} onChange={(e) => setFormData({...formData, discountRate: parseFloat(e.target.value) / 100})} required /></div>
            <div><Label>Days Early *</Label><Input type="number" value={formData.daysEarly || ''} onChange={(e) => setFormData({...formData, daysEarly: parseInt(e.target.value)})} required /></div>
            <div><Label>Offer Date *</Label><Input type="date" value={formData.offerDate || ''} onChange={(e) => setFormData({...formData, offerDate: e.target.value})} required /></div>
            <div><Label>Expiry Date *</Label><Input type="date" value={formData.expiryDate || ''} onChange={(e) => setFormData({...formData, expiryDate: e.target.value})} required /></div>
          </div>
        );
      case 'program':
        return (
          <div className="grid grid-cols-2 gap-4">
            <div><Label>Name *</Label><Input value={formData.name || ''} onChange={(e) => setFormData({...formData, name: e.target.value})} required /></div>
            <div><Label>Buyer Name *</Label><Input value={formData.buyerName || ''} onChange={(e) => setFormData({...formData, buyerName: e.target.value})} required /></div>
            <div><Label>Description</Label><Textarea value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} rows={2} className="col-span-2" /></div>
            <div><Label>Status *</Label><Select value={formData.status || ''} onValueChange={(v) => setFormData({...formData, status: v})} required><SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger><SelectContent>{PROGRAM_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Pricing Model *</Label><Select value={formData.pricingModel || ''} onValueChange={(v) => setFormData({...formData, pricingModel: v})} required><SelectTrigger><SelectValue placeholder="Select model" /></SelectTrigger><SelectContent>{PRICING_MODELS.map(p => <SelectItem key={p} value={p}>{p.replace('_', ' ')}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Base Rate (%) *</Label><Input type="number" step="0.01" value={formData.baseRate || ''} onChange={(e) => setFormData({...formData, baseRate: parseFloat(e.target.value) / 100})} required /></div>
            <div><Label>Risk Appetite *</Label><Select value={formData.riskAppetite || ''} onValueChange={(v) => setFormData({...formData, riskAppetite: v})} required><SelectTrigger><SelectValue placeholder="Select appetite" /></SelectTrigger><SelectContent>{RISK_APPETITES.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Start Date *</Label><Input type="date" value={formData.startDate || ''} onChange={(e) => setFormData({...formData, startDate: e.target.value})} required /></div>
            <div><Label>End Date</Label><Input type="date" value={formData.endDate || ''} onChange={(e) => setFormData({...formData, endDate: e.target.value})} /></div>
          </div>
        );
      case 'insurance':
        return (
          <div className="grid grid-cols-2 gap-4">
            <div><Label>Policy Number *</Label><Input value={formData.policyNumber || ''} onChange={(e) => setFormData({...formData, policyNumber: e.target.value})} required /></div>
            <div><Label>Insurer Name *</Label><Input value={formData.insurerName || ''} onChange={(e) => setFormData({...formData, insurerName: e.target.value})} required /></div>
            <div><Label>Buyer Name *</Label><Input value={formData.buyerName || ''} onChange={(e) => setFormData({...formData, buyerName: e.target.value})} required /></div>
            <div><Label>Coverage Limit *</Label><Input type="number" step="0.01" value={formData.coverageLimit || ''} onChange={(e) => setFormData({...formData, coverageLimit: parseFloat(e.target.value)})} required /></div>
            <div><Label>Premium Rate (%) *</Label><Input type="number" step="0.01" value={formData.premiumRate || ''} onChange={(e) => setFormData({...formData, premiumRate: parseFloat(e.target.value) / 100})} required /></div>
            <div><Label>Currency</Label><Input value={formData.currency || 'USD'} onChange={(e) => setFormData({...formData, currency: e.target.value})} /></div>
            <div><Label>Start Date *</Label><Input type="date" value={formData.startDate || ''} onChange={(e) => setFormData({...formData, startDate: e.target.value})} required /></div>
            <div><Label>End Date *</Label><Input type="date" value={formData.endDate || ''} onChange={(e) => setFormData({...formData, endDate: e.target.value})} required /></div>
            <div className="col-span-2"><Label>Covered Risks (comma-separated)</Label><Input value={(formData.coveredRisks as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, coveredRisks: e.target.value.split(',').map(s => s.trim())})} /></div>
            <div className="col-span-2"><Label>Exclusions (comma-separated)</Label><Input value={(formData.exclusions as string[])?.join(', ') || ''} onChange={(e) => setFormData({...formData, exclusions: e.target.value.split(',').map(s => s.trim())})} /></div>
          </div>
        );
      case 'payables':
        return (
          <div className="grid grid-cols-2 gap-4">
            <div><Label>Invoice Number *</Label><Input value={formData.invoiceNumber || ''} onChange={(e) => setFormData({...formData, invoiceNumber: e.target.value})} required /></div>
            <div><Label>Buyer Name *</Label><Input value={formData.buyerName || ''} onChange={(e) => setFormData({...formData, buyerName: e.target.value})} required /></div>
            <div><Label>Supplier Name *</Label><Input value={formData.supplierName || ''} onChange={(e) => setFormData({...formData, supplierName: e.target.value})} required /></div>
            <div><Label>Original Due Date *</Label><Input type="date" value={formData.originalDueDate || ''} onChange={(e) => setFormData({...formData, originalDueDate: e.target.value})} required /></div>
            <div><Label>Extended Due Date *</Label><Input type="date" value={formData.extendedDueDate || ''} onChange={(e) => setFormData({...formData, extendedDueDate: e.target.value})} required /></div>
            <div><Label>Finance Rate (%) *</Label><Input type="number" step="0.01" value={formData.financeRate || ''} onChange={(e) => setFormData({...formData, financeRate: parseFloat(e.target.value) / 100})} required /></div>
            <div><Label>Finance Amount *</Label><Input type="number" step="0.01" value={formData.financeAmount || ''} onChange={(e) => setFormData({...formData, financeAmount: parseFloat(e.target.value)})} required /></div>
            <div><Label>Status *</Label><Select value={formData.status || ''} onValueChange={(v) => setFormData({...formData, status: v})} required><SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger><SelectContent>{PAYABLES_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
          </div>
        );
    }
  };

  const getModalTitle = () => {
    const titles = {
      factoring: editingItem ? 'Edit Factoring Arrangement' : 'Create Factoring Arrangement',
      discounting: editingItem ? 'Edit Discounting Offer' : 'Create Discounting Offer',
      program: editingItem ? 'Edit SCF Program' : 'Create SCF Program',
      insurance: editingItem ? 'Edit Credit Insurance' : 'Create Credit Insurance',
      payables: editingItem ? 'Edit Payables Finance' : 'Create Payables Finance',
    };
    return titles[modalType];
  };

  const getCreateButton = () => {
    const labels = {
      factoring: 'New Factoring',
      discounting: 'New Discounting',
      program: 'New Program',
      insurance: 'New Insurance',
      payables: 'New Payables Finance',
    };
    return (
      <Button onClick={() => { setEditingItem(null); setFormData({}); setShowModal(true); }}>
        <Plus className="w-4 h-4 mr-2" /> {labels[modalType]}
      </Button>
    );
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Supply Chain Finance</h1>
          <p className="text-gray-600">Working capital optimization for buyers and suppliers</p>
        </div>
        {getCreateButton()}
      </div>

      <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setModalType(v as any); setSearchQuery(''); setStatusFilter(''); }} className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="factoring"><FileText className="w-4 h-4 mr-2" /> Invoice Factoring</TabsTrigger>
          <TabsTrigger value="discounting"><Percentage className="w-4 h-4 mr-2" /> Dynamic Discounting</TabsTrigger>
          <TabsTrigger value="programs"><Building2 className="w-4 h-4 mr-2" /> SCF Programs</TabsTrigger>
          <TabsTrigger value="insurance"><Shield className="w-4 h-4 mr-2" /> Credit Insurance</TabsTrigger>
          <TabsTrigger value="payables"><Calculator className="w-4 h-4 mr-2" /> Payables Finance</TabsTrigger>
        </TabsList>

        <TabsContent value="factoring">
          <div className="space-y-4">
            <div className="flex gap-4">
              <Input placeholder="Search factoring..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Statuses</SelectItem>
                  {FACTORING_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={fetchFactoring}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={factoringColumns} data={factoring} />}
          </div>
        </TabsContent>

        <TabsContent value="discounting">
          <div className="space-y-4">
            <div className="flex gap-4">
              <Input placeholder="Search discounting..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Statuses</SelectItem>
                  {DISCOUNTING_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={fetchDiscounting}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={discountingColumns} data={discounting} />}
          </div>
        </TabsContent>

        <TabsContent value="programs">
          <div className="space-y-4">
            <div className="flex gap-4">
              <Input placeholder="Search programs..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button variant="outline" onClick={fetchPrograms}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={programColumns} data={programs} />}
          </div>
        </TabsContent>

        <TabsContent value="insurance">
          <div className="space-y-4">
            <div className="flex gap-4">
              <Input placeholder="Search insurance..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button variant="outline" onClick={fetchInsurance}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={insuranceColumns} data={insurance} />}
          </div>
        </TabsContent>

        <TabsContent value="payables">
          <div className="space-y-4">
            <div className="flex gap-4">
              <Input placeholder="Search payables..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Button variant="outline" onClick={fetchPayables}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={payablesColumns} data={payables} />}
          </div>
        </TabsContent>
      </Tabs>

      <Modal open={showModal} onOpenChange={setShowModal} title={getModalTitle()}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {renderFormFields()}
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit">{editingItem ? 'Update' : 'Create'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
