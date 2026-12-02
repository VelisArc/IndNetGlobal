'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Boxes,
  CheckCircle2,
  ChevronRight,
  Download,
  Layers,
  Package,
  Plug,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  UserRound,
  X,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiDelete, apiGet, apiPost, apiPut, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';

const BASE = '/private/integration-marketplace';

type TabId = 'catalog' | 'installations' | 'reviews' | 'categories' | 'collections' | 'developer' | 'analytics';

interface Integration {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  longDescription?: string;
  category: string;
  type: string;
  status: string;
  authenticationType: string;
  isFree: boolean;
  priceMonthly: number;
  priceYearly: number;
  rating?: number;
  reviewCount?: number;
  installCount?: number;
  downloadCount?: number;
  publisherId: string;
  createdAt: string;
  manifest?: Record<string, unknown>;
}

interface Version { id: string; integrationId: string; version: string; status: string; changelog?: string; publishedAt?: string }
interface Installation {
  id: string;
  organizationId: string;
  integrationId: string;
  versionId?: string;
  status: string;
  configuration?: Record<string, unknown>;
  credentials?: Record<string, unknown>;
  lastSyncAt?: string;
  errorCount?: number;
  installedAt: string;
  logs?: Array<{ id: string; level: string; message: string; createdAt: string }>;
}
interface Review { id: string; integrationId: string; rating: number; title?: string; comment?: string; status: string; organizationId: string; createdAt: string }
interface Category { id: string; organizationId: string; name: string; description?: string; parentId?: string; order?: number }
interface Collection { id: string; organizationId: string; name: string; description?: string; integrationIds?: string[]; isPublic: boolean; isFeatured: boolean }
interface DeveloperProfile { id: string; organizationId: string; displayName: string; bio?: string; socialLinks?: Record<string, unknown> }
interface AnalyticsRow { id: string; integrationId: string; organizationId: string; date: string; views: number; installs: number; uninstalls: number; conversions?: number }

const BADGE: Record<string, string> = {
  approved: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  published: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  active: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  installed: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  installed_active: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  draft: 'bg-amber-50 text-amber-700 border border-amber-200',
  pending_review: 'bg-amber-50 text-amber-700 border border-amber-200',
  pending: 'bg-amber-50 text-amber-700 border border-amber-200',
  suspended: 'bg-rose-50 text-rose-700 border border-rose-200',
  error: 'bg-rose-50 text-rose-700 border border-rose-200',
  failed: 'bg-rose-50 text-rose-700 border border-rose-200',
  rejected: 'bg-rose-50 text-rose-700 border border-rose-200',
  deprecated: 'bg-slate-100 text-slate-600 border border-slate-200',
  archived: 'bg-slate-100 text-slate-600 border border-slate-200',
  uninstalled: 'bg-slate-100 text-slate-600 border border-slate-200',
  disabled: 'bg-slate-100 text-slate-600 border border-slate-200',
  syncing: 'bg-blue-50 text-blue-700 border border-blue-200',
};

const humanize = (v?: string) => v ? v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '—';
const formatDate = (v?: string) => { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(); };

function Badge({ value }: { value?: string }) {
  return <span className={`inline-flex rounded px-2 py-0.5 text-[10px] font-medium ${BADGE[value || ''] ?? 'bg-slate-100 text-slate-700 border border-slate-200'}`}>{humanize(value)}</span>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1"><span className="text-xs font-medium text-slate-600">{label}</span>{children}</label>;
}

const inputClass = 'w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-slate-400';

function Dialog({ title, onClose, onSubmit, busy, children }: { title: string; onClose: () => void; onSubmit: () => void; busy: boolean; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3"><h2 className="text-sm font-semibold text-slate-900">{title}</h2><button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X className="h-4 w-4" /></button></div>
        <div className="space-y-3 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <Button size="sm" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button size="sm" onClick={onSubmit} disabled={busy}>{busy ? <RefreshCw className="mr-1 h-3.5 w-3.5 animate-spin" /> : null} Save</Button>
        </div>
      </div>
    </div>
  );
}

export default function IntegrationMarketplacePage() {
  const [tab, setTab] = useState<TabId>('catalog');
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [installations, setInstallations] = useState<Installation[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [profile, setProfile] = useState<DeveloperProfile | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState<string | false>(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [selected, setSelected] = useState<Integration | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [installForm, setInstallForm] = useState({ configuration: '{}', credentials: '{}' });
  const [reviewForm, setReviewForm] = useState({ rating: '5', title: '', comment: '' });
  const [versionForm, setVersionForm] = useState({ version: '1.0.0', changelog: '', manifest: '{}' });
  const [integrationForm, setIntegrationForm] = useState({ name: '', description: '', category: 'productivity', type: 'saas', authenticationType: 'none', isFree: true, priceMonthly: '0', priceYearly: '0' });
  const [categoryForm, setCategoryForm] = useState({ name: '', description: '', parentId: '' });
  const [collectionForm, setCollectionForm] = useState({ name: '', description: '', isPublic: false, isFeatured: false });
  const [profileForm, setProfileForm] = useState({ displayName: '', bio: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await Promise.allSettled([
        apiGet<{ data: Integration[] }>(`${BASE}/integrations?page=1&limit=50`),
        apiGet<Installation[]>(`${BASE}/installations`),
        apiGet<Category[]>(`${BASE}/categories`),
        apiGet<Collection[]>(`${BASE}/collections`),
        apiGet<DeveloperProfile>(`${BASE}/developer/profile`),
      ]);
      const pick = <T,>(i: number, fallback: T): T => results[i].status === 'fulfilled' ? (results[i] as PromiseFulfilledResult<T>).value : fallback;
      setIntegrations(pick(0, { data: [] }).data ?? []);
      setInstallations(pick<Installation[]>(1, []));
      setCategories(pick<Category[]>(2, []));
      setCollections(pick<Collection[]>(3, []));
      setProfile(pick<DeveloperProfile | null>(4, null));
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load the marketplace.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadIntegrationDetail = useCallback(async (integration: Integration) => {
    setSelected(integration);
    setVersions([]);
    setReviews([]);
    setAnalytics([]);
    try {
      const [v, r, a] = await Promise.allSettled([
        apiGet<Version[]>(`${BASE}/integrations/${integration.id}/versions`),
        apiGet<Review[]>(`${BASE}/integrations/${integration.id}/reviews`),
        apiGet<AnalyticsRow[]>(`${BASE}/integrations/${integration.id}/analytics`),
      ]);
      if (v.status === 'fulfilled') setVersions(Array.isArray(v.value) ? v.value : []);
      if (r.status === 'fulfilled') setReviews(Array.isArray(r.value) ? r.value : []);
      if (a.status === 'fulfilled') setAnalytics(Array.isArray(a.value) ? a.value : []);
    } catch { /* detail panels degrade gracefully */ }
  }, []);

  const runAction = async (id: string, work: () => Promise<unknown>, success: string) => {
    setBusyId(id);
    try {
      const result = await work();
      if (result && typeof result === 'object') setDetail(result);
      toast.success(success);
      await load();
      if (selected) await loadIntegrationDetail(selected);
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Action failed'));
    } finally {
      setBusyId(null);
    }
  };

  const submitCreate = async () => {
    setCreateBusy(true);
    try {
      if (createOpen === 'integration') {
        await apiPost(`${BASE}/integrations`, {
          name: integrationForm.name, description: integrationForm.description || undefined,
          category: integrationForm.category, type: integrationForm.type,
          manifest: {}, authenticationType: integrationForm.authenticationType,
          isFree: integrationForm.isFree, priceMonthly: Number(integrationForm.priceMonthly),
          priceYearly: Number(integrationForm.priceYearly),
        });
      } else if (createOpen === 'version' && selected) {
        await apiPost(`${BASE}/integrations/${selected.id}/versions`, {
          version: versionForm.version, changelog: versionForm.changelog || undefined,
          manifest: JSON.parse(versionForm.manifest),
        });
      } else if (createOpen === 'review' && selected) {
        await apiPost(`${BASE}/integrations/${selected.id}/reviews`, {
          rating: Number(reviewForm.rating), title: reviewForm.title || undefined, comment: reviewForm.comment || undefined,
        });
      } else if (createOpen === 'category') {
        await apiPost(`${BASE}/categories`, {
          name: categoryForm.name, description: categoryForm.description || undefined, parentId: categoryForm.parentId || undefined,
        });
      } else if (createOpen === 'collection') {
        await apiPost(`${BASE}/collections`, {
          name: collectionForm.name, description: collectionForm.description || undefined,
          isPublic: collectionForm.isPublic, isFeatured: collectionForm.isFeatured,
        });
      } else if (createOpen === 'profile') {
        await apiPut(`${BASE}/developer/profile`, { displayName: profileForm.displayName, bio: profileForm.bio || undefined });
      }
      toast.success('Saved successfully');
      setCreateOpen(false);
      await load();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not save record'));
    } finally {
      setCreateBusy(false);
    }
  };

  const tabs = useMemo(() => [
    { id: 'catalog', label: 'Marketplace', count: integrations.length },
    { id: 'installations', label: 'Installations', count: installations.length },
    { id: 'reviews', label: 'Reviews', count: reviews.length },
    { id: 'categories', label: 'Categories', count: categories.length },
    { id: 'collections', label: 'Collections', count: collections.length },
    { id: 'developer', label: 'Developer Profile' },
    { id: 'analytics', label: 'Usage Analytics' },
  ], [integrations.length, installations.length, reviews.length, categories.length, collections.length]);

  const visible = integrations.filter((i) =>
    (categoryFilter === 'all' || i.category === categoryFilter) &&
    `${i.name} ${i.description ?? ''}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Integration Marketplace</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Discover, publish, install and govern integrations. Manage versions, installations,
            reviews, categories, curated collections and developer analytics in one place.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>Refresh</Button>
          <Button size="sm" onClick={() => setCreateOpen('integration')} leftIcon={<Plus className="h-3.5 w-3.5" />}>Publish Integration</Button>
        </div>
      </header>
      {error && <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</div>}

      <Tabs tabs={tabs} activeTab={tab} onChange={(id) => setTab(id as TabId)} />

      {loading ? <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((n) => <Skeleton key={n} variant="card" />)}</div> : (
        <>
          {tab === 'catalog' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative"><Search className="absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" /><input className={inputClass + ' w-64 pl-7'} placeholder="Search integrations" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
                <select className={inputClass + ' w-auto'} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}><option value="all">All categories</option>{categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}</select>
              </div>
              {visible.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No integrations match your filters.</div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {visible.map((i) => (
                    <Card key={i.id} className="cursor-pointer transition-shadow hover:shadow-md" >
                      <button type="button" className="w-full p-4 text-left" onClick={() => void loadIntegrationDetail(i)}>
                        <div className="mb-2 flex flex-wrap items-center gap-2"><Badge value={i.status} /><Badge value={i.isFree ? 'active' : 'pending'} /><span className="text-[10px] text-slate-400">{humanize(i.type)}</span></div>
                        <h3 className="text-sm font-semibold text-slate-900">{i.name}</h3>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{i.description || 'No description'}</p>
                        <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                          <span className="flex items-center gap-1"><Star className="h-3 w-3" /> {i.rating ?? '—'} ({i.reviewCount ?? 0})</span>
                          <span className="flex items-center gap-1"><Download className="h-3 w-3" /> {i.installCount ?? 0}</span>
                          <span>{i.isFree ? 'Free' : `₹${i.priceMonthly}/mo`}</span>
                        </div>
                      </button>
                      <div className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-3">
                        <Button size="sm" variant="outline" disabled={busyId === i.id} onClick={() => void runAction(i.id, () => apiPost(`${BASE}/integrations/${i.id}/install`, {
                          configuration: JSON.parse(installForm.configuration), credentials: JSON.parse(installForm.credentials),
                        }), 'Integration installed')} leftIcon={<Plug className="h-3.5 w-3.5" />}>Install</Button>
                        <Button size="sm" variant="outline" onClick={() => void loadIntegrationDetail(i)} leftIcon={<ChevronRight className="h-3.5 w-3.5" />}>Details</Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'installations' && (
            installations.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No installations yet. Install an integration from the marketplace.</div> : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {installations.map((inst) => (
                  <article key={inst.id} className="p-4">
                    <button type="button" className="flex w-full flex-wrap items-center justify-between gap-3 text-left" onClick={() => setDetail(inst)}>
                      <div><div className="mb-1 flex gap-2"><Badge value={inst.status} />{inst.errorCount ? <Badge value="error" /> : null}</div><p className="text-sm font-semibold text-slate-900">{integrations.find((i) => i.id === inst.integrationId)?.name ?? inst.integrationId}</p><p className="mt-1 text-xs text-slate-500">Installed {formatDate(inst.installedAt)} · last sync {formatDate(inst.lastSyncAt)}</p></div>
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    </button>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" disabled={busyId === inst.id} onClick={() => void runAction(inst.id, () => apiPost(`${BASE}/installations/${inst.id}/sync`), 'Sync started')} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>Sync</Button>
                      <Button size="sm" variant="outline" disabled={busyId === inst.id} onClick={() => void runAction(inst.id, () => apiGet(`${BASE}/installations/${inst.id}`), 'Logs loaded')} leftIcon={<BarChart3 className="h-3.5 w-3.5" />}>Logs</Button>
                      <Button size="sm" variant="outline" disabled={busyId === inst.id} onClick={() => void runAction(inst.id, () => apiDelete(`${BASE}/installations/${inst.id}`), 'Integration uninstalled')} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Uninstall</Button>
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {tab === 'reviews' && (
            <Card><CardHeader className="p-4"><div className="flex items-center justify-between"><CardTitle className="text-sm">Reviews {selected ? `for ${selected.name}` : ''}</CardTitle>
              <Button size="sm" variant="outline" disabled={!selected} onClick={() => setCreateOpen('review')} leftIcon={<Plus className="h-3.5 w-3.5" />}>Write review</Button></div></CardHeader>
              <CardContent className="p-4 pt-0">
                {!selected ? <p className="text-xs text-slate-400">Select an integration from the marketplace to view or write reviews.</p>
                  : reviews.length === 0 ? <p className="text-xs text-slate-400">No reviews for this integration yet.</p>
                    : reviews.map((r) => (
                      <div key={r.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 py-3 last:border-0">
                        <div><div className="flex items-center gap-2"><span className="text-sm font-semibold text-amber-600">{'★'.repeat(Math.max(1, Math.min(5, r.rating)))}</span><Badge value={r.status} /></div><p className="mt-1 text-sm font-medium text-slate-800">{r.title || 'Review'}</p><p className="mt-1 text-xs text-slate-500">{r.comment || 'No comment'}</p></div>
                        <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => void runAction(r.id, () => apiPut(`${BASE}/reviews/${r.id}/moderate`, { status: r.status === 'approved' ? 'rejected' : 'approved' }), 'Review moderated')}>{r.status === 'approved' ? 'Reject' : 'Approve'}</Button>
                      </div>
                    ))}
              </CardContent>
            </Card>
          )}

          {tab === 'categories' && (
            <div className="space-y-3">
              <div className="flex justify-end"><Button size="sm" onClick={() => setCreateOpen('category')} leftIcon={<Plus className="h-3.5 w-3.5" />}>New category</Button></div>
              {categories.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No categories yet.</div> : (
                <div className="grid gap-3 sm:grid-cols-3">
                  {categories.map((c) => <Card key={c.id}><CardHeader className="p-4"><CardTitle className="text-sm">{c.name}</CardTitle></CardHeader><CardContent className="p-4 pt-0"><p className="text-xs text-slate-500">{c.description || 'No description'}</p>{c.parentId && <p className="mt-2 text-[10px] text-slate-400">Parent {c.parentId.slice(0, 8)}</p>}</CardContent></Card>)}
                </div>
              )}
            </div>
          )}

          {tab === 'collections' && (
            <div className="space-y-3">
              <div className="flex justify-end"><Button size="sm" onClick={() => setCreateOpen('collection')} leftIcon={<Plus className="h-3.5 w-3.5" />}>New collection</Button></div>
              {collections.length === 0 ? <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">No collections yet.</div> : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {collections.map((c) => (
                    <Card key={c.id}><CardHeader className="p-4"><div className="flex items-center justify-between"><CardTitle className="text-sm">{c.name}</CardTitle><div className="flex gap-1">{c.isPublic && <Badge value="active" />}{c.isFeatured && <Badge value="published" />}</div></div></CardHeader>
                      <CardContent className="p-4 pt-0"><p className="text-xs text-slate-500">{c.description || 'No description'} · {(c.integrationIds ?? []).length} integrations</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <select className={inputClass + ' w-auto text-xs'} defaultValue="" id={`add-${c.id}`}><option value="">Add integration…</option>{integrations.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
                          <Button size="sm" variant="outline" disabled={busyId === c.id} onClick={() => {
                            const el = document.getElementById(`add-${c.id}`) as HTMLSelectElement | null;
                            const integrationId = el?.value;
                            if (!integrationId) { toast.error('Choose an integration first'); return; }
                            void runAction(c.id, () => apiPost(`${BASE}/collections/${c.id}/integrations`, { integrationId }), 'Added to collection');
                          }} leftIcon={<Plus className="h-3.5 w-3.5" />}>Add</Button>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">{(c.integrationIds ?? []).map((id) => (
                          <button key={id} type="button" className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[10px] text-slate-600 hover:border-rose-200 hover:text-rose-600" onClick={() => void runAction(id, () => apiDelete(`${BASE}/collections/${c.id}/integrations/${id}`), 'Removed from collection')}>{integrations.find((i) => i.id === id)?.name ?? id.slice(0, 8)} <X className="h-2.5 w-2.5" /></button>
                        ))}</div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'developer' && (
            <Card><CardHeader className="p-4"><div className="flex items-center justify-between"><CardTitle className="text-sm">Developer profile</CardTitle><Button size="sm" variant="outline" onClick={() => { setProfileForm({ displayName: profile?.displayName ?? '', bio: profile?.bio ?? '' }); setCreateOpen('profile'); }} leftIcon={<UserRound className="h-3.5 w-3.5" />}>Edit profile</Button></div></CardHeader>
              <CardContent className="p-4 pt-0">
                {profile ? <div className="space-y-2 text-xs">{Object.entries(profile).filter(([, v]) => v !== null && typeof v !== 'object').map(([k, v]) => <div key={k} className="flex justify-between border-b border-slate-100 py-1"><span className="text-slate-500">{humanize(k)}</span><span className="font-medium text-slate-800">{String(v)}</span></div>)}</div> : <p className="text-xs text-slate-400">No developer profile yet. Create one to publish integrations.</p>}
              </CardContent>
            </Card>
          )}

          {tab === 'analytics' && (
            <Card><CardHeader className="p-4"><CardTitle className="text-sm">Integration usage</CardTitle></CardHeader><CardContent className="p-4 pt-0">
              {selected ? (analytics.length === 0 ? <p className="text-xs text-slate-400">No analytics for {selected.name}.</p> : (
                <div className="space-y-1">{analytics.map((a) => <div key={a.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2 text-xs last:border-0"><span className="text-slate-500">{formatDate(a.date)}</span><span className="text-slate-700">{a.views} views · {a.installs} installs · {a.uninstalls} uninstalls · {a.conversions ?? 0} conversions</span></div>)}</div>
              )) : <p className="text-xs text-slate-400">Select an integration in the marketplace to see its usage analytics.</p>}
            </CardContent></Card>
          )}
        </>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm" onClick={() => { setSelected(null); setDetail(null); }}>
          <div className="h-full w-full max-w-lg space-y-4 overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between"><div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Integration</p><h2 className="mt-1 text-base font-semibold text-slate-900">{selected.name}</h2></div><button type="button" onClick={() => { setSelected(null); setDetail(null); }} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X className="h-4 w-4" /></button></div>
            <div className="flex flex-wrap gap-2"><Badge value={selected.status} /><Badge value={selected.category} /><Badge value={selected.authenticationType} /></div>
            <p className="text-xs text-slate-600">{selected.longDescription || selected.description || 'No description'}</p>
            {selected.manifest && <pre className="overflow-x-auto rounded border border-slate-200 bg-slate-50 p-3 text-[11px] font-mono text-slate-700">{JSON.stringify(selected.manifest, null, 2)}</pre>}
            <div>
              <div className="flex items-center justify-between"><h3 className="text-xs font-semibold text-slate-700">Versions</h3><Button size="sm" variant="outline" onClick={() => setCreateOpen('version')} leftIcon={<Plus className="h-3 w-3" />}>New version</Button></div>
              <div className="mt-2 space-y-1">{versions.length === 0 ? <p className="text-xs text-slate-400">No versions.</p> : versions.map((v) => <div key={v.id} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 text-xs"><div><Badge value={v.status} /><span className="ml-2 font-mono font-medium text-slate-800">{v.version}</span></div><Button size="sm" variant="outline" disabled={busyId === v.id} onClick={() => void runAction(v.id, () => apiPost(`${BASE}/versions/${v.id}/publish`), 'Version published')}>Publish</Button></div>)}</div>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <Button size="sm" variant="outline" disabled={busyId === selected.id} onClick={() => void runAction(selected.id, () => apiPost(`${BASE}/integrations/${selected.id}/submit-review`), 'Submitted for review')} leftIcon={<Send className="h-3.5 w-3.5" />}>Submit review</Button>
              <Button size="sm" variant="outline" disabled={busyId === selected.id} onClick={() => void runAction(selected.id, () => apiPost(`${BASE}/integrations/${selected.id}/approve`), 'Integration approved')} leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}>Approve</Button>
              <Button size="sm" variant="outline" disabled={busyId === selected.id} onClick={() => void runAction(selected.id, () => apiPost(`${BASE}/integrations/${selected.id}/publish`), 'Integration published')} leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>Publish</Button>
              <Button size="sm" variant="outline" disabled={busyId === selected.id} onClick={() => void runAction(selected.id, () => apiDelete(`${BASE}/integrations/${selected.id}`), 'Integration deleted')} leftIcon={<Trash2 className="h-3.5 w-3.5" />}>Delete</Button>
            </div>
            {detail && <div className="rounded border border-slate-200 bg-slate-50 p-3"><pre className="overflow-x-auto text-[11px] font-mono text-slate-700">{JSON.stringify(detail, null, 2)}</pre></div>}
          </div>
        </div>
      )}

      {createOpen && (
        <Dialog title={`New ${humanize(createOpen)}`} onClose={() => setCreateOpen(false)} onSubmit={() => void submitCreate()} busy={createBusy}>
          {createOpen === 'integration' && <>
            <Field label="Name"><input className={inputClass} value={integrationForm.name} onChange={(e) => setIntegrationForm({ ...integrationForm, name: e.target.value })} /></Field>
            <Field label="Description"><input className={inputClass} value={integrationForm.description} onChange={(e) => setIntegrationForm({ ...integrationForm, description: e.target.value })} /></Field>
            <Field label="Category"><select className={inputClass} value={integrationForm.category} onChange={(e) => setIntegrationForm({ ...integrationForm, category: e.target.value })}>{['productivity', 'communication', 'finance', 'logistics', 'analytics', 'crm', 'security', 'hr', 'marketing', 'other'].map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</select></Field>
            <Field label="Type"><select className={inputClass} value={integrationForm.type} onChange={(e) => setIntegrationForm({ ...integrationForm, type: e.target.value })}>{['saas', 'api', 'database', 'webhook', 'erp', 'custom'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
            <Field label="Authentication"><select className={inputClass} value={integrationForm.authenticationType} onChange={(e) => setIntegrationForm({ ...integrationForm, authenticationType: e.target.value })}>{['none', 'api_key', 'oauth2', 'basic', 'token', 'jwt', 'custom'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</select></Field>
            <Field label="Monthly price"><input className={inputClass} type="number" min="0" step="0.01" value={integrationForm.priceMonthly} onChange={(e) => setIntegrationForm({ ...integrationForm, priceMonthly: e.target.value })} /></Field>
            <Field label="Yearly price"><input className={inputClass} type="number" min="0" step="0.01" value={integrationForm.priceYearly} onChange={(e) => setIntegrationForm({ ...integrationForm, priceYearly: e.target.value })} /></Field>
          </>}
          {createOpen === 'version' && <>
            <Field label="Version"><input className={inputClass} placeholder="1.0.0" value={versionForm.version} onChange={(e) => setVersionForm({ ...versionForm, version: e.target.value })} /></Field>
            <Field label="Changelog"><input className={inputClass} value={versionForm.changelog} onChange={(e) => setVersionForm({ ...versionForm, changelog: e.target.value })} /></Field>
            <Field label="Manifest (JSON)"><textarea className={inputClass + ' h-28 font-mono text-xs'} value={versionForm.manifest} onChange={(e) => setVersionForm({ ...versionForm, manifest: e.target.value })} /></Field>
          </>}
          {createOpen === 'review' && <>
            <Field label="Rating"><select className={inputClass} value={reviewForm.rating} onChange={(e) => setReviewForm({ ...reviewForm, rating: e.target.value })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}</select></Field>
            <Field label="Title"><input className={inputClass} value={reviewForm.title} onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })} /></Field>
            <Field label="Comment"><textarea className={inputClass + ' h-24'} value={reviewForm.comment} onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })} /></Field>
          </>}
          {createOpen === 'category' && <>
            <Field label="Name"><input className={inputClass} value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} /></Field>
            <Field label="Description"><input className={inputClass} value={categoryForm.description} onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })} /></Field>
            <Field label="Parent category"><select className={inputClass} value={categoryForm.parentId} onChange={(e) => setCategoryForm({ ...categoryForm, parentId: e.target.value })}><option value="">None (root)</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          </>}
          {createOpen === 'collection' && <>
            <Field label="Name"><input className={inputClass} value={collectionForm.name} onChange={(e) => setCollectionForm({ ...collectionForm, name: e.target.value })} /></Field>
            <Field label="Description"><input className={inputClass} value={collectionForm.description} onChange={(e) => setCollectionForm({ ...collectionForm, description: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={collectionForm.isPublic} onChange={(e) => setCollectionForm({ ...collectionForm, isPublic: e.target.checked })} />Public collection</label>
            <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={collectionForm.isFeatured} onChange={(e) => setCollectionForm({ ...collectionForm, isFeatured: e.target.checked })} />Featured</label>
          </>}
          {createOpen === 'profile' && <>
            <Field label="Display name"><input className={inputClass} value={profileForm.displayName} onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })} /></Field>
            <Field label="Bio"><textarea className={inputClass + ' h-24'} value={profileForm.bio} onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })} /></Field>
          </>}
        </Dialog>
      )}

      <p className="text-[11px] text-slate-400">
        Integrations move from draft through review to published. Installations track configuration and
        sync health; reviews are moderated and collections curate the catalog for your organisation.
      </p>
    </div>
  );
}
