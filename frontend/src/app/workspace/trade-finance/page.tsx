'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Landmark,
  Plus,
  RefreshCw,
  Send,
  CheckCircle2,
  XCircle,
  Wallet,
  Banknote,
  Users,
  Building2,
  FileCheck2,
  BarChart3,
  Percent,
  CalendarClock,
  Search,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton, SkeletonTable } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';

// ---------------------------------------------------------------- types

type ProductType =
  | 'invoice_factoring'
  | 'reverse_factoring'
  | 'supply_chain_finance'
  | 'purchase_order_finance'
  | 'inventory_finance'
  | 'trade_credit_insurance'
  | 'letter_of_credit'
  | 'bank_guarantee'
  | 'dynamic_discounting'
  | 'early_payment_program';

type ArrangementStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'active'
  | 'funded'
  | 'repaid'
  | 'defaulted'
  | 'cancelled'
  | 'expired';

interface Arrangement {
  id: string;
  reference_number: string;
  product_type: ProductType;
  status: ArrangementStatus;
  purchase_order_id: string | null;
  invoice_id: string | null;
  supplier_id: string | null;
  financier_id: string | null;
  principal_amount: number;
  funded_amount: number;
  outstanding_amount: number;
  repaid_amount: number;
  interest_rate: number;
  discount_rate: number | null;
  fee_percentage: number | null;
  total_fees: number;
  total_interest: number;
  tenor_days: number;
  start_date: string | null;
  maturity_date: string | null;
  funded_date: string | null;
  repayment_schedule: Array<{
    due_date: string;
    principal: number;
    interest: number;
    fees: number;
    total: number;
    status: 'pending' | 'paid' | 'overdue' | 'partial';
    paid_date?: string;
    paid_amount?: number;
  }> | null;
  risk_rating: Record<string, any> | null;
  credit_assessment: Record<string, any> | null;
  rejection_reason: string | null;
  approved_by_name?: string;
  created_at: string;
}

interface Financier {
  id: string;
  name: string;
  description: string | null;
  product_types: ProductType[];
  min_interest_rate: number | null;
  max_interest_rate: number | null;
  min_facility_size: number | null;
  max_facility_size: number | null;
  min_tenor_days: number | null;
  max_tenor_days: number | null;
  supported_currencies: string[] | null;
  supported_countries: string[] | null;
  is_active: boolean;
  is_preferred: boolean;
  priority: number;
}

interface CreditLimit {
  id: string;
  financier_id: string;
  supplier_id: string | null;
  limit_amount: number;
  utilized_amount: number;
  available_amount: number;
  effective_from: string;
  effective_to: string | null;
  status: string;
  financier?: { name: string };
}

interface Portfolio {
  totalArrangements: number;
  totalPrincipal: number;
  totalOutstanding: number;
  totalFunded: number;
  totalRepaid: number;
  byProductType: Record<string, { count: number; principal: number; outstanding: number }>;
  byStatus: Record<string, { count: number; principal: number }>;
  byFinancier: Record<string, { count: number; principal: number; outstanding: number }>;
  avgInterestRate: number;
  avgTenorDays: number;
  utilizationRate: number;
  overdueAmount: number;
  overdueCount: number;
}

// ---------------------------------------------------------------- constants

const PRODUCT_TYPES: Array<{ value: ProductType; label: string }> = [
  { value: 'invoice_factoring', label: 'Invoice factoring' },
  { value: 'reverse_factoring', label: 'Reverse factoring' },
  { value: 'supply_chain_finance', label: 'Supply chain finance' },
  { value: 'purchase_order_finance', label: 'Purchase order finance' },
  { value: 'inventory_finance', label: 'Inventory finance' },
  { value: 'trade_credit_insurance', label: 'Trade credit insurance' },
  { value: 'letter_of_credit', label: 'Letter of credit' },
  { value: 'bank_guarantee', label: 'Bank guarantee' },
  { value: 'dynamic_discounting', label: 'Dynamic discounting' },
  { value: 'early_payment_program', label: 'Early payment program' },
];

const STATUSES: ArrangementStatus[] = [
  'draft',
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'active',
  'funded',
  'repaid',
  'defaulted',
  'cancelled',
  'expired',
];

const STATUS_TONE: Record<ArrangementStatus, 'success' | 'secondary' | 'destructive' | 'outline'> = {
  draft: 'outline',
  submitted: 'secondary',
  under_review: 'secondary',
  approved: 'success',
  rejected: 'destructive',
  active: 'success',
  funded: 'success',
  repaid: 'outline',
  defaulted: 'destructive',
  cancelled: 'secondary',
  expired: 'secondary',
};

const STATUS_LABEL = (status: ArrangementStatus): string => status.replace('_', ' ');

const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const money = (value: unknown): string => {
  const amount = num(value);
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `INR ${amount.toLocaleString('en-IN')}`;
  }
};

const pct = (value: unknown): string => `${num(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;

const dateLabel = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const promptValue = (label: string): string | null => {
  const input = window.prompt(label);
  if (input === null) return null;
  return input.trim();
};

// ---------------------------------------------------------------- page

export default function TradeFinancePage() {
  const [arrangements, setArrangements] = useState<Arrangement[]>([]);
  const [financiers, setFinanciers] = useState<Financier[]>([]);
  const [limits, setLimits] = useState<CreditLimit[]>([]);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'arrangements' | 'financiers' | 'limits'>('arrangements');
  const [status, setStatus] = useState('');
  const [productType, setProductType] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [detail, setDetail] = useState<Arrangement | null>(null);

  const [form, setForm] = useState({
    product_type: 'invoice_factoring' as ProductType,
    principal_amount: '',
    interest_rate: '12',
    tenor_days: '90',
    purchase_order_id: '',
    invoice_id: '',
    supplier_id: '',
    financier_id: '',
    fee_percentage: '',
    terms_and_conditions: '',
  });

  const [fundForm, setFundForm] = useState({ funded_amount: '', funded_date: '', transaction_ref: '' });
  const [repayForm, setRepayForm] = useState({
    amount: '',
    repayment_date: '',
    transaction_ref: '',
    schedule_index: '0',
  });
  const [actionTarget, setActionTarget] = useState<
    | { kind: 'fund'; arrangement: Arrangement }
    | { kind: 'repay'; arrangement: Arrangement }
    | { kind: 'approve'; arrangement: Arrangement }
    | null
  >(null);

  const [financierForm, setFinancierForm] = useState({
    name: '',
    description: '',
    product_types: [] as ProductType[],
    min_interest_rate: '',
    max_interest_rate: '',
    min_facility_size: '',
    max_facility_size: '',
    min_tenor_days: '',
    max_tenor_days: '',
    is_preferred: false,
  });
  const [financierOpen, setFinancierOpen] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (productType) params.set('productType', productType);
      const query = params.toString();
      const [arrangementsRes, financiersRes, limitsRes, portfolioRes] = await Promise.all([
        apiGet<any>(`/private/trade-finance/arrangements${query ? `?${query}` : ''}`),
        apiGet<any>('/private/trade-finance/financiers'),
        apiGet<any>('/private/trade-finance/credit-limits'),
        apiGet<any>('/private/trade-finance/analytics/portfolio'),
      ]);
      setArrangements(Array.isArray(arrangementsRes?.data) ? arrangementsRes.data : []);
      setFinanciers(Array.isArray(financiersRes) ? financiersRes : []);
      setLimits(Array.isArray(limitsRes) ? limitsRes : []);
      setPortfolio(portfolioRes || null);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load trade finance data'));
    } finally {
      setLoading(false);
    }
  }, [status, productType]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const createArrangement = async (event: React.FormEvent) => {
    event.preventDefault();
    const principal = Number(form.principal_amount);
    if (!Number.isFinite(principal) || principal <= 0) {
      toast.error('Principal amount must be greater than zero');
      return;
    }
    try {
      await apiPost('/private/trade-finance/arrangements', {
        product_type: form.product_type,
        principal_amount: principal,
        interest_rate: Number(form.interest_rate) || 0,
        tenor_days: Number(form.tenor_days) || 30,
        purchase_order_id: form.purchase_order_id || undefined,
        invoice_id: form.invoice_id || undefined,
        supplier_id: form.supplier_id || undefined,
        financier_id: form.financier_id || undefined,
        fee_percentage: form.fee_percentage === '' ? undefined : Number(form.fee_percentage),
        terms_and_conditions: form.terms_and_conditions || undefined,
      });
      toast.success('Trade finance arrangement created');
      setCreateOpen(false);
      setForm({
        product_type: 'invoice_factoring',
        principal_amount: '',
        interest_rate: '12',
        tenor_days: '90',
        purchase_order_id: '',
        invoice_id: '',
        supplier_id: '',
        financier_id: '',
        fee_percentage: '',
        terms_and_conditions: '',
      });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create the arrangement'));
    }
  };

  const createFinancier = async (event: React.FormEvent) => {
    event.preventDefault();
    if (financierForm.product_types.length === 0) {
      toast.error('Select at least one product type');
      return;
    }
    try {
      await apiPost('/private/trade-finance/financiers', {
        name: financierForm.name,
        description: financierForm.description || undefined,
        product_types: financierForm.product_types,
        min_interest_rate: financierForm.min_interest_rate === '' ? undefined : Number(financierForm.min_interest_rate),
        max_interest_rate: financierForm.max_interest_rate === '' ? undefined : Number(financierForm.max_interest_rate),
        min_facility_size: financierForm.min_facility_size === '' ? undefined : Number(financierForm.min_facility_size),
        max_facility_size: financierForm.max_facility_size === '' ? undefined : Number(financierForm.max_facility_size),
        min_tenor_days: financierForm.min_tenor_days === '' ? undefined : Number(financierForm.min_tenor_days),
        max_tenor_days: financierForm.max_tenor_days === '' ? undefined : Number(financierForm.max_tenor_days),
        is_preferred: financierForm.is_preferred,
      });
      toast.success('Financier registered');
      setFinancierOpen(false);
      setFinancierForm({
        name: '',
        description: '',
        product_types: [],
        min_interest_rate: '',
        max_interest_rate: '',
        min_facility_size: '',
        max_facility_size: '',
        min_tenor_days: '',
        max_tenor_days: '',
        is_preferred: false,
      });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not register the financier'));
    }
  };

  const setCreditLimit = async () => {
    const financierId = promptValue('Financier id:');
    if (!financierId) return;
    const amount = promptValue('Limit amount (INR):');
    if (!amount) return;
    const effectiveFrom = promptValue('Effective from (YYYY-MM-DD):');
    if (!effectiveFrom) return;
    try {
      await apiPost('/private/trade-finance/credit-limits', {
        financier_id: financierId,
        limit_amount: Number(amount) || 0,
        effective_from: effectiveFrom,
      });
      toast.success('Credit limit recorded');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not record the credit limit'));
    }
  };

  const runAction = async (kind: 'submit' | 'approve' | 'reject' | 'fund' | 'repay', arrangement: Arrangement) => {
    let body: Record<string, unknown> = {};
    if (kind === 'approve') {
      const rate = promptValue('Approved interest rate (leave blank to accept the proposed rate):');
      if (rate === null) return;
      if (rate) body = { interest_rate: Number(rate) };
    } else if (kind === 'reject') {
      const reason = promptValue('Rejection reason:');
      if (!reason) return;
      body = { reason };
    } else if (kind === 'fund') {
      body = {
        funded_amount: Number(fundForm.funded_amount) || num(arrangement.principal_amount),
        funded_date: fundForm.funded_date || undefined,
        transaction_ref: fundForm.transaction_ref || undefined,
      };
    } else if (kind === 'repay') {
      const amount = Number(repayForm.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        toast.error('Repayment amount must be greater than zero');
        return;
      }
      body = {
        amount,
        repayment_date: repayForm.repayment_date || undefined,
        transaction_ref: repayForm.transaction_ref || undefined,
        schedule_index: Number(repayForm.schedule_index) || 0,
      };
    }

    setBusy(`${kind}-${arrangement.id}`);
    try {
      await apiPost(`/private/trade-finance/arrangements/${arrangement.id}/${kind}`, body);
      toast.success(`Arrangement ${kind === 'submit' ? 'submitted' : `${kind}ed`}`);
      setActionTarget(null);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, `Could not ${kind} the arrangement`));
    } finally {
      setBusy(null);
    }
  };

  const exportArrangements = () => {
    if (!arrangements.length) {
      toast.error('No arrangements to export');
      return;
    }
    exportCsv(
      'trade-finance-arrangements.csv',
      [
        [
          'Reference',
          'Product',
          'Status',
          'Principal',
          'Funded',
          'Outstanding',
          'Repaid',
          'Interest rate',
          'Tenor (days)',
          'Maturity',
        ],
        ...arrangements.map((a) => [
          a.reference_number,
          a.product_type,
          a.status,
          a.principal_amount,
          a.funded_amount,
          a.outstanding_amount,
          a.repaid_amount,
          a.interest_rate,
          a.tenor_days,
          a.maturity_date || '',
        ]),
      ],
    );
  };

  const outstandingShare = portfolio && portfolio.totalPrincipal > 0
    ? (num(portfolio.totalOutstanding) / num(portfolio.totalPrincipal)) * 100
    : 0;

  const productRows = useMemo(
    () =>
      Object.entries(portfolio?.byProductType || {})
        .map(([type, row]) => ({ type, ...row }))
        .sort((a, b) => b.principal - a.principal),
    [portfolio],
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
        <SkeletonTable rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Trade Finance</h1>
          <p className="mt-1 text-sm text-slate-500">
            Finance supplier invoices and purchase orders through factoring, supply chain finance,
            letters of credit and guarantees. Track funding, repayments and portfolio exposure.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={loadAll}>
            Refresh
          </Button>
          <Button variant="outline" leftIcon={<Building2 className="h-4 w-4" />} onClick={() => setFinancierOpen(true)}>
            New financier
          </Button>
          <Button variant="primary" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            New arrangement
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: 'Facilities', value: num(portfolio?.totalArrangements), icon: Landmark },
          { label: 'Disbursed', value: money(portfolio?.totalFunded), icon: Wallet },
          { label: 'Outstanding', value: money(portfolio?.totalOutstanding), icon: Banknote },
          { label: 'Avg interest', value: pct(portfolio?.avgInterestRate), icon: Percent },
          { label: 'Overdue', value: money(portfolio?.overdueAmount), icon: CalendarClock },
        ].map((kpi) => (
          <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{kpi.label}</p>
              <kpi.icon className="h-4 w-4 text-slate-300" />
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
          </Card>
        ))}
      </div>

      {num(portfolio?.overdueCount) > 0 ? (
        <Card className="!rounded-none border-red-300 bg-red-50 p-4 shadow-none">
          <div className="flex items-start gap-2">
            <CalendarClock className="mt-0.5 h-4 w-4 text-red-600" />
            <div>
              <h3 className="text-sm font-bold text-red-900">Repayments overdue</h3>
              <p className="text-xs text-red-800">
                {portfolio?.overdueCount} instalment{portfolio?.overdueCount === 1 ? '' : 's'} worth{' '}
                {money(portfolio?.overdueAmount)} have crossed their due date.
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['arrangements', 'Arrangements'],
            ['financiers', 'Financiers'],
            ['limits', 'Credit limits'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider ${
              tab === key ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-500 hover:text-slate-900'
            } rounded-none`}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto text-[11px] text-slate-500">
          Utilisation {num(portfolio?.utilizationRate) * 100 > 0 ? pct(portfolio?.utilizationRate) : '0%'}
        </span>
      </div>

      {/* ------------------------------------------------ arrangements */}
      {tab === 'arrangements' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((option) => (
                <option key={option} value={option}>
                  {STATUS_LABEL(option)}
                </option>
              ))}
            </Select>
            <Select label="Product" value={productType} onChange={(e) => setProductType(e.target.value)}>
              <option value="">All products</option>
              {PRODUCT_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Button
              variant="outline"
              onClick={() => {
                setStatus('');
                setProductType('');
              }}
            >
              Clear
            </Button>
            <Button variant="outline" className="ml-auto" onClick={exportArrangements}>
              Export CSV
            </Button>
          </div>

          {arrangements.length === 0 ? (
            <EmptyState
              icon={<Landmark className="h-8 w-8" />}
              title="No trade finance arrangements"
              description="Raise an arrangement to factor a supplier invoice or finance a purchase order."
              action={{
                label: 'New arrangement',
                onClick: () => setCreateOpen(true),
              }}
            />
          ) : (
            <Card className="!rounded-none border-slate-200 bg-white shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-2 text-left">Reference</th>
                      <th className="px-3 py-2 text-left">Product</th>
                      <th className="px-3 py-2 text-left">Status</th>
                      <th className="px-3 py-2 text-right">Principal</th>
                      <th className="px-3 py-2 text-right">Outstanding</th>
                      <th className="px-3 py-2 text-right">Rate</th>
                      <th className="px-3 py-2 text-left">Maturity</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {arrangements.map((arrangement) => (
                      <tr key={arrangement.id}>
                        <td className="px-3 py-2">
                          <p className="font-mono text-[11px] font-semibold text-slate-900">
                            {arrangement.reference_number}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {arrangement.purchase_order_id ? 'PO linked' : arrangement.invoice_id ? 'Invoice linked' : 'No document linked'}
                          </p>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">
                          {PRODUCT_TYPES.find((p) => p.value === arrangement.product_type)?.label ||
                            arrangement.product_type}
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={STATUS_TONE[arrangement.status] || 'outline'}>
                            {STATUS_LABEL(arrangement.status)}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(arrangement.principal_amount)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">
                          {money(arrangement.outstanding_amount)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500">{pct(arrangement.interest_rate)}</td>
                        <td className="px-3 py-2 text-slate-500">{dateLabel(arrangement.maturity_date)}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="ghost" onClick={() => setDetail(arrangement)}>
                              Detail
                            </Button>
                            {arrangement.status === 'draft' ? (
                              <Button
                                size="sm"
                                variant="primary"
                                loading={busy === `submit-${arrangement.id}`}
                                leftIcon={<Send className="h-3.5 w-3.5" />}
                                onClick={() => runAction('submit', arrangement)}
                              >
                                Submit
                              </Button>
                            ) : null}
                            {arrangement.status === 'submitted' || arrangement.status === 'under_review' ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  loading={busy === `approve-${arrangement.id}`}
                                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                  onClick={() => runAction('approve', arrangement)}
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  loading={busy === `reject-${arrangement.id}`}
                                  leftIcon={<XCircle className="h-3.5 w-3.5" />}
                                  onClick={() => runAction('reject', arrangement)}
                                >
                                  Reject
                                </Button>
                              </>
                            ) : null}
                            {arrangement.status === 'approved' ? (
                              <Button
                                size="sm"
                                variant="primary"
                                leftIcon={<Wallet className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  setActionTarget({ kind: 'fund', arrangement });
                                  setFundForm({
                                    funded_amount: String(arrangement.principal_amount),
                                    funded_date: new Date().toISOString().slice(0, 10),
                                    transaction_ref: '',
                                  });
                                }}
                              >
                                Fund
                              </Button>
                            ) : null}
                            {arrangement.status === 'funded' || arrangement.status === 'active' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                leftIcon={<Banknote className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  setActionTarget({ kind: 'repay', arrangement });
                                  setRepayForm({
                                    amount: String(arrangement.outstanding_amount),
                                    repayment_date: new Date().toISOString().slice(0, 10),
                                    transaction_ref: '',
                                    schedule_index: '0',
                                  });
                                }}
                              >
                                Repay
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {productRows.length ? (
            <Card className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
              <h3 className="text-sm font-bold text-slate-900">Exposure by product</h3>
              <div className="mt-3 space-y-2">
                {productRows.map((row) => {
                  const share = num(portfolio?.totalPrincipal) > 0 ? row.principal / num(portfolio?.totalPrincipal) : 0;
                  return (
                    <div key={row.type} className="flex items-center gap-3 text-[11px]">
                      <span className="w-48 shrink-0 truncate text-slate-700">
                        {PRODUCT_TYPES.find((p) => p.value === row.type)?.label || row.type}
                      </span>
                      <div className="h-2 flex-1 bg-slate-100">
                        <div className="h-full bg-slate-900" style={{ width: `${Math.min(100, share * 100)}%` }} />
                      </div>
                      <span className="w-28 shrink-0 text-right tabular-nums text-slate-600">
                        {money(row.principal)}
                      </span>
                      <span className="w-14 shrink-0 text-right tabular-nums text-slate-400">{row.count}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                <span>Outstanding share of principal</span>
                <span className="font-semibold tabular-nums text-slate-900">{outstandingShare.toFixed(1)}%</span>
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* ------------------------------------------------ financiers */}
      {tab === 'financiers' ? (
        <div className="space-y-3">
          {financiers.length === 0 ? (
            <EmptyState
              icon={<Building2 className="h-8 w-8" />}
              title="No financiers registered"
              description="Register lenders so arrangements can be matched against eligibility rules."
              action={{
                label: 'New financier',
                onClick: () => setFinancierOpen(true),
              }}
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {financiers.map((financier) => (
                <Card key={financier.id} className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{financier.name}</p>
                      <p className="text-[11px] text-slate-500">{financier.description || 'No description'}</p>
                    </div>
                    <Badge variant={financier.is_active ? 'success' : 'secondary'}>
                      {financier.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {financier.product_types.map((type) => (
                      <Badge key={type} variant="outline">
                        {PRODUCT_TYPES.find((p) => p.value === type)?.label || type}
                      </Badge>
                    ))}
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                    {[
                      ['Rate range', `${financier.min_interest_rate ?? '-'}% – ${financier.max_interest_rate ?? '-'}%`],
                      [
                        'Facility range',
                        `${financier.min_facility_size ? money(financier.min_facility_size) : '-'} – ${
                          financier.max_facility_size ? money(financier.max_facility_size) : '-'
                        }`,
                      ],
                      [
                        'Tenor range',
                        `${financier.min_tenor_days ?? '-'} – ${financier.max_tenor_days ?? '-'} days`,
                      ],
                      ['Currencies', financier.supported_currencies?.join(', ') || 'Any'],
                      ['Priority', String(financier.priority)],
                    ].map(([label, value]) => (
                      <div key={String(label)} className="flex justify-between gap-2">
                        <dt className="text-slate-400">{label}</dt>
                        <dd className="text-right font-semibold text-slate-900">{value}</dd>
                      </div>
                    ))}
                  </dl>

                  {financier.is_preferred ? (
                    <div className="mt-3">
                      <Badge variant="success">Preferred financier</Badge>
                    </div>
                  ) : null}
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* ------------------------------------------------ limits */}
      {tab === 'limits' ? (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button variant="primary" leftIcon={<Plus className="h-4 w-4" />} onClick={setCreditLimit}>
              Set credit limit
            </Button>
          </div>
          {limits.length === 0 ? (
            <EmptyState
              icon={<FileCheck2 className="h-8 w-8" />}
              title="No credit limits"
              description="Record a financier facility so arrangements can be sized against available headroom."
            />
          ) : (
            <Card className="!rounded-none border-slate-200 bg-white shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-2 text-left">Financier</th>
                      <th className="px-3 py-2 text-left">Effective</th>
                      <th className="px-3 py-2 text-left">Status</th>
                      <th className="px-3 py-2 text-right">Limit</th>
                      <th className="px-3 py-2 text-right">Utilised</th>
                      <th className="px-3 py-2 text-right">Available</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {limits.map((limit) => {
                      const utilisation =
                        num(limit.limit_amount) > 0 ? (num(limit.utilized_amount) / num(limit.limit_amount)) * 100 : 0;
                      return (
                        <tr key={limit.id}>
                          <td className="px-3 py-2 font-medium text-slate-900">
                            {limit.financier?.name || limit.financier_id}
                          </td>
                          <td className="px-3 py-2 text-[11px] text-slate-500">
                            {dateLabel(limit.effective_from)}
                            {limit.effective_to ? ` – ${dateLabel(limit.effective_to)}` : ' – open'}
                          </td>
                          <td className="px-3 py-2">
                            <Badge
                              variant={
                                limit.status === 'active'
                                  ? 'success'
                                  : limit.status === 'expired'
                                    ? 'secondary'
                                    : 'destructive'
                              }
                            >
                              {limit.status}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{money(limit.limit_amount)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {money(limit.utilized_amount)}
                            <span className="ml-1 text-[10px] text-slate-400">
                              ({utilisation.toFixed(0)}%)
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                            {money(limit.available_amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      ) : null}

      {/* ------------------------------------------------ create arrangement */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="New trade finance arrangement" size="lg">
        <form onSubmit={createArrangement} className="space-y-3">
          <Select
            label="Product type"
            value={form.product_type}
            onChange={(e) => setForm({ ...form, product_type: e.target.value as ProductType })}
          >
            {PRODUCT_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Principal amount (INR)"
              type="number"
              min="1"
              step="0.01"
              value={form.principal_amount}
              onChange={(e) => setForm({ ...form, principal_amount: e.target.value })}
              required
            />
            <Input
              label="Interest rate (%)"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={form.interest_rate}
              onChange={(e) => setForm({ ...form, interest_rate: e.target.value })}
            />
            <Input
              label="Tenor (days)"
              type="number"
              min="1"
              max="3650"
              value={form.tenor_days}
              onChange={(e) => setForm({ ...form, tenor_days: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Financier (optional)"
              value={form.financier_id}
              onChange={(e) => setForm({ ...form, financier_id: e.target.value })}
            >
              <option value="">Match automatically on approval</option>
              {financiers.map((financier) => (
                <option key={financier.id} value={financier.id}>
                  {financier.name}
                </option>
              ))}
            </Select>
            <Input
              label="Fee percentage (optional)"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={form.fee_percentage}
              onChange={(e) => setForm({ ...form, fee_percentage: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Purchase order id"
              value={form.purchase_order_id}
              onChange={(e) => setForm({ ...form, purchase_order_id: e.target.value })}
            />
            <Input
              label="Invoice id"
              value={form.invoice_id}
              onChange={(e) => setForm({ ...form, invoice_id: e.target.value })}
            />
            <Input
              label="Supplier id"
              value={form.supplier_id}
              onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
            />
          </div>
          <Textarea
            label="Terms and conditions"
            value={form.terms_and_conditions}
            onChange={(e) => setForm({ ...form, terms_and_conditions: e.target.value })}
          />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" leftIcon={<Landmark className="h-4 w-4" />}>
              Create arrangement
            </Button>
          </div>
        </form>
      </Modal>

      {/* ------------------------------------------------ financier modal */}
      <Modal isOpen={financierOpen} onClose={() => setFinancierOpen(false)} title="Register financier" size="lg">
        <form onSubmit={createFinancier} className="space-y-3">
          <Input
            label="Financier name"
            value={financierForm.name}
            onChange={(e) => setFinancierForm({ ...financierForm, name: e.target.value })}
            required
          />
          <Textarea
            label="Description"
            value={financierForm.description}
            onChange={(e) => setFinancierForm({ ...financierForm, description: e.target.value })}
          />
          <fieldset className="border border-slate-200 p-3">
            <legend className="px-1 text-xs font-semibold text-slate-600">Products offered</legend>
            <div className="grid grid-cols-2 gap-2">
              {PRODUCT_TYPES.map((option) => (
                <label key={option.value} className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={financierForm.product_types.includes(option.value)}
                    onChange={(e) =>
                      setFinancierForm({
                        ...financierForm,
                        product_types: e.target.checked
                          ? [...financierForm.product_types, option.value]
                          : financierForm.product_types.filter((t) => t !== option.value),
                      })
                    }
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Minimum interest rate (%)"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={financierForm.min_interest_rate}
              onChange={(e) => setFinancierForm({ ...financierForm, min_interest_rate: e.target.value })}
            />
            <Input
              label="Maximum interest rate (%)"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={financierForm.max_interest_rate}
              onChange={(e) => setFinancierForm({ ...financierForm, max_interest_rate: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Minimum facility size (INR)"
              type="number"
              min="0"
              step="0.01"
              value={financierForm.min_facility_size}
              onChange={(e) => setFinancierForm({ ...financierForm, min_facility_size: e.target.value })}
            />
            <Input
              label="Maximum facility size (INR)"
              type="number"
              min="0"
              step="0.01"
              value={financierForm.max_facility_size}
              onChange={(e) => setFinancierForm({ ...financierForm, max_facility_size: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Minimum tenor (days)"
              type="number"
              min="0"
              value={financierForm.min_tenor_days}
              onChange={(e) => setFinancierForm({ ...financierForm, min_tenor_days: e.target.value })}
            />
            <Input
              label="Maximum tenor (days)"
              type="number"
              min="0"
              value={financierForm.max_tenor_days}
              onChange={(e) => setFinancierForm({ ...financierForm, max_tenor_days: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={financierForm.is_preferred}
              onChange={(e) => setFinancierForm({ ...financierForm, is_preferred: e.target.checked })}
            />
            Preferred financier
          </label>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setFinancierOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" leftIcon={<Building2 className="h-4 w-4" />}>
              Register
            </Button>
          </div>
        </form>
      </Modal>

      {/* ------------------------------------------------ fund / repay */}
      <Modal
        isOpen={actionTarget?.kind === 'fund'}
        onClose={() => setActionTarget(null)}
        title={`Fund ${actionTarget?.arrangement.reference_number ?? ''}`}
        size="lg"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (actionTarget?.kind === 'fund') runAction('fund', actionTarget.arrangement);
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Funded amount"
              type="number"
              min="0.01"
              step="0.01"
              value={fundForm.funded_amount}
              onChange={(e) => setFundForm({ ...fundForm, funded_amount: e.target.value })}
              required
            />
            <Input
              label="Funded date"
              type="date"
              value={fundForm.funded_date}
              onChange={(e) => setFundForm({ ...fundForm, funded_date: e.target.value })}
            />
            <Input
              label="Transaction reference"
              value={fundForm.transaction_ref}
              onChange={(e) => setFundForm({ ...fundForm, transaction_ref: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setActionTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" leftIcon={<Wallet className="h-4 w-4" />}>
              Fund
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={actionTarget?.kind === 'repay'}
        onClose={() => setActionTarget(null)}
        title={`Repay ${actionTarget?.arrangement.reference_number ?? ''}`}
        size="lg"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (actionTarget?.kind === 'repay') runAction('repay', actionTarget.arrangement);
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Repayment amount"
              type="number"
              min="0.01"
              step="0.01"
              value={repayForm.amount}
              onChange={(e) => setRepayForm({ ...repayForm, amount: e.target.value })}
              required
            />
            <Input
              label="Repayment date"
              type="date"
              value={repayForm.repayment_date}
              onChange={(e) => setRepayForm({ ...repayForm, repayment_date: e.target.value })}
            />
            <Input
              label="Schedule index"
              type="number"
              min="0"
              value={repayForm.schedule_index}
              onChange={(e) => setRepayForm({ ...repayForm, schedule_index: e.target.value })}
            />
          </div>
          <Input
            label="Transaction reference"
            value={repayForm.transaction_ref}
            onChange={(e) => setRepayForm({ ...repayForm, transaction_ref: e.target.value })}
          />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setActionTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" leftIcon={<Banknote className="h-4 w-4" />}>
              Record repayment
            </Button>
          </div>
        </form>
      </Modal>

      {/* ------------------------------------------------ detail */}
      <Modal
        isOpen={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Arrangement · ${detail.reference_number}` : 'Arrangement'}
        size="lg"
      >
        {detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-[11px] md:grid-cols-4">
              {[
                ['Status', STATUS_LABEL(detail.status)],
                ['Product', PRODUCT_TYPES.find((p) => p.value === detail.product_type)?.label || detail.product_type],
                ['Principal', money(detail.principal_amount)],
                ['Funded', money(detail.funded_amount)],
                ['Outstanding', money(detail.outstanding_amount)],
                ['Repaid', money(detail.repaid_amount)],
                ['Interest rate', pct(detail.interest_rate)],
                ['Tenor', `${detail.tenor_days} days`],
                ['Total fees', money(detail.total_fees)],
                ['Total interest', money(detail.total_interest)],
                ['Maturity', dateLabel(detail.maturity_date)],
                ['Created', dateLabel(detail.created_at)],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
                  <p className="font-semibold text-slate-900">{value}</p>
                </div>
              ))}
            </div>

            {detail.risk_rating ? (
              <Card className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Risk rating</h4>
                <div className="mt-2 flex flex-wrap gap-3 text-[11px]">
                  {Object.entries(detail.risk_rating).map(([key, value]) => (
                    <span key={key} className="text-slate-600">
                      <span className="text-slate-400">{key.replace('_', ' ')}: </span>
                      <span className="font-semibold text-slate-900">
                        {typeof value === 'number' ? Math.round(value * 100) / 100 : String(value)}
                      </span>
                    </span>
                  ))}
                </div>
              </Card>
            ) : null}

            {detail.credit_assessment ? (
              <Card className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Credit assessment</h4>
                <div className="mt-2 grid grid-cols-2 gap-3 text-[11px] md:grid-cols-3">
                  {Object.entries(detail.credit_assessment).map(([key, value]) => (
                    <div key={key}>
                      <p className="text-slate-400">{key.replace('_', ' ')}</p>
                      <p className="font-semibold text-slate-900">
                        {Array.isArray(value) ? value.join(', ') : String(value)}
                      </p>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}

            {detail.repayment_schedule?.length ? (
              <Card className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Repayment schedule</h4>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-2 py-1 text-left">Due</th>
                        <th className="px-2 py-1 text-right">Principal</th>
                        <th className="px-2 py-1 text-right">Interest</th>
                        <th className="px-2 py-1 text-right">Total</th>
                        <th className="px-2 py-1 text-left">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.repayment_schedule.map((row, index) => (
                        <tr key={`${detail.id}-inst-${index}`}>
                          <td className="px-2 py-1">{dateLabel(row.due_date)}</td>
                          <td className="px-2 py-1 text-right tabular-nums">{money(row.principal)}</td>
                          <td className="px-2 py-1 text-right tabular-nums text-slate-500">{money(row.interest)}</td>
                          <td className="px-2 py-1 text-right font-semibold tabular-nums">{money(row.total)}</td>
                          <td className="px-2 py-1">
                            <Badge
                              variant={
                                row.status === 'paid'
                                  ? 'success'
                                  : row.status === 'overdue'
                                    ? 'destructive'
                                    : 'secondary'
                              }
                            >
                              {row.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            ) : null}

            {detail.rejection_reason ? (
              <Card className="!rounded-none border-red-300 bg-red-50 p-3 shadow-none">
                <h4 className="text-xs font-bold uppercase tracking-wider text-red-900">Rejection</h4>
                <p className="mt-1 text-xs text-red-800">{detail.rejection_reason}</p>
              </Card>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}