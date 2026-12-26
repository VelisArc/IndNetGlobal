'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Download, RefreshCw, Search } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { downloadAdminCsv, fetchAdminPage } from '@/lib/admin-csv';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  actionTone,
  errorMessage,
  formatDateTime,
} from '@/components/admin/admin-ui';

interface AuditEntry {
  id: string;
  organization_id: string;
  organization_name?: string | null;
  actor_user_id?: string | null;
  action: string;
  resource_type: string;
  resource_id: string;
  metadata?: Record<string, unknown> | null;
  created_at: string;
}

const ACTION_GROUPS = [
  'user',
  'organization',
  'subscription',
  'search',
  'procurement',
  'payment',
  'chat',
  'document',
  'shipment',
  'geo',
  'auth',
];

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

export default function AdminAuditPage() {
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [action, setAction] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ items: AuditEntry[]; total: number; totalPages: number }>(
        '/private/admin/audit-logs',
        {
          page,
          limit: 30,
          q: appliedSearch || undefined,
          action: action || undefined,
        },
      );
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to load audit log'));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, action]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  useEffect(() => {
    setPage(1);
  }, [appliedSearch, action]);

  const exportAudit = async () => {
    setExporting(true);
    try {
      const count = await downloadAdminCsv<AuditEntry>({
        filename: `indnet-audit-${new Date().toISOString().slice(0, 10)}.csv`,
        columns: [
          { label: 'Entry ID', value: (row) => row.id },
          { label: 'Timestamp', value: (row) => row.created_at },
          { label: 'Action', value: (row) => row.action },
          { label: 'Resource type', value: (row) => row.resource_type },
          { label: 'Resource ID', value: (row) => row.resource_id },
          { label: 'Organization', value: (row) => row.organization_name },
          { label: 'Organization ID', value: (row) => row.organization_id },
          { label: 'Actor user ID', value: (row) => row.actor_user_id },
          {
            label: 'Metadata',
            value: (row) =>
              row.metadata ? JSON.stringify(row.metadata) : '',
          },
        ],
        fetchPage: (requestedPage, limit) => fetchAdminPage<AuditEntry>(
          '/private/admin/audit-logs',
          { q: appliedSearch || undefined, action: action || undefined },
          requestedPage,
          limit,
        ),
      });
      toast.success(`Exported ${count.toLocaleString()} audit entries`);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not export the audit log'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <AdminPageHeader
        title="Platform audit log"
        description="Every tenant action recorded by the API, newest first."
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void exportAudit()}
              disabled={exporting}
              leftIcon={<Download className="h-3.5 w-3.5" />}
              className="!rounded-none"
            >
              {exporting ? 'Exporting…' : 'Export CSV'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRefreshKey((key) => key + 1)}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              className="!rounded-none"
            >
              Refresh
            </Button>
          </div>
        }
      />

      <div className="grid gap-2 border border-slate-200 bg-white p-3 md:grid-cols-[1fr_200px_auto]">
        <Input
          placeholder="Search action, resource type or resource id…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') setAppliedSearch(search.trim());
          }}
          leftIcon={<Search className="h-4 w-4" />}
          className="!py-2 !text-xs"
        />
        <select value={action} onChange={(event) => setAction(event.target.value)} className={fieldClass}>
          <option value="">All actions</option>
          {ACTION_GROUPS.map((value) => (
            <option key={value} value={value}>
              {value}.*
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
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Clock className="h-8 w-8 text-slate-300" />}
          title="No audit events found"
          description="Adjust the action group or search term."
        />
      ) : (
        <>
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">Time</th>
                <th className="p-3">Action</th>
                <th className="p-3">Organization</th>
                <th className="p-3">Resource</th>
                <th className="p-3">Actor</th>
                <th className="p-3 pr-4 text-right">Detail</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {items.map((entry) => (
                  <React.Fragment key={entry.id}>
                    <tr className="hover:bg-slate-50/60">
                      <td className="whitespace-nowrap p-3 pl-4 text-[11px] tabular-nums text-slate-500">
                        {formatDateTime(entry.created_at)}
                      </td>
                      <td className={`p-3 font-bold ${actionTone(entry.action)}`}>{entry.action}</td>
                      <td className="p-3 text-[11px] text-slate-600">
                        {entry.organization_name || entry.organization_id?.slice(0, 8) || '—'}
                      </td>
                      <td className="p-3 text-[11px] text-slate-500">
                        {entry.resource_type}
                        <span className="ml-1 font-mono text-[10px] text-slate-400">
                          {entry.resource_id?.slice(0, 8)}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-[10px] text-slate-400">
                        {entry.actor_user_id ? entry.actor_user_id.slice(0, 8) : 'system'}
                      </td>
                      <td className="p-3 pr-4 text-right">
                        {entry.metadata && Object.keys(entry.metadata).length > 0 ? (
                          <button
                            type="button"
                            className="border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-100"
                            onClick={() => setExpanded(expanded === entry.id ? null : entry.id)}
                          >
                            {expanded === entry.id ? 'Hide' : 'View'}
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                    {expanded === entry.id && entry.metadata && (
                      <tr className="bg-slate-50/70">
                        <td colSpan={6} className="p-3 pl-4">
                          <pre className="max-h-56 overflow-auto border border-slate-200 bg-white p-2 text-[10px] leading-relaxed text-slate-700">
                            {JSON.stringify(entry.metadata, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </AdminTableShell>
          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <p className="text-[11px] font-semibold text-slate-500">
              Showing {items.length} of {total.toLocaleString('en-IN')} events
            </p>
            <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        </>
      )}
    </div>
  );
}
