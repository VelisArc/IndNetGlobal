'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  CheckCircle2,
  Eye,
  Gavel,
  Plus,
  Send,
  Sparkles,
  Trash2,
  TrendingDown,
  XCircle,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost } from '@/lib/api';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

const money = (amount: number | string | undefined | null, currency = 'INR') => {
  const n = Number(amount || 0);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${currency} ${n.toLocaleString('en-IN')}`;
  }
};

interface RfxItemDraft {
  sku: string;
  component_name: string;
  specification: string;
  quantity: string;
  unit: string;
  target_unit_price: string;
}

const emptyItem = (): RfxItemDraft => ({
  sku: '',
  component_name: '',
  specification: '',
  quantity: '10',
  unit: 'pcs',
  target_unit_price: '',
});

export default function SourcingRfxPage() {
  const [summary, setSummary] = useState<any>(null);
  const [rfxs, setRfxs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [rfxForm, setRfxForm] = useState({
    title: '',
    type: 'rfq',
    currency: 'INR',
    submission_deadline: '',
    delivery_location: '',
    payment_terms: 'Net 30',
    incoterms: 'EXW',
    notes: '',
    publish: true,
    weight_price: '50',
    weight_lead: '25',
    weight_quality: '15',
    weight_terms: '10',
  });
  const [items, setItems] = useState<RfxItemDraft[]>([emptyItem()]);

  const [detail, setDetail] = useState<{
    rfx: any;
    bids: any[];
    analysis: any;
  } | null>(null);
  const [bidOpen, setBidOpen] = useState(false);
  const [bidForm, setBidForm] = useState({
    supplier_name: '',
    lead_time_days: '14',
    payment_terms: 'Net 30',
    warranty_months: '12',
    quality_score: '85',
    notes: '',
  });
  const [bidPrices, setBidPrices] = useState<Record<string, string>>({});

  const fetchAll = async () => {
    try {
      const [sumRes, listRes] = await Promise.allSettled([
        apiGet<any>('/private/sourcing/summary'),
        apiGet<any[]>('/private/sourcing/rfx', {
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(typeFilter ? { type: typeFilter } : {}),
          ...(query.trim() ? { q: query.trim() } : {}),
        }),
      ]);
      if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
      if (listRes.status === 'fulfilled' && Array.isArray(listRes.value)) {
        setRfxs(listRes.value);
      }
    } catch {
      toast.error('Failed to load sourcing tenders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAll();
  }, [statusFilter, typeFilter]);

  const openDetail = async (id: string) => {
    try {
      const res = await apiGet<any>(`/private/sourcing/rfx/${id}`);
      setDetail(res);
    } catch {
      toast.error('Failed to load RFx tender dossier');
    }
  };

  const createRfx = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanItems = items
      .filter((i) => i.sku.trim() && i.component_name.trim() && Number(i.quantity) > 0)
      .map((i) => ({
        sku: i.sku.trim(),
        component_name: i.component_name.trim(),
        specification: i.specification.trim(),
        quantity: Number(i.quantity),
        unit: i.unit.trim() || 'pcs',
        target_unit_price: Number(i.target_unit_price || 0),
      }));
    if (!cleanItems.length) {
      toast.error('Add at least one valid SKU line item');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/private/sourcing/rfx', {
        title: rfxForm.title.trim(),
        type: rfxForm.type,
        currency: rfxForm.currency,
        submission_deadline: rfxForm.submission_deadline || undefined,
        delivery_location: rfxForm.delivery_location.trim() || undefined,
        payment_terms: rfxForm.payment_terms.trim() || undefined,
        incoterms: rfxForm.incoterms.trim() || undefined,
        notes: rfxForm.notes.trim(),
        publish: rfxForm.publish,
        evaluation_weights: {
          price: Number(rfxForm.weight_price || 50),
          lead_time: Number(rfxForm.weight_lead || 25),
          quality: Number(rfxForm.weight_quality || 15),
          terms: Number(rfxForm.weight_terms || 10),
        },
        items: cleanItems,
      });
      toast.success('RFx tender created');
      setCreateOpen(false);
      setRfxForm({
        title: '',
        type: 'rfq',
        currency: 'INR',
        submission_deadline: '',
        delivery_location: '',
        payment_terms: 'Net 30',
        incoterms: 'EXW',
        notes: '',
        publish: true,
        weight_price: '50',
        weight_lead: '25',
        weight_quality: '15',
        weight_terms: '10',
      });
      setItems([emptyItem()]);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create RFx tender');
    } finally {
      setSaving(false);
    }
  };

  const publishRfx = async (id: string) => {
    try {
      await apiPost(`/private/sourcing/rfx/${id}/publish`, {});
      toast.success('RFx tender published');
      await fetchAll();
      if (detail?.rfx?.id === id) await openDetail(id);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to publish tender');
    }
  };

  const cancelRfx = async (id: string) => {
    try {
      await apiPost(`/private/sourcing/rfx/${id}/cancel`, {
        reason: 'Cancelled from sourcing workbench',
      });
      toast.success('RFx tender cancelled');
      await fetchAll();
      if (detail?.rfx?.id === id) await openDetail(id);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to cancel tender');
    }
  };

  const openBidModal = () => {
    if (!detail?.rfx) return;
    const init: Record<string, string> = {};
    for (const line of detail.rfx.items || []) {
      init[line.sku] = line.target_unit_price ? String(line.target_unit_price) : '';
    }
    setBidPrices(init);
    setBidForm({
      supplier_name: '',
      lead_time_days: '14',
      payment_terms: detail.rfx.payment_terms || 'Net 30',
      warranty_months: '12',
      quality_score: '85',
      notes: '',
    });
    setBidOpen(true);
  };

  const submitBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail?.rfx) return;
    const lineItems = (detail.rfx.items || []).map((line: any) => ({
      sku: line.sku,
      component_name: line.component_name,
      quantity: Number(line.quantity),
      unit_price: Number(bidPrices[line.sku] || 0),
      lead_time_days: Number(bidForm.lead_time_days || 14),
    }));
    if (lineItems.some((l: any) => !Number.isFinite(l.unit_price) || l.unit_price <= 0)) {
      toast.error('Enter a positive quoted unit price for every item');
      return;
    }
    setSaving(true);
    try {
      await apiPost(`/private/sourcing/rfx/${detail.rfx.id}/bids`, {
        supplier_name: bidForm.supplier_name.trim(),
        lead_time_days: Number(bidForm.lead_time_days || 14),
        payment_terms: bidForm.payment_terms.trim(),
        warranty_months: Number(bidForm.warranty_months || 12),
        quality_score: Number(bidForm.quality_score || 85),
        notes: bidForm.notes.trim(),
        line_items: lineItems,
      });
      toast.success('Supplier bid recorded & scored');
      setBidOpen(false);
      await openDetail(detail.rfx.id);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to submit bid');
    } finally {
      setSaving(false);
    }
  };

  const shortlistBid = async (bidId: string) => {
    if (!detail?.rfx) return;
    try {
      await apiPost(`/private/sourcing/rfx/${detail.rfx.id}/bids/${bidId}/shortlist`, {});
      toast.success('Bid shortlisted');
      await openDetail(detail.rfx.id);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to shortlist bid');
    }
  };

  const awardBid = async (bidId: string) => {
    if (!detail?.rfx) return;
    setSaving(true);
    try {
      const res = await apiPost<any>(
        `/private/sourcing/rfx/${detail.rfx.id}/bids/${bidId}/award`,
        {},
      );
      toast.success(
        `Bid awarded! Purchase Order ${res?.purchase_order?.po_number || ''} created`,
      );
      await openDetail(detail.rfx.id);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to award bid');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Competitive RFx &amp; Bid Evaluation</h2>
          <p className="mt-1 text-sm text-text-muted">
            Run structured multi-vendor RFQ/RFP tenders, score supplier bids on weighted criteria, and award directly into Purchase Orders.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
          New RFx Tender
        </Button>
      </div>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Active Tenders</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.active_rfx ?? 0}</p>
            <p className="mt-0.5 text-xs text-text-muted">{summary.total_rfx ?? 0} total · {summary.draft_rfx ?? 0} draft</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Supplier Bids Logged</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.total_bids ?? 0}</p>
            <p className="mt-0.5 text-xs text-text-muted">{summary.awarded_rfx ?? 0} tenders awarded</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Awarded Spend</p>
            <p className="mt-1 text-2xl font-bold text-text">{money(summary.awarded_spend)}</p>
          </Card>
          <Card className="p-4">
            <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">
              <TrendingDown className="h-3.5 w-3.5" /> Verified Cost Savings
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{money(summary.estimated_savings)}</p>
            <p className="mt-0.5 text-xs text-text-muted">Awarded vs target unit pricing</p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Input
          placeholder="Search RFx number or title..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void fetchAll()}
          className="max-w-xs"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-text"
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="evaluating">Evaluating</option>
          <option value="awarded">Awarded</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-text"
        >
          <option value="">All RFx types</option>
          <option value="rfq">RFQ (Quotation)</option>
          <option value="rfp">RFP (Proposal)</option>
          <option value="rfi">RFI (Information)</option>
          <option value="reverse_auction">Reverse Auction</option>
        </select>
        <Button variant="outline" size="sm" onClick={() => void fetchAll()}>
          Search
        </Button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} variant="card" />)}
        </div>
      ) : rfxs.length === 0 ? (
        <EmptyState
          icon={<Gavel className="h-6 w-6" />}
          title="No RFx tenders yet"
          description="Create a competitive RFQ or RFP tender to collect multi-vendor quotes and run weighted side-by-side scoring."
          action={{ label: 'Create First Tender', onClick: () => setCreateOpen(true) }}
        />
      ) : (
        <div className="grid gap-3">
          {rfxs.map((rfx) => (
            <Card key={rfx.id} className="p-5">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-primary-700">{rfx.rfx_number}</span>
                    {getStatusBadge(rfx.status)}
                    <Badge variant="default">{String(rfx.type || 'rfq').toUpperCase()}</Badge>
                  </div>
                  <h3 className="mt-1 text-base font-bold text-text">{rfx.title}</h3>
                  <p className="mt-1 text-xs text-text-muted">
                    {(rfx.items || []).length} line items · {rfx.bid_count ?? 0} bid(s)
                    {rfx.top_weighted_score != null && ` · Top score ${rfx.top_weighted_score}/100`}
                    {rfx.submission_deadline && ` · Due ${rfx.submission_deadline}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {rfx.status === 'draft' && (
                    <Button size="sm" variant="outline" onClick={() => void publishRfx(rfx.id)} leftIcon={<Send className="h-3.5 w-3.5" />}>
                      Publish
                    </Button>
                  )}
                  <Button size="sm" onClick={() => void openDetail(rfx.id)} leftIcon={<Eye className="h-3.5 w-3.5" />}>
                    Evaluate Bids
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create RFx Modal */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Create Competitive RFx Tender" size="lg">
        <form onSubmit={createRfx} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Tender Title"
              required
              value={rfxForm.title}
              onChange={(e) => setRfxForm({ ...rfxForm, title: e.target.value })}
              placeholder="Q4 CNC Precision Fasteners Supply"
            />
            <Select
              label="RFx Type"
              value={rfxForm.type}
              onChange={(e) => setRfxForm({ ...rfxForm, type: e.target.value })}
              options={[
                { value: 'rfq', label: 'RFQ — Request for Quotation' },
                { value: 'rfp', label: 'RFP — Request for Proposal' },
                { value: 'rfi', label: 'RFI — Request for Information' },
                { value: 'reverse_auction', label: 'Reverse Auction' },
              ]}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Currency"
              maxLength={10}
              value={rfxForm.currency}
              onChange={(e) => setRfxForm({ ...rfxForm, currency: e.target.value.toUpperCase() })}
            />
            <Input
              label="Submission Deadline"
              type="date"
              value={rfxForm.submission_deadline}
              onChange={(e) => setRfxForm({ ...rfxForm, submission_deadline: e.target.value })}
            />
            <Input
              label="Payment Terms"
              value={rfxForm.payment_terms}
              onChange={(e) => setRfxForm({ ...rfxForm, payment_terms: e.target.value })}
            />
          </div>

          <div className="rounded-lg border border-border bg-slate-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Evaluation Weights (%)</p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Input label="Price" type="number" min={0} max={100} value={rfxForm.weight_price} onChange={(e) => setRfxForm({ ...rfxForm, weight_price: e.target.value })} />
              <Input label="Lead Time" type="number" min={0} max={100} value={rfxForm.weight_lead} onChange={(e) => setRfxForm({ ...rfxForm, weight_lead: e.target.value })} />
              <Input label="Quality" type="number" min={0} max={100} value={rfxForm.weight_quality} onChange={(e) => setRfxForm({ ...rfxForm, weight_quality: e.target.value })} />
              <Input label="Terms" type="number" min={0} max={100} value={rfxForm.weight_terms} onChange={(e) => setRfxForm({ ...rfxForm, weight_terms: e.target.value })} />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-text">Line Items</span>
              <Button type="button" size="sm" variant="outline" onClick={() => setItems([...items, emptyItem()])}>
                Add Line
              </Button>
            </div>
            {items.map((line, idx) => (
              <div key={idx} className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <Input
                    placeholder="SKU"
                    required
                    value={line.sku}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], sku: e.target.value };
                      setItems(next);
                    }}
                  />
                </div>
                <div className="sm:col-span-4">
                  <Input
                    placeholder="Component description"
                    required
                    value={line.component_name}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], component_name: e.target.value };
                      setItems(next);
                    }}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    min={1}
                    placeholder="Qty"
                    required
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], quantity: e.target.value };
                      setItems(next);
                    }}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="Target price"
                    value={line.target_unit_price}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], target_unit_price: e.target.value };
                      setItems(next);
                    }}
                  />
                </div>
                <div className="flex items-center justify-end sm:col-span-1">
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <Textarea
            label="Tender Scope & Notes"
            value={rfxForm.notes}
            onChange={(e) => setRfxForm({ ...rfxForm, notes: e.target.value })}
            placeholder="Delivery schedule, certifications required (ISO 9001), packaging specs..."
          />

          <label className="flex items-center gap-2 text-sm text-text">
            <input
              type="checkbox"
              checked={rfxForm.publish}
              onChange={(e) => setRfxForm({ ...rfxForm, publish: e.target.checked })}
            />
            Publish tender immediately so bids can be collected
          </label>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Create RFx</Button>
          </div>
        </form>
      </Modal>

      {/* RFx Dossier & Bid Comparison Matrix Modal */}
      <Modal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.rfx.rfx_number} — ${detail.rfx.title}` : ''}
        size="xl"
      >
        {detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                {getStatusBadge(detail.rfx.status)}
                <span className="text-xs text-text-muted">
                  Target Budget: <strong>{money(detail.analysis?.target_total, detail.rfx.currency)}</strong>
                </span>
                {detail.analysis?.lowest_bid_amount != null && (
                  <span className="text-xs text-emerald-700">
                    Lowest Bid: <strong>{money(detail.analysis.lowest_bid_amount, detail.rfx.currency)}</strong>
                    {detail.analysis.potential_savings > 0 && ` (Saves ${money(detail.analysis.potential_savings, detail.rfx.currency)})`}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {detail.rfx.status === 'draft' && (
                  <Button size="sm" onClick={() => void publishRfx(detail.rfx.id)}>Publish Tender</Button>
                )}
                {['published', 'evaluating'].includes(detail.rfx.status) && (
                  <Button size="sm" onClick={openBidModal} leftIcon={<Plus className="h-3.5 w-3.5" />}>
                    Record Supplier Bid
                  </Button>
                )}
                {!['awarded', 'cancelled'].includes(detail.rfx.status) && (
                  <Button size="sm" variant="outline" onClick={() => void cancelRfx(detail.rfx.id)} leftIcon={<XCircle className="h-3.5 w-3.5" />}>
                    Cancel
                  </Button>
                )}
              </div>
            </div>

            {detail.rfx.awarded_po_id && (
              <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Tender awarded and converted into Purchase Order
                </span>
                <Link href="/workspace/orders" className="font-bold underline">
                  View Purchase Orders
                </Link>
              </div>
            )}

            <div>
              <h4 className="mb-2 text-sm font-bold text-text">Weighted Bid Comparison Matrix</h4>
              {detail.bids.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-text-muted">
                  No supplier bids recorded yet. Publish the tender and log supplier quotations to compare total landed cost, lead times, and weighted scores.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-text-muted">
                      <tr>
                        <th className="p-3">Supplier</th>
                        <th className="p-3">Total Quote</th>
                        <th className="p-3">Lead Time</th>
                        <th className="p-3">Terms</th>
                        <th className="p-3">Weighted Score</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {detail.bids.map((bid) => {
                        const isRec = detail.analysis?.recommended_bid_id === bid.id;
                        return (
                          <tr key={bid.id} className={isRec ? 'bg-emerald-50/40' : ''}>
                            <td className="p-3 font-semibold text-text">
                              <div className="flex items-center gap-1.5">
                                {bid.supplier_name}
                                {isRec && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                    <Sparkles className="h-3 w-3" /> Recommended
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-3 font-bold">{money(bid.total_amount, bid.currency)}</td>
                            <td className="p-3">{bid.lead_time_days} days</td>
                            <td className="p-3">{bid.payment_terms} · {bid.warranty_months}m</td>
                            <td className="p-3">
                              <span className="font-bold text-primary-700">{Number(bid.weighted_score).toFixed(1)}</span>
                              <span className="ml-1 text-[10px] text-text-muted">
                                (P:{Number(bid.price_score).toFixed(0)} D:{Number(bid.delivery_score).toFixed(0)} Q:{Number(bid.quality_score).toFixed(0)})
                              </span>
                            </td>
                            <td className="p-3">{getStatusBadge(bid.status)}</td>
                            <td className="p-3 text-right">
                              {['published', 'evaluating'].includes(detail.rfx.status) && bid.status !== 'awarded' && bid.status !== 'rejected' && (
                                <div className="flex justify-end gap-1.5">
                                  {bid.status !== 'shortlisted' && (
                                    <Button size="sm" variant="outline" onClick={() => void shortlistBid(bid.id)}>
                                      Shortlist
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    isLoading={saving}
                                    onClick={() => void awardBid(bid.id)}
                                    leftIcon={<Award className="h-3.5 w-3.5" />}
                                  >
                                    Award &amp; Create PO
                                  </Button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Submit Supplier Bid Modal */}
      <Modal isOpen={bidOpen} onClose={() => setBidOpen(false)} title="Record Supplier Quotation" size="lg">
        <form onSubmit={submitBid} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Supplier Name"
              required
              value={bidForm.supplier_name}
              onChange={(e) => setBidForm({ ...bidForm, supplier_name: e.target.value })}
              placeholder="Apex Precision Components Pvt Ltd"
            />
            <Input
              label="Lead Time (Days)"
              type="number"
              min={1}
              required
              value={bidForm.lead_time_days}
              onChange={(e) => setBidForm({ ...bidForm, lead_time_days: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Payment Terms"
              value={bidForm.payment_terms}
              onChange={(e) => setBidForm({ ...bidForm, payment_terms: e.target.value })}
            />
            <Input
              label="Warranty (Months)"
              type="number"
              min={0}
              value={bidForm.warranty_months}
              onChange={(e) => setBidForm({ ...bidForm, warranty_months: e.target.value })}
            />
            <Input
              label="Quality Rating (0-100)"
              type="number"
              min={0}
              max={100}
              value={bidForm.quality_score}
              onChange={(e) => setBidForm({ ...bidForm, quality_score: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold text-text">Quoted Unit Prices</p>
            {(detail?.rfx?.items || []).map((line: any) => (
              <div key={line.sku} className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-text">{line.sku} — {line.component_name}</p>
                  <p className="text-xs text-text-muted">Qty: {line.quantity} {line.unit} · Target: {money(line.target_unit_price, detail?.rfx?.currency)}</p>
                </div>
                <div className="w-40">
                  <Input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    placeholder="Unit price"
                    value={bidPrices[line.sku] ?? ''}
                    onChange={(e) => setBidPrices({ ...bidPrices, [line.sku]: e.target.value })}
                  />
                </div>
              </div>
            ))}
          </div>
          <Textarea
            label="Quotation Notes"
            value={bidForm.notes}
            onChange={(e) => setBidForm({ ...bidForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setBidOpen(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Submit &amp; Score Bid</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
