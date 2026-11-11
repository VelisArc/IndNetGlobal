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
} from 'lucide-react';
import { apiGet, apiPost, apiPut } from '@/lib/api';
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
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'invoices' | 'payments' | 'aging'>('invoices');
  const [invoiceModal, setInvoiceModal] = useState(false);
  const [paymentInvoice, setPaymentInvoice] = useState<any | null>(null);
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
    const [inv, pay, age] = await Promise.allSettled([
      apiGet<any[]>('/private/payment/invoices'),
      apiGet<any[]>('/private/payment/payments'),
      apiGet<any>('/private/payment/aging-report'),
    ]);
    if (inv.status === 'fulfilled' && Array.isArray(inv.value)) setInvoices(inv.value);
    if (pay.status === 'fulfilled' && Array.isArray(pay.value)) setPayments(pay.value);
    if (age.status === 'fulfilled' && age.value) setAging(age.value);
    if ([inv, pay].every((r) => r.status === 'rejected')) {
      toast.error('Failed to load payments');
    }
    setLoading(false);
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

  const tabs = [
    { id: 'invoices' as const, label: 'Invoices', icon: Receipt },
    { id: 'payments' as const, label: 'Payments', icon: CreditCard },
    { id: 'aging' as const, label: 'Aging', icon: AlertCircle },
  ];

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Payments</h2>
          <p className="mt-1 text-sm text-text-muted">
            Invoices, collections and receivables aging for your organisation.
          </p>
        </div>
        <Button onClick={() => setInvoiceModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
          New invoice
        </Button>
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
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase tracking-wide text-text-muted">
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
                  return (
                    <tr key={invoice.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-semibold text-text">{invoice.invoice_number}</td>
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
                          {balance <= 0 && invoice.status !== 'paid' && (
                            <Button variant="ghost" size="sm" onClick={() => setStatus(invoice, 'paid')} leftIcon={<CheckCircle2 className="h-3 w-3 text-success-600" />}>
                              Close
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )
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
    </div>
  );
}
