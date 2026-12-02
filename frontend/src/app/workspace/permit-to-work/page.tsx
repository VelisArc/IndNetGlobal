'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileWarning,
  Flame,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wind,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type PermitStatus =
  | 'draft'
  | 'pending_approval'
  | 'active'
  | 'suspended'
  | 'closed'
  | 'cancelled'
  | 'expired';
type PermitType =
  | 'hot_work'
  | 'confined_space'
  | 'work_at_height'
  | 'electrical'
  | 'excavation'
  | 'lifting'
  | 'cold_work'
  | 'ground_disturbance';
type RiskLevel = 'low' | 'medium' | 'high' | 'extreme';

interface SweepResult {
  expired: number;
}

interface Permit {
  id: string;
  permit_number: string;
  permit_type: PermitType;
  title: string;
  work_location: string;
  contractor_company: string;
  risk_level: RiskLevel;
  status: PermitStatus;
  fire_watch_required: boolean;
  valid_from?: string | null;
  valid_to?: string | null;
  crew_size: number;
  isolation_required_count: number;
  isolation_verified_count: number;
  jsa_max_residual_rating: number;
  created_at: string;
}

interface DashboardStats {
  totals: {
    permits: number;
    active: number;
    suspended: number;
    closed: number;
    cancelled: number;
    expired: number;
  };
  by_status: Record<string, number>;
  by_type: Record<string, number>;
  by_risk: Record<string, number>;
  expiring_within_24h: number;
  overdue_for_expiry: number;
  open_isolation_points: number;
  failed_gas_tests: number;
  stale_gas_tests: number;
  pending_approvals: number;
  compliance_score: { score: number; closed_within_window_pct: number; complete_isolation_pct: number };
}

const STATUS_LABELS: Record<PermitStatus, { label: string; color: string }> = {
  draft: { label: 'Draft', color: 'bg-slate-100 text-slate-600' },
  pending_approval: { label: 'Pending Approval', color: 'bg-amber-100 text-amber-700' },
  active: { label: 'Active', color: 'bg-emerald-100 text-emerald-700' },
  suspended: { label: 'Suspended', color: 'bg-orange-100 text-orange-700' },
  closed: { label: 'Closed', color: 'bg-slate-100 text-slate-500' },
  cancelled: { label: 'Cancelled', color: 'bg-rose-100 text-rose-600' },
  expired: { label: 'Expired', color: 'bg-rose-100 text-rose-700' },
};

const TYPE_LABELS: Record<PermitType, string> = {
  hot_work: 'Hot Work',
  confined_space: 'Confined Space',
  work_at_height: 'Work at Height',
  electrical: 'Electrical',
  excavation: 'Excavation',
  lifting: 'Lifting',
  cold_work: 'Cold Work',
  ground_disturbance: 'Ground Disturbance',
};

const RISK_COLORS: Record<RiskLevel, string> = {
  low: 'bg-emerald-100 text-emerald-700',
  medium: 'bg-amber-100 text-amber-700',
  high: 'bg-orange-100 text-orange-700',
  extreme: 'bg-rose-100 text-rose-700',
};

const FILTERS: Array<{ id: PermitStatus | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'draft', label: 'Draft' },
  { id: 'pending_approval', label: 'Pending' },
  { id: 'active', label: 'Active' },
  { id: 'suspended', label: 'Suspended' },
  { id: 'closed', label: 'Closed' },
  { id: 'expired', label: 'Expired' },
];

const formatDateTime = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function PermitToWorkPage() {
  const [permits, setPermits] = useState<Permit[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<PermitStatus | 'all'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sweeping, setSweeping] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (filter !== 'all') params.set('status', filter);
      const [permitsRes, statsRes] = await Promise.all([
        apiGet<Permit[]>(`/private/permit-to-work/permits${params.size ? `?${params}` : ''}`),
        apiGet<DashboardStats>('/private/permit-to-work/summary'),
      ]);
      setPermits(Array.isArray(permitsRes) ? permitsRes : []);
      setStats(statsRes ?? null);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load permit data.'));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const act = useCallback(
    async (permitId: string, action: string, body?: Record<string, unknown>, successMessage?: string) => {
      setBusyId(permitId);
      try {
        await apiPost(`/private/permit-to-work/permits/${permitId}/${action}`, body ?? {});
        toast.success(successMessage ?? `${action} completed`);
        await load();
      } catch (err) {
        toast.error(apiErrorMessage(err));
      } finally {
        setBusyId(null);
      }
    },
    [load],
  );

  const sweep = useCallback(async () => {
    setSweeping(true);
    try {
      const res = await apiPost<SweepResult>('/private/permit-to-work/sweep-expire', {});
      toast.success(`${res?.expired ?? 0} permit(s) expired`);
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    } finally {
      setSweeping(false);
    }
  }, [load]);

  const riskBands = useMemo(() => {
    const bands = { low: 0, medium: 0, high: 0, extreme: 0 };
    for (const permit of permits) bands[permit.risk_level] += 1;
    return bands;
  }, [permits]);

  return (
    <div className="space-y-6 p-6">
      <Toaster richColors position="top-right" />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Permit to Work & Job Safety</h1>
          <p className="text-sm text-slate-500">
            Controlled-activity permits, lock-out/tag-out, atmospheric monitoring and JSA approvals.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh
          </Button>
          <Button onClick={sweep} disabled={sweeping}>
            <Clock className="mr-2 h-4 w-4" /> Expire Overdue
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-500">Active Permits</CardTitle>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totals.active}</div>
              <p className="text-xs text-slate-500">{stats.totals.permits} total · {stats.totals.suspended} suspended</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-500">Expiring ≤ 24h</CardTitle>
              <Clock className="h-4 w-4 text-amber-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.expiring_within_24h}</div>
              <p className="text-xs text-slate-500">{stats.overdue_for_expiry} already overdue</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-500">Open Isolation Points</CardTitle>
              <Lock className="h-4 w-4 text-slate-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.open_isolation_points}</div>
              <p className="text-xs text-slate-500">{stats.pending_approvals} approvals pending</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-500">Compliance Score</CardTitle>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.compliance_score.score}%</div>
              <p className="text-xs text-slate-500">
                {stats.compliance_score.closed_within_window_pct}% closed in window · {stats.compliance_score.complete_isolation_pct}% isolations complete
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {stats && (stats.failed_gas_tests > 0 || stats.stale_gas_tests > 0) && (
        <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <Wind className="h-4 w-4" />
          <span>
            {stats.failed_gas_tests} failed atmospheric reading(s) and {stats.stale_gas_tests} stale reading(s) (older than 30 min) on record. Stale readings block confined-space activation.
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            onClick={() => setFilter(item.id)}
            className={`rounded-full px-3 py-1 text-sm font-medium transition ${
              filter === item.id
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-3 text-xs text-slate-500">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Low {riskBands.low}</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> Medium {riskBands.medium}</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-orange-500" /> High {riskBands.high}</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" /> Extreme {riskBands.extreme}</span>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : permits.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center text-slate-500">
          No permits match this filter.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Permit</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Location / Contractor</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Isolations</th>
                <th className="px-4 py-3">Validity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {permits.map((permit) => {
                const statusMeta = STATUS_LABELS[permit.status];
                const busy = busyId === permit.id;
                return (
                  <tr key={permit.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{permit.permit_number}</div>
                      <div className="text-xs text-slate-500">{permit.title}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {permit.permit_type === 'hot_work' && <Flame className="h-4 w-4 text-orange-500" />}
                        {permit.permit_type === 'confined_space' && <Wind className="h-4 w-4 text-sky-500" />}
                        {permit.permit_type === 'electrical' && <ShieldAlert className="h-4 w-4 text-yellow-500" />}
                        {permit.permit_type !== 'hot_work' && permit.permit_type !== 'confined_space' && permit.permit_type !== 'electrical' && <FileWarning className="h-4 w-4 text-slate-400" />}
                        <span>{TYPE_LABELS[permit.permit_type]}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-900">{permit.work_location || '—'}</div>
                      <div className="text-xs text-slate-500">{permit.contractor_company || 'Internal crew'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${RISK_COLORS[permit.risk_level]}`}>
                        {permit.risk_level}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={permit.isolation_verified_count >= permit.isolation_required_count && permit.isolation_required_count > 0 ? 'text-emerald-600' : 'text-slate-600'}>
                        {permit.isolation_verified_count}/{permit.isolation_required_count}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      <div>{formatDateTime(permit.valid_from)}</div>
                      <div>→ {formatDateTime(permit.valid_to)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusMeta.color}`}>
                        {statusMeta.label}
                      </span>
                      {permit.fire_watch_required && (
                        <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-xs text-orange-600">
                          <Flame className="h-3 w-3" /> fire watch
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1">
                        {permit.status === 'draft' && (
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => act(permit.id, 'request-approval', {}, 'Approval requested')}>
                            Request approval
                          </Button>
                        )}
                        {permit.status === 'pending_approval' && (
                          <Button size="sm" disabled={busy} onClick={() => act(permit.id, 'activate', {}, 'Permit activated')}>
                            Activate
                          </Button>
                        )}
                        {permit.status === 'active' && (
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => act(permit.id, 'suspend', { reason: 'Suspended from workspace console' }, 'Permit suspended')}>
                            Suspend
                          </Button>
                        )}
                        {permit.status === 'suspended' && (
                          <Button size="sm" disabled={busy} onClick={() => act(permit.id, 'activate', {}, 'Permit resumed')}>
                            Resume
                          </Button>
                        )}
                        {(permit.status === 'active' || permit.status === 'suspended') && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              act(
                                permit.id,
                                'close',
                                {
                                  work_completed_at: new Date().toISOString(),
                                  isolations_removed_all: true,
                                  area_cleaned: true,
                                  equipment_restored: true,
                                  closed_by_name: 'Workspace operator',
                                },
                                'Permit closed',
                              )
                            }
                          >
                            Close
                          </Button>
                        )}
                        {(permit.status === 'draft' || permit.status === 'pending_approval') && (
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(permit.id, 'cancel', { reason: 'Cancelled from workspace console' }, 'Permit cancelled')}>
                            Cancel
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-4 text-xs text-slate-500">
        <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
        <p>
          Activation is blocked until every required approval is granted, all isolations are verified, a job safety
          analysis exists and confined-space work carries a passing atmospheric reading taken within the last 30 minutes.
        </p>
      </div>
    </div>
  );
}