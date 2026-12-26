'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import {
  AdminTableHead,
  AdminTableShell,
  ToneChip,
  errorMessage,
  formatDate,
  formatDateTime,
  toneFor,
} from '@/components/admin/admin-ui';

interface DeletionRequestItem {
  id: string;
  user_id: string;
  email: string;
  organization_id: string | null;
  organization_name: string | null;
  status: string;
  reason: string | null;
  feedback: string | null;
  scheduled_deletion_at: string | null;
  deletion_applied_at: string | null;
  permanent_purge_at: string | null;
  restored_at: string | null;
  restored_by_user_id: string | null;
  support_note: string | null;
  created_at: string;
}

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'confirmed_deactivated', label: 'Deactivated (30d grace)' },
  { value: 'deletion_applied', label: 'Deleted (180d recovery)' },
  { value: 'cancelled_by_reactivation', label: 'Self-reactivated' },
  { value: 'restored_by_support', label: 'Restored by support' },
  { value: 'otp_sent', label: 'OTP sent (pending)' },
  { value: 'expired', label: 'OTP expired' },
  { value: 'superseded', label: 'Superseded' },
];

function daysLeftText(iso?: string | null): string {
  if (!iso) return '—';
  const diff = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (Number.isNaN(diff)) return '—';
  if (diff <= 0) return 'Due now';
  return `${diff}d left`;
}

export function DeletionRequestsPanel({ canManage }: { canManage: boolean }) {
  const [items, setItems] = useState<DeletionRequestItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{
        items: DeletionRequestItem[];
        total: number;
        totalPages: number;
      }>('/private/admin/users/deletion-requests', {
        status: statusFilter || undefined,
        page,
        limit: 20,
      });
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load deletion requests'));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const restore = async (item: DeletionRequestItem) => {
    const note = window.prompt(
      `Restore account ${item.email}? Add an optional Customer Support verification note:`,
      'Customer identity verified by support',
    );
    if (note === null) return;
    setBusyId(item.id);
    try {
      await apiPost(`/private/admin/users/${item.user_id}/restore`, { note });
      toast.success('Account restored by Customer Support');
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not restore account'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <span className="text-[11px] font-semibold text-slate-500">
            {total.toLocaleString('en-IN')} request{total === 1 ? '' : 's'}
          </span>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="!rounded-none"
          onClick={() => void load()}
          disabled={loading}
          leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          Refresh
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Trash2 className="h-8 w-8 text-slate-300" />}
          title="No deletion or recovery requests found"
          description="OTP-verified account deletion requests and their 30d/180d lifecycle statuses appear here."
        />
      ) : (
        <>
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">User</th>
                <th className="p-3">Organization</th>
                <th className="p-3">Status</th>
                <th className="p-3">Reason</th>
                <th className="p-3">30d Delete Date</th>
                <th className="p-3">180d Purge Date</th>
                <th className="p-3">Requested</th>
                <th className="p-3 pr-4 text-right">Action</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const canRestore =
                    canManage &&
                    (item.status === 'confirmed_deactivated' || item.status === 'deletion_applied');
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="p-3 pl-4">
                        <Link
                          href={`/admin/users/view?id=${item.user_id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-slate-900 hover:text-blue-700"
                        >
                          {item.email}
                        </Link>
                        {item.support_note && (
                          <p className="mt-0.5 max-w-[220px] truncate text-[10px] text-slate-500">
                            Note: {item.support_note}
                          </p>
                        )}
                      </td>
                      <td className="p-3 text-[11px] text-slate-600">{item.organization_name || '—'}</td>
                      <td className="p-3">
                        <ToneChip tone={toneFor(item.status)}>
                          {item.status.replace(/_/g, ' ')}
                        </ToneChip>
                      </td>
                      <td className="p-3 max-w-[200px] truncate text-[11px] text-slate-600">
                        {item.reason || '—'}
                      </td>
                      <td className="p-3 text-[11px] text-slate-600">
                        <div>{formatDate(item.scheduled_deletion_at)}</div>
                        {item.status === 'confirmed_deactivated' && (
                          <div className="text-[10px] font-semibold text-amber-700">
                            {daysLeftText(item.scheduled_deletion_at)}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-[11px] text-slate-600">
                        <div>{formatDate(item.permanent_purge_at)}</div>
                        {item.status === 'deletion_applied' && (
                          <div className="text-[10px] font-semibold text-rose-700">
                            {daysLeftText(item.permanent_purge_at)}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-[11px] text-slate-500">{formatDateTime(item.created_at)}</td>
                      <td className="p-3 pr-4 text-right">
                        {canRestore ? (
                          <Button
                            size="sm"
                            variant="primary"
                            isLoading={busyId === item.id}
                            className="!rounded-none !px-2 !py-1 !text-[10px]"
                            leftIcon={<RotateCcw className="h-3 w-3" />}
                            onClick={() => void restore(item)}
                          >
                            Restore
                          </Button>
                        ) : (
                          <Link
                            href={`/admin/users/view?id=${item.user_id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10px] font-bold text-blue-700 hover:underline"
                          >
                            Dossier
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </AdminTableShell>

          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <p className="text-[11px] font-semibold text-slate-500">
              Showing {items.length} of {total.toLocaleString('en-IN')} requests
            </p>
            <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        </>
      )}
    </div>
  );
}
