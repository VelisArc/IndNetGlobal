'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ExternalLink,
  Network,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { apiGet, apiPatch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { canManageCustomerTeams } from '@/lib/admin-access';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatusPill,
  errorMessage,
  formatDate,
} from '@/components/admin/admin-ui';

interface AdminConnection {
  id: string;
  status: string;
  sender_org_id: string;
  sender_org_name: string;
  receiver_org_id: string;
  receiver_org_name: string;
  created_at: string;
  updated_at: string;
}

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

const CONNECTION_STATUSES = ['pending', 'accepted', 'rejected'];

function OrgLink({ id, name }: { id: string; name: string }) {
  return (
    <Link
      href={`/admin/organizations/view?id=${id}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
    >
      {name}
      <ExternalLink className="h-3 w-3" />
    </Link>
  );
}

export default function AdminEcosystemPage() {
  const { user: currentUser } = useAuthStore();
  const readOnly = !canManageCustomerTeams(currentUser?.role);
  const [items, setItems] = useState<AdminConnection[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [status, setStatus] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (appliedSearch) params.set('q', appliedSearch);
      if (status) params.set('status', status);
      const data = await apiGet<any>(`/private/admin/connections?${params.toString()}`);
      setItems(data.connections ?? []);
      setTotal(data.total ?? 0);
      setTotalPages(data.totalPages ?? 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load ecosystem connections'));
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, status]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const decide = async (connection: AdminConnection, next: string) => {
    setBusyId(connection.id);
    try {
      await apiPatch(`/private/admin/connections/${connection.id}`, { status: next });
      toast.success(`Connection ${next}`);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update connection'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />
      <AdminPageHeader
        title="Ecosystem Network"
        description={`${total.toLocaleString('en-IN')} organisation-to-organisation connections. Moderate pending links and jump into either company's dossier.`}
        action={
          <Button size="sm" variant="outline" className="!rounded-none" onClick={() => setRefreshKey((k) => k + 1)}>
            <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2 border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            className={`${fieldClass} pl-8`}
            placeholder="Search by company name…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setAppliedSearch(search.trim());
                setPage(1);
              }
            }}
          />
        </div>
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className={`${fieldClass} max-w-[200px]`}
        >
          <option value="">All statuses</option>
          {CONNECTION_STATUSES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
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
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Network className="h-8 w-8 text-slate-300" />}
          title="No connections match these filters"
          description="Organisation pairing requests across the network appear here."
        />
      ) : (
        <>
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">From</th>
                <th className="p-3">To</th>
                <th className="p-3">Status</th>
                <th className="p-3">Requested</th>
                <th className="p-3">Last update</th>
                <th className="p-3 pr-4 text-right">Moderate</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {items.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <td className="p-3 pl-4">
                      <OrgLink id={c.sender_org_id} name={c.sender_org_name} />
                    </td>
                    <td className="p-3">
                      <OrgLink id={c.receiver_org_id} name={c.receiver_org_name} />
                    </td>
                    <td className="p-3">
                      <StatusPill status={c.status} />
                    </td>
                    <td className="p-3 text-slate-500">{formatDate(c.created_at)}</td>
                    <td className="p-3 text-slate-500">{formatDate(c.updated_at)}</td>
                    <td className="p-3 pr-4 text-right">
                      {readOnly ? (
                        <span className="text-[10px] text-slate-400">Read only</span>
                      ) : c.status === 'pending' ? (
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            title="Accept connection"
                            className="!rounded-none border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            isLoading={busyId === c.id}
                            onClick={() => decide(c, 'accepted')}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            title="Reject connection"
                            className="!rounded-none border-rose-200 text-rose-700 hover:bg-rose-50"
                            isLoading={busyId === c.id}
                            onClick={() => decide(c, 'rejected')}
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : c.status === 'accepted' ? (
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="!rounded-none text-slate-600 hover:bg-slate-50"
                            isLoading={busyId === c.id}
                            onClick={() => decide(c, 'pending')}
                          >
                            Reopen
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="!rounded-none border-rose-200 text-rose-700 hover:bg-rose-50"
                            isLoading={busyId === c.id}
                            onClick={() => decide(c, 'rejected')}
                          >
                            Revoke
                          </Button>
                        </div>
                      ) : (
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="!rounded-none border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            isLoading={busyId === c.id}
                            onClick={() => decide(c, 'accepted')}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="!rounded-none text-slate-600 hover:bg-slate-50"
                            isLoading={busyId === c.id}
                            onClick={() => decide(c, 'pending')}
                          >
                            Reopen
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableShell>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-semibold tabular-nums">
              Page {page} of {totalPages} · {total.toLocaleString('en-IN')} connections
            </span>
            <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        </>
      )}
    </div>
  );
}
