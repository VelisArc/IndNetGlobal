'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Fingerprint,
  KeyRound,
  Layers,
  RefreshCw,
  Search,
  Trash2,
} from '@/components/icons/lucide-fallback';
import { apiDelete, apiErrorMessage, apiGet } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { PageHeader } from '@/components/ui/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Toaster, toast } from 'sonner';

interface Receipt {
  id: string;
  idempotency_key: string;
  request_fingerprint: string;
  method: string;
  path: string;
  status: 'in_progress' | 'completed' | 'failed';
  response_status: number | null;
  resource_type: string | null;
  resource_id: string | null;
  error_detail: string | null;
  attempt_count: number;
  replay_count: number;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

interface Summary {
  total: number;
  by_status: Record<string, number>;
  replayed_total: number;
  attempts_total: number;
  expiring_soon: number;
  expired: number;
}

const STATUS_TONE: Record<string, 'success' | 'warning' | 'danger' | 'default'> = {
  completed: 'success',
  in_progress: 'warning',
  failed: 'danger',
};

const STATUS_LABEL: Record<string, string> = {
  completed: 'Completed',
  in_progress: 'In flight',
  failed: 'Failed',
};

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const shortTime = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
};

const relative = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const diff = date.getTime() - Date.now();
  const minutes = Math.round(diff / 60000);
  if (Math.abs(minutes) < 60) return minutes >= 0 ? `in ${minutes}m` : `${Math.abs(minutes)}m ago`;
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 48) return hours >= 0 ? `in ${hours}h` : `${Math.abs(hours)}h ago`;
  const days = Math.round(hours / 24);
  return days >= 0 ? `in ${days}d` : `${Math.abs(days)}d ago`;
};

export default function IdempotencyPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [method, setMethod] = useState('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryResponse, listResponse] = await Promise.all([
        apiGet<Summary>('/private/idempotency/summary'),
        apiGet<any>('/private/idempotency/receipts', {
          page,
          limit: 50,
          status: status || undefined,
          method: method || undefined,
          q: search || undefined,
        }),
      ]);

      setSummary(summaryResponse);
      const items = Array.isArray(listResponse?.items)
        ? listResponse.items
        : Array.isArray(listResponse)
          ? listResponse
          : [];
      setReceipts(items);
      setTotal(Number(listResponse?.total ?? items.length));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load idempotency receipts'));
    } finally {
      setLoading(false);
    }
  }, [page, status, method, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = useMemo(
    () => [
      {
        label: 'Receipts',
        value: num(summary?.total),
        icon: Layers,
        hint: 'Keys currently retained',
      },
      {
        label: 'Replays served',
        value: num(summary?.replayed_total),
        icon: RefreshCw,
        hint: 'Retries answered from a receipt',
      },
      {
        label: 'In flight',
        value: num(summary?.by_status?.in_progress),
        icon: Clock,
        hint: 'Currently executing',
      },
      {
        label: 'Failed',
        value: num(summary?.by_status?.failed),
        icon: AlertTriangle,
        hint: 'Retryable with the same key',
      },
    ],
    [summary],
  );

  const remove = async (id: string) => {
    try {
      await apiDelete(`/private/idempotency/receipts/${id}`);
      toast.success('Receipt deleted');
      void load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to delete the receipt'));
    }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Copied to clipboard');
    } catch {
      toast.error('The browser refused clipboard access');
    }
  };

  const download = () => {
    const rows: unknown[][] = [
      [
        'Idempotency key',
        'Method',
        'Path',
        'Status',
        'Response status',
        'Attempts',
        'Replays',
        'Resource type',
        'Resource id',
        'Created',
        'Expires',
        'Error',
      ],
      ...receipts.map((receipt) => [
        receipt.idempotency_key,
        receipt.method,
        receipt.path,
        receipt.status,
        receipt.response_status ?? '',
        receipt.attempt_count,
        receipt.replay_count,
        receipt.resource_type ?? '',
        receipt.resource_id ?? '',
        receipt.created_at,
        receipt.expires_at,
        receipt.error_detail ?? '',
      ]),
    ];
    exportCsv(`idempotency-receipts-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  const pages = Math.max(1, Math.ceil(total / 50));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Idempotency"
        description="Every mutating request that carries an Idempotency-Key is executed at most once. This ledger shows which keys were used, how often they were replayed and which ones are still in flight."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={download} disabled={!receipts.length}>
              <Download className="mr-2 h-4 w-4" />
              Export
            </Button>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <CardContent className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  {metric.label}
                </p>
                <p className="mt-1 text-2xl font-bold text-text">{metric.value}</p>
                <p className="mt-1 text-xs text-text-muted">{metric.hint}</p>
              </div>
              <metric.icon className="h-5 w-5 text-text-light" />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Receipts</CardTitle>
          <CardDescription>
            A completed receipt replays the original response to every later retry. A failed
            receipt may be retried with the same key. A key that is reused with a different
            payload is rejected.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <form
              className="flex flex-1 min-w-[220px] items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                setPage(1);
                setSearch(query.trim());
              }}
            >
              <div className="flex-1">
                <label className="mb-1 block text-xs font-medium text-text-muted" htmlFor="idempotency-search">
                  Search
                </label>
                <Input
                  id="idempotency-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Key, path or resource id"
                />
              </div>
              <Button type="submit" variant="outline">
                <Search className="mr-2 h-4 w-4" />
                Apply
              </Button>
            </form>

            <div className="w-44">
              <label className="mb-1 block text-xs font-medium text-text-muted" htmlFor="idempotency-status">
                Status
              </label>
              <Select
                id="idempotency-status"
                value={status}
                onChange={(event) => {
                  setPage(1);
                  setStatus(event.target.value);
                }}
              >
                <option value="">All statuses</option>
                <option value="completed">Completed</option>
                <option value="in_progress">In flight</option>
                <option value="failed">Failed</option>
              </Select>
            </div>

            <div className="w-40">
              <label className="mb-1 block text-xs font-medium text-text-muted" htmlFor="idempotency-method">
                Method
              </label>
              <Select
                id="idempotency-method"
                value={method}
                onChange={(event) => {
                  setPage(1);
                  setMethod(event.target.value);
                }}
              >
                <option value="">All methods</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
              </Select>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !receipts.length ? (
            <EmptyState
              icon={<KeyRound className="h-8 w-8 text-text-light" />}
              title="No idempotency receipts yet"
              description="Receipts appear here as soon as a mutating request carries an Idempotency-Key header."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Key</TableHead>
                    <TableHead>Request</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Attempts</TableHead>
                    <TableHead className="text-right">Replays</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receipts.map((receipt) => (
                    <TableRow key={receipt.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            title={receipt.idempotency_key}
                            onClick={() => void copy(receipt.idempotency_key)}
                            className="inline-flex max-w-[220px] items-center gap-1 truncate font-mono text-xs text-text hover:text-primary"
                          >
                            <span className="truncate">{receipt.idempotency_key}</span>
                            <Copy className="h-3 w-3 shrink-0" />
                          </button>
                        </div>
                        {receipt.resource_type ? (
                          <p className="mt-1 text-[0.7rem] text-text-muted">
                            {receipt.resource_type}
                            {receipt.resource_id ? ` · ${receipt.resource_id}` : ''}
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{receipt.method}</Badge>
                          <span className="max-w-[260px] truncate font-mono text-xs text-text-muted" title={receipt.path}>
                            {receipt.path}
                          </span>
                        </div>
                        {receipt.error_detail ? (
                          <p className="mt-1 text-[0.7rem] text-danger-700">{receipt.error_detail}</p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant={STATUS_TONE[receipt.status] ?? 'default'}>
                          {STATUS_LABEL[receipt.status] ?? receipt.status}
                        </Badge>
                        {receipt.response_status ? (
                          <span className="ml-2 text-xs text-text-muted">HTTP {receipt.response_status}</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right text-sm">{num(receipt.attempt_count)}</TableCell>
                      <TableCell className="text-right text-sm">{num(receipt.replay_count)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-text-muted">
                        {shortTime(receipt.created_at)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-text-muted">
                        {relative(receipt.expires_at)}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Delete receipt"
                          onClick={() => void remove(receipt.id)}
                        >
                          <Trash2 className="h-4 w-4 text-danger-600" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {pages > 1 ? (
            <div className="mt-4 flex items-center justify-between text-sm text-text-muted">
              <span>
                Page {page} of {pages} · {total} receipts
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pages}
                  onClick={() => setPage((current) => Math.min(pages, current + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>How the layer behaves</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-text-muted">
          <p className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-600" />
            <span>
              A request without an <code className="font-mono text-xs">Idempotency-Key</code>{' '}
              header runs normally; protection is opt-in per route.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Fingerprint className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" />
            <span>
              The key is fingerprinted over the method, route, tenant, actor and a canonicalised
              body. Reusing a key with a different payload is a conflict, not a replay.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-warning-600" />
            <span>
              A key that is still executing is refused with a conflict, and a stale lock left by a
              crashed worker is taken over automatically.
            </span>
          </p>
        </CardContent>
      </Card>

      <Toaster />
    </div>
  );
}
