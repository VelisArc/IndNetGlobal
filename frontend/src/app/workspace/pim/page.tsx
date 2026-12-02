'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, FileText, Globe2, Layers, Plus, RefreshCw, Send, Wand2 } from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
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

type Tab = 'overview' | 'attributes' | 'products' | 'channels' | 'runs';
type Action = 'attribute' | 'product' | 'status' | 'variants' | 'translation' | 'channel' | 'syndicate';

const PRODUCT_STATUSES = ['draft', 'in_review', 'approved', 'published', 'archived'];
const NUMBER_TYPES = ['text', 'number', 'boolean', 'enum', 'date', 'url'];

const variant = (status: string): any => {
  if (['active', 'approved', 'published'].includes(status)) return 'default';
  if (['draft', 'in_review', 'paused'].includes(status)) return 'secondary';
  if (['archived', 'failed'].includes(status)) return 'destructive';
  return 'secondary';
};

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

interface Form {
  code: string;
  name: string;
  data_type: string;
  required: string;
  allowed_values: string;
  validation_regex: string;
  min_value: string;
  max_value: string;
  sku: string;
  title: string;
  description: string;
  brand: string;
  category_code: string;
  currency: string;
  base_price: string;
  media_count: string;
  attributes: string;
  status: string;
  options: string;
  cap: string;
  locale: string;
  field_mapping: string;
  required_attributes: string;
  channel_type: string;
  product_ids: string;
}

const emptyForm = (): Form => ({
  code: '', name: '', data_type: 'text', required: 'false', allowed_values: '',
  validation_regex: '', min_value: '', max_value: '', sku: '', title: '',
  description: '', brand: '', category_code: '', currency: 'INR', base_price: '0',
  media_count: '0', attributes: '{}', status: '', options: '', cap: '500',
  locale: 'en', field_mapping: '{"title":"name"}', required_attributes: '[]',
  channel_type: 'marketplace', product_ids: '',
});

const parseJson = (value: string, fallback: any) => {
  try {
    return JSON.parse(value || 'null') ?? fallback;
  } catch {
    return fallback;
  }
};

export default function PimPage() {
  const [summary, setSummary] = useState<any>(null);
  const [attributes, setAttributes] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [runs, setRuns] = useState<any[]>([]);
  const [translations, setTranslations] = useState<any[]>([]);
  const [validation, setValidation] = useState<any>(null);
  const [selectedProduct, setSelectedProduct] = useState<string>('');
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState<string>('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, a, p, c, r, t] = await Promise.all([
        apiGet<any>('/private/pim/summary'),
        apiGet<any[]>('/private/pim/attributes'),
        apiGet<any[]>('/private/pim/products'),
        apiGet<any[]>('/private/pim/channels'),
        apiGet<any[]>('/private/pim/runs'),
        apiGet<any[]>('/private/pim/translations'),
      ]);
      setSummary(s);
      setAttributes(Array.isArray(a) ? a : []);
      setProducts(Array.isArray(p) ? p : []);
      setChannels(Array.isArray(c) ? c : []);
      setRuns(Array.isArray(r) ? r : []);
      setTranslations(Array.isArray(t) ? t : []);
      setSelectedProduct((previous) => previous || (Array.isArray(p) ? p[0]?.id || '' : ''));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load product information'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!selectedProduct) { setValidation(null); return; }
    apiGet<any>(`/private/pim/products/${selectedProduct}/validation`)
      .then(setValidation)
      .catch((error) => toast.error(apiErrorMessage(error, 'Failed to load product validation')));
  }, [selectedProduct]);

  const open = (next: Action, id = '') => {
    const product = products.find((p: any) => p.id === id);
    setForm({
      ...emptyForm(),
      sku: product?.sku || '',
      title: product?.title || '',
      attributes: product ? JSON.stringify(product.attributes || {}, null, 2) : '{}',
      locale: channels.find((c: any) => c.id === id)?.locale || 'en',
    });
    setTargetId(id);
    setAction(next);
  };

  const close = () => { setAction(null); setTargetId(''); setSaving(false); };
  const set = (key: keyof Form, value: string) => setForm((previous) => ({ ...previous, [key]: value }));

  const submit = async () => {
    setSaving(true);
    try {
      if (action === 'attribute') {
        await apiPost('/private/pim/attributes', {
          code: form.code,
          name: form.name,
          data_type: form.data_type,
          required: form.required === 'true',
          allowed_values: parseJson(form.allowed_values, []),
          validation_regex: form.validation_regex,
          min_value: form.min_value ? Number(form.min_value) : undefined,
          max_value: form.max_value ? Number(form.max_value) : undefined,
        });
      } else if (action === 'product') {
        await apiPost('/private/pim/products', {
          sku: form.sku,
          title: form.title,
          description: form.description,
          brand: form.brand,
          category_code: form.category_code,
          currency: form.currency,
          base_price: Number(form.base_price),
          media_count: Number(form.media_count),
          attributes: parseJson(form.attributes, {}),
        });
      } else if (action === 'status') {
        await apiPost(`/private/pim/products/${targetId}/status`, { status: form.status });
      } else if (action === 'variants') {
        await apiPost(`/private/pim/products/${targetId}/variants`, {
          options: parseJson(form.options, []),
          cap: Number(form.cap),
        });
      } else if (action === 'translation') {
        await apiPost(`/private/pim/products/${targetId}/translations`, {
          locale: form.locale,
          title: form.title,
          description: form.description,
          status: form.status || 'draft',
        });
      } else if (action === 'channel') {
        await apiPost('/private/pim/channels', {
          code: form.code,
          name: form.name,
          channel_type: form.channel_type,
          locale: form.locale,
          field_mapping: parseJson(form.field_mapping, {}),
          required_attributes: parseJson(form.required_attributes, []),
        });
      } else if (action === 'syndicate') {
        await apiPost(`/private/pim/channels/${targetId}/syndicate`, {
          product_ids: form.product_ids ? form.product_ids.split(',').map((s) => s.trim()) : [],
        });
      }
      toast.success('Operation completed');
      close();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Operation failed'));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (id: string, status: string, kind: 'attribute' | 'channel') => {
    try {
      await apiPost(`/private/pim/${kind === 'attribute' ? 'attributes' : 'channels'}/${id}/status`, { status });
      toast.success('Status updated');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Status update failed'));
    }
  };

  const tabs: Array<{ key: Tab; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { key: 'attributes', label: 'Attributes', icon: <Layers className="h-4 w-4" /> },
    { key: 'products', label: 'Products', icon: <FileText className="h-4 w-4" /> },
    { key: 'channels', label: 'Channels', icon: <Globe2 className="h-4 w-4" /> },
    { key: 'runs', label: 'Syndication runs', icon: <Send className="h-4 w-4" /> },
  ];

  if (loading && !summary) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      <Toaster richColors />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text">Product Information Management</h1>
          <p className="text-sm text-text-light">Governed attributes, completeness scoring, translations and channel payload exports.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw className="mr-1 h-4 w-4" /> Refresh</Button>
          <Button size="sm" onClick={() => open('product')}><Plus className="mr-1 h-4 w-4" /> New product</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        {[
          ['Products', summary?.products], ['Attributes', summary?.attributes], ['Channels', summary?.channels],
          ['Approved', summary?.approved_products], ['Published', summary?.published_products],
          ['Runs', summary?.runs], ['Logged changes', summary?.logged_changes],
        ].map(([label, value]) => (
          <Card key={String(label)} className="p-3">
            <div className="text-xs text-text-light">{label}</div>
            <div className="text-lg font-semibold text-text">{String(value ?? '—')}</div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {tabs.map((item) => (
          <button key={item.key} type="button" onClick={() => setTab(item.key)}
            className={`flex items-center gap-1 rounded-md px-3 py-2 text-sm font-medium ${tab === item.key ? 'bg-primary-50 text-primary-700' : 'text-text-light hover:bg-surface'}`}>
            {item.icon}{item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="mb-3 font-semibold text-text">Products nearest approval</h2>
            {products.length === 0 ? <EmptyState title="No products yet" description="Create a product to start building the catalogue." /> : (
              <div className="space-y-2">
                {[...products].sort((a, b) => num(a.completeness_score) - num(b.completeness_score)).slice(0, 8).map((p: any) => (
                  <button key={p.id} type="button" onClick={() => { setSelectedProduct(p.id); setTab('products'); }}
                    className="flex w-full items-center justify-between rounded-lg border border-border p-2 text-left text-sm">
                    <span className="font-medium text-text">{p.sku} · {p.title}</span>
                    <span className="text-text-light">{num(p.completeness_score)}% ({p.quality_grade})</span>
                  </button>
                ))}
              </div>
            )}
          </Card>
          <Card className="p-4">
            <h2 className="mb-3 font-semibold text-text">Latest syndication</h2>
            {runs.length === 0 ? <EmptyState title="No export runs" description="Syndicate an active channel to generate payloads." /> : (
              <div className="space-y-2">
                {runs.slice(0, 8).map((run: any) => (
                  <div key={run.id} className="flex items-center justify-between rounded-lg border border-border p-2 text-sm">
                    <span className="font-mono text-xs">{run.run_number}</span>
                    <span className="text-text-light">{num(run.succeeded_count)} ok / {num(run.failed_count)} failed</span>
                    <Badge variant={variant(run.status)}>{run.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'attributes' && (
        <Card className="overflow-hidden p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-text">Attribute definitions</h2>
            <Button size="sm" variant="outline" onClick={() => open('attribute')}><Plus className="mr-1 h-4 w-4" /> Add</Button>
          </div>
          {attributes.length === 0 ? <EmptyState title="No attributes" description="Define governed attributes to validate product data." /> : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-text-light"><tr><th className="py-2">Code</th><th>Name</th><th>Type</th><th>Required</th><th>Status</th><th /></tr></thead>
              <tbody>
                {attributes.map((a: any) => (
                  <tr key={a.id} className="border-t border-border">
                    <td className="py-2 font-mono text-xs text-text">{a.code}</td>
                    <td className="text-text">{a.name}</td>
                    <td className="text-text-light">{a.data_type}</td>
                    <td className="text-text-light">{a.required ? 'yes' : 'no'}</td>
                    <td><Badge variant={variant(a.status)}>{a.status}</Badge></td>
                    <td className="text-right">
                      {a.status !== 'active' && <Button variant="ghost" size="sm" onClick={() => void toggleStatus(a.id, 'active', 'attribute')}>Activate</Button>}
                      {a.status === 'active' && <Button variant="ghost" size="sm" onClick={() => void toggleStatus(a.id, 'archived', 'attribute')}>Archive</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'products' && (
        <div className="space-y-4">
          <Card className="overflow-hidden p-4">
            <h2 className="mb-3 font-semibold text-text">Product records</h2>
            {products.length === 0 ? <EmptyState title="No products" description="Create a product record with a unique SKU." /> : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-text-light"><tr><th className="py-2">SKU</th><th>Title</th><th>Category</th><th>Score</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {products.map((p: any) => (
                    <tr key={p.id} className="cursor-pointer border-t border-border hover:bg-surface" onClick={() => setSelectedProduct(p.id)}>
                      <td className="py-2 font-mono text-xs text-text">{p.sku}</td>
                      <td className="text-text">{p.title}</td>
                      <td className="text-text-light">{p.category_code || '—'}</td>
                      <td className="text-text">{num(p.completeness_score)}% <span className="text-xs text-text-light">({p.quality_grade})</span></td>
                      <td><Badge variant={variant(p.status)}>{p.status}</Badge></td>
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        {PRODUCT_STATUSES.filter((s) => s !== p.status).map((status) => (
                          <Button key={status} variant="ghost" size="sm" onClick={() => { setForm(emptyForm()); setForm((f) => ({ ...f, status })); setTargetId(p.id); setAction('status'); }}>{status}</Button>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          {selectedProduct && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="p-4">
                <h2 className="mb-2 font-semibold text-text">Validation · {products.find((p: any) => p.id === selectedProduct)?.sku || ''}</h2>
                {validation ? (
                  <>
                    <div className="mb-2 text-sm text-text-light">Score {num(validation.completeness_score)}% · Grade {validation.quality_grade}</div>
                    {validation.issues?.length === 0 ? (
                      <p className="text-sm text-success-600">All governed attributes are valid.</p>
                    ) : (
                      <ul className="space-y-1 text-sm">
                        {validation.issues?.map((issue: any, index: number) => (
                          <li key={`${issue.code}-${index}`} className="rounded border border-border px-2 py-1">
                            <Badge variant={issue.severity === 'error' ? 'destructive' : 'secondary'}>{issue.severity}</Badge>
                            <span className="ml-2 text-text">{issue.message}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : <Skeleton className="h-20 w-full" />}
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => open('variants', selectedProduct)}><Wand2 className="mr-1 h-4 w-4" /> Variants</Button>
                  <Button size="sm" variant="outline" onClick={() => open('translation', selectedProduct)}>Translation</Button>
                </div>
              </Card>
              <Card className="p-4">
                <h2 className="mb-2 font-semibold text-text">Translations</h2>
                {translations.filter((t: any) => t.product_id === selectedProduct).length === 0 ? (
                  <EmptyState title="No translations" description="Add a locale-specific title and description." />
                ) : (
                  <div className="space-y-2">
                    {translations.filter((t: any) => t.product_id === selectedProduct).map((t: any) => (
                      <div key={t.id} className="rounded-lg border border-border p-2 text-sm">
                        <div className="flex justify-between"><span className="font-medium text-text">{t.locale}</span><Badge variant={variant(t.status)}>{t.status}</Badge></div>
                        <div className="text-text-light">{t.title}</div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      {tab === 'channels' && (
        <Card className="overflow-hidden p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-text">Syndication channels</h2>
            <Button size="sm" variant="outline" onClick={() => open('channel')}><Plus className="mr-1 h-4 w-4" /> Add</Button>
          </div>
          {channels.length === 0 ? <EmptyState title="No channels" description="Define a channel with a field map and required attributes." /> : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-text-light"><tr><th className="py-2">Code</th><th>Name</th><th>Type</th><th>Locale</th><th>Required attributes</th><th>Status</th><th /></tr></thead>
              <tbody>
                {channels.map((c: any) => (
                  <tr key={c.id} className="border-t border-border">
                    <td className="py-2 font-mono text-xs text-text">{c.code}</td>
                    <td className="text-text">{c.name}</td>
                    <td className="text-text-light">{c.channel_type}</td>
                    <td className="text-text-light">{c.locale}</td>
                    <td className="text-text-light">{Array.isArray(c.required_attributes) ? c.required_attributes.join(', ') || '—' : '—'}</td>
                    <td><Badge variant={variant(c.status)}>{c.status}</Badge></td>
                    <td className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => void toggleStatus(c.id, c.status === 'active' ? 'paused' : 'active', 'channel')}>{c.status === 'active' ? 'Pause' : 'Activate'}</Button>
                      <Button variant="ghost" size="sm" onClick={() => open('syndicate', c.id)}>Syndicate</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'runs' && (
        <Card className="overflow-hidden p-4">
          <h2 className="mb-3 font-semibold text-text">Syndication runs</h2>
          {runs.length === 0 ? <EmptyState title="No runs" description="Runs record generated channel payloads and validation failures." /> : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-text-light"><tr><th className="py-2">Run</th><th>Products</th><th>Succeeded</th><th>Failed</th><th>Status</th><th>Created</th></tr></thead>
              <tbody>
                {runs.map((r: any) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="py-2 font-mono text-xs text-text">{r.run_number}</td>
                    <td className="text-text">{num(r.product_count)}</td>
                    <td className="text-success-600">{num(r.succeeded_count)}</td>
                    <td className="text-danger-600">{num(r.failed_count)}</td>
                    <td><Badge variant={variant(r.status)}>{r.status}</Badge></td>
                    <td className="text-xs text-text-light">{r.created_at ? new Date(r.created_at).toLocaleString() : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      <Modal
        isOpen={action !== null}
        onClose={close}
        title={action === 'attribute' ? 'New attribute' : action === 'product' ? 'New product' : action === 'status' ? 'Change product status' : action === 'variants' ? 'Generate variants' : action === 'translation' ? 'Add translation' : action === 'channel' ? 'New channel' : 'Syndicate channel'}
      >
        <div className="space-y-3">
          {action === 'attribute' && (
            <>
              <Input label="Code (snake_case)" value={form.code} onChange={(e) => set('code', e.target.value)} placeholder="material_grade" />
              <Input label="Name" value={form.name} onChange={(e) => set('name', e.target.value)} />
              <Select label="Data type" value={form.data_type} onChange={(e) => set('data_type', e.target.value)} options={NUMBER_TYPES.map((v) => ({ value: v, label: v }))} />
              <Select label="Required" value={form.required} onChange={(e) => set('required', e.target.value)} options={[{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }]} />
              <Input label="Allowed values (JSON array)" value={form.allowed_values} onChange={(e) => set('allowed_values', e.target.value)} placeholder='["steel","copper"]' />
              <Input label="Validation regex" value={form.validation_regex} onChange={(e) => set('validation_regex', e.target.value)} placeholder="^[A-Z]{2}-\d+$" />
              <div className="grid grid-cols-2 gap-2">
                <Input label="Min" type="number" value={form.min_value} onChange={(e) => set('min_value', e.target.value)} />
                <Input label="Max" type="number" value={form.max_value} onChange={(e) => set('max_value', e.target.value)} />
              </div>
            </>
          )}
          {action === 'product' && (
            <>
              <Input label="SKU" value={form.sku} onChange={(e) => set('sku', e.target.value)} />
              <Input label="Title" value={form.title} onChange={(e) => set('title', e.target.value)} />
              <Textarea label="Description" value={form.description} onChange={(e) => set('description', e.target.value)} />
              <div className="grid grid-cols-2 gap-2">
                <Input label="Brand" value={form.brand} onChange={(e) => set('brand', e.target.value)} />
                <Input label="Category" value={form.category_code} onChange={(e) => set('category_code', e.target.value)} />
                <Input label="Base price" type="number" value={form.base_price} onChange={(e) => set('base_price', e.target.value)} />
                <Input label="Media count" type="number" value={form.media_count} onChange={(e) => set('media_count', e.target.value)} />
              </div>
              <Textarea label="Attributes (JSON object)" value={form.attributes} onChange={(e) => set('attributes', e.target.value)} rows={4} />
            </>
          )}
          {action === 'status' && (
            <Select label="New status" value={form.status} onChange={(e) => set('status', e.target.value)} options={PRODUCT_STATUSES.map((v) => ({ value: v, label: v }))} />
          )}
          {action === 'variants' && (
            <>
              <Textarea label="Options (JSON array)" value={form.options} onChange={(e) => set('options', e.target.value)} rows={4} placeholder='[{"name":"size","values":["S","M"]},{"name":"color","values":["red","blue"]}]' />
              <Input label="Safety cap" type="number" value={form.cap} onChange={(e) => set('cap', e.target.value)} />
            </>
          )}
          {action === 'translation' && (
            <>
              <Input label="Locale" value={form.locale} onChange={(e) => set('locale', e.target.value)} placeholder="en or en-IN" />
              <Input label="Localised title" value={form.title} onChange={(e) => set('title', e.target.value)} />
              <Textarea label="Localised description" value={form.description} onChange={(e) => set('description', e.target.value)} />
            </>
          )}
          {action === 'channel' && (
            <>
              <Input label="Code" value={form.code} onChange={(e) => set('code', e.target.value)} />
              <Input label="Name" value={form.name} onChange={(e) => set('name', e.target.value)} />
              <Select label="Type" value={form.channel_type} onChange={(e) => set('channel_type', e.target.value)} options={['marketplace', 'ecommerce', 'dealer', 'internal', 'export'].map((v) => ({ value: v, label: v }))} />
              <Input label="Locale" value={form.locale} onChange={(e) => set('locale', e.target.value)} />
              <Textarea label="Field mapping (JSON)" value={form.field_mapping} onChange={(e) => set('field_mapping', e.target.value)} rows={3} />
              <Textarea label="Required attributes (JSON array)" value={form.required_attributes} onChange={(e) => set('required_attributes', e.target.value)} rows={2} />
            </>
          )}
          {action === 'syndicate' && (
            <Input label="Product IDs (comma separated, optional)" value={form.product_ids} onChange={(e) => set('product_ids', e.target.value)} placeholder="Leave blank for all approved/published products" />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
