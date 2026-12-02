'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  FileSignature,
  Plus,
  Send,
  CheckCircle2,
  XCircle,
  Play,
  Ban,
  ArrowUpRight,
  ArrowDownRight,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

const AMENDABLE_FIELDS = [
  { value: 'delivery_date', label: 'Delivery date' },
  { value: 'expected_delivery_date', label: 'Expected delivery date' },
  { value: 'payment_terms', label: 'Payment terms' },
  { value: 'shipping_method', label: 'Shipping method' },
  { value: 'incoterms', label: 'Incoterms' },
  { value: 'notes', label: 'Notes' },
  { value: 'total_amount', label: 'Total amount' },
];

const statusColor = (s: string) =>
  ({
    draft: 'secondary',
    pending: 'default',
    approved: 'default',
    rejected: 'destructive',
    applied: 'default',
    cancelled: 'secondary',
  }[s] as any) || 'secondary';

interface ChangeDraft {
  field: string;
  value: string;
}

interface ChangeOrder {
  id: string;
  change_number?: string;
  status?: string;
  title?: string;
  reason?: string;
  created_at?: string;
  [key: string]: unknown;
}

export default function PoChangeOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [pos, setPos] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    purchase_order_id: '',
    title: '',
    reason: '',
    notes: '',
  });
  const [changes, setChanges] = useState<ChangeDraft[]>([{ field: 'delivery_date', value: '' }]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const list = (await apiGet('/private/po-change-orders' + query)) as
        | ChangeOrder[]
        | { items?: ChangeOrder[] };
      const stats = await apiGet('/private/po-change-orders/summary');
      setOrders(Array.isArray(list) ? list : list?.items ?? []);
      setSummary(stats);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load change orders');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void apiGet('/private/procurement/purchase-orders?limit=100')
      .then((r: any) => setPos(Array.isArray(r) ? r : r?.items || []))
      .catch(() => setPos([]));
  }, []);

  const openCreate = () => {
    setForm({ purchase_order_id: pos[0]?.id || '', title: '', reason: '', notes: '' });
    setChanges([{ field: 'delivery_date', value: '' }]);
    setModalOpen(true);
  };

  const submitCreate = async () => {
    if (!form.purchase_order_id || !form.title.trim()) {
      toast.error('Select a purchase order and enter a title');
      return;
    }
    const cleaned = changes
      .filter((c) => c.field && c.value !== '')
      .map((c) => ({
        field: c.field,
        value: c.field === 'total_amount' ? Number(c.value) : c.value,
      }));
    if (!cleaned.length) {
      toast.error('Add at least one field change');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/private/po-change-orders', {
        ...form,
        changes: cleaned,
      });
      toast.success('Change order created');
      setModalOpen(false);
      void load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create change order');
    } finally {
      setSaving(false);
    }
  };

  const act = async (id: string, action: string) => {
    try {
      await apiPost(`/private/po-change-orders/${id}/${action}`, {});
      toast.success(`Change order ${action}ed`);
      void load();
    } catch (err: any) {
      toast.error(err?.message || `Failed to ${action} change order`);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <Toaster richColors />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Purchase Order Change Orders</h1>
          <p className="text-muted-foreground text-sm">
            Raise, approve and apply traceable amendments to issued purchase orders.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> New change order
        </Button>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Object.entries(summary.by_status || {}).map(([k, v]) => (
            <Card key={k} className="p-4">
              <p className="text-muted-foreground text-xs capitalize">{k.replace('_', ' ')}</p>
              <p className="text-2xl font-semibold">{String(v)}</p>
            </Card>
          ))}
        </div>
      )}

      <Card className="p-4">
        <div className="mb-4 flex items-center gap-3">
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="applied">Applied</option>
            <option value="rejected">Rejected</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </div>

        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : orders.length === 0 ? (
          <EmptyState
            icon={<FileSignature className="h-8 w-8 text-muted-foreground" />}
            title="No change orders"
            description="Amendments to issued purchase orders will appear here."
          />
        ) : (
          <div className="divide-y">
            {orders.map((o) => (
              <div key={o.id} className="flex items-center justify-between py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">CO-{String(o.change_number).padStart(3, '0')}</span>
                    <span className="truncate text-sm">{o.title}</span>
                    <Badge variant={statusColor(o.status)}>{o.status}</Badge>
                  </div>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {o.reason || 'No reason provided'} ·{' '}
                    {Number(o.value_delta || 0) >= 0 ? (
                      <span className="text-green-600 inline-flex items-center">
                        <ArrowUpRight className="h-3 w-3" /> +{Number(o.value_delta || 0)}
                      </span>
                    ) : (
                      <span className="text-red-600 inline-flex items-center">
                        <ArrowDownRight className="h-3 w-3" /> {Number(o.value_delta || 0)}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {o.status === 'draft' && (
                    <Button size="sm" variant="outline" onClick={() => act(o.id, 'submit')}>
                      <Send className="mr-1 h-3 w-3" /> Submit
                    </Button>
                  )}
                  {o.status === 'pending' && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => act(o.id, 'approve')}>
                        <CheckCircle2 className="mr-1 h-3 w-3" /> Approve
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => act(o.id, 'reject')}>
                        <XCircle className="mr-1 h-3 w-3" /> Reject
                      </Button>
                    </>
                  )}
                  {o.status === 'approved' && (
                    <Button size="sm" onClick={() => act(o.id, 'apply')}>
                      <Play className="mr-1 h-3 w-3" /> Apply
                    </Button>
                  )}
                  {['draft', 'pending'].includes(o.status) && (
                    <Button size="sm" variant="ghost" onClick={() => act(o.id, 'cancel')}>
                      <Ban className="mr-1 h-3 w-3" /> Cancel
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="New change order">
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Purchase order</label>
            <Select
              value={form.purchase_order_id}
              onChange={(e) => setForm({ ...form, purchase_order_id: e.target.value })}
            >
              {pos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.po_number} — {p.supplier_name || 'Supplier'}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Title</label>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Extend delivery date"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Reason</label>
            <Textarea
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Why is this amendment needed?"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Changes</label>
            {changes.map((c, i) => (
              <div key={i} className="mb-2 flex gap-2">
                <Select
                  value={c.field}
                  onChange={(e) =>
                    setChanges(changes.map((x, j) => (j === i ? { ...x, field: e.target.value } : x)))
                  }
                >
                  {AMENDABLE_FIELDS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </Select>
                <Input
                  value={c.value}
                  onChange={(e) =>
                    setChanges(changes.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))
                  }
                  placeholder="New value"
                />
                {changes.length > 1 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setChanges(changes.filter((_, j) => j !== i))}
                  >
                    <XCircle className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setChanges([...changes, { field: 'delivery_date', value: '' }])}
            >
              <Plus className="mr-1 h-3 w-3" /> Add change
            </Button>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submitCreate} disabled={saving}>
              {saving ? 'Creating…' : 'Create'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
