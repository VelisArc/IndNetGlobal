'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit3,
  FileText,
  Plus,
  ShieldAlert,
  Trash2,
  User,
  Users,
} from '@/components/icons/lucide-fallback';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Toaster, toast } from 'sonner';
import { cn } from '@/lib/utils';

interface Contract {
  id: string;
  contract_number: string;
  title: string;
  type: string | null;
  status: string;
  value: number | string;
  currency: string;
  starts_at?: string | null;
  expires_at?: string | null;
  meta?: Record<string, string | number | boolean | undefined>;
  created_at: string;
}

interface Summary {
  total: number;
  active: number;
  draft: number;
  expired: number;
  terminated: number;
  total_value_by_currency: Array<{ currency: string; total: number }>;
  expiring_soon: number;
}

const STATUSES = ['draft', 'active', 'expired', 'terminated', 'renewed'];
const TYPES = ['supplier', 'customer', 'service', 'partnership', 'nda', 'other'];

export default function ContractsPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [openCreate, setOpenCreate] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [openDelete, setOpenDelete] = useState(false);
  const [selected, setSelected] = useState<Contract | null>(null);
  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const statusColor: Record<string, string> = {
    draft: 'bg-gray-100 text-gray-700 border-gray-200',
    under_review: 'bg-blue-100 text-blue-700 border-blue-200',
    active: 'bg-green-100 text-green-700 border-green-200',
    expired: 'bg-red-100 text-red-700 border-red-200',
    terminated: 'bg-orange-100 text-orange-700 border-orange-200',
    renewed: 'bg-purple-100 text-purple-700 border-purple-200',
    suspended: 'bg-gray-100 text-gray-700 border-gray-200',
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, listRes] = await Promise.all([
        apiGet<Summary>('/private/contracts/summary'),
        apiGet<{ items: Contract[]; total: number }>('/private/contracts', {
          params: { page, limit, q, ...(statusFilter ? { status: statusFilter } : {}), ...(typeFilter ? { type: typeFilter } : {}) },
        }),
      ]);
      setSummary(sumRes);
      setContracts(listRes.items);
      setTotal(listRes.total);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load contracts');
    } finally {
      setLoading(false);
    }
  }, [page, limit, q, statusFilter, typeFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreating(true);
    try {
      const formEl = e.currentTarget;
      const form = new FormData(formEl);
      const body: any = {
        title: form.get('title'),
        type: form.get('type') || undefined,
        party_name: form.get('party_name') || undefined,
        party_type: form.get('party_type') || undefined,
        starts_at: form.get('effective_date') || undefined,
        expires_at: form.get('expiry_date') || undefined,
        value: form.get('value') ? Number(form.get('value')) : 0,
        currency: form.get('currency') || 'INR',
        description: form.get('terms_and_conditions') || '',
        auto_renew: form.get('auto_renew') === 'true',
        notice_period_days: form.get('notice_period_days') ? Number(form.get('notice_period_days')) : 30,
        renewal_alert_days: form.get('renewal_alert_days') ? Number(form.get('renewal_alert_days')) : 14,
        terms_and_conditions: form.get('terms_and_conditions') || '',
        internal_notes: form.get('internal_notes') || '',
      };
      await apiPost<Contract>('/private/contracts', body);
      setOpenCreate(false);
      formEl.reset();
      toast.success('Contract created');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create contract');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setUpdating(true);
    try {
      const formEl = e.currentTarget;
      const form = new FormData(formEl);
      const body: any = {};
      if (form.get('title')) body.title = form.get('title');
      if (form.get('expiry_date')) body.expires_at = form.get('expiry_date');
      if (form.get('value')) body.value = Number(form.get('value'));
      if (form.get('currency')) body.currency = form.get('currency');
      body.internal_notes = form.get('internal_notes') || '';
      body.party_name = form.get('party_name') || '';
      body.party_type = form.get('party_type') || '';
      await apiPatch<Contract>(`/private/contracts/${selected!.id}`, body);
      setOpenEdit(false);
      formEl.reset();
      toast.success('Contract updated');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update contract');
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await apiDelete(`/private/contracts/${selected!.id}`);
      setOpenDelete(false);
      toast.success('Contract deleted');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to delete contract');
    } finally {
      setDeleting(false);
    }
  };

  const handleStatusAction = async (contract: Contract, action: 'activate' | 'terminate') => {
    try {
      await apiPost(`/private/contracts/${contract.id}/${action}`, {});
      toast.success(action === 'activate' ? 'Contract activated' : 'Contract terminated');
      await fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || `Failed to ${action} contract`);
    }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Contract Lifecycle Management</h1>
          <p className="text-muted-foreground">Manage contracts, clauses, renewals, amendments and obligations.</p>
        </div>
        <Button onClick={() => setOpenCreate(true)} className="lg:ml-auto">
          <Plus className="mr-2 h-4 w-4" /> New Contract
        </Button>
      </div>

      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <Card.Header className="flex flex-row items-center justify-between py-4">
              <Card.Title className="text-sm font-medium">Total Contracts</Card.Title>
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
            </Card.Header>
            <Card.Content>
              <div className="text-2xl font-bold">{summary.total}</div>
              <p className="text-xs text-muted-foreground">All contract records</p>
            </Card.Content>
          </Card>
          <Card>
            <Card.Header className="flex flex-row items-center justify-between py-4">
              <Card.Title className="text-sm font-medium">Active Contract Value</Card.Title>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </Card.Header>
            <Card.Content>
              <div className="space-y-1 text-lg font-bold">
                {summary.total_value_by_currency.length ? summary.total_value_by_currency.map((amount) => (
                  <div key={amount.currency}>{amount.currency} {Number(amount.total || 0).toLocaleString()}</div>
                )) : <div>—</div>}
              </div>
              <p className="text-xs text-muted-foreground">Total value of active contracts</p>
            </Card.Content>
          </Card>
          <Card>
            <Card.Header className="flex flex-row items-center justify-between py-4">
              <Card.Title className="text-sm font-medium">Expiring in 45 Days</Card.Title>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </Card.Header>
            <Card.Content>
              <div className="text-2xl font-bold text-orange-600">{summary.expiring_soon}</div>
              <p className="text-xs text-muted-foreground">Contracts needing renewal attention</p>
            </Card.Content>
          </Card>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-4">
        <div className="flex-1 lg:w-1/3">
          <div className="flex flex-col gap-2">
            <Input
              placeholder="Search contracts…"
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
              onKeyDown={(e) => e.key === 'Enter' && fetchData()}
              className="w-full"
            />
            <div className="flex gap-2">
              <Select value={statusFilter} onValueChange={setStatusChange} className="flex-1">
                <Select.Trigger>
                  <Select.Value placeholder="All statuses" />
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="all">All statuses</Select.Item>
                  {STATUSES.map((s) => (
                    <Select.Item key={s} value={s}>
                      {s.replace('_', ' ')}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select>
              <Select value={typeFilter} onValueChange={setTypeChange} className="flex-1">
                <Select.Trigger>
                  <Select.Value placeholder="All types" />
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="all">All types</Select.Item>
                  {TYPES.map((t) => (
                    <Select.Item key={t} value={t}>{t}</Select.Item>
                  ))}
                </Select.Content>
              </Select>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Skeleton className="h-48 w-full" />
        </div>
      ) : contracts.length === 0 ? (
        <EmptyState title="No contracts found" description="Try adjusting your filters or create a new contract." />
      ) : (
        <div className="rounded-md border">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b">
                <th className="pb-3 font-medium text-muted-foreground">Contract #</th>
                <th className="pb-3 font-medium text-muted-foreground">Title</th>
                <th className="pb-3 font-medium text-muted-foreground">Party</th>
                <th className="pb-3 font-medium text-muted-foreground">Type</th>
                <th className="pb-3 font-medium text-muted-foreground">Status</th>
                <th className="pb-3 font-medium text-muted-foreground text-right">Value</th>
                <th className="pb-3 font-medium text-muted-foreground">Expiry</th>
                <th className="pb-3 font-medium text-muted-foreground text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {contracts.map((c) => (
                <tr key={c.id} className="border-b hover:bg-accent/50">
                  <td className="p-3 font-mono text-sm">{c.contract_number}</td>
                  <td className="p-3">{c.title}</td>
                  <td className="p-3">{String(c.meta?.party_name || '—')}</td>
                  <td className="p-3 text-muted-foreground">{c.type || '—'}</td>
                  <td className="p-3">
                    <Badge variant="secondary" className={cn('border', statusColor[c.status] || 'bg-gray-100')}>
                      {c.status.replace('_', ' ')}
                    </Badge>
                  </td>
                  <td className="p-3 text-right">{c.currency} {Number(c.value || 0).toLocaleString()}</td>
                  <td className="p-3">{c.expires_at ? new Date(c.expires_at).toLocaleDateString() : '—'}</td>
                  <td className="p-3 text-right">
                    {c.status === 'draft' && <Button size="sm" variant="outline" onClick={() => void handleStatusAction(c, 'activate')}>Activate</Button>}
                    {c.status === 'active' && <Button size="sm" variant="outline" onClick={() => void handleStatusAction(c, 'terminate')}>Terminate</Button>}
                    <Button
                      size="sm"
                      onClick={() => {
                        setSelected(c);
                        setOpenEdit(true);
                      }}
                    >
                      <Edit3 className="mr-1 h-3 w-3" /> Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        setSelected(c);
                        setOpenDelete(true);
                      }}
                    >
                      <Trash2 className="mr-1 h-3 w-3" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex items-center justify-between px-4 py-3 border-t text-sm">
            <span className="text-muted-foreground">
              Showing {(page - 1) * limit + 1} to {Math.min(page * limit, total)} of {total}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                <ArrowRight className="-rotate-180 h-3 w-3 mr-1" /> Prev
              </Button>
              <Button
                size="sm"
                disabled={page === totalPages || totalPages === 0}
                onClick={() => setPage(page + 1)}
              >
                Next <ArrowRight className="h-3 w-3 ml-1" />
              </Button>
            </div>
          </div>
        </div>
      )}

      <Modal open={openCreate} onOpenChange={setOpenCreate}>
        <Modal.Content>
          <Modal.Header>Create Contract</Modal.Header>
          <form onSubmit={handleCreate} className="space-y-4 p-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Input label="Title" name="title" required placeholder="Contract title" />
              </div>
              <div>
                <Select label="Type" name="type" defaultValue="supplier">
                  <Select.Trigger>
                    <Select.Value placeholder="Type" />
                  </Select.Trigger>
                  <Select.Content>
                    {TYPES.map((t) => (
                      <Select.Item key={t} value={t}>{t}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Input label="Party Name" name="party_name" placeholder="Counterparty name" />
              </div>
              <div>
                <Input label="Party Type" name="party_type" placeholder="Supplier / Customer" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Input type="date" label="Effective Date" name="effective_date" />
              </div>
              <div>
                <Input type="date" label="Expiry Date" name="expiry_date" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Input type="number" label="Value" name="value" placeholder="0" />
              </div>
              <div>
                <Input label="Currency" name="currency" defaultValue="INR" />
              </div>
            </div>
            <Textarea label="Terms & Conditions" name="terms_and_conditions" rows={3} />
            <Textarea label="Internal Notes" name="internal_notes" rows={3} />
            <Modal.Footer>
              <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>{creating ? 'Creating…' : 'Create Contract'}</Button>
            </Modal.Footer>
          </form>
        </Modal.Content>
      </Modal>

      <Modal open={openEdit} onOpenChange={setOpenEdit}>
        <Modal.Content>
          <Modal.Header>Edit Contract</Modal.Header>
          <form onSubmit={handleUpdate} className="space-y-4 p-4">
            <Input label="Title" name="title" defaultValue={selected?.title} />
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Input label="Party Name" name="party_name" defaultValue={String(selected?.meta?.party_name || '')} />
              </div>
              <div>
                <Input type="date" label="Expiry Date" name="expiry_date" defaultValue={selected?.expires_at?.split('T')[0]} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Input type="number" label="Value" name="value" defaultValue={selected?.value} />
              </div>
              <div>
                <Input label="Currency" name="currency" defaultValue={selected?.currency || 'INR'} />
              </div>
            </div>
            <Textarea label="Internal Notes" name="internal_notes" rows={3} defaultValue={String(selected?.meta?.internal_notes || '')} />
            <Modal.Footer>
              <Button type="button" variant="outline" onClick={() => setOpenEdit(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updating}>{updating ? 'Updating…' : 'Save Changes'}</Button>
            </Modal.Footer>
          </form>
        </Modal.Content>
      </Modal>

      <Modal open={openDelete} onOpenChange={setOpenDelete}>
        <Modal.Content>
          <Modal.Header>Delete Contract</Modal.Header>
          <Modal.Description>
            Are you sure you want to delete <b>{selected?.title}</b> ({selected?.contract_number})?
          </Modal.Description>
          <Modal.Footer>
            <Button type="button" variant="outline" onClick={() => setOpenDelete(false)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete'}
            </Button>
          </Modal.Footer>
        </Modal.Content>
      </Modal>
    </div>
  );

  function setStatusChange(value: string) {
    setStatusFilter(value === 'all' ? '' : value);
    setPage(1);
  }

  function setTypeChange(value: string) {
    setTypeFilter(value === 'all' ? '' : value);
    setPage(1);
  }
}
