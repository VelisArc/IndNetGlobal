'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  Download,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react';
import { apiGet, apiPut, apiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Modal } from '@/components/ui/modal';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Toaster, toast } from 'sonner';

interface Member {
  id: string;
  first_name?: string;
  last_name?: string;
  email: string;
  role: string;
  status?: string;
  last_login_at?: string | null;
  team?: { id: string; name: string } | null;
}

interface MemberSummary {
  actor_user_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  actor_role: string | null;
  total: number;
  creates: number;
  updates: number;
  deletes: number;
  other: number;
  last_active_at: string | null;
}

interface ActivityRow {
  id: string;
  organization_id?: string | null;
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

const roleLabel = (role?: string | null) =>
  String(role || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Member';

const actionTone = (action: string) => {
  if (action === 'delete') return 'border-rose-200 bg-rose-50 text-rose-700';
  if (action === 'create') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (action === 'update') return 'border-amber-200 bg-amber-50 text-amber-700';
  if (action === 'review' || action === 'accept') {
    return 'border-blue-200 bg-blue-50 text-blue-700';
  }
  return 'border-slate-200 bg-slate-50 text-slate-600';
};

const resourceHref = (row: ActivityRow): string | null => {
  switch (row.resource_type) {
    case 'purchase_order':
      return '/workspace/orders';
    case 'quote':
    case 'quote_request':
      return '/workspace/quotes';
    case 'inquiry':
      return '/workspace/inquiries';
    case 'connection':
      return '/workspace/connections';
    case 'document':
      return '/workspace/documents';
    case 'shipment':
      return '/workspace/shipments';
    case 'product':
    case 'category':
      return '/workspace/products';
    case 'payment':
      return '/workspace/payments';
    case 'team':
    case 'user':
      return '/workspace/team';
    case 'verification_case':
      return '/workspace/verification';
    case 'api_key':
      return '/workspace/api-keys';
    default:
      return null;
  }
};

const formatWhen = (value?: string | null) => {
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

/** IPv6 addresses are 39 characters; compress them so a row never overlaps. */
const formatIp = (value?: string | null) => {
  if (!value) return '—';
  if (!value.includes(':')) return value;
  const parts = value.split(':').filter(Boolean);
  if (parts.length <= 3) return value;
  return `${parts[0]}:${parts[1]}:…:${parts[parts.length - 1]}`;
};

const memberName = (member: Member) =>
  `${member.first_name || ''} ${member.last_name || ''}`.trim() || member.email;

const initials = (member: Member) =>
  `${member.first_name?.[0] || ''}${member.last_name?.[0] || ''}`.trim() ||
  member.email[0]?.toUpperCase() ||
  'U';

const PAGE_SIZE = 25;

export default function TeamActivityPage() {
  const actor = useAuthStore(s => s.user);
  const canManage = !!actor && ['org_admin', 'workspace_owner', 'owner', 'super_admin'].includes(actor.role);
  const [lifecycleMember, setLifecycleMember] = useState<Member | null>(null);
  const [lifecycleStatus, setLifecycleStatus] = useState('suspended');
  const [lifecycleReason, setLifecycleReason] = useState('');
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [lifecycleError, setLifecycleError] = useState('');
  const [tab, setTab] = useState<'members' | 'activity'>('members');
  const [members, setMembers] = useState<Member[]>([]);
  const [summaries, setSummaries] = useState<MemberSummary[]>([]);
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [loadingActivity, setLoadingActivity] = useState(true);
  const [selectedMember, setSelectedMember] = useState('');
  const [action, setAction] = useState('');
  const [resourceType, setResourceType] = useState('');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const summaryById = useMemo(() => {
    const map = new Map<string, MemberSummary>();
    for (const row of summaries) {
      if (row.actor_user_id) map.set(row.actor_user_id, row);
    }
    return map;
  }, [summaries]);

  useEffect(() => {
    let cancelled = false;
    setLoadingMembers(true);
    Promise.allSettled([
      apiGet<any>('/private/iam/users'),
      apiGet<MemberSummary[]>('/private/activity/members', { days: 30 }),
    ]).then(([usersResult, activityResult]) => {
      if (cancelled) return;
      if (usersResult.status === 'fulfilled') {
        const body: any = usersResult.value;
        setMembers(Array.isArray(body) ? body : body?.users || []);
      } else {
        toast.error('Could not load the member roster');
      }
      if (activityResult.status === 'fulfilled') {
        const body: any = activityResult.value;
        setSummaries(Array.isArray(body) ? body : body?.items || []);
      } else {
        // A failed summary must not read as "0 actions / 0 deletions".
        toast.error('Could not load the accountability summary');
        setSummaries([]);
      }
      setLoadingMembers(false);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const loadActivity = useCallback(async () => {
    setLoadingActivity(true);
    try {
      const data = await apiGet<{
        items: ActivityRow[];
        total: number;
        totalPages: number;
      }>('/private/activity', {
        page,
        limit: PAGE_SIZE,
        actor_user_id: selectedMember || undefined,
        action: action || undefined,
        resource_type: resourceType || undefined,
        q: appliedSearch || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      });
      setRows(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(Math.max(1, data.totalPages || 1));
    } catch {
      toast.error('Could not load the activity ledger');
      setRows([]);
    } finally {
      setLoadingActivity(false);
    }
  }, [page, selectedMember, action, resourceType, appliedSearch, startDate, endDate, refreshKey]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  const resetFilters = () => {
    setSelectedMember('');
    setAction('');
    setResourceType('');
    setSearch('');
    setAppliedSearch('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const manageMember = (member: Member) => {
    setLifecycleMember(member);
    setLifecycleStatus(member.status === 'active' ? 'suspended' : 'active');
    setLifecycleReason(''); setLifecycleError('');
  };
  const saveLifecycle = async () => {
    if (!lifecycleMember) return;
    setLifecycleBusy(true); setLifecycleError('');
    try {
      await apiPut('/private/iam/users/' + lifecycleMember.id, { status: lifecycleStatus, reason: lifecycleReason.trim() });
      setLifecycleMember(null); setRefreshKey(k => k + 1);
      toast.success('Account status updated. Previous credentials were revoked.');
    } catch (e) { setLifecycleError(apiErrorMessage(e, 'Could not update account status')); }
    finally { setLifecycleBusy(false); }
  };

  const openMemberActivity = (member: Member) => {
    setSelectedMember(member.id);
    setTab('activity');
    setPage(1);
  };

  const totalActions = summaries.reduce((sum, row) => sum + row.total, 0);
  const riskyActions = summaries.reduce((sum, row) => sum + row.deletes, 0);

  return (
    <div className="w-full space-y-3">
      <Toaster position="top-right" />
      <Modal isOpen={!!lifecycleMember} onClose={() => !lifecycleBusy && setLifecycleMember(null)} title="Manage member access">
        <div className="space-y-3 text-sm">
          <p>{lifecycleMember && memberName(lifecycleMember)} · {lifecycleMember?.email}</p>
          <label className="block">Account status
            <select className="mt-1 block w-full border border-slate-300 p-2" value={lifecycleStatus}
              onChange={e => setLifecycleStatus(e.target.value)}>
              <option value="active">Active</option><option value="suspended">Suspended</option>
              <option value="deactivated">Deactivated</option>
            </select>
          </label>
          <p className="text-slate-600">Changing access revokes existing sessions and API keys. Reactivated members must sign in again and create new keys. Historical records remain available.</p>
          <label className="block">Reason
            <textarea className="mt-1 block w-full border border-slate-300 p-2" maxLength={500}
              value={lifecycleReason} onChange={e => setLifecycleReason(e.target.value)} />
          </label>
          {lifecycleError && <p role="alert" className="text-red-700">{lifecycleError}</p>}
          <Button disabled={lifecycleBusy || !lifecycleReason.trim() || lifecycleStatus === lifecycleMember?.status}
            onClick={() => void saveLifecycle()}>Confirm access change</Button>
        </div>
      </Modal>

      <div className="flex flex-col gap-3 border-b border-slate-200/80 pb-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-base font-bold tracking-tight text-text">
            Team &amp; Accountability
          </h1>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-relaxed text-slate-500">
            Every member action is recorded with the person, time, IP and the
            record it touched. Owners and admins can audit a deal, a connection
            or a single colleague without asking for screenshots.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />
            <span className="font-semibold">{totalActions}</span> actions / 30d
          </div>
          <div className="flex items-center gap-1 border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] text-slate-600">
            <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
            <span className="font-semibold">{riskyActions}</span> deletions
          </div>
          <Button
            size="sm"
            variant="outline"
            className="h-8 !rounded-none text-[11px]"
            onClick={() => setRefreshKey((key) => key + 1)}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-slate-200">
        {[
          { id: 'members' as const, label: `Members (${members.length})`, icon: Users },
          { id: 'activity' as const, label: 'Activity ledger', icon: Activity },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-[11px] font-bold uppercase tracking-wider transition-colors ${
                tab === item.id
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'members' ? (
        loadingMembers ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((key) => (
              <Skeleton key={key} variant="card" />
            ))}
          </div>
        ) : members.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No teammates yet"
            description="Invite colleagues from Account settings. Their actions will appear here automatically."
          />
        ) : (
          <div className="overflow-hidden border border-slate-200 bg-white">
            <div className="hidden grid-cols-[minmax(0,2.2fr)_1fr_1fr_90px_110px_120px] gap-3 border-b border-slate-200 bg-slate-50/70 px-3 py-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 md:grid">
              <span>Member</span>
              <span>Role</span>
              <span>Team</span>
              <span>Actions 30d</span>
              <span>Last active</span>
              <span />
            </div>
            <ul className="divide-y divide-slate-100">
              {members.map((member) => {
                const summary = summaryById.get(member.id);
                return (
                  <li
                    key={member.id}
                    className="grid gap-2 px-3 py-3 md:grid-cols-[minmax(0,2.2fr)_1fr_1fr_90px_110px_120px] md:items-center md:gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-600">
                        {initials(member)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {memberName(member)}
                        </p>
                        <p className="truncate text-[10px] text-slate-500">{member.email}</p>
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-700">{roleLabel(member.role)} · {roleLabel(member.status || 'active')}</div>
                    <div className="text-[11px] text-slate-500">
                      {member.team?.name || 'Unassigned'}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="font-bold text-slate-900">{summary?.total || 0}</span>
                      {(summary?.deletes || 0) > 0 && (
                        <span className="text-[9px] font-semibold text-rose-600">
                          {summary?.deletes} del
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {formatWhen(summary?.last_active_at || member.last_login_at)}
                    </div>
                    <div className="flex flex-wrap gap-1 md:justify-end">
                      {canManage && member.id !== actor?.id &&
                        (!['owner', 'super_admin', 'workspace_owner'].includes(member.role) || ['owner', 'super_admin'].includes(actor?.role || '')) &&
                        <button type="button" onClick={() => manageMember(member)}
                          className="border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-600">Manage access</button>}
                      <button
                        type="button"
                        onClick={() => openMemberActivity(member)}
                        className="inline-flex items-center gap-1 border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                      >
                        <UserRound className="h-3 w-3" /> View activity
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )
      ) : (
        <div className="space-y-2">
          <div className="grid gap-2 border border-slate-200 bg-white p-2.5 md:grid-cols-2 xl:grid-cols-[minmax(140px,1fr)_130px_140px_minmax(190px,1.4fr)_auto_auto]">
            <select
              value={selectedMember}
              onChange={(event) => {
                setSelectedMember(event.target.value);
                setPage(1);
              }}
              className="h-8 border border-slate-200 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-slate-400"
            >
              <option value="">All members</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {memberName(member)}
                </option>
              ))}
            </select>
            <select
              value={action}
              onChange={(event) => {
                setAction(event.target.value);
                setPage(1);
              }}
              className="h-8 border border-slate-200 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-slate-400"
            >
              <option value="">All actions</option>
              {['create', 'update', 'delete', 'upload', 'accept', 'reject', 'review', 'submit', 'rotate', 'toggle'].map(
                (value) => (
                  <option key={value} value={value}>
                    {roleLabel(value)}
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
              className="h-8 border border-slate-200 bg-white px-2 text-[11px] text-slate-700 outline-none focus:border-slate-400"
            >
              <option value="">All records</option>
              {[
                'product',
                'inquiry',
                'quote',
                'purchase_order',
                'connection',
                'supplier',
                'document',
                'shipment',
                'payment',
                'team',
                'user',
                'verification_case',
                'api_key',
              ].map((value) => (
                <option key={value} value={value}>
                  {roleLabel(value)}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    setAppliedSearch(search.trim());
                    setPage(1);
                  }
                }}
                placeholder="Search path, person or record id…"
                className="h-8 w-full border border-slate-200 bg-white pl-7 pr-2 text-[11px] text-slate-700 outline-none focus:border-slate-400"
              />
            </div>
            <div className="flex items-center gap-1">
              <input
                type="date"
                value={startDate}
                onChange={(event) => {
                  setStartDate(event.target.value);
                  setPage(1);
                }}
                className="h-8 w-full border border-slate-200 bg-white px-1.5 text-[10px] text-slate-700 outline-none focus:border-slate-400"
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
                className="h-8 w-full border border-slate-200 bg-white px-1.5 text-[10px] text-slate-700 outline-none focus:border-slate-400"
                aria-label="End date"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                className="h-8 flex-1 !rounded-none text-[10px]"
                onClick={() => {
                  setAppliedSearch(search.trim());
                  setPage(1);
                }}
              >
                Apply
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 !rounded-none text-[10px]"
                onClick={resetFilters}
              >
                Reset
              </Button>
            </div>
          </div>

          {loadingActivity ? (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((key) => (
                <Skeleton key={key} variant="card" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="No activity for these filters"
              description="Actions are recorded as soon as a teammate creates, edits or approves something."
            />
          ) : (
            <>
              <div className="overflow-hidden border border-slate-200 bg-white">
                <div className="hidden grid-cols-[150px_84px_minmax(0,1fr)_104px_128px_108px] gap-3 border-b border-slate-200 bg-slate-50/70 px-3 py-2 text-[9px] font-bold uppercase tracking-wider text-slate-500 lg:grid">
                  <span>Member</span>
                  <span>Action</span>
                  <span>Record</span>
                  <span>Status</span>
                  <span>IP</span>
                  <span>When</span>
                </div>
                <ul className="divide-y divide-slate-100">
                  {rows.map((row) => (
                    <li
                      key={row.id}
                      className="grid gap-2 px-3 py-2.5 lg:grid-cols-[150px_84px_minmax(0,1fr)_104px_128px_108px] lg:items-center lg:gap-3"
                    >
                      <div className="min-w-0 overflow-hidden">
                        <p className="truncate text-[11px] font-semibold text-slate-900">
                          {row.actor_name || row.actor_email || 'System'}
                        </p>
                        <p className="truncate text-[9px] text-slate-500">
                          {row.actor_email || '—'} · {roleLabel(row.actor_role)}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <span
                          className={`inline-flex border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${actionTone(
                            row.action,
                          )}`}
                        >
                          {roleLabel(row.action)}
                        </span>
                      </div>
                      <div className="min-w-0 overflow-hidden">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-800">
                            {roleLabel(row.resource_type || 'record')}
                          </span>
                          {row.resource_id && (
                            <span className="truncate font-mono text-[9px] text-slate-400">
                              {row.resource_id.slice(0, 8)}
                            </span>
                          )}
                          {resourceHref(row) && (
                            <a
                              href={resourceHref(row) || '#'}
                              className="text-[9px] font-semibold text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline"
                            >
                              Open
                            </a>
                          )}
                        </div>
                        <p className="truncate text-[9px] text-slate-400" title={row.path}>
                          {row.method} {row.path}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] text-slate-500 lg:hidden">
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
                          <span>{formatWhen(row.created_at)}</span>
                        </div>
                      </div>
                      <div className="hidden whitespace-nowrap text-[10px] tabular-nums text-slate-600 lg:block">
                        <span
                          className={`font-semibold ${
                            (row.status_code || 0) >= 400 ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {row.status_code || '—'}
                        </span>
                        {typeof row.duration_ms === 'number' && (
                          <span className="ml-1 text-slate-400">{row.duration_ms} ms</span>
                        )}
                      </div>
                      <div
                        className="hidden truncate font-mono text-[9px] text-slate-500 lg:block"
                        title={row.ip_address || undefined}
                      >
                        {formatIp(row.ip_address)}
                      </div>
                      <div className="hidden whitespace-nowrap text-[10px] tabular-nums text-slate-500 lg:block">
                        {formatWhen(row.created_at)}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border border-slate-200 bg-white px-3 py-2">
                <span className="text-[10px] text-slate-500">
                  {total} recorded actions · page {page} of {totalPages}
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
      )}
    </div>
  );
}
