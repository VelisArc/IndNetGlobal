'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, Package, RefreshCw, Search, ShieldCheck, ShieldOff } from 'lucide-react';
import { apiErrorMessage, apiGet, apiPatch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { getFullImageUrl } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { canManageCustomerTeams } from '@/lib/admin-access';
import { AdminPageHeader, AdminTableHead, AdminTableShell, StatusPill } from '@/components/admin/admin-ui';
import { ProductImage } from '@/components/product-image';

type CatalogProduct = {
  id: string;
  name: string;
  sku?: string | null;
  description?: string | null;
  status: string;
  visibility: string;
  is_active: boolean;
  is_featured: boolean;
  base_price?: number | string | null;
  currency?: string | null;
  organization_id?: string;
  organization?: { id: string; name: string };
  category?: { id: string; name: string };
  images?: Array<{ url: string; is_primary?: boolean }>;
  updated_at: string;
};

const fieldClass = 'border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

export default function AdminCatalogPage() {
  const { user } = useAuthStore();
  const canModerate = canManageCustomerTeams(user?.role);
  const [items, setItems] = useState<CatalogProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [visibility, setVisibility] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [selected, setSelected] = useState<CatalogProduct | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ items: CatalogProduct[]; total: number; totalPages: number }>('/private/admin/catalog/products', {
        page, limit: 25, q: appliedSearch || undefined, status: status || undefined, visibility: visibility || undefined,
      });
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not load platform product catalog'));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, status, visibility, refreshKey]);

  useEffect(() => { void load(); }, [load]);

  const moderate = async (product: CatalogProduct, action: 'approve' | 'reject' | 'activate' | 'deactivate') => {
    const changes = action === 'approve'
      ? { status: 'active', is_active: true }
      : action === 'reject'
        ? { status: 'rejected', is_active: false }
        : { is_active: action === 'activate' };
    setBusyId(product.id);
    try {
      const updated = await apiPatch<CatalogProduct>(`/private/admin/catalog/products/${product.id}`, changes);
      setItems((current) => current.map((item) => item.id === product.id ? { ...item, ...updated } : item));
      setSelected((current) => current?.id === product.id ? { ...current, ...updated } : current);
      toast.success(`Product ${action === 'deactivate' ? 'deactivated' : action === 'activate' ? 'activated' : action + 'd'}`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not update product moderation status'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />
      <AdminPageHeader
        title="Product Catalog"
        description={`${total.toLocaleString('en-IN')} company listings across the marketplace. Review details and moderate visibility.`}
        action={<Button variant="outline" size="sm" onClick={() => setRefreshKey((value) => value + 1)} leftIcon={<RefreshCw className="h-3.5 w-3.5" />} className="!rounded-none">Refresh</Button>}
      />

      <div className="grid gap-2 border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_170px_170px_auto]">
        <div className="relative"><Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" /><input className={`${fieldClass} w-full pl-8`} placeholder="Search products, SKU or company" value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { setAppliedSearch(search.trim()); setPage(1); } }} /></div>
        <select className={fieldClass} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{['active', 'draft', 'archived', 'rejected'].map((value) => <option key={value} value={value}>{value}</option>)}</select>
        <select className={fieldClass} value={visibility} onChange={(event) => { setVisibility(event.target.value); setPage(1); }}><option value="">All visibility</option>{['public', 'restricted', 'private'].map((value) => <option key={value} value={value}>{value}</option>)}</select>
        <Button size="sm" className="!rounded-none" onClick={() => { setAppliedSearch(search.trim()); setPage(1); }}>Apply</Button>
      </div>

      {loading ? <div className="space-y-2">{[1, 2, 3, 4].map((key) => <Skeleton key={key} variant="card" />)}</div> : items.length === 0 ? (
        <EmptyState icon={<Package className="h-8 w-8 text-slate-300" />} title="No catalog products found" description="Try changing the search or filters. Products listed by customer companies appear here." />
      ) : <>
        <AdminTableShell>
          <table className="w-full text-left text-xs">
            <AdminTableHead><th className="p-3 pl-4">Product</th><th className="p-3">Company</th><th className="p-3">Category</th><th className="p-3">Status</th><th className="p-3">Visibility</th><th className="p-3">Updated</th><th className="p-3 pr-4 text-right">Actions</th></AdminTableHead>
            <tbody className="divide-y divide-slate-100">{items.map((product) => (
              <tr key={product.id} className="hover:bg-slate-50/60">
                <td className="p-3 pl-4"><div className="flex items-center gap-2.5"><div className="h-9 w-9 shrink-0 border border-slate-200 bg-slate-50">{product.images?.[0]?.url && <ProductImage src={product.images[0].url} fallbackSrc={(product.organization as any)?.logo_url} alt={product.name} className="h-full w-full object-cover" />}</div><div className="min-w-0"><p className="max-w-52 truncate font-bold text-slate-900">{product.name}</p><p className="text-[10px] text-slate-500">{product.sku || 'No SKU'}</p></div></div></td>
                <td className="p-3">{product.organization?.id ? <Link className="font-semibold text-blue-700 hover:underline" target="_blank" href={`/admin/organizations/view?id=${product.organization.id}`}>{product.organization.name}</Link> : '—'}</td>
                <td className="p-3">{product.category?.name || 'Uncategorized'}</td>
                <td className="p-3"><StatusPill status={!product.is_active ? 'deactivated' : product.status} /></td>
                <td className="p-3 capitalize">{product.visibility}</td>
                <td className="p-3 text-slate-500">{new Date(product.updated_at).toLocaleDateString()}</td>
                <td className="p-3 pr-4"><div className="flex justify-end gap-1"><Button size="sm" variant="outline" title="View details" onClick={() => setSelected(product)}><Eye className="h-3.5 w-3.5" /></Button>{canModerate && product.is_active ? <Button size="sm" variant="outline" disabled={busyId === product.id} title="Deactivate product" onClick={() => void moderate(product, 'deactivate')}><ShieldOff className="h-3.5 w-3.5" /></Button> : canModerate ? <Button size="sm" variant="outline" disabled={busyId === product.id} title="Activate product" onClick={() => void moderate(product, 'activate')}><ShieldCheck className="h-3.5 w-3.5" /></Button> : null}</div></td>
              </tr>
            ))}</tbody>
          </table>
        </AdminTableShell>
        <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
      </>}

      <Modal isOpen={!!selected} onClose={() => setSelected(null)} title={selected?.name || 'Product details'} size="lg">
        {selected && <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="border border-slate-200 p-3"><p className="text-[9px] font-bold uppercase text-slate-400">Company</p><p className="mt-1 text-sm font-semibold">{selected.organization?.name || 'Unknown company'}</p></div>
            <div className="border border-slate-200 p-3"><p className="text-[9px] font-bold uppercase text-slate-400">Category / SKU</p><p className="mt-1 text-sm font-semibold">{selected.category?.name || 'Uncategorized'} · {selected.sku || 'No SKU'}</p></div>
            <div className="border border-slate-200 p-3"><p className="text-[9px] font-bold uppercase text-slate-400">Price</p><p className="mt-1 text-sm font-semibold">{selected.currency || 'INR'} {selected.base_price ?? 'Not set'}</p></div>
            <div className="border border-slate-200 p-3"><p className="text-[9px] font-bold uppercase text-slate-400">Publishing</p><p className="mt-1 text-sm font-semibold">{selected.status} · {selected.visibility} · {selected.is_active ? 'Active' : 'Inactive'}</p></div>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">{selected.description || 'No product description provided.'}</p>
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
            <Link className="inline-flex items-center border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50" target="_blank" href={`/product/${selected.id}`}>Open marketplace page</Link>
            {canModerate && selected.status !== 'active' && <Button size="sm" disabled={busyId === selected.id} onClick={() => void moderate(selected, 'approve')}><ShieldCheck className="mr-1 h-3.5 w-3.5" /> Approve listing</Button>}
            {canModerate && selected.status !== 'rejected' && <Button size="sm" variant="danger" disabled={busyId === selected.id} onClick={() => void moderate(selected, 'reject')}><ShieldOff className="mr-1 h-3.5 w-3.5" /> Reject listing</Button>}
          </div>
        </div>}
      </Modal>
    </div>
  );
}
