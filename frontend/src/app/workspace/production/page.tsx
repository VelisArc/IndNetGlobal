'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Factory,
  Plus,
  PlayCircle,
  CheckCircle2,
  PackageCheck,
  PackageX,
  XCircle,
  Cog,
  Layers,
  CalendarRange,
  Coins,
  TrendingUp,
  Gauge,
  Boxes,
  Pencil,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton, SkeletonTable } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';

// ---------------------------------------------------------------- types

type WorkOrderStatus =
  | 'draft'
  | 'planned'
  | 'released'
  | 'in_progress'
  | 'completed'
  | 'closed'
  | 'cancelled';

type WorkOrderPriority = 'low' | 'normal' | 'high' | 'critical';

interface WorkOrder {
  id: string;
  work_order_number: string;
  blueprint_id: string | null;
  output_sku: string;
  output_item_name: string;
  quantity: number;
  produced_quantity: number;
  scrap_quantity: number;
  status: WorkOrderStatus;
  priority: WorkOrderPriority;
  planned_start: string | null;
  planned_end: string | null;
  actual_start: string | null;
  actual_end: string | null;
  planned_lot_number: string | null;
  warehouse: string | null;
  estimated_unit_cost: number | null;
  actual_unit_cost: number | null;
  operator_name: string | null;
  notes: string;
  linked_requisition: string | null;
  version: number;
  created_at: string;
}

interface WorkOrderDetail {
  work_order: WorkOrder;
  component_issues: Array<{
    id: string;
    sku: string;
    component_name: string;
    specification: string | null;
    required_quantity: number;
    issued_quantity: number;
    returned_quantity: number;
    unit_cost: number | null;
    total_cost: number | null;
    lot_number: string | null;
    warehouse: string | null;
    issued_at: string | null;
  }>;
  component_summary: {
    line_count: number;
    material_cost: number;
    issued_lines: number;
  };
}

interface MrpLine {
  sku: string;
  item_name: string;
  blueprint_count: number;
  demand_quantity: number;
  on_hand: number;
  inbound_committed: number;
  reserved: number;
  net_requirement: number;
  suggested_order_quantity: number;
  source: string;
  action: 'produce' | 'purchase' | 'none';
}

interface MrpRun {
  id: string;
  run_number: string;
  horizon_days: number;
  safety_stock: number;
  status: 'draft' | 'generated' | 'applied';
  lines: MrpLine[];
  totals: {
    total_lines: number;
    purchase_lines: number;
    produce_lines: number;
    total_demand_quantity: number;
    total_net_requirement: number;
  };
  created_at: string;
}

interface ProductionSummary {
  total_work_orders: number;
  work_orders_by_status: Record<string, number>;
  produced_quantity: number;
  scrap_quantity: number;
  yield_pct: number;
  on_time_completion_pct: number;
  completed_work_orders: number;
  open_mrp_suggestions: number;
  estimated_material_cost: number;
  actual_material_cost: number;
}

interface YieldRow {
  sku: string;
  item_name: string;
  work_orders: number;
  produced_quantity: number;
  scrap_quantity: number;
  yield_pct: number;
  material_cost: number;
  cost_per_unit: number;
}

interface YieldTrendPoint {
  date: string;
  work_order_number: string;
  sku: string;
  produced_quantity: number;
  cost_per_unit: number;
}

interface YieldReport {
  by_sku: YieldRow[];
  trend: YieldTrendPoint[];
}

// ---------------------------------------------------------------- constants

const WORK_ORDER_STATUSES: WorkOrderStatus[] = [
  'draft',
  'planned',
  'released',
  'in_progress',
  'completed',
  'closed',
  'cancelled',
];

const PRIORITIES: WorkOrderPriority[] = ['low', 'normal', 'high', 'critical'];

const STATUS_TONE: Record<WorkOrderStatus, 'success' | 'secondary' | 'destructive' | 'outline'> = {
  draft: 'outline',
  planned: 'outline',
  released: 'secondary',
  in_progress: 'secondary',
  completed: 'success',
  closed: 'success',
  cancelled: 'destructive',
};

const PRIORITY_TONE: Record<WorkOrderPriority, 'success' | 'secondary' | 'destructive' | 'outline'> = {
  low: 'outline',
  normal: 'secondary',
  high: 'destructive',
  critical: 'destructive',
};

const ACTION_TONE: Record<MrpLine['action'], 'success' | 'secondary' | 'destructive' | 'outline'> = {
  produce: 'secondary',
  purchase: 'success',
  none: 'outline',
};

const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const money = (value: unknown): string => {
  const amount = num(value);
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `INR ${amount.toLocaleString('en-IN')}`;
  }
};

const qty = (value: unknown): string =>
  num(value).toLocaleString('en-IN', { maximumFractionDigits: 3 });

const dateLabel = (value?: string | null): string => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ---------------------------------------------------------------- page

export default function ProductionPage() {
  const [summary, setSummary] = useState<ProductionSummary | null>(null);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [mrpRuns, setMrpRuns] = useState<MrpRun[]>([]);
  const [yieldReport, setYieldReport] = useState<YieldReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'orders' | 'mrp' | 'yield'>('orders');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [search, setSearch] = useState('');

  const [busy, setBusy] = useState<string | null>(null);
  const [detail, setDetail] = useState<WorkOrderDetail | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<WorkOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<WorkOrder | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [issueOpen, setIssueOpen] = useState<string | null>(null);
  const [issueForm, setIssueForm] = useState({ issues: '' });
  const [produceOpen, setProduceOpen] = useState<string | null>(null);
  const [produceForm, setProduceForm] = useState({ produced_quantity: '', scrap_quantity: '0', actual_unit_cost: '' });
  const [mrpForm, setMrpForm] = useState({ horizon_days: 30, safety_stock: 0 });
  const [editForm, setEditForm] = useState({
    output_sku: '',
    output_item_name: '',
    quantity: '1',
    priority: 'normal' as WorkOrderPriority,
    planned_start: '',
    planned_end: '',
    warehouse: '',
    operator_name: '',
    planned_lot_number: '',
    estimated_unit_cost: '',
    notes: '',
  });
  const [form, setForm] = useState({
    output_sku: '',
    output_item_name: '',
    quantity: '1',
    priority: 'normal',
    estimated_unit_cost: '',
    planned_start: '',
    planned_end: '',
    warehouse: '',
    operator_name: '',
    blueprint_id: '',
    notes: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (priority) params.set('priority', priority);
      if (search.trim()) params.set('q', search.trim());
      const query = params.toString();
      const [summaryRes, ordersRes, runsRes, yieldRes] = await Promise.all([
        apiGet<ProductionSummary>('/private/production/summary'),
        apiGet<WorkOrder[]>(`/private/production/work-orders${query ? `?${query}` : ''}`),
        apiGet<MrpRun[]>('/private/production/mrp/runs'),
        apiGet<YieldReport>('/private/production/yield-report'),
      ]);
      setSummary(summaryRes || null);
      setWorkOrders(Array.isArray(ordersRes) ? ordersRes : []);
      setMrpRuns(Array.isArray(runsRes) ? runsRes : []);
      setYieldReport(yieldRes || null);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load production data'));
    } finally {
      setLoading(false);
    }
  }, [status, priority, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openDetail = async (workOrder: WorkOrder) => {
    try {
      const res = await apiGet<WorkOrderDetail>(`/private/production/work-orders/${workOrder.id}`);
      setDetail(res || null);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load the work order'));
    }
  };

  const transition = async (workOrder: WorkOrder, action: 'release' | 'start') => {
    setBusy(`${action}-${workOrder.id}`);
    try {
      await apiPost(`/private/production/work-orders/${workOrder.id}/${action}`);
      toast.success(`Work order ${action === 'release' ? 'released' : 'started'}`);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, `Could not ${action} the work order`));
    } finally {
      setBusy(null);
    }
  };

  const submitCancel = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!cancelTarget) return;
    setBusy(`cancel-${cancelTarget.id}`);
    try {
      await apiPost(`/private/production/work-orders/${cancelTarget.id}/cancel`, {
        reason: cancelReason.trim() || undefined,
      });
      toast.success('Work order cancelled');
      setCancelTarget(null);
      setCancelReason('');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not cancel the work order'));
    } finally {
      setBusy(null);
    }
  };

  const openEdit = (workOrder: WorkOrder) => {
    setEditing(workOrder);
    setEditForm({
      output_sku: workOrder.output_sku,
      output_item_name: workOrder.output_item_name,
      quantity: String(workOrder.quantity),
      priority: workOrder.priority,
      planned_start: workOrder.planned_start ? String(workOrder.planned_start).slice(0, 10) : '',
      planned_end: workOrder.planned_end ? String(workOrder.planned_end).slice(0, 10) : '',
      warehouse: workOrder.warehouse || '',
      operator_name: workOrder.operator_name || '',
      planned_lot_number: workOrder.planned_lot_number || '',
      estimated_unit_cost:
        workOrder.estimated_unit_cost === null || workOrder.estimated_unit_cost === undefined
          ? ''
          : String(workOrder.estimated_unit_cost),
      notes: workOrder.notes || '',
    });
  };

  const submitEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setBusy(`edit-${editing.id}`);
    try {
      await apiPatch(`/private/production/work-orders/${editing.id}`, {
        version: editing.version,
        output_sku: editForm.output_sku,
        output_item_name: editForm.output_item_name,
        quantity: Number(editForm.quantity),
        priority: editForm.priority,
        planned_start: editForm.planned_start || undefined,
        planned_end: editForm.planned_end || undefined,
        warehouse: editForm.warehouse || undefined,
        operator_name: editForm.operator_name || undefined,
        planned_lot_number: editForm.planned_lot_number || undefined,
        estimated_unit_cost:
          editForm.estimated_unit_cost === '' ? undefined : Number(editForm.estimated_unit_cost),
        notes: editForm.notes || undefined,
      });
      toast.success('Work order updated');
      setEditing(null);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not update the work order'));
    } finally {
      setBusy(null);
    }
  };

  const createWorkOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await apiPost('/private/production/work-orders', {
        output_sku: form.output_sku,
        output_item_name: form.output_item_name,
        quantity: Number(form.quantity),
        priority: form.priority,
        estimated_unit_cost: form.estimated_unit_cost === '' ? undefined : Number(form.estimated_unit_cost),
        planned_start: form.planned_start || undefined,
        planned_end: form.planned_end || undefined,
        warehouse: form.warehouse || undefined,
        operator_name: form.operator_name || undefined,
        blueprint_id: form.blueprint_id || undefined,
        notes: form.notes || undefined,
      });
      toast.success('Work order created');
      setCreateOpen(false);
      setForm({
        output_sku: '',
        output_item_name: '',
        quantity: '1',
        priority: 'normal',
        estimated_unit_cost: '',
        planned_start: '',
        planned_end: '',
        warehouse: '',
        operator_name: '',
        blueprint_id: '',
        notes: '',
      });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not create the work order'));
    }
  };

  const submitIssue = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!issueOpen) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(issueForm.issues);
    } catch {
      toast.error('Issues must be valid JSON, e.g. [{"id":"<component id>","issued_quantity":5}]');
      return;
    }
    if (!Array.isArray(parsed) || parsed.length === 0) {
      toast.error('Issues must be a non-empty JSON array');
      return;
    }
    const issues = parsed as Array<Record<string, unknown>>;
    try {
      await apiPost(`/private/production/work-orders/${issueOpen}/components/issue`, { issues });
      toast.success('Components issued');
      setIssueOpen(null);
      setIssueForm({ issues: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not issue components'));
    }
  };

  const submitProduction = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!produceOpen) return;
    try {
      await apiPost(`/private/production/work-orders/${produceOpen}/production`, {
        produced_quantity: Number(produceForm.produced_quantity),
        scrap_quantity: Number(produceForm.scrap_quantity) || 0,
        actual_unit_cost: produceForm.actual_unit_cost === '' ? undefined : Number(produceForm.actual_unit_cost),
      });
      toast.success('Production recorded');
      setProduceOpen(null);
      setProduceForm({ produced_quantity: '', scrap_quantity: '0', actual_unit_cost: '' });
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not record production'));
    }
  };

  const runMrp = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy('mrp');
    try {
      await apiPost('/private/production/mrp/run', {
        horizon_days: Number(mrpForm.horizon_days) || 30,
        safety_stock: Number(mrpForm.safety_stock) || 0,
      });
      toast.success('MRP run complete');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'MRP run failed'));
    } finally {
      setBusy(null);
    }
  };

  const applyMrp = async (run: MrpRun) => {
    // Applying a run creates draft work orders, so only produce lines are
    // actionable — the backend rejects a selection without a produce line.
    const produce = run.lines.filter((line) => line.action === 'produce' && num(line.net_requirement) > 0);
    if (!produce.length) {
      toast.error('This run has no produce lines to apply');
      return;
    }
    setBusy(`apply-${run.id}`);
    try {
      await apiPost(`/private/production/mrp/runs/${run.id}/apply`, {
        selected_lines: produce.map((line) => line.sku),
      });
      toast.success('MRP run applied');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not apply the MRP run'));
    } finally {
      setBusy(null);
    }
  };

  const exportWorkOrders = () => {
    if (!workOrders.length) {
      toast.error('No work orders to export');
      return;
    }
    exportCsv(
      'production-work-orders.csv',
      [
        [
          'Work order',
          'Output SKU',
          'Output item',
          'Status',
          'Priority',
          'Quantity',
          'Produced',
          'Scrap',
          'Planned start',
          'Planned end',
          'Estimated unit cost',
          'Actual unit cost',
        ],
        ...workOrders.map((wo) => [
          wo.work_order_number,
          wo.output_sku,
          wo.output_item_name,
          wo.status,
          wo.priority,
          wo.quantity,
          wo.produced_quantity,
          wo.scrap_quantity,
          wo.planned_start || '',
          wo.planned_end || '',
          wo.estimated_unit_cost ?? '',
          wo.actual_unit_cost ?? '',
        ]),
      ],
    );
  };

  const openWorkOrders = useMemo(
    () => workOrders.filter((wo) => !['completed', 'closed', 'cancelled'].includes(wo.status)),
    [workOrders],
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
        <SkeletonTable rows={6} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Production Planning</h1>
          <p className="mt-1 text-sm text-slate-500">
            Plan work orders against blueprints, issue components, record produced and scrap
            quantities, and convert MRP net requirements into real orders.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" leftIcon={<Cog className="h-4 w-4" />} onClick={() => setTab('mrp')}>
            MRP
          </Button>
          <Button variant="primary" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            New work order
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: 'Work orders', value: num(summary?.total_work_orders), icon: Factory },
          { label: 'Open orders', value: openWorkOrders.length, icon: CalendarRange },
          { label: 'Yield', value: `${num(summary?.yield_pct)}%`, icon: Gauge },
          { label: 'On-time', value: `${num(summary?.on_time_completion_pct)}%`, icon: TrendingUp },
          { label: 'Open MRP lines', value: num(summary?.open_mrp_suggestions), icon: Boxes },
        ].map((kpi) => (
          <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{kpi.label}</p>
              <kpi.icon className="h-4 w-4 text-slate-300" />
            </div>
            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['orders', 'Work orders'],
            ['mrp', 'MRP runs'],
            ['yield', 'Yield & cost'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider ${
              tab === key
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 text-slate-500 hover:text-slate-900'
            } rounded-none`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ------------------------------------------------ work orders */}
      {tab === 'orders' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {WORK_ORDER_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {option.replace('_', ' ')}
                </option>
              ))}
            </Select>
            <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="">All priorities</option>
              {PRIORITIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
            <Input
              label="Search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Work order, SKU or item"
            />
            <Button
              variant="outline"
              onClick={() => {
                setStatus('');
                setPriority('');
                setSearch('');
              }}
            >
              Clear
            </Button>
            <Button variant="outline" className="ml-auto" onClick={exportWorkOrders}>
              Export CSV
            </Button>
          </div>

          {workOrders.length === 0 ? (
            <EmptyState
              icon={<Factory className="h-8 w-8" />}
              title="No work orders"
              description="Create a work order to plan a production run for a finished-good SKU."
              action={
                <Button variant="primary" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
                  New work order
                </Button>
              }
            />
          ) : (
            <Card className="!rounded-none border-slate-200 bg-white shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-2 text-left">Work order</th>
                      <th className="px-3 py-2 text-left">Output</th>
                      <th className="px-3 py-2 text-left">Status</th>
                      <th className="px-3 py-2 text-right">Quantity</th>
                      <th className="px-3 py-2 text-right">Produced</th>
                      <th className="px-3 py-2 text-right">Scrap</th>
                      <th className="px-3 py-2 text-left">Planned</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {workOrders.map((wo) => (
                      <tr key={wo.id}>
                        <td className="px-3 py-2">
                          <p className="font-mono text-[11px] font-semibold text-slate-900">
                            {wo.work_order_number}
                          </p>
                          <p className="text-[11px] text-slate-500">{wo.operator_name || 'Unassigned'}</p>
                        </td>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">{wo.output_item_name}</p>
                          <p className="text-[11px] text-slate-500">{wo.output_sku}</p>
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={STATUS_TONE[wo.status] || 'outline'}>{wo.status.replace('_', ' ')}</Badge>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{qty(wo.quantity)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{qty(wo.produced_quantity)}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500">{qty(wo.scrap_quantity)}</td>
                        <td className="px-3 py-2 text-[11px] text-slate-500">
                          {dateLabel(wo.planned_start)} – {dateLabel(wo.planned_end)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="ghost" onClick={() => openDetail(wo)}>
                              Detail
                            </Button>
                            {wo.status === 'draft' || wo.status === 'planned' ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  leftIcon={<Pencil className="h-3.5 w-3.5" />}
                                  onClick={() => openEdit(wo)}
                                >
                                  Edit
                                </Button>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  loading={busy === `release-${wo.id}`}
                                  leftIcon={<PlayCircle className="h-3.5 w-3.5" />}
                                  onClick={() => transition(wo, 'release')}
                                >
                                  Release
                                </Button>
                              </>
                            ) : null}
                            {wo.status === 'released' ? (
                              <Button
                                size="sm"
                                variant="primary"
                                loading={busy === `start-${wo.id}`}
                                leftIcon={<PlayCircle className="h-3.5 w-3.5" />}
                                onClick={() => transition(wo, 'start')}
                              >
                                Start
                              </Button>
                            ) : null}
                            {wo.status === 'released' || wo.status === 'in_progress' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                leftIcon={<Layers className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  setIssueOpen(wo.id);
                                  setIssueForm({
                                    issues: JSON.stringify(
                                      [{ id: '', sku: '', required_quantity: 0, issued_quantity: 0 }],
                                      null,
                                      2,
                                    ),
                                  });
                                }}
                              >
                                Issue parts
                              </Button>
                            ) : null}
                            {wo.status === 'in_progress' ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                leftIcon={<PackageCheck className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  setProduceOpen(wo.id);
                                  setProduceForm({
                                    produced_quantity: String(
                                      Math.max(0, num(wo.quantity) - num(wo.produced_quantity) - num(wo.scrap_quantity)),
                                    ),
                                    scrap_quantity: '0',
                                    actual_unit_cost: '',
                                  });
                                }}
                              >
                                Record output
                              </Button>
                            ) : null}
                            {!['completed', 'closed', 'cancelled'].includes(wo.status) ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                leftIcon={<XCircle className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  setCancelTarget(wo);
                                  setCancelReason('');
                                }}
                              >
                                Cancel
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      ) : null}

      {/* ------------------------------------------------ MRP */}
      {tab === 'mrp' ? (
        <div className="space-y-3">
          <form
            onSubmit={runMrp}
            className="grid gap-3 rounded-none border border-slate-200 bg-white p-4 shadow-none md:grid-cols-4"
          >
            <Input
              label="Horizon (days)"
              type="number"
              min="1"
              max="365"
              value={mrpForm.horizon_days}
              onChange={(e) => setMrpForm({ ...mrpForm, horizon_days: Number(e.target.value) })}
            />
            <Input
              label="Safety stock"
              type="number"
              min="0"
              value={mrpForm.safety_stock}
              onChange={(e) => setMrpForm({ ...mrpForm, safety_stock: Number(e.target.value) })}
            />
            <div className="flex items-end">
              <Button type="submit" variant="primary" loading={busy === 'mrp'} leftIcon={<Cog className="h-4 w-4" />}>
                Run MRP
              </Button>
            </div>
            <p className="self-end text-[11px] text-slate-500 md:col-span-1">
              MRP nets blueprint demand against on-hand stock, committed inbound and reservations.
            </p>
          </form>

          {mrpRuns.length === 0 ? (
            <EmptyState
              icon={<Cog className="h-8 w-8" />}
              title="No MRP runs"
              description="Run material requirements planning to size purchase and production suggestions."
            />
          ) : (
            <div className="space-y-3">
              {mrpRuns.map((run) => {
                const purchaseLines = run.lines.filter((line) => line.action === 'purchase' && num(line.net_requirement) > 0);
                const produceLines = run.lines.filter((line) => line.action === 'produce' && num(line.net_requirement) > 0);
                return (
                  <Card key={run.id} className="!rounded-none border-slate-200 bg-white p-4 shadow-none">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-sm font-bold text-slate-900">{run.run_number}</p>
                        <p className="text-[11px] text-slate-500">
                          Horizon {run.horizon_days} days · safety stock {qty(run.safety_stock)} ·{' '}
                          {run.lines.length} lines
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={run.status === 'applied' ? 'success' : 'secondary'}>{run.status}</Badge>
                        {run.status !== 'applied' ? (
                          <Button
                            size="sm"
                            variant="primary"
                            loading={busy === `apply-${run.id}`}
                            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                            onClick={() => applyMrp(run)}
                          >
                            Apply run
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] md:grid-cols-4">
                      {[
                        ['Total lines', num(run.totals?.total_lines)],
                        ['Purchase lines', num(run.totals?.purchase_lines)],
                        ['Produce lines', num(run.totals?.produce_lines)],
                        ['Net requirement', qty(run.totals?.total_net_requirement)],
                      ].map(([label, value]) => (
                        <div key={String(label)}>
                          <p className="text-slate-400">{label}</p>
                          <p className="font-semibold tabular-nums text-slate-900">{value}</p>
                        </div>
                      ))}
                    </div>

                    {run.lines.length ? (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                              <th className="px-2 py-1 text-left">SKU</th>
                              <th className="px-2 py-1 text-left">Action</th>
                              <th className="px-2 py-1 text-right">Demand</th>
                              <th className="px-2 py-1 text-right">On hand</th>
                              <th className="px-2 py-1 text-right">Inbound</th>
                              <th className="px-2 py-1 text-right">Reserved</th>
                              <th className="px-2 py-1 text-right">Net req.</th>
                              <th className="px-2 py-1 text-right">Order qty</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {run.lines.map((line, index) => (
                              <tr key={`${run.id}-line-${index}`}>
                                <td className="px-2 py-1">
                                  <p className="font-medium text-slate-900">{line.item_name || line.sku}</p>
                                  <p className="font-mono text-[10px] text-slate-500">{line.sku}</p>
                                </td>
                                <td className="px-2 py-1">
                                  <Badge variant={ACTION_TONE[line.action] || 'outline'}>{line.action}</Badge>
                                </td>
                                <td className="px-2 py-1 text-right tabular-nums">{qty(line.demand_quantity)}</td>
                                <td className="px-2 py-1 text-right tabular-nums text-slate-500">{qty(line.on_hand)}</td>
                                <td className="px-2 py-1 text-right tabular-nums text-slate-500">
                                  {qty(line.inbound_committed)}
                                </td>
                                <td className="px-2 py-1 text-right tabular-nums text-slate-500">{qty(line.reserved)}</td>
                                <td className="px-2 py-1 text-right font-semibold tabular-nums">
                                  {qty(line.net_requirement)}
                                </td>
                                <td className="px-2 py-1 text-right tabular-nums">{qty(line.suggested_order_quantity)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="mt-3 text-[11px] text-slate-500">
                        No suggestions. Purchase lines: {purchaseLines.length} · Produce lines:{' '}
                        {produceLines.length}
                      </p>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* ------------------------------------------------ yield */}
      {tab === 'yield' ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Produced', value: qty(summary?.produced_quantity), icon: PackageCheck },
              { label: 'Scrap', value: qty(summary?.scrap_quantity), icon: PackageX },
              { label: 'Estimated material', value: money(summary?.estimated_material_cost), icon: Boxes },
              { label: 'Actual material', value: money(summary?.actual_material_cost), icon: Coins },
            ].map((kpi) => (
              <Card key={kpi.label} className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{kpi.label}</p>
                  <kpi.icon className="h-4 w-4 text-slate-300" />
                </div>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
              </Card>
            ))}
          </div>

          {!yieldReport || yieldReport.by_sku.length === 0 ? (
            <EmptyState
              icon={<Gauge className="h-8 w-8" />}
              title="No yield data"
              description="Record production output against work orders to see yield and material cost per SKU."
            />
          ) : (
            <Card className="!rounded-none border-slate-200 bg-white shadow-none">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-2 text-left">SKU</th>
                      <th className="px-3 py-2 text-right">Work orders</th>
                      <th className="px-3 py-2 text-right">Produced</th>
                      <th className="px-3 py-2 text-right">Scrap</th>
                      <th className="px-3 py-2 text-right">Yield</th>
                      <th className="px-3 py-2 text-right">Material cost</th>
                      <th className="px-3 py-2 text-right">Cost / unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {yieldReport.by_sku.map((row) => (
                      <tr key={String(row.sku)}>
                        <td className="px-3 py-2">
                          <p className="font-medium text-slate-900">{row.item_name || row.sku}</p>
                          <p className="font-mono text-[11px] text-slate-500">{row.sku}</p>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{row.work_orders}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{qty(row.produced_quantity)}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500">{qty(row.scrap_quantity)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">{num(row.yield_pct)}%</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(row.material_cost)}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                          {money(row.cost_per_unit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {yieldReport && yieldReport.trend.length > 0 ? (
            <Card className="!rounded-none border-slate-200 bg-white shadow-none">
              <h3 className="px-1 text-sm font-bold text-slate-900">Cost-per-unit trend (completed orders)</h3>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">Work order</th>
                      <th className="px-3 py-2 text-left">SKU</th>
                      <th className="px-3 py-2 text-right">Produced</th>
                      <th className="px-3 py-2 text-right">Cost / unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {yieldReport.trend.map((point) => (
                      <tr key={`${point.work_order_number}-${point.date}`}>
                        <td className="px-3 py-2 text-slate-500">{dateLabel(point.date)}</td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-700">{point.work_order_number}</td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{point.sku}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{qty(point.produced_quantity)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(point.cost_per_unit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* ------------------------------------------------ detail modal */}
      <Modal
        isOpen={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Work order · ${detail.work_order.work_order_number}` : 'Work order'}
        size="lg"
      >
        {detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-[11px] md:grid-cols-4">
              {[
                ['Output', detail.work_order.output_item_name],
                ['SKU', detail.work_order.output_sku],
                ['Status', detail.work_order.status],
                ['Priority', detail.work_order.priority],
                ['Quantity', qty(detail.work_order.quantity)],
                ['Produced', qty(detail.work_order.produced_quantity)],
                ['Scrap', qty(detail.work_order.scrap_quantity)],
                ['Warehouse', detail.work_order.warehouse || '-'],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
                  <p className="font-semibold text-slate-900">{value}</p>
                </div>
              ))}
            </div>

            <Card className="!rounded-none border-slate-200 bg-white p-3 shadow-none">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Components</h4>
              {detail.component_issues.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  No component issues recorded. Issue parts once the work order is released.
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="px-2 py-1 text-left">Component</th>
                        <th className="px-2 py-1 text-right">Required</th>
                        <th className="px-2 py-1 text-right">Issued</th>
                        <th className="px-2 py-1 text-right">Returned</th>
                        <th className="px-2 py-1 text-right">Cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.component_issues.map((issue) => (
                        <tr key={issue.id}>
                          <td className="px-2 py-1">
                            <p className="text-slate-900">{issue.component_name}</p>
                            <p className="font-mono text-[10px] text-slate-500">{issue.sku}</p>
                          </td>
                          <td className="px-2 py-1 text-right tabular-nums">{qty(issue.required_quantity)}</td>
                          <td className="px-2 py-1 text-right tabular-nums">{qty(issue.issued_quantity)}</td>
                          <td className="px-2 py-1 text-right tabular-nums text-slate-500">
                            {qty(issue.returned_quantity)}
                          </td>
                          <td className="px-2 py-1 text-right tabular-nums">{money(issue.total_cost)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="mt-3 flex gap-4 text-[11px]">
                <span className="text-slate-500">
                  Lines: <span className="font-semibold text-slate-900">{detail.component_summary.line_count}</span>
                </span>
                <span className="text-slate-500">
                  Issued: <span className="font-semibold text-slate-900">{detail.component_summary.issued_lines}</span>
                </span>
                <span className="text-slate-500">
                  Material cost:{' '}
                  <span className="font-semibold text-slate-900">{money(detail.component_summary.material_cost)}</span>
                </span>
              </div>
            </Card>

            {detail.work_order.notes ? (
              <p className="text-xs text-slate-500">{detail.work_order.notes}</p>
            ) : null}

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              {['draft', 'planned'].includes(detail.work_order.status) ? (
                <Button
                  variant="outline"
                  leftIcon={<Pencil className="h-4 w-4" />}
                  onClick={() => {
                    const workOrder = detail.work_order;
                    setDetail(null);
                    openEdit(workOrder);
                  }}
                >
                  Edit work order
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* ------------------------------------------------ create modal */}
      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="New work order" size="lg">
        <form onSubmit={createWorkOrder} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Output SKU"
              value={form.output_sku}
              onChange={(e) => setForm({ ...form, output_sku: e.target.value })}
              required
            />
            <Input
              label="Output item name"
              value={form.output_item_name}
              onChange={(e) => setForm({ ...form, output_item_name: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Quantity"
              type="number"
              min="0.001"
              step="0.001"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              required
            />
            <Select
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {priority}
                </option>
              ))}
            </Select>
            <Input
              label="Estimated unit cost"
              type="number"
              min="0"
              step="0.01"
              value={form.estimated_unit_cost}
              onChange={(e) => setForm({ ...form, estimated_unit_cost: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Planned start"
              type="date"
              value={form.planned_start}
              onChange={(e) => setForm({ ...form, planned_start: e.target.value })}
            />
            <Input
              label="Planned end"
              type="date"
              value={form.planned_end}
              onChange={(e) => setForm({ ...form, planned_end: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Warehouse"
              value={form.warehouse}
              onChange={(e) => setForm({ ...form, warehouse: e.target.value })}
            />
            <Input
              label="Operator"
              value={form.operator_name}
              onChange={(e) => setForm({ ...form, operator_name: e.target.value })}
            />
            <Input
              label="Blueprint id"
              value={form.blueprint_id}
              onChange={(e) => setForm({ ...form, blueprint_id: e.target.value })}
            />
          </div>
          <Textarea
            label="Notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" leftIcon={<Factory className="h-4 w-4" />}>
              Create work order
            </Button>
          </div>
        </form>
      </Modal>

      {/* ------------------------------------------------ edit modal */}
      <Modal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Edit · ${editing.work_order_number}` : 'Edit work order'}
        size="lg"
      >
        <form onSubmit={submitEdit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Output SKU"
              value={editForm.output_sku}
              onChange={(e) => setEditForm({ ...editForm, output_sku: e.target.value })}
              required
            />
            <Input
              label="Output item name"
              value={editForm.output_item_name}
              onChange={(e) => setEditForm({ ...editForm, output_item_name: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Quantity"
              type="number"
              min="0.001"
              step="0.001"
              value={editForm.quantity}
              onChange={(e) => setEditForm({ ...editForm, quantity: e.target.value })}
              required
            />
            <Select
              label="Priority"
              value={editForm.priority}
              onChange={(e) => setEditForm({ ...editForm, priority: e.target.value as WorkOrderPriority })}
            >
              {PRIORITIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
            <Input
              label="Estimated unit cost"
              type="number"
              min="0"
              step="0.01"
              value={editForm.estimated_unit_cost}
              onChange={(e) => setEditForm({ ...editForm, estimated_unit_cost: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Planned start"
              type="date"
              value={editForm.planned_start}
              onChange={(e) => setEditForm({ ...editForm, planned_start: e.target.value })}
            />
            <Input
              label="Planned end"
              type="date"
              value={editForm.planned_end}
              onChange={(e) => setEditForm({ ...editForm, planned_end: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Warehouse"
              value={editForm.warehouse}
              onChange={(e) => setEditForm({ ...editForm, warehouse: e.target.value })}
            />
            <Input
              label="Operator"
              value={editForm.operator_name}
              onChange={(e) => setEditForm({ ...editForm, operator_name: e.target.value })}
            />
            <Input
              label="Planned lot number"
              value={editForm.planned_lot_number}
              onChange={(e) => setEditForm({ ...editForm, planned_lot_number: e.target.value })}
            />
          </div>
          <Textarea
            label="Notes"
            value={editForm.notes}
            onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
          />
          <p className="text-[11px] text-slate-500">
            Only draft and planned work orders can be edited; release moves the order out of the editable
            state.
          </p>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={Boolean(editing && busy === `edit-${editing.id}`)}
              leftIcon={<Pencil className="h-4 w-4" />}
            >
              Save changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* ------------------------------------------------ cancel modal */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={cancelTarget ? `Cancel · ${cancelTarget.work_order_number}` : 'Cancel work order'}
        size="md"
      >
        <form onSubmit={submitCancel} className="space-y-3">
          <p className="text-xs text-slate-500">
            Cancelling is irreversible. The reason is appended to the work order notes.
          </p>
          <Textarea
            label="Reason"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            rows={3}
            placeholder="Why is this work order being cancelled?"
          />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setCancelTarget(null)}>
              Keep work order
            </Button>
            <Button
              type="submit"
              variant="danger"
              loading={Boolean(cancelTarget && busy === `cancel-${cancelTarget.id}`)}
              leftIcon={<XCircle className="h-4 w-4" />}
            >
              Cancel work order
            </Button>
          </div>
        </form>
      </Modal>

      {/* ------------------------------------------------ issue modal */}
      <Modal isOpen={Boolean(issueOpen)} onClose={() => setIssueOpen(null)} title="Issue components" size="lg">
        <form onSubmit={submitIssue} className="space-y-3">
          <Textarea
            label="Issues (JSON array)"
            value={issueForm.issues}
            onChange={(e) => setIssueForm({ issues: e.target.value })}
            rows={8}
            helperText="Array of { id, issued_quantity, lot_number?, warehouse?, unit_cost?, notes? }. Load the work order detail to copy component ids."
          />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setIssueOpen(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" leftIcon={<Layers className="h-4 w-4" />}>
              Issue components
            </Button>
          </div>
        </form>
      </Modal>

      {/* ------------------------------------------------ production modal */}
      <Modal
        isOpen={Boolean(produceOpen)}
        onClose={() => setProduceOpen(null)}
        title="Record production output"
        size="lg"
      >
        <form onSubmit={submitProduction} className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Produced quantity"
              type="number"
              min="0"
              step="0.001"
              value={produceForm.produced_quantity}
              onChange={(e) => setProduceForm({ ...produceForm, produced_quantity: e.target.value })}
              required
            />
            <Input
              label="Scrap quantity"
              type="number"
              min="0"
              step="0.001"
              value={produceForm.scrap_quantity}
              onChange={(e) => setProduceForm({ ...produceForm, scrap_quantity: e.target.value })}
            />
            <Input
              label="Actual unit cost"
              type="number"
              min="0"
              step="0.01"
              value={produceForm.actual_unit_cost}
              onChange={(e) => setProduceForm({ ...produceForm, actual_unit_cost: e.target.value })}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Production can only be recorded while the work order is in progress — start it first. The order
            completes once produced + scrap reaches the planned quantity.
          </p>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setProduceOpen(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" leftIcon={<PackageCheck className="h-4 w-4" />}>
              Record production
            </Button>
          </div>
        </form>
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}