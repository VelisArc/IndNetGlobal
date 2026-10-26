'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { apiDelete, apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { Toaster, toast } from 'sonner';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  errorMessage,
  formatDate,
} from '@/components/admin/admin-ui';

interface Synonym {
  id: string;
  term: string;
  synonyms: string[];
  scope: string;
  industry?: string | null;
  organization_id?: string | null;
  organization_name?: string | null;
  created_at: string;
}

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

export default function AdminSynonymsPage() {
  const [items, setItems] = useState<Synonym[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [scope, setScope] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ term: '', synonyms: '', scope: 'global', industry: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ items: Synonym[]; total: number; totalPages: number }>(
        '/private/admin/synonyms',
        {
          page,
          limit: 20,
          q: appliedSearch || undefined,
          scope: scope || undefined,
        },
      );
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to load synonyms'));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, scope, refreshKey]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [appliedSearch, scope]);

  const createSynonym = async () => {
    const term = form.term.trim();
    const synonyms = form.synonyms
      .split(/[\n,]/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (!term) {
      toast.error('Term is required');
      return;
    }
    if (synonyms.length === 0) {
      toast.error('Add at least one synonym');
      return;
    }
    if (form.scope === 'industry' && !form.industry.trim()) {
      toast.error('Industry name is required for industry scope');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/private/search/synonyms', {
        term,
        synonyms,
        scope: form.scope,
        ...(form.scope === 'industry' ? { industry: form.industry.trim() } : {}),
      });
      toast.success('Synonym saved');
      setModalOpen(false);
      setForm({ term: '', synonyms: '', scope: 'global', industry: '' });
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to save synonym'));
    } finally {
      setSaving(false);
    }
  };

  const removeSynonym = async (item: Synonym) => {
    if (!window.confirm(`Delete the synonym “${item.term}”?`)) return;
    setDeletingId(item.id);
    try {
      await apiDelete(`/private/admin/synonyms/${item.id}`);
      toast.success('Synonym deleted');
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to delete synonym'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <AdminPageHeader
        title="Search synonyms"
        description="Shared query expansion. Organization-scoped synonyms stay inside their tenant unless promoted here."
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRefreshKey((key) => key + 1)}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              className="!rounded-none"
            >
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setForm({ term: '', synonyms: '', scope: 'global', industry: '' });
                setModalOpen(true);
              }}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              className="!rounded-none"
            >
              Add synonym
            </Button>
          </div>
        }
      />

      <div className="grid gap-2 border border-slate-200 bg-white p-3 md:grid-cols-[1fr_180px_auto]">
        <Input
          placeholder="Search term…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') setAppliedSearch(search.trim());
          }}
          leftIcon={<Search className="h-4 w-4" />}
          className="!py-2 !text-xs"
        />
        <select value={scope} onChange={(event) => setScope(event.target.value)} className={fieldClass}>
          <option value="">All scopes</option>
          <option value="global">Global</option>
          <option value="industry">Industry</option>
          <option value="org">Organization</option>
        </select>
        <Button
          size="sm"
          className="!rounded-none"
          onClick={() => {
            setAppliedSearch(search.trim());
            setPage(1);
          }}
        >
          Apply
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Search className="h-8 w-8 text-slate-300" />}
          title="No synonyms found"
          description="Add shared synonyms so buyer searches match supplier terminology."
          action={{
            label: 'Add synonym',
            onClick: () => {
              setForm({ term: '', synonyms: '', scope: 'global', industry: '' });
              setModalOpen(true);
            },
          }}
        />
      ) : (
        <>
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">Term</th>
                <th className="p-3">Synonyms</th>
                <th className="p-3">Scope</th>
                <th className="p-3">Owner</th>
                <th className="p-3">Created</th>
                <th className="p-3 pr-4 text-right">Actions</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="p-3 pl-4 font-bold text-slate-900">{item.term}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        {(item.synonyms || []).map((synonym) => (
                          <span
                            key={synonym}
                            className="border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                          >
                            {synonym}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-3">
                      <Badge variant={item.scope === 'global' ? 'info' : item.scope === 'industry' ? 'warning' : 'default'}>
                        {item.scope}
                        {item.industry ? ` · ${item.industry}` : ''}
                      </Badge>
                    </td>
                    <td className="p-3 text-[11px] text-slate-500">
                      {item.scope === 'org' ? item.organization_name || 'Tenant' : 'Platform'}
                    </td>
                    <td className="p-3 text-[11px] text-slate-500">{formatDate(item.created_at)}</td>
                    <td className="p-3 pr-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="!rounded-none !border-red-200 !px-2 !py-1 !text-[10px] !text-red-600 hover:!bg-red-50"
                        isLoading={deletingId === item.id}
                        onClick={() => removeSynonym(item)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableShell>
          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <p className="text-[11px] font-semibold text-slate-500">
              Showing {items.length} of {total.toLocaleString('en-IN')} synonyms
            </p>
            <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        </>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Add search synonym" size="md">
        <div className="space-y-3">
          <label className="block text-[11px] font-bold text-slate-600">
            Term
            <input
              className={`${fieldClass} mt-1`}
              value={form.term}
              onChange={(event) => setForm({ ...form, term: event.target.value })}
            />
          </label>
          <label className="block text-[11px] font-bold text-slate-600">
            Synonyms (comma or newline separated)
            <textarea
              className={`${fieldClass} mt-1 min-h-[70px]`}
              value={form.synonyms}
              onChange={(event) => setForm({ ...form, synonyms: event.target.value })}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[11px] font-bold text-slate-600">
              Scope
              <select
                className={`${fieldClass} mt-1`}
                value={form.scope}
                onChange={(event) => setForm({ ...form, scope: event.target.value })}
              >
                <option value="global">Global</option>
                <option value="industry">Industry</option>
              </select>
            </label>
            {form.scope === 'industry' && (
              <label className="text-[11px] font-bold text-slate-600">
                Industry
                <input
                  className={`${fieldClass} mt-1`}
                  value={form.industry}
                  onChange={(event) => setForm({ ...form, industry: event.target.value })}
                />
              </label>
            )}
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="outline" size="sm" className="!rounded-none" onClick={() => setModalOpen(false)}>
            Cancel
          </Button>
          <Button size="sm" className="!rounded-none" isLoading={saving} onClick={createSynonym}>
            Save synonym
          </Button>
        </div>
      </Modal>
    </div>
  );
}
