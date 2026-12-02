'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Clock, Copy, RefreshCw, ShieldCheck, X, ChevronRight } from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type SlaStatus = 'active' | 'archived' | 'draft';
type TicketStatus = 'open' | 'in_progress' | 'paused' | 'breached' | 'resolved' | 'closed';

interface SlaPolicy {
  id: string;
  policy_name: string;
  description?: string | null;
  response_time_hours: number;
  resolve_time_hours: number;
  business_hours_only: boolean;
  status: SlaStatus;
  applies_to?: string | null;
  created_at: string;
}

interface SlaTicket {
  id: string;
  ticket_number: string;
  title: string;
  customer_name?: string | null;
  priority: string;
  status: TicketStatus;
  first_response_due?: string | null;
  resolution_due?: string | null;
  breached: boolean;
  created_at: string;
}

interface DashboardStats {
  total_policies: number;
  active_policies: number;
  total_tickets: number;
  open_tickets: number;
  breached_tickets: number;
  avg_response_hours?: number | null;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  active: { label: 'Active', color: 'bg-emerald-100 text-emerald-700' },
  archived: { label: 'Archived', color: 'bg-slate-100 text-slate-500' },
  draft: { label: 'Draft', color: 'bg-slate-100 text-slate-700' },
  open: { label: 'Open', color: 'bg-blue-100 text-blue-700' },
  in_progress: { label: 'In Progress', color: 'bg-amber-100 text-amber-700' },
  paused: { label: 'Paused', color: 'bg-slate-100 text-slate-500' },
  breached: { label: 'Breached', color: 'bg-rose-100 text-rose-700' },
  resolved: { label: 'Resolved', color: 'bg-emerald-100 text-emerald-700' },
  closed: { label: 'Closed', color: 'bg-slate-100 text-slate-500' },
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

export default function SlaPage() {
  const [policies, setPolicies] = useState<SlaPolicy[]>([]);
  const [tickets, setTickets] = useState<SlaTicket[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<TicketStatus | 'all'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [policiesRes, ticketsRes, statsRes] = await Promise.all([
        apiGet<SlaPolicy[]>('/private/sla/policies?limit=50'),
        apiGet<SlaTicket[]>('/private/sla/tickets?limit=50'),
        apiGet<DashboardStats>('/private/sla/summary'),
      ]);
      setPolicies(Array.isArray(policiesRes) ? policiesRes : []);
      setTickets(Array.isArray(ticketsRes) ? ticketsRes : []);
      setStats(statsRes);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load SLA data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => {
    const list = filter === 'all' ? tickets : tickets.filter((t) => t.status === filter);
    return [...list].sort((a, b) => (b.breached ? 1 : 0) - (a.breached ? 1 : 0) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [tickets, filter]);

  const counts = useMemo(() => {
    const tally: Record<string, number> = {};
    for (const t of tickets) tally[t.status] = (tally[t.status] || 0) + 1;
    return tally;
  }, [tickets]);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">SLA Management</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Define service-level policies, track ticket response/resolution times,
            and monitor breaches across your support operations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
        </div>
      </header>

      {stats && (
        <div className="grid gap-3 sm:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Policies</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.total_policies}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Active</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.active_policies}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Tickets</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.total_tickets}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Open</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.open_tickets}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Breached</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{stats.breached_tickets}</p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid gap-4 mt-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* SLA Policies */}
        <section className="border border-slate-200 rounded-lg bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">SLA Policies</h2>
          </div>
          <div className="space-y-3">
            {policies.map((p) => (
              <div key={p.id} className="p-3 rounded border border-slate-200 bg-slate-50/50">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-medium text-slate-900">{p.policy_name}</div>
                    <div className="text-[10px] text-slate-500">{p.applies_to || 'All tickets'}</div>
                  </div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${STATUS_LABELS[p.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                    {STATUS_LABELS[p.status]?.label ?? p.status}
                  </span>
                </div>
                <div className="grid gap-2 mt-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Response:</span>
                    <span className="font-medium text-slate-900">{p.response_time_hours}h</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Resolve:</span>
                    <span className="font-medium text-slate-900">{p.resolve_time_hours}h</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Business hours:</span>
                    <span className="font-medium text-slate-900">{p.business_hours_only ? 'Yes' : 'No'}</span>
                  </div>
                </div>
              </div>
            ))}
            {policies.length === 0 && <p className="text-center text-slate-400 text-xs py-4">No SLA policies</p>}
          </div>
        </section>

        {/* Open Tickets */}
        <section className="border border-slate-200 rounded-lg bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Open Tickets</h2>
          </div>
          <div className="space-y-3">
            {visible.filter((t) => t.status !== 'closed' && t.status !== 'resolved').map((t) => (
              <div key={t.id} className="p-3 rounded border border-slate-200 bg-slate-50/50">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-medium text-slate-900">{t.ticket_number}</div>
                    <div className="text-[10px] text-slate-500">{t.title}</div>
                  </div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${STATUS_LABELS[t.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                    {STATUS_LABELS[t.status]?.label ?? t.status}
                  </span>
                </div>
                <div className="grid gap-2 mt-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Priority:</span>
                    <span className="font-medium text-slate-900">{t.priority}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Resolved by:</span>
                    <span className="font-medium text-slate-900">{t.resolution_due || '—'}</span>
                  </div>
                  {t.breached && (
                    <div className="flex justify-between">
                      <span className="text-rose-700 font-medium">Breached</span>
                      <span className="text-xs text-rose-700">Act now</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {visible.filter((t) => t.status !== 'closed' && t.status !== 'resolved').length === 0 && (
              <p className="text-center text-slate-400 text-xs py-4">No open tickets</p>
            )}
          </div>
        </section>

        {/* Breached Tickets */}
        <section className="border border-slate-200 rounded-lg bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Breached</h2>
          </div>
          <div className="space-y-3">
            {tickets.filter((t) => t.breached).map((t) => (
              <div key={t.id} className="p-3 rounded border border-rose-200 bg-rose-50">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-medium text-rose-900">{t.ticket_number}</div>
                    <div className="text-[10px] text-rose-700">{t.title}</div>
                  </div>
                  <AlertTriangle className="h-4 w-4 text-rose-500" />
                </div>
                <div className="text-[10px] text-rose-700 mt-1">{t.customer_name || 'Customer'} &bull; {formatDate(t.resolution_due)}</div>
              </div>
            ))}
            {tickets.filter((t) => t.breached).length === 0 && (
              <p className="text-center text-emerald-500 text-xs py-4">
                <ShieldCheck className="h-4 w-4 mx-auto mb-1" />
                No breached tickets
              </p>
            )}
          </div>
        </section>
      </div>

      {/* All tickets table */}
      <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">All Tickets</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Ticket</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Title</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Customer</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Priority</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Status</th>
                <th className="text-left pb-2 text-[10px] font-medium text-slate-500">Resolution Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((t) => (
                <tr key={t.id} className="group hover:bg-slate-50">
                  <td className="pb-3 font-medium text-slate-900">{t.ticket_number}</td>
                  <td className="pb-3 text-slate-600 truncate max-w-[30%]">{t.title}</td>
                  <td className="pb-3 text-slate-500">{t.customer_name || '—'}</td>
                  <td className="pb-3 text-slate-500">{t.priority}</td>
                  <td className="pb-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold ${STATUS_LABELS[t.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                      {STATUS_LABELS[t.status]?.label ?? t.status}
                    </span>
                  </td>
                  <td className="pb-3 text-slate-500">{formatDate(t.resolution_due)}</td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="pb-8 text-center text-slate-400 text-xs">No tickets</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-[11px] text-slate-400">
        SLA policies define response and resolve targets per ticket. Breached tickets
        are flagged for immediate attention. Use the summary endpoint for org-wide SLA
        adherence metrics.
      </p>
    </div>
  );
}
