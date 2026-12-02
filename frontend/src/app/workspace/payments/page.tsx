'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Receipt,
  CreditCard,
  Wallet,
  AlertCircle,
  Plus,
  CheckCircle2,
  Send,
  CalendarClock,
  ArrowLeftRight,
  FileText,
  RotateCcw,
  Download,
} from '@/components/icons/lucide-fallback';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

const money = (value: number | string | undefined | null, currency = 'INR') => {
  const amount = Number(value || 0);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en-IN')}`;
  }
};

const num = (value: any) => Number(value || 0);
const dateLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const today = () => new Date().toISOString().slice(0, 10);
const paymentMethods = [
  { value: 'wire_transfer', label: 'Wire transfer' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'cash', label: 'Cash' },
  { value: 'cheque', label: 'Cheque' },
];

export default function PaymentsPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [aging, setAging] = useState<any>(null);
  const [terms, setTerms] = useState<any[]>([]);
  const [recurring, setRecurring] = useState<any[]>([]);
  const [fxRates, setFxRates] = useState<any[]>([]);
  const [taxSummary, setTaxSummary] = useState<any | null>(null);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [batchMethod, setBatchMethod] = useState('wire_transfer');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'invoices' | 'payments' | 'aging' | 'terms' | 'treasury' | 'tax'>('invoices');
  const [invoiceModal, setInvoiceModal] = useState(false);
  const [paymentInvoice, setPaymentInvoice] = useState<any | null>(null);
  const [noteModal, setNoteModal] = useState<{
    kind: 'credit' | 'debit';
    invoice: any;
  } | null>(null);
  const [noteForm, setNoteForm] = useState({ amount: '', reason: '', notes: '' });
  const [receiptData, setReceiptData] = useState<any | null>(null);
  const [refundTxn, setRefundTxn] = useState<any | null>(null);
  const [refundForm, setRefundForm] = useState({ amount: '', reason: '' });
  const [termForm, setTermForm] = useState({ name: '', type: 'net_30', days: '30', is_default: false });
  const [recurringForm, setRecurringForm] = useState({
    template_invoice_id: '',
    frequency: 'monthly',
    start_date: today(),
    day_of_month: String(new Date().getUTCDate()),
    end_date: '',
    supplier_name: '',
  });
  const [fxForm, setFxForm] = useState({ from_currency: 'USD', to_currency: 'INR', rate: '84.50', convert_amount: '1000' });
  const [fxResult, setFxResult] = useState<any | null>(null);
  const [reconcileInput, setReconcileInput] = useState('');
  const [reconcileResult, setReconcileResult] = useState<any | null>(null);
  const [dunningResult, setDunningResult] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  const [invoiceForm, setInvoiceForm] = useState({
    supplier_name: '',
    invoice_date: today(),
    due_date: '',
    subtotal: '',
    tax_amount: '0',
    shipping_amount: '0',
    discount_amount: '0',
    currency: 'INR',
    notes: '',
  });
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    payment_method: 'wire_transfer',
    reference_number: '',
    notes: '',
  });

  const fetchAll = async () => {
    const [inv, pay, age, trm, rec, fx, tax] = await Promise.allSettled([
      apiGet<any[]>('/private/payment/invoices'),
      apiGet<any[]>('/private/payment/payments'),
      apiGet<any>('/private/payment/aging-report'),
      apiGet<any[]>('/private/payment/terms'),
      apiGet<any[]>('/private/payment/invoices/recurring'),
      apiGet<any[]>('/private/payment/currency/rates'),
      apiGet<any>('/private/payment/tax-summary'),
    ]);
    if (inv.status === 'fulfilled' && Array.isArray(inv.value)) setInvoices(inv.value);
    if (pay.status === 'fulfilled' && Array.isArray(pay.value)) setPayments(pay.value);
    if (age.status === 'fulfilled' && age.value) setAging(age.value);
    if (trm.status === 'fulfilled' && Array.isArray(trm.value)) setTerms(trm.value);
    if (rec.status === 'fulfilled' && Array.isArray(rec.value)) setRecurring(rec.value);
    if (fx.status === 'fulfilled' && Array.isArray(fx.value)) setFxRates(fx.value);
    if (tax.status === 'fulfilled' && tax.value) setTaxSummary(tax.value);
    if ([inv, pay].every((r) => r.status === 'rejected')) {
      toast.error('Failed to load payments');
    }
    setLoading(false);
  };

  const toggleInvoiceSelect = (id: string) => {
    setSelectedInvoiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const runBatchPayment = async () => {
    if (!selectedInvoiceIds.length) return;
    setSaving(true);
    try {
      const res = await apiPost<{ settled_count: number; total_settled: number }>(
        '/private/payment/payments/batch',
        { invoice_ids: selectedInvoiceIds, payment_method: batchMethod },
      );
      toast.success(`Settled ${res.settled_count} invoice(s) totaling ${money(res.total_settled)}`);
      setSelectedInvoiceIds([]);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Batch payment run failed');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const totals = useMemo(() => {
    const billed = invoices.reduce((sum, inv) => sum + num(inv.total_amount), 0);
    const collected = invoices.reduce((sum, inv) => sum + num(inv.amount_paid), 0);
    const outstanding = invoices.reduce((sum, inv) => sum + num(inv.amount_remaining), 0);
    const overdue = invoices.filter(
      (inv) =>
        num(inv.amount_remaining) > 0 &&
        inv.due_date &&
        new Date(inv.due_date).getTime() < Date.now() &&
        !['cancelled', 'refunded', 'paid'].includes(inv.status),
    );
    return { billed, collected, outstanding, overdue, overdueCount: overdue.length };
  }, [invoices]);

  const invoiceTotal = useMemo(() => {
    const subtotal = Number(invoiceForm.subtotal) || 0;
    const tax = Number(invoiceForm.tax_amount) || 0;
    const shipping = Number(invoiceForm.shipping_amount) || 0;
    const discount = Number(invoiceForm.discount_amount) || 0;
    return Math.max(0, subtotal + tax + shipping - discount);
  }, [invoiceForm]);

  const createInvoice = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/payment/invoices', {
        supplier_name: invoiceForm.supplier_name || undefined,
        invoice_date: invoiceForm.invoice_date,
        due_date: invoiceForm.due_date || undefined,
        subtotal: Number(invoiceForm.subtotal) || 0,
        tax_amount: Number(invoiceForm.tax_amount) || 0,
        shipping_amount: Number(invoiceForm.shipping_amount) || 0,
        discount_amount: Number(invoiceForm.discount_amount) || 0,
        total_amount: invoiceTotal,
        currency: invoiceForm.currency,
        notes: invoiceForm.notes || undefined,
      });
      toast.success('Invoice created');
      setInvoiceModal(false);
      setInvoiceForm({
        supplier_name: '',
        invoice_date: today(),
        due_date: '',
        subtotal: '',
        tax_amount: '0',
        shipping_amount: '0',
        discount_amount: '0',
        currency: 'INR',
        notes: '',
      });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create invoice');
    } finally {
      setSaving(false);
    }
  };

  const recordPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!paymentInvoice) return;
    const amount = Number(paymentForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Payment amount must be greater than zero');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/private/payment/payments', {
        invoice_id: paymentInvoice.id,
        amount,
        currency: paymentInvoice.currency || 'INR',
        payment_method: paymentForm.payment_method,
        reference_number: paymentForm.reference_number || undefined,
        notes: paymentForm.notes || undefined,
      });
      toast.success('Payment recorded');
      setPaymentInvoice(null);
      setPaymentForm({ amount: '', payment_method: 'wire_transfer', reference_number: '', notes: '' });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to record payment');
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (invoice: any, status: string) => {
    try {
      await apiPut(`/private/payment/invoices/${invoice.id}/status`, { status });
      toast.success(`Invoice marked ${status}`);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update invoice');
    }
  };

  const openPayment = (invoice: any) => {
    setPaymentInvoice(invoice);
    setPaymentForm({
      amount: String(num(invoice.amount_remaining) || num(invoice.total_amount)),
      payment_method: 'wire_transfer',
      reference_number: '',
      notes: '',
    });
  };

  const submitAdjustmentNote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!noteModal) return;
    const amount = Number(noteForm.amount);
    if (!Number.isFinite(amount) || amount <= 0 || !noteForm.reason.trim()) {
      toast.error('Enter a positive amount and adjustment reason');
      return;
    }
    setSaving(true);
    try {
      const endpoint =
        noteModal.kind === 'credit'
          ? '/private/payment/invoices/credit-note'
          : '/private/payment/invoices/debit-note';
      await apiPost(endpoint, {
        original_invoice_id: noteModal.invoice.id,
        amount,
        reason: noteForm.reason.trim(),
        notes: noteForm.notes.trim() || undefined,
      });
      toast.success(
        noteModal.kind === 'credit' ? 'Credit note issued' : 'Debit note issued',
      );
      setNoteModal(null);
      setNoteForm({ amount: '', reason: '', notes: '' });
      await fetchAll();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || `Failed to issue ${noteModal.kind} note`,
      );
    } finally {
      setSaving(false);
    }
  };

  const openReceipt = async (invoiceId: string) => {
    try {
      const receipt = await apiGet<any>(`/private/payment/invoices/${invoiceId}/receipt`);
      setReceiptData(receipt);
    } catch {
      toast.error('Could not load invoice receipt');
    }
  };

  const submitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTxn) return;
    setSaving(true);
    try {
      await apiPost(`/private/payment/payments/${refundTxn.id}/refund`, {
        amount: Number(refundForm.amount),
        reason: refundForm.reason.trim(),
      });
      toast.success('Refund recorded');
      setRefundTxn(null);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Refund failed');
    } finally {
      setSaving(false);
    }
  };

  const createTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/payment/terms', {
        name: termForm.name.trim(),
        type: termForm.type,
        days: Number(termForm.days || 0),
        is_default: termForm.is_default,
      });
      toast.success('Payment term saved');
      setTermForm({ name: '', type: 'net_30', days: '30', is_default: false });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save payment term');
    } finally {
      setSaving(false);
    }
  };

  const deleteTerm = async (id: string) => {
    try {
      await apiDelete(`/private/payment/terms/${id}`);
      toast.success('Payment term deleted');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not delete payment term');
    }
  };

  const createRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/payment/invoices/recurring', {
        template_invoice_id: recurringForm.template_invoice_id,
        frequency: recurringForm.frequency,
        start_date: recurringForm.start_date,
        ...(recurringForm.frequency === 'monthly' || recurringForm.frequency === 'quarterly'
          ? { day_of_month: Number(recurringForm.day_of_month) }
          : {}),
        end_date: recurringForm.end_date || undefined,
        supplier_name: recurringForm.supplier_name.trim() || undefined,
      });
      toast.success('Recurring schedule created');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not create recurring schedule');
    } finally {
      setSaving(false);
    }
  };

  const toggleRecurring = async (id: string) => {
    try {
      await apiPost(`/private/payment/invoices/recurring/${id}/toggle`, {});
      toast.success('Recurring schedule updated');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not update schedule');
    }
  };

  const runRecurringSweep = async () => {
    setSaving(true);
    try {
      const res = await apiPost<{ generated: number }>('/private/payment/invoices/recurring/run', {});
      toast.success(`Recurring sweep generated ${res.generated} invoice(s)`);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Sweep failed');
    } finally {
      setSaving(false);
    }
  };

  const saveAndConvertFx = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/payment/currency/rates', {
        from_currency: fxForm.from_currency,
        to_currency: fxForm.to_currency,
        rate: Number(fxForm.rate),
      });
      const conv = await apiPost<any>('/private/payment/currency/convert', {
        amount: Number(fxForm.convert_amount || 0),
        from: fxForm.from_currency,
        to: fxForm.to_currency,
      });
      setFxResult(conv);
      toast.success('FX rate saved & converted');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'FX update failed');
    } finally {
      setSaving(false);
    }
  };

  const runBankReconcile = async (e: React.FormEvent) => {
    e.preventDefault();
    const rows = reconcileInput
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [reference, amount, dateStr, counterparty] = line.split(',').map((s) => s.trim());
        return {
          reference,
          amount: Number(amount || 0),
          date: dateStr || today(),
          counterparty: counterparty || undefined,
        };
      })
      .filter((r) => r.reference && Number.isFinite(r.amount));
    if (!rows.length) {
      toast.error('Enter lines as: reference,amount,YYYY-MM-DD');
      return;
    }
    setSaving(true);
    try {
      const res = await apiPost<any>('/private/payment/reconcile', { bank_transactions: rows });
      setReconcileResult(res);
      toast.success(`Reconciled: ${res.matched?.length || 0} matched, ${res.unmatched?.length || 0} unmatched`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Reconciliation failed');
    } finally {
      setSaving(false);
    }
  };

  const runDunning = async () => {
    setSaving(true);
    try {
      const res = await apiPost<any>('/private/payment/dunning/run', {});
      setDunningResult(res);
      toast.success(`Dunning run complete: ${res.reminders_sent || 0} notice(s)`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Dunning run failed');
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    { id: 'invoices' as const, label: 'Invoices & Notes', icon: Receipt },
    { id: 'payments' as const, label: 'Transactions', icon: CreditCard },
    { id: 'terms' as const, label: 'Terms & Recurring', icon: CalendarClock },
    { id: 'treasury' as const, label: 'Reconcile & FX', icon: ArrowLeftRight },
    { id: 'tax' as const, label: 'GST & Tax', icon: FileText },
    { id: 'aging' as const, label: 'Aging', icon: AlertCircle },
  ];

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Payments & Treasury</h2>
          <p className="mt-1 text-sm text-text-muted">
            Invoices, credit/debit notes, recurring billing, bank reconciliation, FX and aging.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={!invoices.length}
            onClick={() =>
              exportCsv('invoices-ledger.csv', [
                ['Invoice #', 'Type', 'Supplier', 'Date', 'Due Date', 'Currency', 'Total', 'Paid', 'Remaining', 'Status'],
                ...invoices.map((i) => [
                  i.invoice_number,
                  i.type || 'standard',
                  i.supplier_name || '',
                  i.invoice_date,
                  i.due_date || '',
                  i.currency,
                  num(i.total_amount),
                  num(i.amount_paid),
                  num(i.amount_remaining),
                  i.status,
                ]),
              ])
            }
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export CSV
          </Button>
          <Button onClick={() => setInvoiceModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New invoice
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Billed', value: money(totals.billed), icon: Receipt },
          { label: 'Collected', value: money(totals.collected), icon: Wallet },
          { label: 'Outstanding', value: money(totals.outstanding), icon: CreditCard },
          { label: 'Overdue invoices', value: totals.overdueCount, icon: AlertCircle },
        ].map((stat) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{stat.label}</p>
                <p className="mt-1 text-2xl font-bold text-text">{stat.value}</p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-50 text-slate-700">
                <stat.icon className="h-5 w-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${
              tab === t.id
                ? 'border-primary-600 text-primary-700'
                : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : tab === 'invoices' ? (
        invoices.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-8 w-8 text-text-light" />}
            title="No invoices yet"
            description="Raise an invoice to start tracking payments and receivables."
          />
        ) : (
          <div className="space-y-3">
            {selectedInvoiceIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary-200 bg-primary-50 px-4 py-2.5 text-sm">
                <span className="font-semibold text-primary-900">
                  {selectedInvoiceIds.length} invoice(s) selected for batch settlement
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={batchMethod}
                    onChange={(e) => setBatchMethod(e.target.value)}
                    className="rounded border border-border bg-white px-2.5 py-1.5 text-xs text-text"
                  >
                    {paymentMethods.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                  <Button size="sm" isLoading={saving} onClick={() => void runBatchPayment()}>
                    Batch settle selected
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedInvoiceIds([])}>
                    Clear
                  </Button>
                </div>
              </div>
            )}
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[940px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase tracking-wide text-text-muted">
                  <th className="px-3 py-3 w-8">Pay</th>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Issued</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => {
                  const balance = num(invoice.amount_remaining);
                  const overdue =
                    balance > 0 &&
                    invoice.due_date &&
                    new Date(invoice.due_date).getTime() < Date.now() &&
                    !['cancelled', 'refunded', 'paid'].includes(invoice.status);
                  const canBatch =
                    balance > 0 &&
                    (invoice.type || 'standard') !== 'credit_note' &&
                    !['cancelled', 'refunded', 'paid'].includes(invoice.status);
                  return (
                    <tr key={invoice.id} className="border-b border-border last:border-0">
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          disabled={!canBatch}
                          checked={selectedInvoiceIds.includes(invoice.id)}
                          onChange={() => toggleInvoiceSelect(invoice.id)}
                          aria-label={`Select ${invoice.invoice_number}`}
                        />
                      </td>
                      <td className="px-4 py-3 font-semibold text-text">
                        <div>{invoice.invoice_number}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] font-normal text-text-muted">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 capitalize">
                            {(invoice.type || 'standard').replace(/_/g, ' ')}
                          </span>
                          {Array.isArray(invoice.line_items) && invoice.line_items.length > 0 && (
                            <span>{invoice.line_items.length} lines</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-text-muted">{invoice.supplier_name || '—'}</td>
                      <td className="px-4 py-3 text-text-muted">{dateLabel(invoice.invoice_date)}</td>
                      <td className={`px-4 py-3 ${overdue ? 'font-semibold text-danger-600' : 'text-text-muted'}`}>
                        {dateLabel(invoice.due_date)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-text">{money(invoice.total_amount, invoice.currency)}</td>
                      <td className="px-4 py-3 text-right text-success-700">{money(invoice.amount_paid, invoice.currency)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-text">{money(balance, invoice.currency)}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          {getStatusBadge(invoice.status)}
                          {overdue && <Badge variant="danger">Overdue</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          {invoice.status === 'draft' && (
                            <Button variant="ghost" size="sm" onClick={() => setStatus(invoice, 'sent')} leftIcon={<Send className="h-3 w-3" />}>
                              Send
                            </Button>
                          )}
                          {balance > 0 && !['cancelled', 'refunded'].includes(invoice.status) && (
                            <Button variant="ghost" size="sm" onClick={() => openPayment(invoice)} leftIcon={<CreditCard className="h-3 w-3" />}>
                              Pay
                            </Button>
                          )}
                          {(invoice.type || 'standard') === 'standard' && !['cancelled', 'draft'].includes(invoice.status) && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setNoteForm({ amount: '', reason: '', notes: '' });
                                  setNoteModal({ kind: 'credit', invoice });
                                }}
                              >
                                Credit
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setNoteForm({ amount: '', reason: '', notes: '' });
                                  setNoteModal({ kind: 'debit', invoice });
                                }}
                              >
                                Debit
                              </Button>
                            </>
                          )}
                          {balance <= 0 && invoice.status !== 'paid' && (
                            <Button variant="ghost" size="sm" onClick={() => setStatus(invoice, 'paid')} leftIcon={<CheckCircle2 className="h-3 w-3 text-success-600" />}>
                              Close
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => void openReceipt(invoice.id)} leftIcon={<FileText className="h-3 w-3" />}>
                            Receipt
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          </div>
        )
      ) : tab === 'payments' ? (
        payments.length === 0 ? (
          <EmptyState
            icon={<CreditCard className="h-8 w-8 text-text-light" />}
            title="No payments recorded"
            description="Payments recorded against invoices will show up here with their reference numbers."
          />
        ) : (
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase tracking-wide text-text-muted">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 text-text-muted">{dateLabel(payment.created_at || payment.payment_date)}</td>
                    <td className="px-4 py-3 font-medium text-text">{payment.transaction_reference || payment.reference_number || '—'}</td>
                    <td className="px-4 py-3 capitalize text-text-muted">{(payment.payment_method || '').replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3 text-right font-semibold text-text">{money(payment.amount, payment.currency)}</td>
                    <td className="px-4 py-3">{getStatusBadge(payment.status || 'completed')}</td>
                    <td className="px-4 py-3 text-right">
                      {payment.status === 'completed' && payment.transaction_type !== 'refund' && Number(payment.amount) > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setRefundForm({ amount: String(payment.amount), reason: '' });
                            setRefundTxn(payment);
                          }}
                          leftIcon={<RotateCcw className="h-3 w-3" />}
                        >
                          Refund
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
      ) : tab === 'terms' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5 space-y-4">
            <h3 className="font-semibold text-text">Payment Terms</h3>
            <form onSubmit={createTerm} className="grid gap-3 sm:grid-cols-3">
              <Input label="Term name" required value={termForm.name} onChange={(e) => setTermForm({ ...termForm, name: e.target.value })} placeholder="Net 45" />
              <Select
                label="Type"
                value={termForm.type}
                options={[
                  { value: 'net_30', label: 'Net 30' },
                  { value: 'net_60', label: 'Net 60' },
                  { value: 'net_90', label: 'Net 90' },
                  { value: 'advance', label: 'Advance' },
                  { value: 'escrow', label: 'Escrow' },
                  { value: 'letter_of_credit', label: 'Letter of Credit' },
                ]}
                onChange={(e) => setTermForm({ ...termForm, type: e.target.value })}
              />
              <Input label="Days" type="number" min={0} required value={termForm.days} onChange={(e) => setTermForm({ ...termForm, days: e.target.value })} />
              <div className="sm:col-span-3 flex justify-end">
                <Button type="submit" size="sm" isLoading={saving}>Add payment term</Button>
              </div>
            </form>
            <div className="space-y-2 border-t border-border pt-3">
              {terms.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                  <div>
                    <span className="font-medium">{t.name}</span>{' '}
                    <span className="text-xs text-text-muted">({t.type} · {t.days}d)</span>
                    {t.is_default && <Badge variant="success" className="ml-2">Default</Badge>}
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => void deleteTerm(t.id)}>Delete</Button>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-text">Recurring Invoice Schedules</h3>
              <Button size="sm" variant="outline" isLoading={saving} onClick={() => void runRecurringSweep()}>Run sweep now</Button>
            </div>
            <form onSubmit={createRecurring} className="grid gap-3 sm:grid-cols-3">
              <Select
                label="Template invoice"
                required
                placeholder="Select invoice"
                value={recurringForm.template_invoice_id}
                options={invoices.filter((i) => !['credit_note', 'debit_note', 'recurring'].includes(i.type)).map((i) => ({ value: i.id, label: `${i.invoice_number} (${money(i.total_amount, i.currency)})` }))}
                onChange={(e) => setRecurringForm({ ...recurringForm, template_invoice_id: e.target.value })}
              />
              <Select
                label="Frequency"
                value={recurringForm.frequency}
                options={[
                  { value: 'weekly', label: 'Weekly' },
                  { value: 'monthly', label: 'Monthly' },
                  { value: 'quarterly', label: 'Quarterly' },
                  { value: 'yearly', label: 'Yearly' },
                ]}
                onChange={(e) => setRecurringForm({ ...recurringForm, frequency: e.target.value })}
              />
              <Input
                label="Start date"
                type="date"
                required
                value={recurringForm.start_date}
                onChange={(e) => setRecurringForm({
                  ...recurringForm,
                  start_date: e.target.value,
                  day_of_month: e.target.value ? String(Number(e.target.value.slice(-2))) : recurringForm.day_of_month,
                })}
              />
              {(recurringForm.frequency === 'monthly' || recurringForm.frequency === 'quarterly') && (
                <Input
                  label="Billing day"
                  type="number"
                  min={1}
                  max={31}
                  required
                  value={recurringForm.day_of_month}
                  helperText="Shorter months use their final calendar day."
                  onChange={(e) => setRecurringForm({ ...recurringForm, day_of_month: e.target.value })}
                />
              )}
              <Input
                label="End date (optional)"
                type="date"
                min={recurringForm.start_date}
                value={recurringForm.end_date}
                onChange={(e) => setRecurringForm({ ...recurringForm, end_date: e.target.value })}
              />
              <div className="sm:col-span-3 flex justify-end">
                <Button type="submit" size="sm" isLoading={saving}>Schedule recurring</Button>
              </div>
            </form>
            <div className="space-y-2 border-t border-border pt-3">
              {recurring.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                  <div>
                    <p className="font-medium capitalize">{r.frequency} · {r.supplier_name || 'Supplier'}</p>
                    <p className="text-xs text-text-muted">
                      Runs: {r.runs_count} · Next: {r.is_active ? dateLabel(r.next_run) : 'Schedule complete'} · Last issued: {dateLabel(r.last_run)}
                    </p>
                    {r.last_error && (
                      <p role="status" className="mt-1 text-xs text-amber-700">
                        {r.last_error} {r.last_failure_at ? `Last attempt: ${dateLabel(r.last_failure_at)}` : ''}
                      </p>
                    )}
                  </div>
                  <Button size="sm" variant="outline" onClick={() => void toggleRecurring(r.id)}>
                    {r.is_active ? 'Pause' : 'Resume'}
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : tab === 'treasury' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-text">Bank Statement Auto-Reconciliation</h3>
              <Button size="sm" variant="outline" isLoading={saving} onClick={() => void runDunning()}>Run dunning sweep</Button>
            </div>
            <form onSubmit={runBankReconcile} className="space-y-3">
              <textarea
                className="w-full min-h-24 rounded-lg border border-border p-3 font-mono text-xs"
                value={reconcileInput}
                onChange={(e) => setReconcileInput(e.target.value)}
                placeholder="UTR-99102,15000,2026-11-29,Apex Metals"
              />
              <Button type="submit" size="sm" isLoading={saving}>Match bank entries</Button>
            </form>
            {reconcileResult && (
              <div className="rounded-lg bg-slate-50 p-3 text-xs space-y-1">
                <p><strong>Matched:</strong> {reconcileResult.matched?.length || 0} · <strong>Ambiguous:</strong> {reconcileResult.ambiguous?.length || 0} · <strong>Unmatched:</strong> {reconcileResult.unmatched?.length || 0}</p>
              </div>
            )}
            {dunningResult && (
              <div className="rounded-lg bg-amber-50 p-3 text-xs">
                <p><strong>Dunning notices generated:</strong> {dunningResult.reminders_sent}</p>
              </div>
            )}
          </Card>
          <Card className="p-5 space-y-4">
            <h3 className="font-semibold text-text">Multi-Currency Exchange Rates & Converter</h3>
            <form onSubmit={saveAndConvertFx} className="grid gap-3 sm:grid-cols-4">
              <Input label="From" value={fxForm.from_currency} onChange={(e) => setFxForm({ ...fxForm, from_currency: e.target.value.toUpperCase() })} />
              <Input label="To" value={fxForm.to_currency} onChange={(e) => setFxForm({ ...fxForm, to_currency: e.target.value.toUpperCase() })} />
              <Input label="Rate" type="number" step="0.0001" value={fxForm.rate} onChange={(e) => setFxForm({ ...fxForm, rate: e.target.value })} />
              <Input label="Amount" type="number" step="0.01" value={fxForm.convert_amount} onChange={(e) => setFxForm({ ...fxForm, convert_amount: e.target.value })} />
              <div className="sm:col-span-4 flex items-center justify-between">
                {fxResult ? (
                  <span className="text-sm font-semibold text-primary-700">
                    {fxResult.amount} {fxResult.from} = {Number(fxResult.converted).toFixed(2)} {fxResult.to} (rate {fxResult.rate})
                  </span>
                ) : <span />}
                <Button type="submit" size="sm" isLoading={saving}>Save rate & convert</Button>
              </div>
            </form>
            <div className="space-y-1 border-t border-border pt-3 text-xs">
              {fxRates.map((r) => (
                <div key={r.id} className="flex justify-between">
                  <span>{r.from_currency} → {r.to_currency}</span>
                  <span className="font-semibold">{r.rate}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : tab === 'tax' ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Taxable Base', value: money(taxSummary?.taxable_subtotal ?? 0) },
              { label: 'Billed GST / Tax', value: money(taxSummary?.standard_tax_total ?? 0) },
              { label: 'Credit Note Tax Adj.', value: money(taxSummary?.credit_tax_adjustment ?? 0) },
              { label: 'Net Tax Liability', value: `${money(taxSummary?.net_tax_liability ?? 0)} (${taxSummary?.effective_tax_rate_pct ?? 0}%)` },
            ].map((item) => (
              <Card key={item.label} className="p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{item.label}</p>
                <p className="mt-1 text-xl font-bold text-text">{item.value}</p>
              </Card>
            ))}
          </div>
          {Array.isArray(taxSummary?.breakdown) && taxSummary.breakdown.length > 0 && (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Tax Type</th>
                    <th className="px-4 py-3 text-right">Lines</th>
                    <th className="px-4 py-3 text-right">Taxable Amount</th>
                    <th className="px-4 py-3 text-right">Tax Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {taxSummary.breakdown.map((row: any) => (
                    <tr key={row.tax_type} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-semibold text-text">{row.tax_type}</td>
                      <td className="px-4 py-3 text-right">{row.count}</td>
                      <td className="px-4 py-3 text-right">{money(row.taxable_amount)}</td>
                      <td className="px-4 py-3 text-right font-semibold">{money(row.tax_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { key: 'current', label: 'Current' },
              { key: 'days_1_30', label: '1–30 days' },
              { key: 'days_31_60', label: '31–60 days' },
              { key: 'days_61_90', label: '61–90 days' },
              { key: 'days_90_plus', label: '90+ days' },
            ].map((bucket) => (
              <Card key={bucket.key} className="p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{bucket.label}</p>
                <p className={`mt-1 text-lg font-bold ${bucket.key === 'days_90_plus' && num(aging?.buckets?.[bucket.key]) > 0 ? 'text-danger-600' : 'text-text'}`}>
                  {money(aging?.buckets?.[bucket.key])}
                </p>
              </Card>
            ))}
          </div>
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-text">Receivables summary</h3>
            <p className="mt-1 text-sm text-text-muted">
              Total outstanding: <strong className="text-text">{money(aging?.total_outstanding ?? totals.outstanding)}</strong>
            </p>
            <p className="mt-1 text-xs text-text-muted">
              Aging is calculated from open invoice due dates. Payments automatically reduce the outstanding balance.
            </p>
          </Card>
        </div>
      )}

      <Modal isOpen={invoiceModal} onClose={() => setInvoiceModal(false)} title="New invoice" size="md">
        <form onSubmit={createInvoice} className="space-y-4">
          <Input label="Supplier name" value={invoiceForm.supplier_name} onChange={(e) => setInvoiceForm({ ...invoiceForm, supplier_name: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Invoice date" type="date" required value={invoiceForm.invoice_date} onChange={(e) => setInvoiceForm({ ...invoiceForm, invoice_date: e.target.value })} />
            <Input label="Due date" type="date" value={invoiceForm.due_date} onChange={(e) => setInvoiceForm({ ...invoiceForm, due_date: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Subtotal" type="number" min={0} step="0.01" required value={invoiceForm.subtotal} onChange={(e) => setInvoiceForm({ ...invoiceForm, subtotal: e.target.value })} />
            <Input label="Tax / GST" type="number" min={0} step="0.01" value={invoiceForm.tax_amount} onChange={(e) => setInvoiceForm({ ...invoiceForm, tax_amount: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Shipping" type="number" min={0} step="0.01" value={invoiceForm.shipping_amount} onChange={(e) => setInvoiceForm({ ...invoiceForm, shipping_amount: e.target.value })} />
            <Input label="Discount" type="number" min={0} step="0.01" value={invoiceForm.discount_amount} onChange={(e) => setInvoiceForm({ ...invoiceForm, discount_amount: e.target.value })} />
          </div>
          <div className="flex items-center justify-between border border-border bg-surface-muted px-4 py-3">
            <span className="text-sm font-medium text-text-muted">Invoice total</span>
            <span className="text-lg font-bold text-text">{money(invoiceTotal, invoiceForm.currency)}</span>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setInvoiceModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving} disabled={invoiceTotal <= 0}>Create invoice</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!paymentInvoice} onClose={() => setPaymentInvoice(null)} title={`Record payment — ${paymentInvoice?.invoice_number || ''}`} size="md">
        <form onSubmit={recordPayment} className="space-y-4">
          <p className="text-sm text-text-muted">
            Balance due: <strong className="text-text">{money(paymentInvoice?.amount_remaining, paymentInvoice?.currency)}</strong>
          </p>
          <Input
            label="Amount"
            type="number"
            min={0.01}
            step="0.01"
            required
            value={paymentForm.amount}
            onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
          />
          <Select
            label="Payment method"
            value={paymentForm.payment_method}
            options={paymentMethods}
            onChange={(e) => setPaymentForm({ ...paymentForm, payment_method: e.target.value })}
          />
          <Input
            label="Reference number"
            value={paymentForm.reference_number}
            onChange={(e) => setPaymentForm({ ...paymentForm, reference_number: e.target.value })}
            placeholder="UTR / cheque / transaction reference"
          />
          <Input
            label="Notes"
            value={paymentForm.notes}
            onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPaymentInvoice(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Record payment</Button>
          </div>
        </form>
      </Modal>
      <Modal
        isOpen={!!noteModal}
        onClose={() => setNoteModal(null)}
        title={`${noteModal?.kind === 'credit' ? 'Issue credit note' : 'Issue debit note'} — ${noteModal?.invoice?.invoice_number || ''}`}
        size="md"
      >
        <form onSubmit={submitAdjustmentNote} className="space-y-4">
          <p className="text-sm text-text-muted">
            {noteModal?.kind === 'credit'
              ? 'Reduces the outstanding payable balance on the original invoice and counts toward PO three-way match.'
              : 'Increases the billed total and remaining balance on the original invoice.'}
          </p>
          <Input
            label="Adjustment amount"
            type="number"
            min={0.01}
            step="0.01"
            required
            value={noteForm.amount}
            onChange={(e) => setNoteForm({ ...noteForm, amount: e.target.value })}
          />
          <Input
            label="Reason"
            required
            value={noteForm.reason}
            onChange={(e) => setNoteForm({ ...noteForm, reason: e.target.value })}
            placeholder="Returned goods, pricing discrepancy, freight surcharge…"
          />
          <Input
            label="Notes (optional)"
            value={noteForm.notes}
            onChange={(e) => setNoteForm({ ...noteForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setNoteModal(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              {noteModal?.kind === 'credit' ? 'Issue credit note' : 'Issue debit note'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!receiptData} onClose={() => setReceiptData(null)} title={`Receipt · ${receiptData?.receipt_id || ''}`} size="md">
        {receiptData && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="font-semibold">{receiptData.organization?.name || 'Workspace'} · Invoice {receiptData.invoice?.number}</p>
              <p className="text-xs text-text-muted">Generated {dateLabel(receiptData.generated_at)} · Status: {receiptData.invoice?.status}</p>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded border border-border p-2"><p className="text-text-muted">Total</p><p className="font-bold">{money(receiptData.amounts?.total, receiptData.amounts?.currency)}</p></div>
              <div className="rounded border border-border p-2"><p className="text-text-muted">Paid</p><p className="font-bold text-green-700">{money(receiptData.amounts?.paid, receiptData.amounts?.currency)}</p></div>
              <div className="rounded border border-border p-2"><p className="text-text-muted">Remaining</p><p className="font-bold">{money(receiptData.amounts?.remaining, receiptData.amounts?.currency)}</p></div>
            </div>
            {Array.isArray(receiptData.payments) && receiptData.payments.length > 0 && (
              <div>
                <p className="font-semibold text-xs uppercase text-text-muted mb-1">Settled transactions</p>
                {receiptData.payments.map((p: any) => (
                  <div key={p.id} className="flex justify-between border-t border-border py-1.5 text-xs">
                    <span>{p.reference} ({p.method})</span>
                    <span className="font-semibold">{money(p.amount, receiptData.amounts?.currency)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal isOpen={!!refundTxn} onClose={() => setRefundTxn(null)} title="Issue payment refund" size="sm">
        <form onSubmit={submitRefund} className="space-y-4">
          <Input label="Refund amount" type="number" min={0.01} step="0.01" required value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })} />
          <Input label="Reason" required value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} placeholder="Duplicate payment, cancelled order…" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRefundTxn(null)}>Cancel</Button>
            <Button type="submit" variant="danger" isLoading={saving}>Confirm refund</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
