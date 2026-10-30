'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, RefreshCw, Search } from 'lucide-react';
import { apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import {
  AdminPageHeader,
  AdminTableShell,
  actionTone,
  errorMessage,
  formatDateTime,
} from '@/components/admin/admin-ui';
import { Toaster, toast } from 'sonner';

interface ActivityRow {
  id: string;
  organization_id?: string | null;
  organization_name?: string | null;
  actor_user_id?: string | null;
  actor_name?: string | null;
  actor_email?: string | null;
  actor_role?: string | null;
  method: string;
  path: string;
  action: string;
  resource_type?: string | null;
  resource_id?: string | null;
  status_code?: number | null;
  duration_ms?: number | null;
  ip_address?: string | null;
  created_at: string;
}

interface OrgOption {
  id: string;
  name?: string;
}

const fieldClass =
  'h-9 w-full border border-slate-200 bg-white px-2.5 text-[11px] text-slate-800 outline-none focus:border-slate-400';

/** IPv6 addresses are 39 characters; compress them so a row never overlaps. */
const formatIp = (value?: string | null) => {
  if (!value) return '—';
  if (!value.includes(':')) return value;
  const parts = value.split(':').filter(Boolean);
  if (parts.length <= 3) return value;
  return `${parts[0]}:${parts[1]}:…:${parts[parts.length - 1]}`;
};

const LEDGER_COLUMNS =
  'md:grid-cols-[140px_140px_76px_minmax(0,1fr)_96px_120px_104px]';

const PAGE_SIZE = 40;

export default function AdminActivityPage() {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [organizations, setOrganizations] = useState<OrgOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [action, setAction] = useState('');
  const [resourceType, setResourceType] = useState('');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    apiGet<{ items: OrgOption[] }>('/private/admin/organizations', {
      page: 1,
      limit: 100,
    })
      .then((data) => setOrganizations(data.items || []))
      .catch(() => setOrganizations([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiGet<{
        items: ActivityRow[];
        total: number;
        totalPages: number;
      }>('/private/admin/activity', {
        page,
        limit: PAGE_SIZE,
        organization_id: organizationId || undefined,
        action: action || undefined,
        resource_type: resourceType || undefined,
        q: appliedSearch || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      setRows(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(Math.max(1, data.totalPages || 1));
    } catch (error) {
      const message = errorMessage(
        error,
        'Could not load the activity ledger',
      );
      toast.error(message);
      setLoadError(message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [page, organizationId, action, resourceType, appliedSearch, startDate, endDate, refreshKey]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <AdminPageHeader
        title="Activity ledger"
        description="Every authenticated write across every tenant: member, company, record, IP and outcome. Use this when a deal or dataset changes unexpectedly."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRefreshKey((key) => key + 1)}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            className="!rounded-none"
          >
            Refresh
          </Button>
        }
      />

      <div className="grid gap-2 border border-slate-200 bg-white p-3 lg:grid-cols-4">
        <select
          value={organizationId}
          onChange={(event) => {
            setOrganizationId(event.target.value);
            setPage(1);
          }}
          className={fieldClass}
        >
          <option value="">All organizations</option>
          {organizations.map((org) => (
            <option key={org.id} value={org.id}>
              {org.name || org.id}
            </option>
          ))}
        </select>
        <select
          value={action}
          onChange={(event) => {
            setAction(event.target.value);
            setPage(1);
          }}
          className={fieldClass}
        >
          <option value="">All actions</option>
          {['create', 'update', 'delete', 'upload', 'accept', 'reject', 'review', 'submit', 'rotate', 'toggle'].map(
            (value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ),
          )}
        </select>
        <select
          value={resourceType}
          onChange={(event) => {
            setResourceType(event.target.value);
            setPage(1);
          }}
          className={fieldClass}
        >
          <option value="">All records</option>
          {[
            'organization',
            'user',
            'team',
            'product',
            'inquiry',
            'quote',
            'purchase_order',
            'connection',
            'supplier',
            'payment',
            'document',
            'shipment',
            'verification_case',
            'api_key',
          ].map((value) => (
            <option key={value} value={value}>
              {value.replace('_', ' ')}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setAppliedSearch(search.trim());
                setPage(1);
              }
            }}
            placeholder="Member, path or record id…"
            leftIcon={<Search className="h-3.5 w-3.5" />}
            className="!py-2 !text-[11px]"
          />
          <Button
            size="sm"
            className="!rounded-none text-[10px]"
            onClick={() => {
              setAppliedSearch(search.trim());
              setPage(1);
            }}
          >
            Apply
          </Button>
        </div>
        <div className="flex items-center gap-2 lg:col-span-2">
          <input
            type="date"
            value={startDate}
            onChange={(event) => {
              setStartDate(event.target.value);
              setPage(1);
            }}
            className={fieldClass}
            aria-label="Start date"
          />
          <span className="text-[10px] text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(event) => {
              setEndDate(event.target.value);
              setPage(1);
            }}
            className={fieldClass}
            aria-label="End date"
          />
          <Button
            size="sm"
            variant="outline"
            className="!rounded-none text-[10px]"
            onClick={() => {
              setOrganizationId('');
              setAction('');
              setResourceType('');
              setSearch('');
              setAppliedSearch('');
              setStartDate('');
              setEndDate('');
              setPage(1);
            }}
          >
            Reset
          </Button>
        </div>
        <div className="flex items-center justify-end text-[10px] text-slate-500 lg:col-span-2">
          {total.toLocaleString()} recorded writes
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((key) => (
            <Skeleton key={key} variant="card" />
          ))}
        </div>
      ) : loadError ? (
        <div className="border border-slate-200 bg-white p-8 text-center">
          <Activity className="mx-auto h-5 w-5 text-slate-400" />
          <p className="mt-2 text-xs font-semibold text-slate-800">
            Ledger unavailable
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-slate-500">
            {loadError}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3 !rounded-none text-[11px]"
            onClick={() => setRefreshKey((key) => key + 1)}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Retry
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-5 w-5" />}
          title="No activity for these filters"
          description="Actions are recorded as soon as a tenant performs a write."
        />
      ) : (
        <>
          <AdminTableShell>
            <div
              className={`hidden gap-3 border-b border-slate-200 bg-slate-100/80 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-600 md:grid ${LEDGER_COLUMNS}`}
            >
              <span>Member</span>
              <span>Company</span>
              <span>Action</span>
              <span>Record</span>
              <span>Outcome</span>
              <span>IP</span>
              <span>When</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className={`grid gap-1.5 px-3 py-2.5 text-[11px] md:items-center md:gap-3 ${LEDGER_COLUMNS}`}
                >
                  <div className="min-w-0 overflow-hidden">
                    <p className="truncate font-semibold text-slate-900">
                      {row.actor_name || row.actor_email || 'System'}
                    </p>
                    <p className="truncate text-[9px] text-slate-500">
                      {row.actor_email || '—'} · {row.actor_role || 'member'}
                    </p>
                  </div>
                  <div className="min-w-0 overflow-hidden">
                    {row.organization_id ? (
                      <Link
                        href={`/admin/organizations/${row.organization_id}`}
                        className="block truncate text-[10px] text-slate-700 hover:underline"
                        title={row.organization_name || row.organization_id}
                      >
                        {row.organization_name || row.organization_id.slice(0, 8)}
                      </Link>
                    ) : (
                      <span className="text-[10px] text-slate-400">—</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <span
                      className={`inline-flex border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider ${actionTone(
                        row.action,
                      )}`}
                    >
                      {row.action}
                    </span>
                  </div>
                  <div className="min-w-0 overflow-hidden">
                    <p className="truncate text-[10px] font-semibold text-slate-800">
                      {row.resource_type || 'record'}
                      {row.resource_id ? ` · ${row.resource_id.slice(0, 8)}` : ''}
                    </p>
                    <p className="truncate text-[9px] text-slate-400" title={row.path}>
                      {row.method} {row.path}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] text-slate-500 md:hidden">
                      <span
                        className={`font-semibold ${
                          (row.status_code || 0) >= 400
                            ? 'text-rose-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        {row.status_code || '—'}
                      </span>
                      {typeof row.duration_ms === 'number' && (
                        <span className="text-slate-400">{row.duration_ms} ms</span>
                      )}
                      <span className="font-mono text-slate-400">
                        {formatIp(row.ip_address)}
                      </span>
                      <span>{formatDateTime(row.created_at)}</span>
                    </div>
                  </div>
                  <div className="hidden whitespace-nowrap text-[10px] tabular-nums md:block">
                    <span
                      className={`font-semibold ${
                        (row.status_code || 0) >= 400
                          ? 'text-rose-600'
                          : 'text-emerald-700'
                      }`}
                    >
                      {row.status_code || '—'}
                    </span>
                    {typeof row.duration_ms === 'number' && (
                      <span className="ml-1 text-slate-400">{row.duration_ms} ms</span>
                    )}
                  </div>
                  <div
                    className="hidden truncate font-mono text-[9px] text-slate-400 md:block"
                    title={row.ip_address || undefined}
                  >
                    {formatIp(row.ip_address)}
                  </div>
                  <div className="hidden whitespace-nowrap text-[10px] tabular-nums text-slate-500 md:block">
                    {formatDateTime(row.created_at)}
                  </div>
                </li>
              ))}
            </ul>
          </AdminTableShell>
          <div className="flex items-center justify-between gap-2 border border-slate-200 bg-white px-3 py-2">
            <span className="text-[10px] text-slate-500">
              Page {page} of {totalPages}
            </span>
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          </div>
        </>
      )}
    </div>
  );
}
