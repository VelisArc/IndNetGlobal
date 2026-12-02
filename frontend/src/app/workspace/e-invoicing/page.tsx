'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  CreditCard,
  Truck,
  FileCheck,
  AlertTriangle,
  RefreshCw,
  Plus,
  Download,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton, SkeletonTable } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type DocType = 'b2b_invoice' | 'export_invoice' | 'debit_note' | 'credit_note';
type InvoiceStatus =
  | 'draft'
  | 'generated'
  | 'irn_pending'
  | 'irn_generated'
  | 'irn_failed'
  | 'cancelled';

interface Einvoice {
  id: string;
  invoice_number: string;
  doc_type: DocType;
  status: InvoiceStatus;
  currency: string;
  invoice_date: string | null;
  supplier_gstin: string | null;
  buyer_gstin: string | null;
  grand_total: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  cess_total: number;
  irn: string | null;
  irn_date: Date | null;
  eway_bill_number: string;
  eway_bill_date: Date | null;
  line_items: Array<{
    item_name: string;
    hsn_code: string;
    quantity: number;
    unit_price: number;
    total_amount: number;
    gst_rate: number;
    cgst_amount: number;
    sgst_amount: number;
    igst_amount: number;
    cess_amount: number;
  }>;
  created_at: string;
}

interface EinvoiceSummary {
  total_einvoices: number;
  total_value: number;
  draft_einvoices: number;
  irn_generated: number;
  irn_pending: number;
  irn_failed: number;
  ewaybills_generated: number;
  gstr_returns_filed: number;
}

const DOC_TYPES: Array<{ value: DocType; label: string }> = [
  { value: 'b2b_invoice', label: 'B2B Invoice' },
  { value: 'export_invoice', label: 'Export Invoice' },
  { value: 'debit_note', label: 'Debit Note' },
  { value: 'credit_note', label: 'Credit Note' },
];

const STATUS_TONE: Record<InvoiceStatus, 'default' | 'secondary' | 'destructive' | 'success' | 'outline'> = {
  draft: 'outline',
  generated: 'secondary',
  irn_pending: 'outline',
  irn_generated: 'success',
  irn_failed: 'destructive',
  cancelled: 'destructive',
};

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
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `INR ${amount.toLocaleString('en-IN')}`;
  }
};

type LineItemField = 'item_name' | 'description' | 'hsn_code' | 'quantity' | 'unit' | 'unit_price' | 'gst_rate' | 'cess_amount';

interface LineItemProps {
  index: number;
  item: {
    item_name: string;
    description: string;
    hsn_code: string;
    quantity: string;
    unit: string;
    unit_price: string;
    gst_rate: string;
    cess_amount: string;
  };
  onChange: (field: LineItemField, value: string) => void;
  onRemove: () => void;
}

function LineItem({ index, item, onChange, onRemove }: LineItemProps) {
  return (
    <div className="grid gap-2 sm:grid-cols-6 border border-slate-200 p-2 rounded">
      <Input
        label="Item"
        value={item.item_name}
        onChange={(e) => onChange('item_name', e.target.value)}
      />
      <Input
        label="HSN"
        value={item.hsn_code}
        onChange={(e) => onChange('hsn_code', e.target.value)}
      />
      <Input
        label="Qty"
        type="number"
        value={item.quantity}
        onChange={(e) => onChange('quantity', e.target.value)}
      />
      <Input
        label="Unit Price"
        type="number"
        step="0.01"
        value={item.unit_price}
        onChange={(e) => onChange('unit_price', e.target.value)}
      />
      <Input
        label="GST %"
        type="number"
        step="0.01"
        value={item.gst_rate}
        onChange={(e) => onChange('gst_rate', e.target.value)}
      />
      <Button type="button" variant="outline" size="sm" onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}

export default function EInvoicingPage() {
  const [summary, setSummary] = useState<EinvoiceSummary | null>(null);
  const [einvoices, setEinvoices] = useState<Einvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'register' | 'gstr'>('register');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterDocType, setFilterDocType] = useState('');
  const [search, setSearch] = useState('');
  const [createModal, setCreateModal] = useState(false);
  const [irnModal, setIrnModal] = useState(false);
  const [ewayModal, setEwayModal] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Einvoice | null>(null);
  const [saving, setSaving] = useState(false);
  type GstrFormType = 'gstr_1' | 'gstr_2b' | 'gstr_3b' | 'gstr_4' | 'gstr_9';
  const [gstrForm, setGstrForm] = useState<{ form_type: GstrFormType; period: string }>({ form_type: 'gstr_1', period: '' });

  const emptyForm = {
    doc_type: 'b2b_invoice' as DocType,
    currency: 'INR',
    invoice_date: '',
    supplier: {
      gstin: '',
      legal_name: '',
      trade_name: '',
      address: '',
      city: '',
      state: '',
      state_code: '',
      pin_code: '',
      email: '',
      phone: '',
    },
    buyer: {
      gstin: '',
      legal_name: '',
      trade_name: '',
      address: '',
      city: '',
      state: '',
      state_code: '',
      pin_code: '',
      email: '',
      phone: '',
    },
    line_items: [
      {
        item_name: '',
        description: '',
        hsn_code: '',
        quantity: '1',
        unit: 'pcs',
        unit_price: '0',
        gst_rate: '18',
        cess_amount: '0',
      },
    ],
  };
  const [form, setForm] = useState(emptyForm);

  const loadAll = useCallback(async () => {
    try {
      const [sumRes, listRes] = await Promise.all([
        apiGet<EinvoiceSummary>('/private/e-invoicing/summary'),
        apiGet<Einvoice[]>(`/private/e-invoicing/invoices`),
      ]);
      setSummary(sumRes || null);
      const list = Array.isArray(listRes) ? listRes : [];
      const filtered = list.filter((e) => {
        if (filterStatus && e.status !== filterStatus) return false;
        if (filterDocType && e.doc_type !== filterDocType) return false;
        if (search) {
          const q = search.toLowerCase();
          return (
            e.invoice_number.toLowerCase().includes(q) ||
            (e.supplier_gstin || '').toLowerCase().includes(q) ||
            (e.buyer_gstin || '').toLowerCase().includes(q)
          );
        }
        return true;
      });
      setEinvoices(filtered);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load e-invoices'));
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterDocType, search]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const addLineItem = () => {
    setForm((prev) => ({
      ...prev,
      line_items: [
        ...prev.line_items,
        {
          item_name: '',
          description: '',
          hsn_code: '',
          quantity: '1',
          unit: 'pcs',
          unit_price: '0',
          gst_rate: '18',
          cess_amount: '0',
        },
      ],
    }));
  };

  const removeLineItem = (index: number) => {
    setForm((prev) => ({
      ...prev,
      line_items: prev.line_items.filter((_, i) => i !== index),
    }));
  };

  const updateLineItemField = (index: number, field: LineItemField, value: string) => {
    setForm((prev) => ({
      ...prev,
      line_items: prev.line_items.map((li, i) =>
        i === index ? { ...li, [field]: value } : li
      ),
    }));
  };

  const updateSupplierField = (field: string, value: string) => {
    setForm((prev) => ({
      ...prev,
      supplier: { ...prev.supplier, [field]: value },
    }));
  };

  const updateBuyerField = (field: string, value: string) => {
    setForm((prev) => ({
      ...prev,
      buyer: { ...prev.buyer, [field]: value },
    }));
  };

  const createEinvoice = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/e-invoicing/invoices', {
        doc_type: form.doc_type,
        currency: form.currency,
        invoice_date: form.invoice_date || undefined,
        supplier: form.supplier,
        buyer: form.buyer,
        line_items: form.line_items.map((li) => ({
          item_name: li.item_name,
          description: li.description,
          hsn_code: li.hsn_code,
          quantity: Number(li.quantity) || 0,
          unit: li.unit,
          unit_price: Number(li.unit_price) || 0,
          gst_rate: Number(li.gst_rate) || 0,
          cess_amount: Number(li.cess_amount) || 0,
        })),
      });
      toast.success('E-invoice created');
      setCreateModal(false);
      setForm(emptyForm);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to create e-invoice'));
    } finally {
      setSaving(false);
    }
  };

  const generateIrn = async (id: string) => {
    setSaving(true);
    try {
      const res: any = await apiPost(`/private/e-invoicing/invoices/${id}/irn`, {});
      toast.success(`IRN generated: ${res.einvoice?.irn || res.irn || 'generated'}`);
      setIrnModal(false);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'IRN generation failed'));
    } finally {
      setSaving(false);
    }
  };

  const generateEwayBill = async (id: string) => {
    setSaving(true);
    try {
      await apiPost(`/private/e-invoicing/invoices/${id}/eway-bill`, {
        mode: 'road',
        from_address: '',
        to_address: '',
        place_of_supply: '',
      });
      toast.success('E-way bill generated');
      setEwayModal(false);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'E-way bill generation failed'));
    } finally {
      setSaving(false);
    }
  };

  const cancelInvoice = async (id: string, reason: string) => {
    setSaving(true);
    try {
      await apiPatch(`/private/e-invoicing/invoices/${id}/cancel`, { reason });
      toast.success('E-invoice cancelled');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to cancel e-invoice'));
    } finally {
      setSaving(false);
    }
  };

  const generateGstr = async () => {
    setSaving(true);
    try {
      await apiPost('/private/e-invoicing/gstr-returns', {
        form_type: gstrForm.form_type,
        period: gstrForm.period,
      });
      toast.success(`GSTR ${gstrForm.form_type.toUpperCase()} generated`);
      setGstrForm({ form_type: 'gstr_1', period: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'GSTR generation failed'));
    } finally {
      setSaving(false);
    }
  };

  const exportRegister = () => {
    if (!einvoices.length) {
      toast.error('No e-invoices to export');
      return;
    }
    exportCsv('e-invoices.csv', [
      ['Invoice #', 'Type', 'Status', 'Supplier GSTIN', 'Buyer GSTIN', 'Grand Total', 'IRN', 'Date'],
      ...einvoices.map((e) => [
        e.invoice_number,
        e.doc_type,
        e.status,
        e.supplier_gstin || '-',
        e.buyer_gstin || '-',
        e.grand_total,
        e.irn || '-',
        e.invoice_date || '-',
      ]),
    ]);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
        <SkeletonTable rows={6} />
      </div>
    );
  }

  const visibleInvoices = einvoices;

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">E-Invoicing & GST</h1>
          <p className="mt-1 text-sm text-slate-500">
            Generate GST-compliant e-invoices, obtain IRNs, generate e-way bills,
            and file GSTR returns.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={loadAll}>
            Refresh
          </Button>
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={exportRegister}>
            Export CSV
          </Button>
          <Button onClick={() => setCreateModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Create E-Invoice
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Total E-Invoices', value: summary.total_einvoices, icon: FileText },
            { label: 'Total Value', value: money(summary.total_value), icon: CreditCard },
            { label: 'IRN Generated', value: summary.irn_generated, icon: FileCheck },
            { label: 'IRN Pending', value: summary.irn_pending, icon: AlertTriangle },
            { label: 'E-Way Bills', value: summary.ewaybills_generated, icon: Truck },
          ].map((kpi) => (
            <Card key={kpi.label} className="p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{kpi.label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {[['register', 'E-Invoice Register'], ['gstr', 'GSTR Returns'] as const].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key as 'register' | 'gstr')}
              className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-none ${
                tab === key ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-500 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Select label="Status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="">All statuses</option>
            {[
              'draft',
              'generated',
              'irn_pending',
              'irn_generated',
              'irn_failed',
              'cancelled',
            ].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Select label="Doc type" value={filterDocType} onChange={(e) => setFilterDocType(e.target.value)}>
            <option value="">All types</option>
            {DOC_TYPES.map((dt) => (
              <option key={dt.value} value={dt.value}>{dt.label}</option>
            ))}
          </Select>
          <Input
            placeholder="Search invoice #, GSTIN…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64"
          />
        </div>
      </div>

      {tab === 'register' ? (
        <div className="space-y-3">
          {visibleInvoices.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-8 w-8" />}
              title="No e-invoices yet"
              description="Create your first GST-compliant e-invoice to get started."
              action={
                <Button onClick={() => setCreateModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
                  Create E-Invoice
                </Button>
              }
            />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 text-left">Invoice #</th>
                    <th className="px-4 py-3 text-left">Type</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Supplier GSTIN</th>
                    <th className="px-4 py-3 text-left">Buyer GSTIN</th>
                    <th className="px-4 py-3 text-right">Grand Total</th>
                    <th className="px-4 py-3 text-left">IRN</th>
                    <th className="px-4 py-3 text-left">E-Way Bill</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleInvoices.map((e) => (
                    <tr key={e.id}>
                      <td className="px-4 py-3 font-medium">{e.invoice_number}</td>
                      <td className="px-4 py-3 text-text-muted">{e.doc_type}</td>
                      <td className="px-4 py-3">
                        <Badge variant={STATUS_TONE[e.status] || 'default'}>{e.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-text-muted">{e.supplier_gstin || '-'}</td>
                      <td className="px-4 py-3 text-text-muted">{e.buyer_gstin || '-'}</td>
                      <td className="px-4 py-3 text-right font-semibold">{money(e.grand_total)}</td>
                      <td className="px-4 py-3 text-text-muted">{e.irn || '-'}</td>
                      <td className="px-4 py-3 text-text-muted">{e.eway_bill_number || '-'}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setSelectedInvoice(e);
                              setIrnModal(true);
                            }}
                          >
                            IRN
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setSelectedInvoice(e);
                              setEwayModal(true);
                            }}
                          >
                            E-Way
                          </Button>
                          {e.status !== 'cancelled' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                if (window.confirm('Cancel this e-invoice?')) {
                                  const reason = window.prompt('Cancellation reason:');
                                  if (reason) cancelInvoice(e.id, reason);
                                }
                              }}
                            >
                              Cancel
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
      ) : null}

      {tab === 'gstr' ? (
        <div className="space-y-3">
          <Card className="p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Generate GSTR Return</h3>
            <form onSubmit={generateGstr} className="grid gap-3 sm:grid-cols-3">
              <Select
                label="Form Type"
                value={gstrForm.form_type}
                onChange={(e) => setGstrForm({ ...gstrForm, form_type: e.target.value as GstrFormType })}
              >
                <option value="gstr_1">GSTR-1</option>
                <option value="gstr_2b">GSTR-2B</option>
                <option value="gstr_3b">GSTR-3B</option>
                <option value="gstr_4">GSTR-4</option>
                <option value="gstr_9">GSTR-9</option>
              </Select>
              <Input
                label="Period (YYYY-MM)"
                type="text"
                placeholder="2026-12"
                value={gstrForm.period}
                onChange={(e) => setGstrForm({ ...gstrForm, period: e.target.value })}
                required
              />
              <Button type="submit" variant="primary" isLoading={saving}>
                Generate GSTR
              </Button>
            </form>
            <p className="mt-2 text-xs text-slate-500">
              GSTR returns are generated from existing e-invoices in the register.
            </p>
          </Card>
        </div>
      ) : null}

      {/* Create E-Invoice Modal */}
      <Modal
        isOpen={createModal}
        onClose={() => setCreateModal(false)}
        title="Create E-Invoice"
        size="lg"
      >
        <form onSubmit={createEinvoice} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Document Type"
              value={form.doc_type}
              onChange={(e) => setForm({ ...form, doc_type: e.target.value as DocType })}
              required
            >
              {DOC_TYPES.map((dt) => (
                <option key={dt.value} value={dt.value}>{dt.label}</option>
              ))}
            </Select>
            <Input
              label="Currency"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Invoice Date"
              type="date"
              value={form.invoice_date}
              onChange={(e) => setForm({ ...form, invoice_date: e.target.value })}
            />
            <Input label="Invoice Number (auto)" disabled />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="col-span-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Supplier</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="GSTIN"
                  value={form.supplier.gstin}
                  onChange={(e) => updateSupplierField('gstin', e.target.value)}
                />
                <Input
                  label="Legal Name"
                  value={form.supplier.legal_name}
                  onChange={(e) => updateSupplierField('legal_name', e.target.value)}
                />
                <Input
                  label="Trade Name"
                  value={form.supplier.trade_name}
                  onChange={(e) => updateSupplierField('trade_name', e.target.value)}
                />
                <Input
                  label="Address"
                  value={form.supplier.address}
                  onChange={(e) => updateSupplierField('address', e.target.value)}
                />
                <Input
                  label="City"
                  value={form.supplier.city}
                  onChange={(e) => updateSupplierField('city', e.target.value)}
                />
                <Input
                  label="State"
                  value={form.supplier.state}
                  onChange={(e) => updateSupplierField('state', e.target.value)}
                />
                <Input
                  label="State Code"
                  value={form.supplier.state_code}
                  onChange={(e) => updateSupplierField('state_code', e.target.value)}
                />
                <Input
                  label="Pin Code"
                  value={form.supplier.pin_code}
                  onChange={(e) => updateSupplierField('pin_code', e.target.value)}
                />
                <Input
                  label="Email"
                  value={form.supplier.email}
                  onChange={(e) => updateSupplierField('email', e.target.value)}
                />
                <Input
                  label="Phone"
                  value={form.supplier.phone}
                  onChange={(e) => updateSupplierField('phone', e.target.value)}
                />
              </div>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="col-span-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Buyer</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="GSTIN"
                  value={form.buyer.gstin}
                  onChange={(e) => updateBuyerField('gstin', e.target.value)}
                />
                <Input
                  label="Legal Name"
                  value={form.buyer.legal_name}
                  onChange={(e) => updateBuyerField('legal_name', e.target.value)}
                />
                <Input
                  label="Trade Name"
                  value={form.buyer.trade_name}
                  onChange={(e) => updateBuyerField('trade_name', e.target.value)}
                />
                <Input
                  label="Address"
                  value={form.buyer.address}
                  onChange={(e) => updateBuyerField('address', e.target.value)}
                />
                <Input
                  label="City"
                  value={form.buyer.city}
                  onChange={(e) => updateBuyerField('city', e.target.value)}
                />
                <Input
                  label="State"
                  value={form.buyer.state}
                  onChange={(e) => updateBuyerField('state', e.target.value)}
                />
                <Input
                  label="State Code"
                  value={form.buyer.state_code}
                  onChange={(e) => updateBuyerField('state_code', e.target.value)}
                />
                <Input
                  label="Pin Code"
                  value={form.buyer.pin_code}
                  onChange={(e) => updateBuyerField('pin_code', e.target.value)}
                />
                <Input
                  label="Email"
                  value={form.buyer.email}
                  onChange={(e) => updateBuyerField('email', e.target.value)}
                />
                <Input
                  label="Phone"
                  value={form.buyer.phone}
                  onChange={(e) => updateBuyerField('phone', e.target.value)}
                />
              </div>
            </div>
          </div>
          <div className="border-t border-slate-200 pt-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Line Items</h4>
            <div className="space-y-2">
              {form.line_items.map((item, index) => (
                <LineItem
                  key={index}
                  index={index}
                  item={item}
                  onChange={(field, value) => updateLineItemField(index, field, value)}
                  onRemove={() => removeLineItem(index)}
                />
              ))}
              <Button type="button" variant="outline" size="sm" onClick={addLineItem}>
                + Add Line Item
              </Button>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={saving}>
              Create E-Invoice
            </Button>
          </div>
        </form>
      </Modal>

      {/* IRN Modal */}
      <Modal
        isOpen={irnModal}
        onClose={() => setIrnModal(false)}
        title={selectedInvoice ? `Generate IRN · ${selectedInvoice.invoice_number}` : 'Generate IRN'}
        size="md"
      >
        <div className="space-y-3">
          {selectedInvoice && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Invoice</p>
                <p className="font-medium">{selectedInvoice.invoice_number}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Grand Total</p>
                <p className="font-semibold">{money(selectedInvoice.grand_total)}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Buyer GSTIN</p>
                <p className="text-text-muted">{selectedInvoice.buyer_gstin || '-'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">Status</p>
                <Badge variant={STATUS_TONE[selectedInvoice.status] || 'default'}>{selectedInvoice.status}</Badge>
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setIrnModal(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              isLoading={saving}
              onClick={() => selectedInvoice && generateIrn(selectedInvoice.id)}
            >
              Generate IRN
            </Button>
          </div>
        </div>
      </Modal>

      {/* E-Way Bill Modal */}
      <Modal
        isOpen={ewayModal}
        onClose={() => setEwayModal(false)}
        title={selectedInvoice ? `Generate E-Way Bill · ${selectedInvoice.invoice_number}` : 'Generate E-Way Bill'}
        size="md"
      >
        <div className="space-y-3">
          {selectedInvoice && (
            <p className="text-sm text-slate-600">
              Generating e-way bill for invoice <strong>{selectedInvoice.invoice_number}</strong>.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="From Address" required />
            <Input label="To Address" required />
            <Input label="Place of Supply" required />
            <Input label="Vehicle Number" />
            <Input label="Distance (km)" type="number" />
            <Input label="Mode" value="road" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEwayModal(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              isLoading={saving}
              onClick={() => selectedInvoice && generateEwayBill(selectedInvoice.id)}
            >
              Generate E-Way Bill
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
