'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Search,
  RefreshCw,
  Plus,
  Edit,
  CheckCircle,
  Clock,
  AlertCircle,
  FileText,
  User,
  Send,
  ThumbsUp,
  XCircle,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Modal, ModalBody, ModalHeader } from '@/components/ui/modal';
import { SkeletonTable } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { ColumnDef, flexRender, getCoreRowModel, getPaginationRowModel, useReactTable } from '@tanstack/react-table';

// ---------------------------------------------------------------- types

const REQUISITION_STATUSES = ['draft', 'submitted', 'approved', 'rejected', 'cancelled', 'converted'] as const;
type RequisitionStatus = (typeof REQUISITION_STATUSES)[number];

const PRIORITY_LEVELS = ['low', 'medium', 'high', 'critical'] as const;
type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

interface Requisition {
  id: string;
  requisition_number: string;
  title: string;
  description?: string | null;
  status: RequisitionStatus;
  priority: PriorityLevel;
  requested_by?: string | null;
  requested_by_name?: string | null;
  department?: string | null;
  total_amount: number;
  currency: string;
  items_count: number;
  created_at: string;
  updated_at: string;
}

interface RequisitionItem {
  id: string;
  requisition_id: string;
  product_name: string;
  sku?: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
  status: string;
}

// ---------------------------------------------------------------- constants

const STATUS_COLORS: Record<RequisitionStatus, 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline'> = {
  draft: 'outline',
  submitted: 'outline',
  approved: 'success',
  rejected: 'destructive',
  cancelled: 'destructive',
  converted: 'primary',
};

const PRIORITY_COLORS: Record<PriorityLevel, 'default' | 'secondary' | 'warning' | 'destructive' | 'outline'> = {
  low: 'outline',
  medium: 'secondary',
  high: 'warning',
  critical: 'destructive',
};

const num = (value: unknown): number => Number(value) || 0;

const money = (value: unknown, currency = 'INR'): string => {
  const amount = num(value);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString('en-IN')}`;
  }
};

const dateLabel = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ---------------------------------------------------------------- page

export default function RequisitionsPage() {
  const [summary, setSummary] = useState<{
    total_requisitions: number;
    pending_approvals: number;
    approved: number;
    total_amount: number;
  } | null>(null);
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingRequisition, setEditingRequisition] = useState<Requisition | null>(null);
  const [requisitionForm, setRequisitionForm] = useState({
    title: '',
    description: '',
    priority: 'medium' as PriorityLevel,
    department: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const [summaryRes, reqsRes] = await Promise.all([
        apiGet<{
          total_requisitions: number;
          pending_approvals: number;
          approved: number;
          total_amount: number;
        }>('/private/requisitions/summary'),
        apiGet<Requisition[]>('/private/requisitions'),
      ]);
      setSummary(summaryRes || null);
      setRequisitions(Array.isArray(reqsRes) ? reqsRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load requisition data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Form handling
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingRequisition) {
        await apiPatch(`/private/requisitions/${editingRequisition.id}`, requisitionForm);
        toast.success('Requisition updated successfully');
      } else {
        await apiPost('/private/requisitions', requisitionForm);
        toast.success('Requisition created successfully');
      }
      setEditModalOpen(false);
      setEditingRequisition(null);
      setRequisitionForm({ title: '', description: '', priority: 'medium', department: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not save requisition'));
    }
  };

  const openEditModal = (requisition?: Requisition) => {
    if (requisition) {
      setEditingRequisition(requisition);
      setRequisitionForm({
        title: requisition.title,
        description: requisition.description || '',
        priority: requisition.priority,
        department: requisition.department || '',
      });
    } else {
      setEditingRequisition(null);
      setRequisitionForm({ title: '', description: '', priority: 'medium', department: '' });
    }
    setEditModalOpen(true);
  };

  // Filtered data
  const filteredRequisitions = useMemo(() => {
    return requisitions.filter(r => {
      const matchesSearch = r.requisition_number.toLowerCase().includes(search.toLowerCase()) ||
                           r.title.toLowerCase().includes(search.toLowerCase()) ||
                           (r.requested_by_name && r.requested_by_name.toLowerCase().includes(search.toLowerCase()));
      const matchesStatus = !statusFilter || r.status === statusFilter;
      const matchesPriority = !priorityFilter || r.priority === priorityFilter;
      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [requisitions, search, statusFilter, priorityFilter]);

  // Columns
  const columns: ColumnDef<Requisition>[] = useMemo(() => [
    {
      accessorKey: 'requisition_number',
      header: 'Req #',
      cell: ({ getValue }) => (
        <span className="font-mono text-xs text-slate-600">{getValue<string>()}</span>
      ),
    },
    {
      accessorKey: 'title',
      header: 'Title',
      cell: ({ getValue }) => <span className="font-medium text-slate-900">{getValue<string>()}</span>,
    },
    {
      accessorKey: 'priority',
      header: 'Priority',
      cell: ({ getValue }) => {
        const priority = getValue<PriorityLevel>();
        return (
          <Badge
            variant={PRIORITY_COLORS[priority] || 'outline'}
            className="capitalize"
          >
            {priority}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ getValue }) => {
        const status = getValue<RequisitionStatus>();
        const Icon = status === 'approved' ? ThumbsUp : status === 'rejected' ? XCircle : status === 'cancelled' ? AlertCircle : Clock;
        return (
          <Badge
            variant={STATUS_COLORS[status] || 'outline'}
            className="capitalize"
          >
            <Icon className="h-3 w-3 mr-1" />
            {status.replace('_', ' ')}
          </Badge>
        );
      },
    },
    {
      accessorKey: 'requested_by_name',
      header: 'Requested By',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{getValue<string | null>() || '-'}</span>,
    },
    {
      accessorKey: 'total_amount',
      header: 'Amount',
      cell: ({ getValue }) => (
        <span className="font-medium text-slate-900">
          {money(getValue<number>())}
        </span>
      ),
    },
    {
      accessorKey: 'created_at',
      header: 'Created',
      cell: ({ getValue }) => <span className="text-slate-500 text-sm">{dateLabel(getValue<string>())}</span>,
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => openEditModal(row.original)}>
            <Edit className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ], []);

  const table = useReactTable({
    data: filteredRequisitions,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  // Loading state
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">Requisitions</h1>
        </div>
        <SkeletonTable rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Requisitions</h1>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Requisitions', value: summary?.total_requisitions ?? 0, icon: ClipboardList },
          { label: 'Pending Approvals', value: summary?.pending_approvals ?? 0, icon: Send },
          { label: 'Approved', value: summary?.approved ?? 0, icon: ThumbsUp },
          { label: 'Total Amount', value: summary?.total_amount ?? 0, icon: FileText },
        ].map((kpi) => (
          <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {kpi.label}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
              {typeof kpi.value === 'number' && kpi.label === 'Total Amount' ? money(kpi.value) : kpi.value}
            </p>
          </Card>
        ))}
      </div>

      <div className="flex gap-3">
        <div className="flex-1 min-w-64">
          <Input
            placeholder="Search by requisition number, title, or requester..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <Select
          placeholder="Filter by status..."
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          {(['draft', 'submitted', 'approved', 'rejected', 'cancelled', 'converted'] as RequisitionStatus[]).map(status => (
            <option key={status} value={status}>
              {status.replace('_', ' ').charAt(0).toUpperCase() + status.replace('_', ' ').slice(1)}
            </option>
          ))}
        </Select>
        <Select
          placeholder="Filter by priority..."
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
        >
          <option value="">All Priorities</option>
          {(['low', 'medium', 'high', 'critical'] as PriorityLevel[]).map(priority => (
            <option key={priority} value={priority}>
              {priority.charAt(0).toUpperCase() + priority.slice(1)}
            </option>
          ))}
        </Select>
        <Button onClick={() => openEditModal()}>
          <Plus className="h-4 w-4 mr-2" />
          New Requisition
        </Button>
      </div>

      <Card className="!rounded-none border-slate-200 bg-white shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-3 py-2 text-left">Req #</th>
                <th className="px-3 py-2 text-left">Title</th>
                <th className="px-3 py-2 text-left">Priority</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Requested By</th>
                <th className="px-3 py-2 text-left">Amount</th>
                <th className="px-3 py-2 text-left">Created</th>
                <th className="px-3 py-2 text-left"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRequisitions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-4 text-center text-slate-500">
                    No requisitions found
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-3 py-2">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit Modal */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => {
          setEditModalOpen(false);
          setEditingRequisition(null);
        }}
        title={editingRequisition ? 'Edit Requisition' : 'New Requisition'}
        size="lg"
      >
        <form onSubmit={handleFormSubmit}>
          <ModalHeader>{editingRequisition ? 'Edit Requisition' : 'New Requisition'}</ModalHeader>
          <ModalBody>
            <div className="space-y-3">
              <Input
                label="Title"
                name="title"
                value={requisitionForm.title}
                onChange={(e) => setRequisitionForm({ ...requisitionForm, title: e.target.value })}
                required
                placeholder="Requisition title"
              />
              <Input
                label="Description"
                name="description"
                value={requisitionForm.description}
                onChange={(e) => setRequisitionForm({ ...requisitionForm, description: e.target.value })}
                multiline
                rows={3}
                placeholder="Brief description of requirements"
              />
              <Input
                label="Department"
                name="department"
                value={requisitionForm.department}
                onChange={(e) => setRequisitionForm({ ...requisitionForm, department: e.target.value })}
                placeholder="Department name"
              />
              <Select
                label="Priority"
                value={requisitionForm.priority}
                onChange={(e) => setRequisitionForm({ ...requisitionForm, priority: e.target.value as PriorityLevel })}
              >
                {(['low', 'medium', 'high', 'critical'] as PriorityLevel[]).map(priority => (
                  <option key={priority} value={priority}>
                    {priority.charAt(0).toUpperCase() + priority.slice(1)}
                  </option>
                ))}
              </Select>
            </div>
          </ModalBody>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setEditModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingRequisition ? 'Update Requisition' : 'Create Requisition'}
            </Button>
          </div>
        </form>
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}