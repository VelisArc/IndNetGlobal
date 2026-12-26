'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Download,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Power,
} from 'lucide-react';
import { apiGet, apiPatch } from '@/lib/api';
import { downloadAdminCsv, fetchAdminPage } from '@/lib/admin-csv';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { getAvatarGradient, getFullImageUrl } from '@/lib/utils';
import { COUNTRY_NAME_OPTIONS } from '@/lib/country-codes';
import { useAuthStore } from '@/stores/auth-store';
import { canManageCustomerTeams } from '@/lib/admin-access';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatusPill,
  ToneChip,
  errorMessage,
  formatDate,
  toneFor,
} from '@/components/admin/admin-ui';

interface AdminOrganization {
  id: string;
  name: string;
  type: string;
  status: string;
  verification_status: string;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  description?: string | null;
  is_active: boolean;
  member_count: number;
  created_at: string;
  logo_url?: string | null;
}

const ORG_TYPES = [
  'Buyer',
  'Supplier',
  'Manufacturer',
  'Distributor',
  'Exporter',
  'Importer',
  'ServiceProvider',
  'LogisticsPartner',
  'WarehouseOperator',
];
const ORG_STATUSES = [
  'draft',
  'active',
  'pending_verification',
  'verified',
  'suspended',
  'blocked',
  'deactivated',
];
const VERIFICATION_STATUSES = ['unverified', 'pending', 'verified', 'rejected'];

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

export default function AdminOrganizationsPage() {
  const { user: currentUser } = useAuthStore();
  const readOnly = !canManageCustomerTeams(currentUser?.role);
  const [items, setItems] = useState<AdminOrganization[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [verification, setVerification] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [exporting, setExporting] = useState(false);

  const [editing, setEditing] = useState<AdminOrganization | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<{ items: AdminOrganization[]; total: number; totalPages: number }>(
        '/private/admin/organizations',
        {
          page,
          limit: 20,
          q: appliedSearch || undefined,
          type: type || undefined,
          status: status || undefined,
          verification_status: verification || undefined,
        },
      );
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to load organizations'));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [page, appliedSearch, type, status, verification]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  useEffect(() => {
    setPage(1);
  }, [appliedSearch, type, status, verification]);

  const patchOrganization = async (org: AdminOrganization, patch: Record<string, any>, success: string) => {
    setBusyId(org.id);
    try {
      const updated = await apiPatch<AdminOrganization>(`/private/admin/organizations/${org.id}`, patch);
      setItems((current) => current.map((item) => (item.id === org.id ? { ...item, ...updated } : item)));
      toast.success(success);
    } catch (error) {
      toast.error(errorMessage(error, 'Update failed'));
    } finally {
      setBusyId(null);
    }
  };

  const openEdit = (org: AdminOrganization) => {
    setEditing(org);
    setForm({
      name: org.name,
      type: org.type,
      status: org.status,
      verification_status: org.verification_status,
      is_active: org.is_active,
      email: org.email || '',
      phone: org.phone || '',
      website: org.website || '',
      city: org.city || '',
      state: org.state || '',
      country: org.country || '',
      description: org.description || '',
    });
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!String(form.name || '').trim()) {
      toast.error('Organization name is required');
      return;
    }
    const editableFields = [
      'name', 'type', 'status', 'verification_status', 'is_active', 'email', 'phone',
      'website', 'city', 'state', 'country', 'description',
    ];
    const changes = Object.fromEntries(editableFields
      .filter((field) => {
        const before = (editing as any)[field] ?? '';
        const after = form[field] ?? '';
        return before !== after;
      })
      .map((field) => [field, field === 'email' || field === 'phone' || field === 'website'
        || field === 'city' || field === 'state' || field === 'country' || field === 'description'
        ? (form[field] || null)
        : field === 'is_active' ? !!form[field] : form[field]]));
    if (!Object.keys(changes).length) {
      setEditing(null);
      return;
    }
    setSaving(true);
    try {
      await apiPatch(`/private/admin/organizations/${editing.id}`, changes);
      toast.success('Organization updated');
      setEditing(null);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to update organization'));
    } finally {
      setSaving(false);
    }
  };

  const exportOrganizations = async () => {
    setExporting(true);
    try {
      const count = await downloadAdminCsv<AdminOrganization>({
        filename: `indnet-organizations-${new Date().toISOString().slice(0, 10)}.csv`,
        columns: [
          { label: 'Organization ID', value: (row) => row.id },
          { label: 'Name', value: (row) => row.name },
          { label: 'Type', value: (row) => row.type },
          { label: 'Status', value: (row) => row.status },
          { label: 'Verification', value: (row) => row.verification_status },
          { label: 'Email', value: (row) => row.email },
          { label: 'Phone', value: (row) => row.phone },
          { label: 'Website', value: (row) => row.website },
          { label: 'City', value: (row) => row.city },
          { label: 'State', value: (row) => row.state },
          { label: 'Country', value: (row) => row.country },
          { label: 'Members', value: (row) => row.member_count },
          { label: 'Created', value: (row) => row.created_at },
        ],
        fetchPage: (requestedPage, limit) => fetchAdminPage<AdminOrganization>(
          '/private/admin/organizations',
          {
            q: appliedSearch || undefined,
            type: type || undefined,
            status: status || undefined,
            verification_status: verification || undefined,
          },
          requestedPage,
          limit,
        ),
      });
      toast.success(`Exported ${count.toLocaleString()} organizations`);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not export organizations'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <AdminPageHeader
        title="Organizations"
        description="Verify, suspend and edit every tenant on the platform."
        action={<div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void exportOrganizations()} disabled={exporting} leftIcon={<Download className="h-3.5 w-3.5" />} className="!rounded-none">
            {exporting ? 'Exporting…' : 'Export CSV'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setRefreshKey((key) => key + 1)} leftIcon={<RefreshCw className="h-3.5 w-3.5" />} className="!rounded-none">
            Refresh
          </Button>
        </div>}
      />

      <div className="grid gap-2 border border-slate-200 bg-white p-3 md:grid-cols-[1fr_170px_170px_180px_auto]">
        <Input
          placeholder="Search name, email, city or country…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') setAppliedSearch(search.trim());
          }}
          leftIcon={<Search className="h-4 w-4" />}
          className="!py-2 !text-xs"
        />
        <select value={type} onChange={(event) => setType(event.target.value)} className={fieldClass}>
          <option value="">All types</option>
          {ORG_TYPES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select value={status} onChange={(event) => setStatus(event.target.value)} className={fieldClass}>
          <option value="">All statuses</option>
          {ORG_STATUSES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          value={verification}
          onChange={(event) => setVerification(event.target.value)}
          className={fieldClass}
        >
          <option value="">All verification</option>
          {VERIFICATION_STATUSES.map((value) => (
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
          icon={<Building2 className="h-8 w-8 text-slate-300" />}
          title="No organizations match these filters"
          description="Try clearing the search or verification filters."
        />
      ) : (
        <>
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                <th className="p-3 pl-4">Organization</th>
                <th className="p-3">Type</th>
                <th className="p-3">Members</th>
                <th className="p-3">Status</th>
                <th className="p-3">Verification</th>
                <th className="p-3">Location</th>
                <th className="p-3">Created</th>
                <th className="p-3 pr-4 text-right">Actions</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {items.map((org) => (
                  <tr key={org.id} className={`hover:bg-slate-50/60 ${org.is_active ? '' : 'bg-red-50/30'}`}>
                    <td className="p-3 pl-4">
                      <div className="flex items-center gap-2">
                        <div className={`relative flex h-8 w-8 shrink-0 items-center justify-center !rounded-none overflow-hidden text-[11px] font-black text-white border ${getAvatarGradient(org.name)}`}>
                          <span aria-hidden="true">{(org.name || '?').charAt(0).toUpperCase()}</span>
                          {org.logo_url && (
                            <img
                              src={getFullImageUrl(org.logo_url)}
                              alt={`${org.name} logo`}
                              className="absolute inset-0 h-full w-full object-contain bg-white"
                              onError={(event) => { event.currentTarget.remove(); }}
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/admin/organizations/view?id=${org.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block truncate font-bold text-slate-900 hover:text-blue-700"
                            title="Open complete company view in a new tab"
                          >
                            {org.name}
                          </Link>
                          <p className="truncate text-[10px] text-slate-400">{org.email || 'No email on record'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      <ToneChip tone={toneFor(org.type)}>{org.type}</ToneChip>
                    </td>
                    <td className="p-3 font-semibold tabular-nums text-slate-700">{org.member_count}</td>
                    <td className="p-3">
                      <StatusPill status={org.is_active ? org.status : 'suspended'} />
                    </td>
                    <td className="p-3">
                      <StatusPill status={org.verification_status} />
                    </td>
                    <td className="p-3 text-[11px] text-slate-500">
                      {[org.city, org.state, org.country].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td className="p-3 text-[11px] text-slate-500">{formatDate(org.created_at)}</td>
                    <td className="p-3 pr-4">
                      <div className="flex items-center justify-end gap-1">
                        {!readOnly && <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="!rounded-none !px-2 !py-1 !text-[10px]"
                          isLoading={busyId === org.id}
                          onClick={() =>
                            patchOrganization(
                              org,
                              {
                                verification_status:
                                  org.verification_status === 'verified' ? 'unverified' : 'verified',
                              },
                              org.verification_status === 'verified'
                                ? 'Verification removed'
                                : 'Organization verified',
                            )
                          }
                          title={org.verification_status === 'verified' ? 'Remove verification' : 'Verify organization'}
                        >
                          {org.verification_status === 'verified' ? (
                            <ShieldOff className="h-3 w-3" />
                          ) : (
                            <ShieldCheck className="h-3 w-3" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="!rounded-none !px-2 !py-1 !text-[10px]"
                          isLoading={busyId === org.id}
                          onClick={() =>
                            patchOrganization(
                              org,
                              org.is_active
                                ? { is_active: false, status: 'suspended' }
                                : { is_active: true, status: 'active' },
                              org.is_active ? 'Organization suspended' : 'Organization activated',
                            )
                          }
                          title={org.is_active ? 'Suspend organization' : 'Activate organization'}
                        >
                          <Power className="h-3 w-3" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="!rounded-none !px-2 !py-1 !text-[10px]"
                          onClick={() => openEdit(org)}
                          title="Edit organization"
                        >
                          <Pencil className="h-3 w-3" />
                        </Button>
                        </>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableShell>

          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <p className="text-[11px] font-semibold text-slate-500">
              Showing {items.length} of {total.toLocaleString('en-IN')} organizations
            </p>
            <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        </>
      )}

      <Modal
        isOpen={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `Edit ${editing.name}` : 'Edit organization'}
        size="lg"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-[11px] font-bold text-slate-600">
            Name
            <input
              className={`${fieldClass} mt-1`}
              value={form.name || ''}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Type
            <select
              className={`${fieldClass} mt-1`}
              value={form.type || ''}
              onChange={(event) => setForm({ ...form, type: event.target.value })}
            >
              {ORG_TYPES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Status
            <select
              className={`${fieldClass} mt-1`}
              value={form.status || ''}
              onChange={(event) => setForm({ ...form, status: event.target.value })}
            >
              {ORG_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Verification
            <select
              className={`${fieldClass} mt-1`}
              value={form.verification_status || ''}
              onChange={(event) => setForm({ ...form, verification_status: event.target.value })}
            >
              {VERIFICATION_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Email
            <input
              className={`${fieldClass} mt-1`}
              value={form.email || ''}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Phone
            <input
              className={`${fieldClass} mt-1`}
              value={form.phone || ''}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Website
            <input
              className={`${fieldClass} mt-1`}
              value={form.website || ''}
              onChange={(event) => setForm({ ...form, website: event.target.value })}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            City
            <input
              className={`${fieldClass} mt-1`}
              value={form.city || ''}
              onChange={(event) => setForm({ ...form, city: event.target.value })}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            State
            <input
              className={`${fieldClass} mt-1`}
              value={form.state || ''}
              onChange={(event) => setForm({ ...form, state: event.target.value })}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-600">
            Country
            <select
              className={`${fieldClass} mt-1`}
              value={form.country || ''}
              onChange={(event) => setForm({ ...form, country: event.target.value })}
            >
              <option value="">Select country</option>
              {form.country &&
                !COUNTRY_NAME_OPTIONS.some((option) => option.value === form.country) && (
                  <option value={form.country}>{form.country}</option>
                )}
              {COUNTRY_NAME_OPTIONS.map((option) => (
                <option key={`org-country-${option.value}`} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-600 sm:col-span-2">
            Description
            <textarea
              className={`${fieldClass} mt-1 min-h-[72px]`}
              value={form.description || ''}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600 sm:col-span-2">
            <input
              type="checkbox"
              checked={!!form.is_active}
              onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
            />
            Organization is active and can sign in
          </label>
        </div>
        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variant="outline" size="sm" className="!rounded-none" onClick={() => setEditing(null)}>
            Cancel
          </Button>
          <Button size="sm" className="!rounded-none" isLoading={saving} onClick={saveEdit}>
            Save changes
          </Button>
        </div>
      </Modal>
    </div>
  );
}
