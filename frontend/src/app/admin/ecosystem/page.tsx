'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  Building2,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Filter,
  Network,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { downloadAdminCsv, fetchAdminPage } from '@/lib/admin-csv';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal } from '@/components/ui/modal';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { canManageCustomerTeams } from '@/lib/admin-access';
import { REALTIME_CONNECTION_EVENT } from '@/lib/realtime';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatCard,
  StatusPill,
  ToneChip,
  errorMessage,
  formatDate,
} from '@/components/admin/admin-ui';

interface AdminConnection {
  id: string;
  status: string;
  sender_org_id: string;
  sender_org_name: string;
  sender_org_type?: string;
  sender_verification_status?: string;
  sender_city?: string | null;
  sender_state?: string | null;
  sender_country?: string | null;
  sender_logo_url?: string | null;
  receiver_org_id: string;
  receiver_org_name: string;
  receiver_org_type?: string;
  receiver_verification_status?: string;
  receiver_city?: string | null;
  receiver_state?: string | null;
  receiver_country?: string | null;
  receiver_logo_url?: string | null;
  created_at: string;
  updated_at: string;
}

interface ConnectionSummary {
  total: number;
  accepted: number;
  pending: number;
  rejected: number;
}

interface ConnectionDetailData {
  id: string;
  status: string;
  created_at: string;
  updated_at: string;
  sender: {
    id: string;
    name: string;
    type: string;
    verification_status: string;
    city: string | null;
    state: string | null;
    country: string | null;
    logo_url: string | null;
    is_active: boolean;
    member_count: number;
    product_count: number;
  };
  receiver: {
    id: string;
    name: string;
    type: string;
    verification_status: string;
    city: string | null;
    state: string | null;
    country: string | null;
    logo_url: string | null;
    is_active: boolean;
    member_count: number;
    product_count: number;
  };
  activity: {
    exchanged_inquiries: number;
    exchanged_orders?: number;
  };
  timeline?: Array<{
    id: string;
    action: string;
    actor_user_id: string | null;
    actor_name: string | null;
    metadata: Record<string, any> | null;
    created_at: string;
  }>;
}

const fieldClass =
  'w-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400';

const CONNECTION_STATUSES = ['pending', 'accepted', 'rejected'];

function OrgLink({ id, name }: { id: string; name: string }) {
  return (
    <Link
      href={`/admin/organizations/view?id=${id}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
    >
      <span className="truncate max-w-[180px]">{name}</span>
      <ExternalLink className="h-3 w-3 shrink-0 text-blue-500" />
    </Link>
  );
}

export default function AdminEcosystemPage() {
  const { user: currentUser } = useAuthStore();
  const readOnly = !canManageCustomerTeams(currentUser?.role);
  const [items, setItems] = useState<AdminConnection[]>([]);
  const [summary, setSummary] = useState<ConnectionSummary>({
    total: 0,
    accepted: 0,
    pending: 0,
    rejected: 0,
  });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [status, setStatus] = useState('');
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('status');
    if (requested && ['pending', 'accepted', 'rejected'].includes(requested)) setStatus(requested);
  }, []);
  const [refreshKey, setRefreshKey] = useState(0);

  // Selection & Bulk Actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Details Modal
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<ConnectionDetailData | null>(null);

  // Delete Confirm Modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [connectionToDelete, setConnectionToDelete] = useState<AdminConnection | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (appliedSearch) params.set('q', appliedSearch);
      if (status) params.set('status', status);
      const data = await apiGet<any>(`/private/admin/connections?${params.toString()}`);
      setItems(data.connections ?? []);
      setTotal(data.total ?? 0);
      setTotalPages(data.totalPages ?? 1);
      if (data.summary) {
        setSummary(data.summary);
      }
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load ecosystem connections'));
    } finally {
      setLoading(false);
    }
  }, [page, limit, appliedSearch, status]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  // Tenant-side actions (new request, accept, disconnect) are pushed live so
  // the moderation queue counts stay accurate without a manual refresh.
  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const handleConnectionUpdate = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => setRefreshKey((k) => k + 1), 300);
    };
    window.addEventListener(REALTIME_CONNECTION_EVENT, handleConnectionUpdate);
    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      window.removeEventListener(
        REALTIME_CONNECTION_EVENT,
        handleConnectionUpdate,
      );
    };
  }, []);

  // Handle single status update
  const decide = async (connectionId: string, next: string) => {
    setBusyId(connectionId);
    try {
      await apiPatch(`/private/admin/connections/${connectionId}`, { status: next });
      toast.success(`Connection status updated to ${next}`);
      if (detailData && detailData.id === connectionId) {
        setDetailData({ ...detailData, status: next });
      }
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update connection'));
    } finally {
      setBusyId(null);
    }
  };

  // Open Details Modal
  const openDetail = async (id: string) => {
    setDetailModalOpen(true);
    setDetailLoading(true);
    try {
      const data = await apiGet<ConnectionDetailData>(`/private/admin/connections/${id}`);
      setDetailData(data);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load connection details'));
      setDetailModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  // Handle single delete
  const confirmDelete = (connection: AdminConnection) => {
    setConnectionToDelete(connection);
    setDeleteModalOpen(true);
  };

  const executeDelete = async () => {
    if (!connectionToDelete) return;
    setDeleting(true);
    try {
      await apiDelete(`/private/admin/connections/${connectionToDelete.id}`);
      toast.success('Connection deleted successfully');
      setDeleteModalOpen(false);
      if (detailModalOpen && detailData?.id === connectionToDelete.id) {
        setDetailModalOpen(false);
      }
      setSelectedIds((prev) => prev.filter((id) => id !== connectionToDelete.id));
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete connection'));
    } finally {
      setDeleting(false);
    }
  };

  // Bulk actions
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(items.map((c) => c.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkStatus = async (next: string) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await apiPost<{ updated: number }>(`/private/admin/connections/bulk-status`, {
        ids: selectedIds,
        status: next,
      });
      toast.success(`Updated ${res.updated || selectedIds.length} connections to ${next}`);
      setSelectedIds([]);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update selected connections'));
    } finally {
      setBulkBusy(false);
    }
  };

  // Export every page that matches the current filters, not just the visible
  // slice. The CSV helper also neutralises formula-injection cells.
  const exportToCSV = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const count = await downloadAdminCsv<AdminConnection>({
        filename: `ecosystem_connections_${new Date().toISOString().slice(0, 10)}.csv`,
        columns: [
          { label: 'Connection ID', value: (c) => c.id },
          { label: 'Sender Org ID', value: (c) => c.sender_org_id },
          { label: 'Sender Org Name', value: (c) => c.sender_org_name },
          { label: 'Sender Type', value: (c) => c.sender_org_type },
          { label: 'Sender Country', value: (c) => c.sender_country },
          { label: 'Receiver Org ID', value: (c) => c.receiver_org_id },
          { label: 'Receiver Org Name', value: (c) => c.receiver_org_name },
          { label: 'Receiver Type', value: (c) => c.receiver_org_type },
          { label: 'Receiver Country', value: (c) => c.receiver_country },
          { label: 'Status', value: (c) => c.status },
          { label: 'Created At', value: (c) => c.created_at },
          { label: 'Updated At', value: (c) => c.updated_at },
        ],
        fetchPage: (requestedPage, pageLimit) =>
          fetchAdminPage<AdminConnection>(
            '/private/admin/connections',
            {
              q: appliedSearch || undefined,
              status: status || undefined,
            },
            requestedPage,
            pageLimit,
            'connections',
          ),
      });
      toast.success(`Exported ${count.toLocaleString()} connections`);
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to export connections'));
    } finally {
      setExporting(false);
    }
  };

  const copyToClipboard = (text: string, label = 'Copied') => {
    if (typeof navigator !== 'undefined') {
      navigator.clipboard.writeText(text);
      toast.success(`${label} copied to clipboard`);
    }
  };

  const activePercent =
    summary.total > 0 ? Math.round((summary.accepted / summary.total) * 100) : 0;

  return (
    <div className="space-y-4">
      <Toaster position="top-right" richColors />

      {/* Header */}
      <AdminPageHeader
        title="Ecosystem Network"
        description={`${(summary.total || total).toLocaleString('en-IN')} organisation-to-organisation connections. Moderate pending links, inspect partnership dossiers, and manage platform collaboration.`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="!rounded-none"
              onClick={() => void exportToCSV()}
              disabled={exporting}
              title="Export all matching connections to CSV"
            >
              <Download className="mr-1 h-3.5 w-3.5" /> {exporting ? 'Exporting…' : 'Export CSV'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="!rounded-none"
              onClick={() => setRefreshKey((k) => k + 1)}
            >
              <RefreshCw className="mr-1 h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        }
      />

      {/* Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Total Connections"
          value={summary.total || total}
          hint="All B2B pairs"
          tone="blue"
          icon={<Network className="h-5 w-5" />}
        />
        <StatCard
          label="Active Network"
          value={summary.accepted}
          hint={`${activePercent}% of network`}
          tone="emerald"
          icon={<Check className="h-5 w-5" />}
        />
        <div
          onClick={() => {
            setStatus('pending');
            setPage(1);
          }}
          className="cursor-pointer transition-opacity hover:opacity-90"
        >
          <StatCard
            label="Pending Review"
            value={summary.pending}
            hint={summary.pending > 0 ? 'Requires moderation' : 'Up to date'}
            tone="amber"
            icon={<Clock className="h-5 w-5" />}
          />
        </div>
        <StatCard
          label="Rejected / Revoked"
          value={summary.rejected}
          hint="Blocked pairs"
          tone="rose"
          icon={<XCircle className="h-5 w-5" />}
        />
      </div>

      {/* Quick Status Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => {
            setStatus('');
            setPage(1);
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors ${
            status === ''
              ? 'border-b-2 border-slate-900 text-slate-900 bg-slate-100/70 font-bold'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <span>All Connections</span>
          <span className="rounded-full bg-slate-200 px-1.5 py-0.2 text-[10px] text-slate-700">
            {summary.total}
          </span>
        </button>
        <button
          onClick={() => {
            setStatus('pending');
            setPage(1);
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors ${
            status === 'pending'
              ? 'border-b-2 border-amber-600 text-amber-900 bg-amber-50 font-bold'
              : 'text-slate-600 hover:text-amber-800 hover:bg-amber-50/50'
          }`}
        >
          <span className="relative flex h-2 w-2">
            {summary.pending > 0 && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75"></span>
            )}
            <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-500"></span>
          </span>
          <span>Pending Review</span>
          <span className="rounded-full bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-800">
            {summary.pending}
          </span>
        </button>
        <button
          onClick={() => {
            setStatus('accepted');
            setPage(1);
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors ${
            status === 'accepted'
              ? 'border-b-2 border-emerald-600 text-emerald-900 bg-emerald-50 font-bold'
              : 'text-slate-600 hover:text-emerald-800 hover:bg-emerald-50/50'
          }`}
        >
          <span>Active Connections</span>
          <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 text-[10px] font-bold text-emerald-800">
            {summary.accepted}
          </span>
        </button>
        <button
          onClick={() => {
            setStatus('rejected');
            setPage(1);
          }}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors ${
            status === 'rejected'
              ? 'border-b-2 border-rose-600 text-rose-900 bg-rose-50 font-bold'
              : 'text-slate-600 hover:text-rose-800 hover:bg-rose-50/50'
          }`}
        >
          <span>Rejected / Revoked</span>
          <span className="rounded-full bg-rose-100 px-1.5 py-0.2 text-[10px] font-bold text-rose-800">
            {summary.rejected}
          </span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border border-slate-200 bg-white p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            className={`${fieldClass} pl-8 pr-7`}
            placeholder="Search by company name, UUID, city, country…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setAppliedSearch(search.trim());
                setPage(1);
              }
            }}
          />
          {search && (
            <button
              onClick={() => {
                setSearch('');
                setAppliedSearch('');
                setPage(1);
              }}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <select
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
          className={`${fieldClass} max-w-[160px]`}
        >
          <option value="">All statuses</option>
          {CONNECTION_STATUSES.map((value) => (
            <option key={value} value={value}>
              {value.charAt(0).toUpperCase() + value.slice(1)}
            </option>
          ))}
        </select>
        <select
          value={limit}
          onChange={(event) => {
            setLimit(Number(event.target.value));
            setPage(1);
          }}
          className={`${fieldClass} max-w-[120px]`}
        >
          <option value={10}>10 / page</option>
          <option value={25}>25 / page</option>
          <option value={50}>50 / page</option>
          <option value={100}>100 / page</option>
        </select>
        <Button
          size="sm"
          className="!rounded-none"
          onClick={() => {
            setAppliedSearch(search.trim());
            setPage(1);
          }}
        >
          <Filter className="mr-1 h-3.5 w-3.5" /> Filter
        </Button>
        {(appliedSearch || status) && (
          <Button
            size="sm"
            variant="outline"
            className="!rounded-none"
            onClick={() => {
              setSearch('');
              setAppliedSearch('');
              setStatus('');
              setPage(1);
            }}
          >
            Clear
          </Button>
        )}
      </div>

      {/* Bulk Action Banner */}
      {!readOnly && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
          <div className="flex items-center gap-2">
            <CheckCheck className="h-4 w-4 text-blue-700" />
            <span className="font-bold">{selectedIds.length}</span>
            <span>connection{selectedIds.length > 1 ? 's' : ''} selected</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="!rounded-none border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50"
              isLoading={bulkBusy}
              onClick={() => handleBulkStatus('accepted')}
            >
              <Check className="mr-1 h-3.5 w-3.5" /> Bulk Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="!rounded-none border-rose-300 bg-white text-rose-800 hover:bg-rose-50"
              isLoading={bulkBusy}
              onClick={() => handleBulkStatus('rejected')}
            >
              <X className="mr-1 h-3.5 w-3.5" /> Bulk Reject
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="!rounded-none text-slate-600 hover:text-slate-900"
              onClick={() => setSelectedIds([])}
            >
              Deselect All
            </Button>
          </div>
        </div>
      )}

      {/* Table Content */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} variant="card" className="h-16" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Network className="h-8 w-8 text-slate-300" />}
          title="No connections match these filters"
          description="Organisation pairing requests across the B2B network appear here. Try adjusting your search query or status filter."
        />
      ) : (
        <>
          <AdminTableShell>
            <table className="w-full text-left text-xs">
              <AdminTableHead>
                {!readOnly && (
                  <th className="w-8 p-3 pl-4">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === items.length && items.length > 0}
                      onChange={(e) => handleSelectAll(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                  </th>
                )}
                <th className="p-3 pl-3">Sender (From)</th>
                <th className="w-10 p-3 text-center"></th>
                <th className="p-3">Receiver (To)</th>
                <th className="p-3">Status</th>
                <th className="p-3">Requested</th>
                <th className="p-3">Last Update</th>
                <th className="p-3 pr-4 text-right">Actions</th>
              </AdminTableHead>
              <tbody className="divide-y divide-slate-100">
                {items.map((c) => {
                  const isSelected = selectedIds.includes(c.id);
                  return (
                    <tr
                      key={c.id}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isSelected ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      {!readOnly && (
                        <td className="p-3 pl-4">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelect(c.id)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                        </td>
                      )}
                      <td className="p-3 pl-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <OrgLink id={c.sender_org_id} name={c.sender_org_name} />
                            {c.sender_verification_status === 'verified' && (
                              <span title="Verified Organisation">
                                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                            {c.sender_org_type && (
                              <ToneChip tone="blue" className="text-[9px] py-0">
                                {c.sender_org_type}
                              </ToneChip>
                            )}
                            {(c.sender_city || c.sender_country) && (
                              <span>
                                {[c.sender_city, c.sender_country].filter(Boolean).join(', ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-center">
                        <ArrowLeftRight className="h-4 w-4 text-slate-400 mx-auto" />
                      </td>
                      <td className="p-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <OrgLink id={c.receiver_org_id} name={c.receiver_org_name} />
                            {c.receiver_verification_status === 'verified' && (
                              <span title="Verified Organisation">
                                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-[10px] text-slate-500">
                            {c.receiver_org_type && (
                              <ToneChip tone="indigo" className="text-[9px] py-0">
                                {c.receiver_org_type}
                              </ToneChip>
                            )}
                            {(c.receiver_city || c.receiver_country) && (
                              <span>
                                {[c.receiver_city, c.receiver_country].filter(Boolean).join(', ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <StatusPill status={c.status} />
                      </td>
                      <td className="p-3 text-slate-500 tabular-nums">
                        {formatDate(c.created_at)}
                      </td>
                      <td className="p-3 text-slate-500 tabular-nums">
                        {formatDate(c.updated_at)}
                      </td>
                      <td className="p-3 pr-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Inspect Details Button */}
                          <Button
                            size="sm"
                            variant="outline"
                            title="Inspect Connection Dossier"
                            className="!rounded-none h-7 w-7 p-0 text-slate-600 hover:bg-slate-100"
                            onClick={() => openDetail(c.id)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>

                          {readOnly ? (
                            <span className="text-[10px] text-slate-400 ml-1">Read only</span>
                          ) : c.status === 'pending' ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                title="Approve connection"
                                className="!rounded-none border-emerald-200 text-emerald-700 hover:bg-emerald-50 h-7 px-2"
                                isLoading={busyId === c.id}
                                onClick={() => decide(c.id, 'accepted')}
                              >
                                <Check className="h-3.5 w-3.5 mr-1" /> Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                title="Reject connection"
                                className="!rounded-none border-rose-200 text-rose-700 hover:bg-rose-50 h-7 px-2"
                                isLoading={busyId === c.id}
                                onClick={() => decide(c.id, 'rejected')}
                              >
                                <X className="h-3.5 w-3.5 mr-1" /> Reject
                              </Button>
                            </>
                          ) : c.status === 'accepted' ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="!rounded-none text-slate-600 hover:bg-slate-50 h-7 px-2"
                                isLoading={busyId === c.id}
                                onClick={() => decide(c.id, 'pending')}
                                title="Reopen to pending state"
                              >
                                Reopen
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="!rounded-none border-rose-200 text-rose-700 hover:bg-rose-50 h-7 px-2"
                                isLoading={busyId === c.id}
                                onClick={() => decide(c.id, 'rejected')}
                                title="Revoke accepted partnership"
                              >
                                Revoke
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="!rounded-none border-emerald-200 text-emerald-700 hover:bg-emerald-50 h-7 px-2"
                                isLoading={busyId === c.id}
                                onClick={() => decide(c.id, 'accepted')}
                                title="Approve connection"
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="!rounded-none text-slate-600 hover:bg-slate-50 h-7 px-2"
                                isLoading={busyId === c.id}
                                onClick={() => decide(c.id, 'pending')}
                                title="Reopen to pending state"
                              >
                                Reopen
                              </Button>
                            </>
                          )}

                          {/* Delete Button */}
                          {!readOnly && (
                            <Button
                              size="sm"
                              variant="ghost"
                              title="Delete connection"
                              className="!rounded-none h-7 w-7 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50 ml-1"
                              onClick={() => confirmDelete(c)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </AdminTableShell>

          {/* Pagination bar */}
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-semibold tabular-nums">
              Page {page} of {totalPages} · {total.toLocaleString('en-IN')} connections
            </span>
            <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
          </div>
        </>
      )}

      {/* Connection Dossier Modal */}
      <Modal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title="Ecosystem Partnership Dossier"
        size="xl"
      >
        {detailLoading ? (
          <div className="space-y-4 p-4">
            <Skeleton variant="card" className="h-28" />
            <Skeleton variant="card" className="h-28" />
          </div>
        ) : detailData ? (
          <div className="space-y-4">
            {/* Top metadata badge */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <StatusPill status={detailData.status} />
                <span className="text-[11px] text-slate-400 font-mono">ID: {detailData.id}</span>
                <button
                  onClick={() => copyToClipboard(detailData.id, 'Connection ID')}
                  className="text-slate-400 hover:text-slate-700"
                  title="Copy ID"
                >
                  <Copy className="h-3 w-3" />
                </button>
              </div>
              <div className="text-[11px] text-slate-500">
                Requested: <span className="font-semibold">{formatDate(detailData.created_at)}</span> ·
                Updated: <span className="font-semibold">{formatDate(detailData.updated_at)}</span>
              </div>
            </div>

            {/* Relationship Overview */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {/* Sender Card */}
              <div className="border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Building2 className="h-4 w-4 text-blue-600" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Sender Organization
                    </span>
                  </div>
                  <Link
                    href={`/admin/organizations/view?id=${detailData.sender.id}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                  >
                    View Dossier <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-slate-900">{detailData.sender.name}</h4>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <ToneChip tone="blue">{detailData.sender.type || 'Company'}</ToneChip>
                    <StatusPill status={detailData.sender.verification_status} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] border-t border-slate-100 pt-2">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Location</span>
                    <span className="font-medium text-slate-700">
                      {[detailData.sender.city, detailData.sender.country].filter(Boolean).join(', ') || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Team Size</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {detailData.sender.member_count} members
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Catalog</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {detailData.sender.product_count} products
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Account Status</span>
                    <span className="font-semibold text-slate-900">
                      {detailData.sender.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Receiver Card */}
              <div className="border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Building2 className="h-4 w-4 text-indigo-600" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Receiver Organization
                    </span>
                  </div>
                  <Link
                    href={`/admin/organizations/view?id=${detailData.receiver.id}`}
                    target="_blank"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                  >
                    View Dossier <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-slate-900">{detailData.receiver.name}</h4>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <ToneChip tone="indigo">{detailData.receiver.type || 'Company'}</ToneChip>
                    <StatusPill status={detailData.receiver.verification_status} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] border-t border-slate-100 pt-2">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Location</span>
                    <span className="font-medium text-slate-700">
                      {[detailData.receiver.city, detailData.receiver.country].filter(Boolean).join(', ') || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Team Size</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {detailData.receiver.member_count} members
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Catalog</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {detailData.receiver.product_count} products
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Account Status</span>
                    <span className="font-semibold text-slate-900">
                      {detailData.receiver.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Interaction Stats */}
            <div className="border border-slate-200 bg-slate-50/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <span className="font-bold text-slate-800">Direct Inquiries: </span>
                    <span className="font-black text-blue-700 tabular-nums">
                      {detailData.activity.exchanged_inquiries}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-800">Purchase Orders: </span>
                    <span className="font-black text-emerald-700 tabular-nums">
                      {detailData.activity.exchanged_orders ?? 0}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] text-slate-500">
                  {detailData.status === 'accepted'
                    ? 'Connected partners have access to mutual contact directories and messaging.'
                    : 'Partnership is pending or inactive; direct directory details remain protected.'}
                </span>
              </div>
            </div>

            {/* Moderation timeline */}
            {detailData.timeline && detailData.timeline.length > 0 && (
              <div className="border border-slate-200 bg-white">
                <div className="flex items-center gap-1.5 border-b border-slate-100 px-3 py-2">
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    Connection timeline
                  </span>
                  <span className="text-[10px] text-slate-400">
                    ({detailData.timeline.length})
                  </span>
                </div>
                <ul className="divide-y divide-slate-100">
                  {detailData.timeline.map((event) => (
                    <li
                      key={event.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800">
                          {event.action
                            .replace(/[._]/g, ' ')
                            .replace(/\b\w/g, (char) => char.toUpperCase())}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {event.actor_name || 'System'} ·{' '}
                          {formatDate(event.created_at)}
                        </p>
                      </div>
                      {event.metadata?.status && (
                        <StatusPill status={String(event.metadata.status)} />
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Modal Actions */}
            {!readOnly && (
              <div className="flex items-center justify-between border-t border-slate-200 pt-3">
                <Button
                  size="sm"
                  variant="outline"
                  className="!rounded-none border-rose-300 text-rose-700 hover:bg-rose-50"
                  onClick={() => {
                    setConnectionToDelete({
                      id: detailData.id,
                      status: detailData.status,
                      sender_org_id: detailData.sender.id,
                      sender_org_name: detailData.sender.name,
                      receiver_org_id: detailData.receiver.id,
                      receiver_org_name: detailData.receiver.name,
                      created_at: detailData.created_at,
                      updated_at: detailData.updated_at,
                    });
                    setDeleteModalOpen(true);
                  }}
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete Connection
                </Button>

                <div className="flex items-center gap-2">
                  {detailData.status !== 'accepted' && (
                    <Button
                      size="sm"
                      className="!rounded-none bg-emerald-600 hover:bg-emerald-700 text-white"
                      isLoading={busyId === detailData.id}
                      onClick={() => decide(detailData.id, 'accepted')}
                    >
                      <Check className="mr-1 h-3.5 w-3.5" /> Approve Link
                    </Button>
                  )}
                  {detailData.status !== 'rejected' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="!rounded-none border-rose-300 text-rose-700 hover:bg-rose-50"
                      isLoading={busyId === detailData.id}
                      onClick={() => decide(detailData.id, 'rejected')}
                    >
                      <X className="mr-1 h-3.5 w-3.5" /> Reject Link
                    </Button>
                  )}
                  {detailData.status !== 'pending' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="!rounded-none text-slate-700"
                      isLoading={busyId === detailData.id}
                      onClick={() => decide(detailData.id, 'pending')}
                    >
                      Reopen
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Confirm Ecosystem Disconnection"
        size="md"
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-700 leading-relaxed">
            Are you sure you want to permanently delete the connection between{' '}
            <strong className="text-slate-900">{connectionToDelete?.sender_org_name}</strong> and{' '}
            <strong className="text-slate-900">{connectionToDelete?.receiver_org_name}</strong>?
          </p>
          <div className="rounded border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-800">
            This action deletes the ecosystem link immediately. Both companies will lose access to
            each other’s representative contacts and direct partner collaboration until a fresh request
            is sent and accepted.
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button
              size="sm"
              variant="outline"
              className="!rounded-none"
              onClick={() => setDeleteModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className="!rounded-none bg-rose-600 hover:bg-rose-700 text-white"
              isLoading={deleting}
              onClick={executeDelete}
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete Connection
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
