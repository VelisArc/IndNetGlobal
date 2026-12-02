'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, AlertTriangle, ShieldCheck, Download, Truck, FileText, Activity, Calculator, Clock } from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPost, apiPatch } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type Tab = 'overview' | 'agreements' | 'stock' | 'consumption' | 'settlements';

const AGREEMENT_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'expired', label: 'Expired' },
  { value: 'terminated', label: 'Terminated' },
];

const STOCK_STATUS_OPTIONS = [
  { value: 'on_hand', label: 'On Hand' },
  { value: 'consumed', label: 'Consumed' },
  { value: 'returned', label: 'Returned' },
  { value: 'damaged', label: 'Damaged' },
];

const SETTLEMENT_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
  { value: 'paid', label: 'Paid' },
  { value: 'voided', label: 'Voided' },
];

interface ConsignmentAgreement {
  id: string;
  agreement_code: string;
  supplier_name: string;
  status: string;
  min_stock_value: number;
  reorder_trigger_value: number;
  created_at: string;
}

interface ConsignmentStock {
  id: string;
  sku: string;
  sku_name: string | null;
  location: string | null;
  quantity: number;
  unit_cost: number;
  min_quantity: number;
  reorder_quantity: number;
  status: string;
  created_at: string;
}

interface ConsignmentSettlement {
  id: string;
  settlement_code: string;
  status: string;
  period_start: string | null;
  period_end: string | null;
  net_amount: number;
  line_count: number;
  created_at: string;
}

interface ConsignmentSummary {
  agreements: { total: number; active: number };
  stock: { total: number; on_hand: number; on_hand_value: number };
  consumption: { total: number; unsettled: number };
  settlements: { total: number; draft: number; paid: number };
}

export default function ConsignmentPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<ConsignmentSummary | null>(null);
  const [agreements, setAgreements] = useState<ConsignmentAgreement[]>([]);
  const [stock, setStock] = useState<ConsignmentStock[]>([]);
  const [settlements, setSettlements] = useState<ConsignmentSettlement[]>([]);
  const [search, setSearch] = useState('');

  const [busy, setBusy] = useState(false);
  const [agreementModal, setAgreementModal] = useState(false);
  const [stockModal, setStockModal] = useState(false);
  const [settlementModal, setSettlementModal] = useState(false);

  const [agreementForm, setAgreementForm] = useState({
    supplier_name: '',
    terms: '',
    min_stock_value: '',
    reorder_trigger_value: '',
    status: 'draft' as string,
  });

  const [stockForm, setStockForm] = useState({
    agreement_id: '',
    sku: '',
    sku_name: '',
    location: '',
    quantity: '',
    unit_cost: '',
    min_quantity: '',
    reorder_quantity: '',
  });

  const [settlementForm, setSettlementForm] = useState({
    period_start: '',
    period_end: '',
    tax_rate_default: '18',
    notes: '',
  });

  const filteredStock = useMemo(() => {
    const term = search.trim().toLowerCase();
    return stock.filter((s) =>
      !term || [s.sku, s.sku_name || '', s.location || ''].some((v) => v.toLowerCase().includes(term)),
    );
  }, [stock, search]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [sumRes, agrRes, stkRes, setRes] = await Promise.allSettled([
      apiGet<ConsignmentSummary>('/private/consignment/summary'),
      apiGet<ConsignmentAgreement[]>('/private/consignment/agreements'),
      apiGet<ConsignmentStock[]>('/private/consignment/stock'),
      apiGet<ConsignmentSettlement[]>('/private/consignment/settlements'),
    ]);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
    if (agrRes.status === 'fulfilled' && Array.isArray(agrRes.value)) setAgreements(agrRes.value);
    if (stkRes.status === 'fulfilled' && Array.isArray(stkRes.value)) setStock(stkRes.value);
    if (setRes.status === 'fulfilled' && Array.isArray(setRes.value)) setSettlements(setRes.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const createAgreement = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await apiPost<ConsignmentAgreement>('/private/consignment/agreements', {
        supplier_name: agreementForm.supplier_name.trim(),
        terms: agreementForm.terms.trim(),
        min_stock_value: Number(agreementForm.min_stock_value || 0),
        reorder_trigger_value: Number(agreementForm.reorder_trigger_value || 0),
        status: agreementForm.status,
      });
      toast.success('Consignment agreement created');
      setAgreementModal(false);
      setAgreementForm({ supplier_name: '', terms: '', min_stock_value: '', reorder_trigger_value: '', status: 'draft' });
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to create agreement'));
    } finally {
      setBusy(false);
    }
  };

  const createStock = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await apiPost<ConsignmentStock>('/private/consignment/stock', {
        agreement_id: stockForm.agreement_id,
        sku: stockForm.sku.trim(),
        sku_name: stockForm.sku_name.trim() || undefined,
        location: stockForm.location.trim() || undefined,
        quantity: Number(stockForm.quantity),
        unit_cost: Number(stockForm.unit_cost),
        min_quantity: Number(stockForm.min_quantity || 0),
        reorder_quantity: Number(stockForm.reorder_quantity || 0),
      });
      toast.success(`Consignment stock ${stockForm.sku} received`);
      setStockModal(false);
      setStockForm({ agreement_id: '', sku: '', sku_name: '', location: '', quantity: '', unit_cost: '', min_quantity: '', reorder_quantity: '' });
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to receive stock'));
    } finally {
      setBusy(false);
    }
  };

  const createSettlement = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await apiPost<ConsignmentSettlement>('/private/consignment/settlements', {
        period_start: settlementForm.period_start,
        period_end: settlementForm.period_end,
        tax_rate_default: Number(settlementForm.tax_rate_default || 18),
        notes: settlementForm.notes.trim() || undefined,
      });
      toast.success('Consignment settlement created');
      setSettlementModal(false);
      setSettlementForm({ period_start: '', period_end: '', tax_rate_default: '18', notes: '' });
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to create settlement'));
    } finally {
      setBusy(false);
    }
  };

  const exportStock = () => {
    exportCsv('consignment-stock.csv', [
      ['SKU', 'SKU Name', 'Location', 'Quantity', 'Unit Cost', 'Min Qty', 'Reorder Qty', 'Status'],
      ...filteredStock.map((s) => [s.sku, s.sku_name || '', s.location || '', s.quantity, s.unit_cost, s.min_quantity, s.reorder_quantity, s.status]),
    ]);
  };

  const tabs: Array<{ id: Tab; label: string; icon: React.ElementType; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: Activity, count: summary?.agreements.total },
    { id: 'agreements', label: 'Agreements', icon: FileText, count: agreements.length },
    { id: 'stock', label: 'Consignment Stock', icon: Truck, count: stock.length },
    { id: 'consumption', label: 'Consumption', icon: Calculator },
    { id: 'settlements', label: 'Settlements', icon: Clock, count: settlements.length },
  ];

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Consignment Inventory Management</h2>
          <p className="mt-1 text-sm text-text-muted">
            Supplier-owned stock held on consignment: agreements, receipt, consumption tracking and period settlements.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void fetchAll()} leftIcon={<Activity className="h-4 w-4" />}>
            Refresh
          </Button>
          <Button variant="outline" onClick={exportStock} leftIcon={<Download className="h-4 w-4" />}>
            Export Stock
          </Button>
          <Button onClick={() => setAgreementModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New Agreement
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Agreements</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.agreements.total}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.agreements.active} active</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">On-Hand Stock Value</p>
            <p className="mt-1 text-2xl font-bold text-text">₹{summary.stock.on_hand_value.toLocaleString()}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.stock.on_hand} on-hand of {summary.stock.total}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Unsettled Consumption</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{summary.consumption.unsettled}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.consumption.total} total events</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Settlements</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.settlements.total}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.settlements.paid} paid · {summary.settlements.draft} draft</p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              onClick={() => setTab(entry.id)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === entry.id
                  ? 'bg-primary-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <entry.icon className="h-4 w-4" />
              {entry.label}
            </button>
          ))}
        </div>
        <input
          className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
          placeholder="Search SKU, location, agreement…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((index) => (
            <Card key={index}><Skeleton variant="text" className="w-2/3" /></Card>
          ))}
        </div>
      ) : tab === 'overview' ? (
        <div className="space-y-4">
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3 text-right">Quantity</th>
                  <th className="px-4 py-3 text-right">Unit Cost</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredStock.slice(0, 10).map((s) => (
                  <tr key={s.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-mono text-text-muted">{s.sku}</td>
                    <td className="px-4 py-3 text-text-muted">{s.location || '—'}</td>
                    <td className="px-4 py-3 text-right">{s.quantity}</td>
                    <td className="px-4 py-3 text-right">₹{s.unit_cost}</td>
                    <td className="px-4 py-3"><Badge variant={s.status === 'on_hand' ? 'success' : 'default'}>{s.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      ) : tab === 'agreements' ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
            <Button onClick={() => setAgreementModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
              New Agreement
            </Button>
          </Card>
          {agreements.length === 0 ? (
            <EmptyState icon={<FileText className="h-8 w-8 text-text-light" />} title="No consignment agreements" description="Create an agreement with a supplier before receiving consignment stock." action={{ label: 'New Agreement', onClick: () => setAgreementModal(true) }} />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Agreement Code</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3 text-right">Min Stock Value</th>
                    <th className="px-4 py-3 text-right">Reorder Trigger</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {agreements.map((a) => (
                    <tr key={a.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-mono text-text-muted">{a.agreement_code}</td>
                      <td className="px-4 py-3 text-text">{a.supplier_name}</td>
                      <td className="px-4 py-3 text-right">₹{a.min_stock_value}</td>
                      <td className="px-4 py-3 text-right">₹{a.reorder_trigger_value}</td>
                      <td className="px-4 py-3"><Badge variant={a.status === 'active' ? 'success' : 'warning'}>{a.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : tab === 'stock' ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
            <Button onClick={() => setStockModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
              Receive Stock
            </Button>
            <Button variant="outline" onClick={exportStock} leftIcon={<Download className="h-4 w-4" />}>
              Export CSV
            </Button>
          </Card>
          {filteredStock.length === 0 ? (
            <EmptyState icon={<Truck className="h-8 w-8 text-text-light" />} title="No consignment stock" description="Receive consignment stock against an active agreement. Title remains with the supplier until consumed." action={{ label: 'Receive Stock', onClick: () => setStockModal(true) }} />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">SKU Name</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3 text-right">Unit Cost</th>
                    <th className="px-4 py-3 text-right">Min Qty</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStock.map((s) => (
                    <tr key={s.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-mono text-text-muted">{s.sku}</td>
                      <td className="px-4 py-3 text-text-muted">{s.sku_name || '—'}</td>
                      <td className="px-4 py-3 text-text-muted">{s.location || '—'}</td>
                      <td className="px-4 py-3 text-right">{s.quantity}</td>
                      <td className="px-4 py-3 text-right">₹{s.unit_cost}</td>
                      <td className="px-4 py-3 text-right">{s.min_quantity}</td>
                      <td className="px-4 py-3"><Badge variant={s.quantity <= s.min_quantity ? 'warning' : 'success'}>{s.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : tab === 'consumption' ? (
        <div className="space-y-4">
          <EmptyState icon={<Clock className="h-8 w-8 text-text-light" />} title="Consumption tracking" description="Record consumption events to transfer ownership from supplier to consignee. Each consumption line feeds the period settlement." />
        </div>
      ) : (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
            <Button onClick={() => setSettlementModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
              New Settlement
            </Button>
          </Card>
          {settlements.length === 0 ? (
            <EmptyState icon={<FileText className="h-8 w-8 text-text-light" />} title="No settlements" description="Generate period settlements from unsettled consumption events." action={{ label: 'New Settlement', onClick: () => setSettlementModal(true) }} />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Settlement Code</th>
                    <th className="px-4 py-3">Period Start</th>
                    <th className="px-4 py-3">Period End</th>
                    <th className="px-4 py-3 text-right">Net Amount</th>
                    <th className="px-4 py-3 text-right">Lines</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {settlements.map((s) => (
                    <tr key={s.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-mono text-text-muted">{s.settlement_code}</td>
                      <td className="px-4 py-3 text-text-muted">{s.period_start || '—'}</td>
                      <td className="px-4 py-3 text-text-muted">{s.period_end || '—'}</td>
                      <td className="px-4 py-3 text-right">₹{s.net_amount}</td>
                      <td className="px-4 py-3 text-right">{s.line_count}</td>
                      <td className="px-4 py-3"><Badge variant={s.status === 'paid' ? 'success' : s.status === 'draft' ? 'warning' : 'default'}>{s.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {/* Agreement Modal */}
      <Modal open={agreementModal} onOpenChange={setAgreementModal}>
        <div className="p-6">
          <h3 className="text-lg font-bold text-text mb-4">New Consignment Agreement</h3>
          <form onSubmit={createAgreement} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="col-span-2 lg:col-span-3">
              <Input label="Supplier Name" placeholder="Acme Supplies Ltd" value={agreementForm.supplier_name} onChange={(e) => setAgreementForm({ ...agreementForm, supplier_name: e.target.value })} required />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Textarea label="Terms" value={agreementForm.terms} onChange={(e) => setAgreementForm({ ...agreementForm, terms: e.target.value })} />
            </div>
            <div>
              <Input label="Min Stock Value (₹)" placeholder="100000" value={agreementForm.min_stock_value} onChange={(e) => setAgreementForm({ ...agreementForm, min_stock_value: e.target.value })} />
            </div>
            <div>
              <Input label="Reorder Trigger Value (₹)" placeholder="50000" value={agreementForm.reorder_trigger_value} onChange={(e) => setAgreementForm({ ...agreementForm, reorder_trigger_value: e.target.value })} />
            </div>
            <div>
              <Select label="Status" value={agreementForm.status} onValueChange={(v) => setAgreementForm({ ...agreementForm, status: v as string })} options={AGREEMENT_STATUS_OPTIONS} required />
            </div>
            <div className="col-span-2 lg:col-span-3 flex items-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAgreementModal(false)}>Cancel</Button>
              <Button type="submit" isLoading={busy}>Create Agreement</Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Stock Modal */}
      <Modal open={stockModal} onOpenChange={setStockModal}>
        <div className="p-6">
          <h3 className="text-lg font-bold text-text mb-4">Receive Consignment Stock</h3>
          <form onSubmit={createStock} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="col-span-2 lg:col-span-3">
              <Select label="Agreement" placeholder="Select agreement" value={stockForm.agreement_id} onValueChange={(v) => setStockForm({ ...stockForm, agreement_id: String(v) })} options={agreements.map((a) => ({ value: a.id, label: `${a.agreement_code} - ${a.supplier_name}` }))} required />
            </div>
            <div>
              <Input label="SKU" placeholder="SKU-1001" value={stockForm.sku} onChange={(e) => setStockForm({ ...stockForm, sku: e.target.value })} required />
            </div>
            <div>
              <Input label="SKU Name" placeholder="Industrial Solvent" value={stockForm.sku_name} onChange={(e) => setStockForm({ ...stockForm, sku_name: e.target.value })} />
            </div>
            <div>
              <Input label="Location" placeholder="WH-A Rack 3" value={stockForm.location} onChange={(e) => setStockForm({ ...stockForm, location: e.target.value })} />
            </div>
            <div>
              <Input label="Quantity" placeholder="1000" value={stockForm.quantity} onChange={(e) => setStockForm({ ...stockForm, quantity: e.target.value })} required />
            </div>
            <div>
              <Input label="Unit Cost (₹)" placeholder="85.50" value={stockForm.unit_cost} onChange={(e) => setStockForm({ ...stockForm, unit_cost: e.target.value })} required />
            </div>
            <div>
              <Input label="Min Qty" placeholder="100" value={stockForm.min_quantity} onChange={(e) => setStockForm({ ...stockForm, min_quantity: e.target.value })} />
            </div>
            <div>
              <Input label="Reorder Qty" placeholder="500" value={stockForm.reorder_quantity} onChange={(e) => setStockForm({ ...stockForm, reorder_quantity: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3 flex items-end gap-2">
              <Button type="button" variant="outline" onClick={() => setStockModal(false)}>Cancel</Button>
              <Button type="submit" isLoading={busy}>Receive Stock</Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Settlement Modal */}
      <Modal open={settlementModal} onOpenChange={setSettlementModal}>
        <div className="p-6">
          <h3 className="text-lg font-bold text-text mb-4">New Consignment Settlement</h3>
          <form onSubmit={createSettlement} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Input label="Period Start" type="date" value={settlementForm.period_start} onChange={(e) => setSettlementForm({ ...settlementForm, period_start: e.target.value })} required />
            </div>
            <div>
              <Input label=" Period End" type="date" value={settlementForm.period_end} onChange={(e) => setSettlementForm({ ...settlementForm, period_end: e.target.value })} required />
            </div>
            <div>
              <Input label="Default Tax Rate (%)" placeholder="18" value={settlementForm.tax_rate_default} onChange={(e) => setSettlementForm({ ...settlementForm, tax_rate_default: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Textarea label="Notes" value={settlementForm.notes} onChange={(e) => setSettlementForm({ ...settlementForm, notes: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3 flex items-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSettlementModal(false)}>Cancel</Button>
              <Button type="submit" isLoading={busy}>Create Settlement</Button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
