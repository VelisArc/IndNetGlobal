'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, RefreshCw, RotateCcw, Search, UserCog, Users } from 'lucide-react';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import { downloadAdminCsv, fetchAdminPage } from '@/lib/admin-csv';
import { getAvatarGradient, getFullImageUrl } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Tabs } from '@/components/ui/tabs';
import { DeletionRequestsPanel } from '@/components/admin/deletion-requests-panel';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { PLATFORM_ROLE_LABELS, canManageUserStatus } from '@/lib/admin-access';
import { formatRoleLabel } from '@/lib/role-labels';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatusPill,
  errorMessage,
  formatDate,
  formatDateTime,
} from '@/components/admin/admin-ui';

interface AdminUser {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  status: string;
  organization_id: string;
  organization_name?: string | null;
  email_verified: boolean;
  last_login_at?: string | null;
  created_at: string;
  avatar_url?: string | null;
  deletion_requested_at?: string | null;
  deactivated_at?: string | null;
  scheduled_deletion_at?: string | null;
  deletion_applied_at?: string | null;
  permanent_purge_at?: string | null;
  deletion_reason?: string | null;
}

const USER_STATUSES = ['active', 'suspended', 'deactivated', 'deleted'];
const USER_ROLES = [
  'owner', 'super_admin', 'platform_admin', 'platform_operations', 'platform_support',
  'platform_finance', 'platform_auditor', 'platform_viewer', 'org_admin',
  'procurement_manager', 'approver', 'finance_viewer', 'product_designer', 'viewer',
];

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

export default function AdminUsersPage() {
  const { user: currentUser } = useAuthStore();
  const [items, setItems] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [activeView, setActiveView] = useState<'users' | 'deletions'>('users');
  const canChangeStatus = canManageUserStatus(currentUser?.role);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ items: AdminUser[]; total: number; totalPages: number }>(
        '/private/admin/users',
        {
          page,
          limit: 20,
          q: appliedSearch || undefined,
          role: role || undefined,
          status: status || undefined,
        },
      );
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to load users'));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, role, status]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  useEffect(() => {
    setPage(1);
  }, [appliedSearch, role, status]);

  const patchUser = async (target: AdminUser, patch: Record<string, unknown>, success: string) => {
    setBusyId(target.id);
    try {
      const updated = await apiPatch<AdminUser>(`/private/admin/users/${target.id}`, patch);
      setItems((current) => current.map((item) => (item.id === target.id ? { ...item, ...updated } : item)));
      toast.success(success);
    } catch (error) {
      toast.error(errorMessage(error, 'Update failed'));
    } finally {
      setBusyId(null);
    }
  };

  const toggleStatus = (target: AdminUser) => {
    if (
      target.status !== 'active' &&
      (target.status === 'deleted' || target.deletion_requested_at || target.scheduled_deletion_at)
    ) {
      void restoreAccount(target);
      return;
    }
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    patchUser(target, { status: nextStatus }, nextStatus === 'active' ? 'User activated' : 'User suspended');
  };

  const restoreAccount = async (target: AdminUser) => {
    const note = window.prompt(
      `Restore account for ${target.email}? Add an optional Customer Support verification note:`,
      'Customer verified identity with support',
    );
    if (note === null) return;
    setBusyId(target.id);
    try {
      const updated = await apiPost<AdminUser>(`/private/admin/users/${target.id}/restore`, { note });
      setItems((current) =>
        current.map((item) =>
          item.id === target.id
            ? {
                ...item,
                ...updated,
                deletion_requested_at: null,
                deactivated_at: null,
                scheduled_deletion_at: null,
                deletion_applied_at: null,
                permanent_purge_at: null,
                deletion_reason: null,
              }
            : item,
        ),
      );
      toast.success('Account restored by Customer Support');
    } catch (error) {
      toast.error(errorMessage(error, 'Account restoration failed'));
    } finally {
      setBusyId(null);
    }
  };

  const exportUsers = async () => {
    setExporting(true);
    try {
      const count = await downloadAdminCsv<AdminUser>({
        filename: `indnet-users-${new Date().toISOString().slice(0, 10)}.csv`,
        columns: [
          { label: 'User ID', value: (row) => row.id },
          { label: 'First name', value: (row) => row.first_name },
          { label: 'Last name', value: (row) => row.last_name },
          { label: 'Email', value: (row) => row.email },
          { label: 'Role', value: (row) => row.role },
          { label: 'Status', value: (row) => row.status },
          { label: 'Organization', value: (row) => row.organization_name },
          { label: 'Organization ID', value: (row) => row.organization_id },
          { label: 'Email verified', value: (row) => row.email_verified },
          { label: 'Last login', value: (row) => row.last_login_at },
          { label: 'Created', value: (row) => row.created_at },
        ],
        fetchPage: (requestedPage, limit) => fetchAdminPage<AdminUser>(
          '/private/admin/users',
          { q: appliedSearch || undefined, role: role || undefined, status: status || undefined },
          requestedPage,
          limit,
        ),
      });
      toast.success(`Exported ${count.toLocaleString()} users`);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not export users'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <AdminPageHeader
        title="Users"
        description="Review platform users, account status, and the 30d/180d deletion & recovery queue."
        action={<div className="flex flex-wrap gap-2">
          <Button
            variant={status === 'deleted' && activeView === 'users' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => {
              setActiveView('users');
              setStatus((cur) => (cur === 'deleted' ? '' : 'deleted'));
            }}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            className="!rounded-none"
          >
            {status === 'deleted' && activeView === 'users' ? 'Showing Recovery Queue' : '180d Recovery Queue'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void exportUsers()} disabled={exporting} leftIcon={<Download className="h-3.5 w-3.5" />} className="!rounded-none">
            {exporting ? 'Exporting…' : 'Export CSV'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setRefreshKey((key) => key + 1)} leftIcon={<RefreshCw className="h-3.5 w-3.5" />} className="!rounded-none">
            Refresh
          </Button>
        </div>}
      />

      <Tabs
        tabs={[
          { id: 'users', label: 'All Users' },
          { id: 'deletions', label: 'Deletion & Recovery Requests' },
        ]}
        activeTab={activeView}
        onChange={(id) => setActiveView(id === 'deletions' ? 'deletions' : 'users')}
      />

      {activeView === 'deletions' ? (
        <DeletionRequestsPanel canManage={canChangeStatus} />
      ) : (
        <>

      <div className="grid gap-2 border border-slate-200 bg-white p-3 md:grid-cols-[1fr_180px_170px_auto]">
        <Input
          placeholder="Search email, first or last name…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') setAppliedSearch(search.trim());
          }}
          leftIcon={<Search className="h-4 w-4" />}
          className="!py-2 !text-xs"
        />
        <select value={role} onChange={(event) => setRole(event.target.value)} className={fieldClass}>
          <option value="">All roles</option>
          {USER_ROLES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select value={status} onChange={(event) => setStatus(event.target.value)} className={fieldClass}>
          <option value="">All statuses</option>
          {USER_STATUSES.map((value) => (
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
          icon={<Users className="h-8 w-8 text-slate-300" />}
          title="No users match these filters"
          description="Try clearing the search, role or status filters."
        />
      ) : (
        <>
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">User</th>
                <th className="p-3">Organization</th>
                <th className="p-3">Role</th>
                <th className="p-3">Status</th>
                <th className="p-3">Last login</th>
                <th className="p-3">Joined</th>
                <th className="p-3 pr-4 text-right">Access</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const isSelf = item.id === currentUser?.id;
                  const isPlatformAccount = ['owner', 'super_admin', ...Object.keys(PLATFORM_ROLE_LABELS)].includes(item.role);
                  const name = `${item.first_name || ''} ${item.last_name || ''}`.trim() || item.email;
                  return (
                    <tr key={item.id} className={`hover:bg-slate-50/60 ${item.status !== 'active' ? 'bg-red-50/30' : ''}`}>
                      <td className="p-3 pl-4">
                        <div className="flex items-center gap-2">
                          <div className={`flex h-8 w-8 shrink-0 items-center justify-center !rounded-none overflow-hidden text-[11px] font-black text-white border ${getAvatarGradient(name)}`}>
                            {item.avatar_url ? <img src={getFullImageUrl(item.avatar_url)} alt="" className="h-full w-full object-cover" /> : name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-900">
                              <Link
                                href={`/admin/users/view?id=${item.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="hover:text-blue-700"
                                title="Open complete user view in a new tab"
                              >
                                {name}
                              </Link>
                              {isSelf && <span className="ml-1 text-[9px] font-bold uppercase text-emerald-600">you</span>}
                            </p>
                            <p className="truncate text-[10px] text-slate-400">{item.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-[11px] text-slate-600">
                        {item.organization_name || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="p-3">
                        <span className="inline-flex border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold capitalize text-slate-600">
                          {PLATFORM_ROLE_LABELS[item.role] || formatRoleLabel(item.role)}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="space-y-1">
                          <StatusPill status={item.status} />
                          {item.status === 'deactivated' && item.scheduled_deletion_at && (
                            <p className="text-[10px] font-medium text-amber-700">
                              Delete: {formatDate(item.scheduled_deletion_at)}
                            </p>
                          )}
                          {item.status === 'deleted' && item.permanent_purge_at && (
                            <p className="text-[10px] font-medium text-rose-700">
                              Purge: {formatDate(item.permanent_purge_at)}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-[11px] text-slate-500">{formatDateTime(item.last_login_at)}</td>
                      <td className="p-3 text-[11px] text-slate-500">{formatDate(item.created_at)}</td>
                      <td className="p-3 pr-4 text-right">
                        <Button
                          size="sm"
                          variant={item.status === 'active' ? 'outline' : 'primary'}
                          disabled={!canChangeStatus || isSelf || isPlatformAccount || busyId === item.id}
                          className="!rounded-none !px-2 !py-1 !text-[10px]"
                          onClick={() => toggleStatus(item)}
                          title={!canChangeStatus ? 'Your platform role is read-only' : isSelf ? 'You cannot suspend your own account' : isPlatformAccount ? 'Manage internal access from Platform Team' : undefined}
                          leftIcon={
                            item.status === 'deleted' || item.deletion_requested_at ? (
                              <RotateCcw className="h-3 w-3" />
                            ) : (
                              <UserCog className="h-3 w-3" />
                            )
                          }
                        >
                          {item.status === 'active'
                            ? 'Suspend'
                            : item.status === 'deleted' || item.deletion_requested_at
                              ? 'Restore'
                              : 'Activate'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </AdminTableShell>

          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <p className="text-[11px] font-semibold text-slate-500">
              Showing {items.length} of {total.toLocaleString('en-IN')} users
            </p>
            <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
}
