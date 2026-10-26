'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Search, UserCog, Users } from 'lucide-react';
import { apiGet, apiPatch } from '@/lib/api';
import { getAvatarGradient } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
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
}

const ROLES = [
  'org_admin',
  'procurement_manager',
  'approver',
  'finance_viewer',
  'product_designer',
  'viewer',
];
const USER_STATUSES = ['active', 'suspended', 'deactivated'];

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
  const readOnly = currentUser?.role === 'platform_viewer';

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
  }, [page, appliedSearch, role, status, refreshKey]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [appliedSearch, role, status]);

  const patchUser = async (target: AdminUser, patch: Record<string, any>, success: string) => {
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

  const changeRole = (target: AdminUser, nextRole: string) => {
    if (nextRole === target.role) return;
    const needsConfirm = ['owner', 'super_admin'].includes(nextRole) || ['owner', 'super_admin'].includes(target.role);
    if (
      needsConfirm &&
      !window.confirm(
        ['owner', 'super_admin'].includes(nextRole)
          ? `Grant full platform administrator access to ${target.email}?`
          : `Remove platform administrator access from ${target.email}?`,
      )
    ) {
      return;
    }
    patchUser(target, { role: nextRole }, 'Role updated');
  };

  const toggleStatus = (target: AdminUser) => {
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    if (
      nextStatus === 'suspended' &&
      !window.confirm(`Suspend ${target.email}? They will not be able to sign in.`)
    ) {
      return;
    }
    patchUser(target, { status: nextStatus }, nextStatus === 'active' ? 'User activated' : 'User suspended');
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <AdminPageHeader
        title="Users"
        description="Every identity on the platform, with role and access controls."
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
          {ROLES.map((value) => (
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
                  const isPlatformAccount = ['owner', 'super_admin', 'platform_admin', 'platform_viewer'].includes(item.role);
                  const name = `${item.first_name || ''} ${item.last_name || ''}`.trim() || item.email;
                  return (
                    <tr key={item.id} className={`hover:bg-slate-50/60 ${item.status !== 'active' ? 'bg-red-50/30' : ''}`}>
                      <td className="p-3 pl-4">
                        <div className="flex items-center gap-2">
                          <div className={`flex h-8 w-8 shrink-0 items-center justify-center !rounded-none text-[11px] font-black text-white border ${getAvatarGradient(name)}`}>
                            {name.charAt(0).toUpperCase()}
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
                        <select
                          value={item.role}
                          disabled={readOnly || isSelf || isPlatformAccount || busyId === item.id}
                          onChange={(event) => changeRole(item, event.target.value)}
                          className={`${fieldClass} !py-1 !text-[10px] font-bold disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400`}
                          title={readOnly ? 'Read-only platform access' : isSelf ? 'You cannot change your own role' : isPlatformAccount ? 'Manage internal access from Platform Team' : 'Change role'}
                        >
                          {isPlatformAccount && <option value={item.role}>{item.role === 'owner' || item.role === 'super_admin' ? 'Owner' : item.role.replace(/_/g, ' ')}</option>}
                          {ROLES.map((value) => (
                            <option key={value} value={value}>
                              {value === 'owner' || value === 'super_admin' ? 'Owner' : value.replace(/_/g, ' ')}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-3">
                        <StatusPill status={item.status} />
                      </td>
                      <td className="p-3 text-[11px] text-slate-500">{formatDateTime(item.last_login_at)}</td>
                      <td className="p-3 text-[11px] text-slate-500">{formatDate(item.created_at)}</td>
                      <td className="p-3 pr-4 text-right">
                        <Button
                          size="sm"
                          variant={item.status === 'active' ? 'outline' : 'primary'}
                          disabled={readOnly || isSelf || isPlatformAccount || busyId === item.id}
                          className="!rounded-none !px-2 !py-1 !text-[10px]"
                          onClick={() => toggleStatus(item)}
                          title={isSelf ? 'You cannot suspend your own account' : undefined}
                          leftIcon={<UserCog className="h-3 w-3" />}
                        >
                          {item.status === 'active' ? 'Suspend' : 'Activate'}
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
    </div>
  );
}
