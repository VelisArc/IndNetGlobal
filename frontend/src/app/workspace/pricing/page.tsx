'use client';

import React, { useEffect, useState } from 'react';
import {
  Tag,
  Plus,
  CheckCircle2,
  FileSpreadsheet,
  Download,
  Calculator,
  AlertTriangle,
  Zap,
  XCircle,
  ArrowUpRight,
  ArrowDownRight,
  History,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch } from '@/lib/api';
import { apiErrorMessage } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

const SCOPES = [
  { value: 'org', label: 'Organization-wide' },
  { value: 'segment', label: 'Customer segment' },
  { value: 'channel', label: 'Sales channel' },
  { value: 'customer', label: 'Specific customer' },
];

const CAMPAIGN_KINDS = [
  { value: 'percent_discount', label: 'Percent discount' },
  { value: 'flat_discount', label: 'Flat amount off' },
  { value: 'fixed_price', label: 'Fixed price' },
];

const CAMPAIGN_TARGETS = [
  { value: 'all', label: 'All products' },
  { value: 'products', label: 'Specific products' },
  { value: 'category', label: 'By category' },
  { value: 'slow_moving', label: 'Slow-moving (90 days)' },
];

const RULE_KINDS = [
  { value: 'margin_floor', label: 'Margin floor %' },
  { value: 'change_cap', label: 'Change cap %' },
  { value: 'stale_alert', label: 'Stale price alert' },
];

const STATUSES = ['draft', 'pending_approval', 'active', 'rejected', 'completed', 'cancelled'];

const inr = (value: number): string =>
  `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const pct = (value: number): string =>
  `${Number(value || 0).toFixed(2)}%`;

export default function PricingPage() {
  const [summary, setSummary] = useState<any>(null);
  const [books, setBooks] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'books' | 'campaigns' | 'rules' | 'suggest' | 'history'>('books');

  const [bookForm, setBookForm] = useState({
    name: '',
    scope: 'segment',
    scope_tag: '*',
    currency: 'INR',
    margin_floor_percent: '0',
    items: [] as any[],
  });
  const [bookModal, setBookModal] = useState(false);

  const [campaignForm, setCampaignForm] = useState({
    name: '',
    kind: 'percent_discount',
    target: 'all',
    product_ids: [] as string[],
    category_ids: [] as string[],
    discount_percent: '10',
    flat_amount: '0',
    fixed_price: '0',
    min_margin_percent: '0',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: '',
  });
  const [campaignModal, setCampaignModal] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<any>(null);
  const [simulation, setSimulation] = useState<any>(null);

  const [ruleForm, setRuleForm] = useState({
    id: '',
    kind: 'margin_floor',
    name: '',
    margin_floor_percent: '0',
    change_cap_percent: '0',
    stale_days: '30',
    enabled: true,
  });
  const [ruleModal, setRuleModal] = useState(false);

  const [suggestProductId, setSuggestProductId] = useState('');
  const [suggestion, setSuggestion] = useState<any>(null);

  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sumRes, booksRes, campsRes, histRes, rulesRes] = await Promise.allSettled([
        apiGet<any>('/private/pricing/summary'),
        apiGet<any[]>('/private/pricing/books'),
        apiGet<any[]>('/private/pricing/campaigns'),
        apiGet<any[]>('/private/pricing/history'),
        apiGet<any[]>('/private/pricing/rules'),
      ]);
      if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
      if (booksRes.status === 'fulfilled' && Array.isArray(booksRes.value)) setBooks(booksRes.value);
      if (campsRes.status === 'fulfilled' && Array.isArray(campsRes.value)) setCampaigns(campsRes.value);
      if (histRes.status === 'fulfilled' && Array.isArray(histRes.value)) setHistory(histRes.value);
      if (rulesRes.status === 'fulfilled' && Array.isArray(rulesRes.value)) setRules(rulesRes.value);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const createBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/pricing/books', { ...bookForm, items: bookForm.items });
      toast.success('Price book created');
      setBookModal(false);
      setBookForm({ name: '', scope: 'segment', scope_tag: '*', currency: 'INR', margin_floor_percent: '0', items: [] });
      await loadAll();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not create price book'));
    } finally {
      setSaving(false);
    }
  };

  const addBookItem = () => {
    setBookForm({
      ...bookForm,
      items: [
        ...bookForm.items,
        { product_id: '', sku: '', name: '', unit_price: '', min_quantity: '1', max_quantity: '' },
      ],
    });
  };

  const removeBookItem = (index: number) => {
    setBookForm({ ...bookForm, items: bookForm.items.filter((_, i) => i !== index) });
  };

  const activateBook = async (id: string) => {
    setSaving(true);
    try {
      await apiPost(`/private/pricing/books/${id}/activate`);
      toast.success('Price book activated');
      await loadAll();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not activate'));
    } finally {
      setSaving(false);
    }
  };

  const createCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/pricing/campaigns', {
        ...campaignForm,
        discount_percent: Number(campaignForm.discount_percent || 0),
        flat_amount: Number(campaignForm.flat_amount || 0),
        fixed_price: Number(campaignForm.fixed_price || 0),
        min_margin_percent: Number(campaignForm.min_margin_percent || 0),
      });
      toast.success('Campaign created');
      setCampaignModal(false);
      setCampaignForm({
        name: '', kind: 'percent_discount', target: 'all', product_ids: [], category_ids: [],
        discount_percent: '10', flat_amount: '0', fixed_price: '0',
        min_margin_percent: '0', start_date: new Date().toISOString().slice(0, 10), end_date: '',
      });
      await loadAll();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not create campaign'));
    } finally {
      setSaving(false);
    }
  };

  const simulateCampaign = async (id: string) => {
    setSaving(true);
    try {
      const res = await apiPost<any>(`/private/pricing/campaigns/${id}/simulate`);
      setSelectedCampaign(res);
      setSimulation(res);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Simulation failed'));
    } finally {
      setSaving(false);
    }
  };

  const decideCampaign = async (id: string, approve: boolean) => {
    setSaving(true);
    try {
      await apiPost(`/private/pricing/campaigns/${id}/approve`, { approve, note: approve ? 'Approved for launch' : 'Rejected by finance' });
      toast.success(approve ? 'Campaign submitted for approval' : 'Campaign rejected');
      setSelectedCampaign(null);
      await loadAll();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Decision failed'));
    } finally {
      setSaving(false);
    }
  };

  const applyCampaign = async (id: string) => {
    setSaving(true);
    try {
      const res = await apiPost<any>(`/private/pricing/campaigns/${id}/apply`, { dry_run: false });
      toast.success(`Applied to ${res.applied_count} products`);
      setSelectedCampaign(null);
      await loadAll();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Apply failed'));
    } finally {
      setSaving(false);
    }
  };

  const upsertRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/pricing/rules', {
        ...ruleForm,
        margin_floor_percent: Number(ruleForm.margin_floor_percent || 0),
        change_cap_percent: Number(ruleForm.change_cap_percent || 0),
        stale_days: Number(ruleForm.stale_days || 30),
      });
      toast.success('Price rule saved');
      setRuleModal(false);
      setRuleForm({ id: '', kind: 'margin_floor', name: '', margin_floor_percent: '0', change_cap_percent: '0', stale_days: '30', enabled: true });
      await loadAll();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not save rule'));
    } finally {
      setSaving(false);
    }
  };

  const fetchSuggestion = async () => {
    if (!suggestProductId.trim()) return;
    setSaving(true);
    try {
      const res = await apiGet<any>(`/private/pricing/suggest/${suggestProductId}`);
      setSuggestion(res);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Suggestion failed'));
    } finally {
      setSaving(false);
    }
  };

  const resolvePrice = async (productId: string) => {
    try {
      const res = await apiGet<any>(`/private/pricing/resolve?productId=${productId}`);
      setSuggestion({ ...res, product_id: productId });
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Resolve failed'));
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const tabs: { key: typeof tab; label: string }[] = [
    { key: 'books', label: 'Price Books' },
    { key: 'campaigns', label: 'Campaigns' },
    { key: 'rules', label: 'Price Guards' },
    { key: 'suggest', label: 'Suggestions' },
    { key: 'history', label: 'Price History' },
  ];

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Tag className="text-slate-700" size={24} /> Price Intelligence
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Segment price books, approval-guarded campaigns, immutable price history
          and automated price guard rules with margin floors and change caps.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Products / Priced</p>
            <p className="text-lg font-bold text-slate-900">
              {summary?.products ?? 0} / {summary?.priced_products ?? 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Active books</p>
            <p className="text-lg font-bold text-slate-900">{summary?.active_books ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Active campaigns</p>
            <p className="text-lg font-bold text-slate-900">{summary?.active_campaigns ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Pending campaigns</p>
            <p className="text-lg font-bold text-slate-900">{summary?.pending_campaigns ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Changes (30d)</p>
            <p className="text-lg font-bold text-slate-900">{summary?.price_changes_30d ?? 0}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-2 border-b border-slate-200 overflow-x-auto">
        {tabs.map((entry) => (
          <button
            key={entry.key}
            onClick={() => setTab(entry.key)}
            className={`px-3 py-2 text-sm font-medium border-b-2 whitespace-nowrap ${
              tab === entry.key
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {tab === 'books' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Price books</CardTitle>
                <CardDescription>
                  Tiered pricing by scope (org/segment/channel/customer). Highest priority
                  active book wins; quantity bands select the tier.
                </CardDescription>
              </div>
              <Button onClick={() => setBookModal(true)} icon={<Plus size={16} />}>Create book</Button>
            </div>
          </CardHeader>
          <CardContent>
            {books.length === 0 ? (
              <EmptyState title="No price books" description="Create a book to start tiered pricing." />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-slate-500 border-b border-slate-200">
                  <tr><th className="py-2">Name</th><th>Scope</th><th>Status</th><th>Items</th><th>Margin floor</th><th>Priority</th><th></th></tr>
                </thead>
                <tbody>
                  {books.map((b) => (
                    <tr key={b.id} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{b.name}</td>
                      <td>{b.scope} {b.scope_tag !== '*' && `(${b.scope_tag})`}</td>
                      <td>{getStatusBadge(b.status)}</td>
                      <td>{b.items?.length ?? 0}</td>
                      <td>{pct(b.margin_floor_percent)}</td>
                      <td>{b.priority}</td>
                      <td>
                        {b.status === 'draft' && (
                          <Button size="sm" onClick={() => void activateBook(b.id)}>Activate</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'campaigns' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Promotional campaigns</CardTitle>
                <CardDescription>
                  Create → Simulate → Submit for approval → Apply. Each change writes
                  an immutable price history row.
                </CardDescription>
              </div>
              <Button onClick={() => setCampaignModal(true)} icon={<Plus size={16} />}>New campaign</Button>
            </div>
          </CardHeader>
          <CardContent>
            {campaigns.length === 0 ? (
              <EmptyState title="No campaigns" description="Create a campaign to run promotions." />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-slate-500 border-b border-slate-200">
                  <tr><th className="py-2">Name</th><th>Kind</th><th>Target</th><th>Value</th><th>Status</th><th>Impact</th><th></th></tr>
                </thead>
                <tbody>
                  {campaigns.map((c) => (
                    <tr key={c.id} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{c.name}</td>
                      <td>{c.kind}</td>
                      <td>{c.target}</td>
                      <td>
                        {c.kind === 'percent_discount' && pct(c.discount_percent)}
                        {c.kind === 'flat_discount' && inr(c.flat_amount)}
                        {c.kind === 'fixed_price' && inr(c.fixed_price)}
                      </td>
                      <td>{getStatusBadge(c.status)}</td>
                      <td>
                        {c.impact && (
                          <span className={`text-xs ${c.impact.value_delta >= 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                            {pct(c.impact.weighted_change_percent)}
                          </span>
                        )}
                      </td>
                      <td className="flex gap-1">
                        {c.status === 'draft' && (
                          <Button size="sm" onClick={() => void simulateCampaign(c.id)}>Simulate</Button>
                        )}
                        {c.status === 'pending_approval' && (
                          <>
                            <Button size="sm" variant="success" onClick={() => void decideCampaign(c.id, true)}>Approve</Button>
                            <Button size="sm" variant="danger" onClick={() => void decideCampaign(c.id, false)}>Reject</Button>
                          </>
                        )}
                        {c.status === 'pending_approval' && <Button size="sm" onClick={() => void applyCampaign(c.id)}>Apply</Button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'rules' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Price guards</CardTitle>
                <CardDescription>
                  Margin floor blocks below-threshold prices. Change cap requires
                  approval for large moves. Stale alert surfaces untouched SKUs.
                </CardDescription>
              </div>
              <Button onClick={() => { setRuleForm({ id: '', kind: 'margin_floor', name: '', margin_floor_percent: '0', change_cap_percent: '0', stale_days: '30', enabled: true }); setRuleModal(true); }} icon={<Plus size={16} />}>Add rule</Button>
            </div>
          </CardHeader>
          <CardContent>
            {rules.length === 0 ? (
              <EmptyState title="No price guards" description="Add rules to enforce pricing discipline." />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-slate-500 border-b border-slate-200">
                  <tr><th className="py-2">Kind</th><th>Name</th><th>Params</th><th>Enabled</th></tr>
                </thead>
                <tbody>
                  {rules.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100">
                      <td className="py-2">{r.kind}</td>
                      <td>{r.name}</td>
                      <td className="text-xs text-slate-600">
                        {r.params?.margin_floor_percent && `Margin ≥ ${pct(r.params.margin_floor_percent)}`}
                        {r.params?.change_cap_percent && ` | Δ ≤ ${pct(r.params.change_cap_percent)}`}
                        {r.params?.stale_days && ` | Stale > ${r.params.stale_days}d`}
                      </td>
                      <td>{getStatusBadge(r.enabled ? 'active' : 'inactive')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'suggest' && (
        <Card>
          <CardHeader>
            <CardTitle>Price suggestion engine</CardTitle>
            <CardDescription>
              Enter a product ID to see a data-driven suggestion from recent
              purchase history and margin rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input label="Product ID" value={suggestProductId} onChange={(e) => setSuggestProductId(e.target.value)} />
              <Button onClick={() => void fetchSuggestion()} disabled={!suggestProductId.trim()} icon={<Calculator size={16} />}>Suggest price</Button>
            </div>
            {suggestion && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card variant="bordered">
                  <CardContent>
                    <p className="text-xs text-slate-500">Suggested price</p>
                    <p className="text-2xl font-bold text-emerald-700">{inr(suggestion.suggestion ?? 0)}</p>
                  </CardContent>
                </Card>
                <Card variant="bordered">
                  <CardContent>
                    <p className="text-xs text-slate-500">Current base price</p>
                    <p className="text-2xl font-bold text-slate-900">{inr(suggestion.evidence?.current_price ?? 0)}</p>
                  </CardContent>
                </Card>
                <Card variant="bordered">
                  <CardContent>
                    <p className="text-xs text-slate-500">Purchase median</p>
                    <p className="text-2xl font-bold text-slate-900">{inr(suggestion.evidence?.median_price ?? 0)}</p>
                  </CardContent>
                </Card>
              </div>
            )}
            {suggestion?.rationale && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-700">Rationale</p>
                <ul className="list-disc list-inside text-sm text-slate-600">
                  {suggestion.rationale.map((r: string, i: number) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
            {suggestion?.evidence && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                <Card variant="bordered"><CardContent><p className="text-xs text-slate-500">Purchase points</p><p className="font-bold">{suggestion.evidence.purchase_points}</p></CardContent></Card>
                <Card variant="bordered"><CardContent><p className="text-xs text-slate-500">Low</p><p className="font-bold">{inr(suggestion.evidence.low ?? 0)}</p></CardContent></Card>
                <Card variant="bordered"><CardContent><p className="text-xs text-slate-500">High</p><p className="font-bold">{inr(suggestion.evidence.high ?? 0)}</p></CardContent></Card>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'history' && (
        <Card>
          <CardHeader>
            <CardTitle>Price history</CardTitle>
            <CardDescription>Every price change with source (manual/campaign/book) and delta.</CardDescription>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <EmptyState title="No history" description="Price changes appear here when products are repriced." />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-slate-500 border-b border-slate-200">
                  <tr><th className="py-2">Date</th><th>Product</th><th>Source</th><th>Field</th><th>Old</th><th>New</th><th>Δ%</th><th>Reason</th></tr>
                </thead>
                <tbody>
                  {history.slice(0, 200).map((h) => (
                    <tr key={h.id} className="border-b border-slate-100">
                      <td className="py-2">{String(h.created_at).slice(0, 16).replace('T', ' ')}</td>
                      <td>{h.product_name}</td>
                      <td><Badge variant="info">{h.source}</Badge></td>
                      <td>{h.field}</td>
                      <td>{inr(h.old_value)}</td>
                      <td>{inr(h.new_value)}</td>
                      <td className={`font-mono ${h.delta_percent > 0 ? 'text-red-600' : h.delta_percent < 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                        {h.delta_percent > 0 ? (
                          <> <ArrowUpRight size={12} /> {pct(h.delta_percent)}</>
                        ) : h.delta_percent < 0 ? (
                          <> <ArrowDownRight size={12} /> {pct(h.delta_percent)}</>
                        ) : '—'}
                      </td>
                      <td className="text-slate-600 max-w-xs truncate">{h.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      <Modal isOpen={bookModal} onClose={() => setBookModal(false)} title="Create price book">
        <form onSubmit={createBook} className="space-y-3">
          <Input label="Name" value={bookForm.name} onChange={(e) => setBookForm({ ...bookForm, name: e.target.value })} />
          <Select label="Scope" value={bookForm.scope} onChange={(e) => setBookForm({ ...bookForm, scope: e.target.value })} options={SCOPES} />
          <Input label="Scope tag" value={bookForm.scope_tag} onChange={(e) => setBookForm({ ...bookForm, scope_tag: e.target.value })} />
          <Input label="Margin floor %" value={bookForm.margin_floor_percent} onChange={(e) => setBookForm({ ...bookForm, margin_floor_percent: e.target.value })} />
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="font-medium">Priced items</p>
              <Button type="button" variant="secondary" size="sm" onClick={addBookItem} icon={<Plus size={14} />}>Add item</Button>
            </div>
            {bookForm.items.map((item, index) => (
              <div key={index} className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
                <Input label="Product ID" value={item.product_id} onChange={(e) => setBookForm({ ...bookForm, items: bookForm.items.map((l, i) => i === index ? { ...l, product_id: e.target.value } : l) })} />
                <Input label="SKU" value={item.sku} onChange={(e) => setBookForm({ ...bookForm, items: bookForm.items.map((l, i) => i === index ? { ...l, sku: e.target.value } : l) })} />
                <Input label="Name" value={item.name} onChange={(e) => setBookForm({ ...bookForm, items: bookForm.items.map((l, i) => i === index ? { ...l, name: e.target.value } : l) })} />
                <Input label="Unit price" value={item.unit_price} onChange={(e) => setBookForm({ ...bookForm, items: bookForm.items.map((l, i) => i === index ? { ...l, unit_price: e.target.value } : l) })} />
                <Input label="Min qty" value={item.min_quantity} onChange={(e) => setBookForm({ ...bookForm, items: bookForm.items.map((l, i) => i === index ? { ...l, min_quantity: e.target.value } : l) })} />
                <Button type="button" variant="ghost" size="sm" onClick={() => removeBookItem(index)} icon={<XCircle size={14} />} />
              </div>
            ))}
          </div>
          <Button type="submit" loading={saving}>Create price book</Button>
        </form>
      </Modal>

      <Modal isOpen={campaignModal} onClose={() => setCampaignModal(false)} title="Create campaign">
        <form onSubmit={createCampaign} className="space-y-3">
          <Input label="Name" value={campaignForm.name} onChange={(e) => setCampaignForm({ ...campaignForm, name: e.target.value })} />
          <Select label="Kind" value={campaignForm.kind} onChange={(e) => setCampaignForm({ ...campaignForm, kind: e.target.value })} options={CAMPAIGN_KINDS} />
          <Select label="Target" value={campaignForm.target} onChange={(e) => setCampaignForm({ ...campaignForm, target: e.target.value })} options={CAMPAIGN_TARGETS} />
          {campaignForm.kind === 'percent_discount' && (
            <Input label="Discount %" value={campaignForm.discount_percent} onChange={(e) => setCampaignForm({ ...campaignForm, discount_percent: e.target.value })} />
          )}
          {campaignForm.kind === 'flat_discount' && (
            <Input label="Flat amount" value={campaignForm.flat_amount} onChange={(e) => setCampaignForm({ ...campaignForm, flat_amount: e.target.value })} />
          )}
          {campaignForm.kind === 'fixed_price' && (
            <Input label="Fixed price" value={campaignForm.fixed_price} onChange={(e) => setCampaignForm({ ...campaignForm, fixed_price: e.target.value })} />
          )}
          <Input label="Min margin %" value={campaignForm.min_margin_percent} onChange={(e) => setCampaignForm({ ...campaignForm, min_margin_percent: e.target.value })} />
          <Input label="Start date" type="date" value={campaignForm.start_date} onChange={(e) => setCampaignForm({ ...campaignForm, start_date: e.target.value })} />
          <Input label="End date (optional)" type="date" value={campaignForm.end_date} onChange={(e) => setCampaignForm({ ...campaignForm, end_date: e.target.value })} />
          <Button type="submit" loading={saving}>Create campaign</Button>
        </form>
      </Modal>

      <Modal isOpen={ruleModal} onClose={() => setRuleModal(false)} title="Add price guard rule">
        <form onSubmit={upsertRule} className="space-y-3">
          <Select label="Kind" value={ruleForm.kind} onChange={(e) => setRuleForm({ ...ruleForm, kind: e.target.value })} options={RULE_KINDS} />
          <Input label="Name" value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} />
          {ruleForm.kind === 'margin_floor' && (
            <Input label="Margin floor %" value={ruleForm.margin_floor_percent} onChange={(e) => setRuleForm({ ...ruleForm, margin_floor_percent: e.target.value })} />
          )}
          {ruleForm.kind === 'change_cap' && (
            <Input label="Change cap %" value={ruleForm.change_cap_percent} onChange={(e) => setRuleForm({ ...ruleForm, change_cap_percent: e.target.value })} />
          )}
          {ruleForm.kind === 'stale_alert' && (
            <Input label="Stale days" value={ruleForm.stale_days} onChange={(e) => setRuleForm({ ...ruleForm, stale_days: e.target.value })} />
          )}
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={ruleForm.enabled} onChange={(e) => setRuleForm({ ...ruleForm, enabled: e.target.checked })} />
            Enabled
          </label>
          <Button type="submit" loading={saving}>Save rule</Button>
        </form>
      </Modal>

      {selectedCampaign && (
        <Modal isOpen={!!selectedCampaign} onClose={() => setSelectedCampaign(null)} title={`Simulation: ${selectedCampaign.name}`} size="lg">
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              <Card variant="bordered"><CardContent><p className="text-xs text-slate-500">Products touched</p><p className="font-bold">{selectedCampaign.product_count}</p></CardContent></Card>
              <Card variant="bordered"><CardContent><p className="text-xs text-slate-500">Current value</p><p className="font-bold">{inr(selectedCampaign.current_value)}</p></CardContent></Card>
              <Card variant="bordered"><CardContent><p className="text-xs text-slate-500">New value</p><p className="font-bold">{inr(selectedCampaign.new_value)}</p></CardContent></Card>
              <Card variant="bordered"><CardContent><p className="text-xs text-slate-500">Delta</p><p className={`font-bold ${selectedCampaign.value_delta >= 0 ? 'text-red-600' : 'text-emerald-600'}`}>{inr(selectedCampaign.value_delta)} ({pct(selectedCampaign.weighted_change_percent)})</p></CardContent></Card>
            </div>
            {selectedCampaign.margin_violations > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded">
                <p className="text-sm text-amber-800 flex items-center gap-2">
                  <AlertTriangle size={16} /> {selectedCampaign.margin_violations} product(s) violate margin/change rules — will require approval
                </p>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-slate-500 border-b border-slate-200">
                  <tr><th className="py-2">Product</th><th>Current</th><th>New</th><th>Δ%</th></tr>
                </thead>
                <tbody>
                  {(selectedCampaign.samples ?? []).map((s: any, i: number) => (
                    <tr key={i} className="border-b border-slate-100">
                      <td className="py-2">{s.name}</td>
                      <td>{inr(s.current_price)}</td>
                      <td>{inr(s.new_price)}</td>
                      <td className={s.change_percent > 0 ? 'text-red-600' : s.change_percent < 0 ? 'text-emerald-600' : ''}>{pct(s.change_percent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex gap-2">
              <Button variant="success" onClick={() => void decideCampaign(selectedCampaign.campaign_id, true)}>Approve & apply</Button>
              <Button variant="danger" onClick={() => void decideCampaign(selectedCampaign.campaign_id, false)}>Reject</Button>
            </div>
          </div>
        </Modal>
      )}

      <Toaster position="top-right" />
    </div>
  );
}