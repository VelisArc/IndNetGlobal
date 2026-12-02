'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Star,
  Users,
  Trash2,
  User,
} from 'lucide-react';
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

interface Customer {
  id: string;
  customer_number: string;
  company_name: string;
  segment: string;
  status: string;
  health_score: string;
  health_value: number;
  owner: string | null;
  primary_contact_email: string | null;
  annual_revenue: number;
  lifetime_value: number;
  monthly_recurring_revenue: number;
  contract_value: number;
  created_at: string;
}

interface Summary {
  total_customers: number;
  at_risk: number;
  total_lifetime_value: number;
  by_status: Array<{ status: string; count: string }>;
  by_segment: Array<{ segment: string; count: string }>;
  by_health: Array<{ health_score: string; count: string }>;
}

const SEGMENTS = ['enterprise', 'mid_market', 'small_business', 'startup', 'strategic', 'churn_risk'];
const STATUSES = ['prospect', 'active', 'onboarding', 'at_risk', 'churned', 'inactive'];
const HEALTHS = ['healthy', 'at_risk', 'critical', 'unknown'];

const healthColor: Record<string, string> = {
  healthy: 'bg-green-100 text-green-700 border-green-200',
  at_risk: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  critical: 'bg-red-100 text-red-700 border-red-200',
  unknown: 'bg-gray-100 text-gray-700 border-gray-200',
};

export default function CustomerSuccessPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [segmentFilter, setSegmentFilter] = useState('');
  const [healthFilter, setHealthFilter] = useState('');
  const [openCreate, setOpenCreate] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [openDelete, setOpenDelete] = useState(false);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, listRes] = await Promise.all([
        apiGet<Summary>('/private/customer-success/summary'),
        apiGet<{ items: Customer[]; total: number }>('/private/customer-success', {
          params: {
            page,
            limit,
            q,
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(segmentFilter ? { segment: segmentFilter } : {}),
            ...(healthFilter ? { health_score: healthFilter } : {}),
          },
        }),
      ]);
      setSummary(sumRes);
      setCustomers(listRes.items);
      setTotal(listRes.total);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  }, [page, limit, q, statusFilter, segmentFilter, healthFilter]);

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
        company_name: form.get('company_name'),
        segment: form.get('segment') || 'enterprise',
        status: form.get('status') || 'prospect',
        health_score: form.get('health_score') || 'unknown',
        owner: form.get('owner') || undefined,
        owner_email: form.get('owner_email') || undefined,
        primary_contact_email: form.get('primary_contact_email') || undefined,
        industry: form.get('industry') || '',
        annual_revenue: form.get('annual_revenue') ? Number(form.get('annual_revenue')) : 0,
        lifetime_value: form.get('lifetime_value') ? Number(form.get('lifetime_value')) : 0,
        monthly_recurring_revenue: form.get('monthly_recurring_revenue') ? Number(form.get('monthly_recurring_revenue')) : 0,
        contract_value: form.get('contract_value') ? Number(form.get('contract_value')) : 0,
        notes: form.get('notes') || '',
        is_key_account: form.get('is_key_account') === 'true',
      };
      await apiPost<Customer>('/private/customer-success', body);
      setOpenCreate(false);
      formEl.reset();
      toast.success('Customer created');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create customer');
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
      if (form.get('company_name')) body.company_name = form.get('company_name');
      if (form.get('segment')) body.segment = form.get('segment');
      if (form.get('status')) body.status = form.get('status');
      if (form.get('health_score')) body.health_score = form.get('health_score');
      if (form.get('owner')) body.owner = form.get('owner');
      if (form.get('notes')) body.notes = form.get('notes');
      await apiPatch<Customer>(`/private/customer-success/${selected!.id}`, body);
      setOpenEdit(false);
      formEl.reset();
      toast.success('Customer updated');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update customer');
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await apiDelete(`/private/customer-success/${selected!.id}`);
      setOpenDelete(false);
      toast.success('Customer deleted');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to delete customer');
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Customer Success</h1>
          <p className="text-muted-foreground">Manage customer relationships, health scores, success plans and retention.</p>
        </div>
        <Button onClick={() => setOpenCreate(true)} className="lg:ml-auto">
          <Users className="mr-2 h-4 w-4" /> New Customer
        </Button>
      </div>

      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <Card.Header className="flex flex-row items-center justify-between py-4">
              <Card.Title className="text-sm font-medium">Total Customers</Card.Title>
              <Users className="h-4 w-4 text-muted-foreground" />
            </Card.Header>
            <Card.Content>
              <div className="text-2xl font-bold">{summary.total_customers}</div>
              <p className="text-xs text-muted-foreground">All customer records</p>
            </Card.Content>
          </Card>
          <Card>
            <Card.Header className="flex flex-row items-center justify-between py-4">
              <Card.Title className="text-sm font-medium">At Risk</Card.Title>
              <Clock className="h-4 w-4 text-muted-foreground" />
            </Card.Header>
            <Card.Content>
              <div className="text-2xl font-bold text-orange-600">{summary.at_risk}</div>
              <p className="text-xs text-muted-foreground">Customers needing retention attention</p>
            </Card.Content>
          </Card>
          <Card>
            <Card.Header className="flex flex-row items-center justify-between py-4">
              <Card.Title className="text-sm font-medium">Total LTV</Card.Title>
              <Star className="h-4 w-4 text-muted-foreground" />
            </Card.Header>
            <Card.Content>
              <div className="text-2xl font-bold">INR {summary.total_lifetime_value.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground">Combined lifetime value</p>
            </Card.Content>
          </Card>
          <Card>
            <Card.Header className="flex flex-row items-center justify-between py-4">
              <Card.Title className="text-sm font-medium">Health Distribution</Card.Title>
              <Star className="h-4 w-4 text-muted-foreground" />
            </Card.Header>
            <Card.Content>
              <div className="text-sm font-medium">{summary.by_health.length} levels</div>
              <p className="text-xs text-muted-foreground">Customer health breakdown</p>
            </Card.Content>
          </Card>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-4">
        <div className="flex-1 lg:w-1/3">
          <div className="flex flex-col gap-2">
            <Input
              placeholder="Search customers…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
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
                    <Select.Item key={s} value={s}>{s}</Select.Item>
                  ))}
                </Select.Content>
              </Select>
              <Select value={segmentFilter} onValueChange={setSegmentChange} className="flex-1">
                <Select.Trigger>
                  <Select.Value placeholder="All segments" />
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="all">All segments</Select.Item>
                  {SEGMENTS.map((s) => (
                    <Select.Item key={s} value={s}>{s.replace('_', ' ')}</Select.Item>
                  ))}
                </Select.Content>
              </Select>
              <Select value={healthFilter} onValueChange={setHealthChange} className="flex-1">
                <Select.Trigger>
                  <Select.Value placeholder="All health" />
                </Select.Trigger>
                <Select.Content>
                  <Select.Item value="all">All health</Select.Item>
                  {HEALTHS.map((h) => (
                    <Select.Item key={h} value={h}>{h}</Select.Item>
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
      ) : customers.length === 0 ? (
        <EmptyState title="No customers found" description="Try adjusting your filters or create a new customer." />
      ) : (
        <div className="rounded-md border">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b">
                <th className="pb-3 font-medium text-muted-foreground">Customer #</th>
                <th className="pb-3 font-medium text-muted-foreground">Company</th>
                <th className="pb-3 font-medium text-muted-foreground">Segment</th>
                <th className="pb-3 font-medium text-muted-foreground">Health</th>
                <th className="pb-3 font-medium text-muted-foreground">Status</th>
                <th className="pb-3 font-medium text-muted-foreground text-right">LTV</th>
                <th className="pb-3 font-medium text-muted-foreground">Owner</th>
                <th className="pb-3 font-medium text-muted-foreground text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b hover:bg-accent/50">
                  <td className="p-3 font-mono text-sm">{c.customer_number}</td>
                  <td className="p-3">{c.company_name}</td>
                  <td className="p-3 text-muted-foreground">{c.segment.replace('_', ' ')}</td>
                  <td className="p-3">
                    <Badge variant="secondary" className={cn('border', healthColor[c.health_score] || 'bg-gray-100')}>
                      {c.health_score}
                    </Badge>
                  </td>
                  <td className="p-3">
                    <Badge variant="secondary">{c.status}</Badge>
                  </td>
                  <td className="p-3 text-right">INR {c.lifetime_value.toLocaleString()}</td>
                  <td className="p-3">{c.owner || '—'}</td>
                  <td className="p-3 text-right">
                    <Button size="sm" onClick={() => { setSelected(c); setOpenEdit(true); }}>
                      <User className="mr-1 h-3 w-3" /> Edit
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => { setSelected(c); setOpenDelete(true); }}>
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
              <Button size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
                <ArrowRight className="-rotate-180 h-3 w-3 mr-1" /> Prev
              </Button>
              <Button size="sm" disabled={page === totalPages || totalPages === 0} onClick={() => setPage(page + 1)}>
                Next <ArrowRight className="h-3 w-3 ml-1" />
              </Button>
            </div>
          </div>
        </div>
      )}

      <Modal open={openCreate} onOpenChange={setOpenCreate}>
        <Modal.Content>
          <Modal.Header>Create Customer</Modal.Header>
          <form onSubmit={handleCreate} className="space-y-4 p-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Input label="Company Name" name="company_name" required placeholder="Company name" />
              </div>
              <div>
                <Select label="Segment" name="segment" defaultValue="enterprise">
                  <Select.Trigger>
                    <Select.Value placeholder="Segment" />
                  </Select.Trigger>
                  <Select.Content>
                    {SEGMENTS.map((s) => (
                      <Select.Item key={s} value={s}>{s.replace('_', ' ')}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div>
                <Select label="Status" name="status" defaultValue="prospect">
                  <Select.Trigger>
                    <Select.Value placeholder="Status" />
                  </Select.Trigger>
                  <Select.Content>
                    {STATUSES.map((s) => (
                      <Select.Item key={s} value={s}>{s}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Select label="Health Score" name="health_score" defaultValue="unknown">
                  <Select.Trigger>
                    <Select.Value placeholder="Health" />
                  </Select.Trigger>
                  <Select.Content>
                    {HEALTHS.map((h) => (
                      <Select.Item key={h} value={h}>{h}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div>
                <Input label="Owner" name="owner" placeholder="Account owner" />
              </div>
            </div>
            <Input label="Primary Contact Email" name="primary_contact_email" type="email" placeholder="contact@company.com" />
            <Input label="Industry" name="industry" placeholder="Industry" />
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Input type="number" label="Annual Revenue" name="annual_revenue" placeholder="0" />
              </div>
              <div>
                <Input type="number" label="Lifetime Value" name="lifetime_value" placeholder="0" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Input type="number" label="Monthly Recurring Revenue" name="monthly_recurring_revenue" placeholder="0" />
              </div>
              <div>
                <Input type="number" label="Contract Value" name="contract_value" placeholder="0" />
              </div>
            </div>
            <Textarea label="Notes" name="notes" rows={3} />
            <Modal.Footer>
              <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>{creating ? 'Creating…' : 'Create Customer'}</Button>
            </Modal.Footer>
          </form>
        </Modal.Content>
      </Modal>

      <Modal open={openEdit} onOpenChange={setOpenEdit}>
        <Modal.Content>
          <Modal.Header>Edit Customer</Modal.Header>
          <form onSubmit={handleUpdate} className="space-y-4 p-4">
            <Input label="Company Name" name="company_name" defaultValue={selected?.company_name} />
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Select label="Status" name="status" defaultValue={selected?.status}>
                  <Select.Trigger>
                    <Select.Value placeholder="Status" />
                  </Select.Trigger>
                  <Select.Content>
                    {STATUSES.map((s) => (
                      <Select.Item key={s} value={s}>{s}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div>
                <Select label="Health Score" name="health_score" defaultValue={selected?.health_score}>
                  <Select.Trigger>
                    <Select.Value placeholder="Health" />
                  </Select.Trigger>
                  <Select.Content>
                    {HEALTHS.map((h) => (
                      <Select.Item key={h} value={h}>{h}</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
            </div>
            <Input label="Owner" name="owner" defaultValue={selected?.owner || ''} />
            <Textarea label="Notes" name="notes" rows={3} defaultValue={(selected as any)?.notes || ''} />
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
          <Modal.Header>Delete Customer</Modal.Header>
          <Modal.Description>
            Are you sure you want to delete <b>{selected?.company_name}</b> ({selected?.customer_number})?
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
    setStatusFilter(value);
    setPage(1);
    fetchData();
  }

  function setSegmentChange(value: string) {
    setSegmentFilter(value);
    setPage(1);
    fetchData();
  }

  function setHealthChange(value: string) {
    setHealthFilter(value);
    setPage(1);
    fetchData();
  }
}
