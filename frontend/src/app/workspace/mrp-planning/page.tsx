'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import {
  Boxes,
  GitBranch,
  CalendarClock,
  PlayCircle,
  Plus,
  RefreshCw,
  ShoppingCart,
  Layers,
  TrendingDown,
  CircleAlert,
  Factory,
} from '@/components/icons/lucide-fallback';
import { api } from '@/lib/api';
import { toast } from 'sonner';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface MrpItem {
  id: string;
  item_code: string;
  description: string;
  lead_time_days: number;
  safety_stock: number;
  on_hand_qty: number;
  lot_rule: string;
  fixed_order_qty: number;
  eoq_qty: number;
  moq: number;
  unit_cost: number;
  annual_demand: number;
  ordering_cost: number;
  holding_cost_per_unit_year: number;
  active: boolean;
}

interface MrpBom {
  id: string;
  parent_item_code: string;
  component_item_code: string;
  qty_per: number;
  scrap_pct: number;
  revision: string;
  active: boolean;
}

interface MrpDemand {
  id: string;
  source: string;
  ref_number: string;
  item_code: string;
  qty: number;
  due_date: string;
  priority: number;
  status: string;
}

interface MrpRun {
  id: string;
  run_number: string;
  horizon_days: number;
  status: string;
  requirement_count: number;
  planned_order_count: number;
  warning_count: number;
  bom_cycle_count: number;
  calculated_at: string | null;
  created_at: string;
}

interface MrpRequirement {
  id: string;
  run_id: string;
  item_code: string;
  due_date: string;
  gross_qty: number;
  on_hand_applied: number;
  net_qty: number;
  planned_order_qty: number;
  pegged_demand: string | null;
  warning: string | null;
}

interface MrpPlannedOrder {
  id: string;
  run_id: string;
  item_code: string;
  qty: number;
  order_date: string;
  due_date: string;
  lot_rule: string;
  status: string;
  released_po_ref: string | null;
  released_at: string | null;
}

interface MrpAnalytics {
  totals: {
    runs: number;
    items: number;
    bom_lines: number;
    open_demands: number;
    planned_orders: number;
    released_orders: number;
    planned_value: number;
    released_value: number;
  };
  demand_by_source: Record<string, number>;
  demand_by_status: Record<string, number>;
  lot_rule_mix: Record<string, number>;
  upcoming_due: Array<{
    item_code: string;
    description: string;
    due_date: string;
    qty: number;
    days_remaining: number;
    week: string;
  }>;
  top_shortages: Array<{
    item_code: string;
    description: string;
    net_qty: number;
    safety_stock: number;
    on_hand: number;
    lead_time_days: number;
  }>;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const LOT_RULES = [
  { value: 'l4l', label: 'Lot-for-lot' },
  { value: 'foq', label: 'Fixed order quantity' },
  { value: 'eoq', label: 'Economic order quantity' },
];

const DEMAND_SOURCES = ['sales_order', 'forecast', 'manual'];

function apiErrorMessage(error: any, fallback: string): string {
  const message = error?.response?.data?.message ?? error?.response?.data?.error;
  if (Array.isArray(message)) return message.join(', ');
  if (typeof message === 'string' && message.trim()) return message;
  return error?.message || fallback;
}

function formatDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString().slice(0, 10);
}

function num(value: unknown, digits = 2): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: 'default' | 'warn' | 'good';
}) {
  const toneClass =
    tone === 'warn' ? 'text-amber-600' : tone === 'good' ? 'text-emerald-600' : 'text-slate-900';
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          {Icon ? <Icon className="h-4 w-4 text-muted-foreground" /> : null}
        </div>
        <p className={`mt-2 text-2xl font-semibold ${toneClass}`}>{value}</p>
        {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function MrpPlanningPage() {
  const [analytics, setAnalytics] = useState<MrpAnalytics | null>(null);
  const [items, setItems] = useState<MrpItem[]>([]);
  const [bom, setBom] = useState<MrpBom[]>([]);
  const [demands, setDemands] = useState<MrpDemand[]>([]);
  const [runs, setRuns] = useState<MrpRun[]>([]);
  const [plannedOrders, setPlannedOrders] = useState<MrpPlannedOrder[]>([]);
  const [activeRun, setActiveRun] = useState<{
    run: MrpRun;
    requirements: MrpRequirement[];
    planned_orders: MrpPlannedOrder[];
    warnings: string[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selectedOrders, setSelectedOrders] = useState<string[]>([]);

  const [itemOpen, setItemOpen] = useState(false);
  const [itemForm, setItemForm] = useState({
    item_code: '',
    description: '',
    lead_time_days: '0',
    safety_stock: '0',
    on_hand_qty: '0',
    lot_rule: 'l4l',
    fixed_order_qty: '0',
    eoq_qty: '0',
    moq: '0',
    unit_cost: '0',
  });

  const [bomOpen, setBomOpen] = useState(false);
  const [bomForm, setBomForm] = useState({
    parent_item_code: '',
    component_item_code: '',
    qty_per: '1',
    scrap_pct: '0',
    revision: 'A',
  });

  const [demandOpen, setDemandOpen] = useState(false);
  const [demandForm, setDemandForm] = useState({
    source: 'forecast',
    ref_number: '',
    item_code: '',
    qty: '1',
    due_date: '',
    priority: '5',
  });

  const [horizon, setHorizon] = useState('90');

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [analyticsRes, itemsRes, bomRes, demandsRes, runsRes, poRes] = await Promise.all([
        api.get('/private/mrp/analytics'),
        api.get('/private/mrp/items'),
        api.get('/private/mrp/bom'),
        api.get('/private/mrp/demands'),
        api.get('/private/mrp/runs'),
        api.get('/private/mrp/planned-orders', { params: { limit: 300 } }),
      ]);
      setAnalytics(analyticsRes.data);
      setItems(itemsRes.data ?? []);
      setBom(bomRes.data ?? []);
      setDemands(demandsRes.data ?? []);
      setRuns(runsRes.data ?? []);
      setPlannedOrders(poRes.data ?? []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load MRP planning data'));
    } finally {
      setLoading(false);
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const itemByCode = useMemo(() => {
    const map = new Map<string, MrpItem>();
    items.forEach((i) => map.set(i.item_code, i));
    return map;
  }, [items]);

  const describeItem = useCallback(
    (code: string) => itemByCode.get(code)?.description ?? '—',
    [itemByCode],
  );

  const upsertItem = async () => {
    if (!itemForm.item_code.trim() || !itemForm.description.trim()) {
      toast.error('Item code and description are required');
      return;
    }
    setBusy(true);
    try {
      await api.post('/private/mrp/items', {
        item_code: itemForm.item_code.trim(),
        description: itemForm.description.trim(),
        lead_time_days: Number(itemForm.lead_time_days) || 0,
        safety_stock: Number(itemForm.safety_stock) || 0,
        on_hand_qty: Number(itemForm.on_hand_qty) || 0,
        lot_rule: itemForm.lot_rule,
        fixed_order_qty: Number(itemForm.fixed_order_qty) || 0,
        eoq_qty: Number(itemForm.eoq_qty) || 0,
        moq: Number(itemForm.moq) || 0,
        unit_cost: Number(itemForm.unit_cost) || 0,
      });
      toast.success('Planning item saved');
      setItemOpen(false);
      setItemForm({
        item_code: '',
        description: '',
        lead_time_days: '0',
        safety_stock: '0',
        on_hand_qty: '0',
        lot_rule: 'l4l',
        fixed_order_qty: '0',
        eoq_qty: '0',
        moq: '0',
        unit_cost: '0',
      });
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save planning item'));
    } finally {
      setBusy(false);
    }
  };

  const createBomLine = async () => {
    if (!bomForm.parent_item_code.trim() || !bomForm.component_item_code.trim()) {
      toast.error('Parent and component item codes are required');
      return;
    }
    setBusy(true);
    try {
      await api.post('/private/mrp/bom', {
        parent_item_code: bomForm.parent_item_code.trim(),
        component_item_code: bomForm.component_item_code.trim(),
        qty_per: Number(bomForm.qty_per) || 1,
        scrap_pct: Number(bomForm.scrap_pct) || 0,
        revision: bomForm.revision || 'A',
      });
      toast.success('BOM line added');
      setBomOpen(false);
      setBomForm({
        parent_item_code: '',
        component_item_code: '',
        qty_per: '1',
        scrap_pct: '0',
        revision: 'A',
      });
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to add BOM line'));
    } finally {
      setBusy(false);
    }
  };

  const createDemand = async () => {
    if (!demandForm.ref_number.trim() || !demandForm.item_code.trim() || !demandForm.due_date) {
      toast.error('Reference, item code and due date are required');
      return;
    }
    setBusy(true);
    try {
      await api.post('/private/mrp/demands', {
        source: demandForm.source,
        ref_number: demandForm.ref_number.trim(),
        item_code: demandForm.item_code.trim(),
        qty: Number(demandForm.qty) || 1,
        due_date: demandForm.due_date,
        priority: Number(demandForm.priority) || 5,
      });
      toast.success('Demand raised');
      setDemandOpen(false);
      setDemandForm({
        source: 'forecast',
        ref_number: '',
        item_code: '',
        qty: '1',
        due_date: '',
        priority: '5',
      });
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to raise demand'));
    } finally {
      setBusy(false);
    }
  };

  const runMrp = async () => {
    setBusy(true);
    try {
      const res = await api.post('/private/mrp/runs', { horizon_days: Number(horizon) || 90 });
      const data = res.data;
      setActiveRun(data);
      toast.success(
        `Run ${data.run.run_number}: ${data.requirements.length} requirement(s), ${data.planned_orders.length} planned order(s)`,
      );
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'MRP run failed'));
    } finally {
      setBusy(false);
    }
  };

  const openRun = async (id: string) => {
    setBusy(true);
    try {
      const res = await api.get(`/private/mrp/runs/${id}`);
      setActiveRun(res.data);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load MRP run'));
    } finally {
      setBusy(false);
    }
  };

  const toggleOrder = (id: string) => {
    setSelectedOrders((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const releaseOrders = async () => {
    if (!selectedOrders.length) {
      toast.error('Select at least one planned order to release');
      return;
    }
    setBusy(true);
    try {
      const res = await api.post('/private/mrp/planned-orders/release', {
        planned_order_ids: selectedOrders,
      });
      const released = res.data?.released?.length ?? 0;
      toast.success(`${released} planned order(s) released to purchase orders`);
      setSelectedOrders([]);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Release failed'));
    } finally {
      setBusy(false);
    }
  };

  const cancelOrder = async (id: string) => {
    const reason = window.prompt('Reason for cancelling this planned order:');
    if (!reason?.trim()) {
      toast.error('A reason is required');
      return;
    }
    setBusy(true);
    try {
      await api.put(`/private/mrp/planned-orders/${id}/cancel`, { reason });
      toast.success('Planned order cancelled');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Cancel failed'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Factory className="h-6 w-6" />
            MRP Planning
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Multi-level BOM explosion, net requirements, lot sizing and lead-time offsetting — with a
            direct release path into purchase orders.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-28">
            <Label>Horizon (days)</Label>
            <Input
              className="mt-1"
              type="number"
              min={7}
              max={730}
              value={horizon}
              onChange={(e) => setHorizon(e.target.value)}
            />
          </div>
          <Button variant="outline" onClick={() => void load()} disabled={busy}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
          <Button onClick={() => void runMrp()} disabled={busy}>
            <PlayCircle className="mr-2 h-4 w-4" />
            Run MRP
          </Button>
        </div>
      </div>

      {activeRun && activeRun.warnings.length > 0 ? (
        <Alert>
          <CircleAlert className="h-4 w-4" />
          <AlertTitle>
            Run {activeRun.run.run_number} raised {activeRun.warnings.length} warning(s)
          </AlertTitle>
          <AlertDescription>
            <ul className="mt-1 list-inside list-disc text-xs">
              {activeRun.warnings.slice(0, 8).map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Planning items"
          value={analytics?.totals.items ?? 0}
          hint={`${analytics?.totals.bom_lines ?? 0} BOM lines`}
          icon={Boxes}
        />
        <StatCard
          label="Open demand"
          value={analytics?.totals.open_demands ?? 0}
          hint="Independent requirements awaiting a run"
          tone="warn"
          icon={TrendingDown}
        />
        <StatCard
          label="Planned orders"
          value={analytics?.totals.planned_orders ?? 0}
          hint={`${analytics?.totals.released_orders ?? 0} already released`}
          icon={CalendarClock}
        />
        <StatCard
          label="Planned value"
          value={num(analytics?.totals.planned_value ?? 0)}
          hint={`${num(analytics?.totals.released_value ?? 0)} released`}
          icon={ShoppingCart}
        />
      </div>

      <Tabs defaultValue="runs">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="runs">Runs</TabsTrigger>
          <TabsTrigger value="planned">Planned orders</TabsTrigger>
          <TabsTrigger value="items">Item master</TabsTrigger>
          <TabsTrigger value="bom">Bill of materials</TabsTrigger>
          <TabsTrigger value="demands">Demand</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        {/* ------------------------------- RUNS ------------------------------- */}
        <TabsContent value="runs" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Planning runs</CardTitle>
              <CardDescription>
                Every run is immutable: it keeps the requirements, pegging and planned orders it
                produced.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Run</TableHead>
                    <TableHead>Horizon</TableHead>
                    <TableHead>Requirements</TableHead>
                    <TableHead>Planned orders</TableHead>
                    <TableHead>Warnings</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-sm">{r.run_number}</TableCell>
                      <TableCell className="tabular-nums">{r.horizon_days}d</TableCell>
                      <TableCell className="tabular-nums">{r.requirement_count}</TableCell>
                      <TableCell className="tabular-nums">{r.planned_order_count}</TableCell>
                      <TableCell className="tabular-nums">
                        {r.warning_count > 0 ? (
                          <span className="text-amber-600">{r.warning_count}</span>
                        ) : (
                          0
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{r.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void openRun(r.id)}
                        >
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {runs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                        No planning runs yet. Raise demand and press “Run MRP”.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {activeRun ? (
            <Card>
              <CardHeader>
                <CardTitle>Run {activeRun.run.run_number} — net requirements</CardTitle>
                <CardDescription>
                  Gross requirement less on-hand and safety stock, with the demand that drove it.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead>Gross</TableHead>
                      <TableHead>On hand</TableHead>
                      <TableHead>Net</TableHead>
                      <TableHead>Planned</TableHead>
                      <TableHead>Pegged demand</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeRun.requirements.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-mono text-sm">{r.item_code}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {describeItem(r.item_code)}
                        </TableCell>
                        <TableCell className="text-sm">{formatDate(r.due_date)}</TableCell>
                        <TableCell className="tabular-nums">{num(r.gross_qty, 4)}</TableCell>
                        <TableCell className="tabular-nums">{num(r.on_hand_applied, 4)}</TableCell>
                        <TableCell className="tabular-nums font-medium">{num(r.net_qty, 4)}</TableCell>
                        <TableCell className="tabular-nums">{num(r.planned_order_qty, 4)}</TableCell>
                        <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                          {r.pegged_demand ?? '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                    {activeRun.requirements.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">
                          This run produced no requirements.
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        {/* --------------------------- PLANNED ORDERS --------------------------- */}
        <TabsContent value="planned" className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Planned orders</CardTitle>
                <CardDescription>
                  Release selected orders to create real purchase orders through the procurement
                  service.
                </CardDescription>
              </div>
              <Button onClick={() => void releaseOrders()} disabled={busy || !selectedOrders.length}>
                <ShoppingCart className="mr-2 h-4 w-4" />
                Release {selectedOrders.length || ''} to PO
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10" />
                    <TableHead>Item</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Qty</TableHead>
                    <TableHead>Order date</TableHead>
                    <TableHead>Due date</TableHead>
                    <TableHead>Lot rule</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {plannedOrders.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <input
                          type="checkbox"
                          aria-label={`Select ${p.item_code}`}
                          checked={selectedOrders.includes(p.id)}
                          disabled={p.status !== 'planned'}
                          onChange={() => toggleOrder(p.id)}
                        />
                      </TableCell>
                      <TableCell className="font-mono text-sm">{p.item_code}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {describeItem(p.item_code)}
                      </TableCell>
                      <TableCell className="tabular-nums">{num(p.qty, 4)}</TableCell>
                      <TableCell className="text-sm">{formatDate(p.order_date)}</TableCell>
                      <TableCell className="text-sm">{formatDate(p.due_date)}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{p.lot_rule}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={
                            p.status === 'released'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.status === 'cancelled'
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-amber-100 text-amber-800'
                          }
                        >
                          {p.status}
                        </Badge>
                        {p.released_po_ref ? (
                          <span className="ml-2 text-xs text-muted-foreground">
                            {p.released_po_ref}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right">
                        {p.status === 'planned' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void cancelOrder(p.id)}
                          >
                            Cancel
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                  {plannedOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="py-8 text-center text-sm text-muted-foreground">
                        No planned orders yet.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ---------------------------- ITEM MASTER ---------------------------- */}
        <TabsContent value="items">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Planning item master</CardTitle>
                <CardDescription>
                  Lead time, safety stock, on-hand balance and lot-sizing policy per item.
                </CardDescription>
              </div>
              <Button onClick={() => setItemOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Add item
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Lead time</TableHead>
                    <TableHead>On hand</TableHead>
                    <TableHead>Safety stock</TableHead>
                    <TableHead>Lot rule</TableHead>
                    <TableHead>Unit cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="font-mono text-sm">{i.item_code}</TableCell>
                      <TableCell className="font-medium">{i.description}</TableCell>
                      <TableCell className="tabular-nums">{i.lead_time_days}d</TableCell>
                      <TableCell className="tabular-nums">{num(i.on_hand_qty, 4)}</TableCell>
                      <TableCell className="tabular-nums">{num(i.safety_stock, 4)}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{i.lot_rule}</Badge>
                      </TableCell>
                      <TableCell className="tabular-nums">{num(i.unit_cost, 4)}</TableCell>
                    </TableRow>
                  ))}
                  {items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                        No planning items yet.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* -------------------------- BILL OF MATERIALS -------------------------- */}
        <TabsContent value="bom">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Bill of materials</CardTitle>
                <CardDescription>
                  Multi-level structures with scrap allowance. Circular structures are rejected by
                  the server.
                </CardDescription>
              </div>
              <Button onClick={() => setBomOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Add line
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Parent</TableHead>
                    <TableHead>Component</TableHead>
                    <TableHead>Qty per</TableHead>
                    <TableHead>Scrap %</TableHead>
                    <TableHead>Revision</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bom.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="font-mono text-sm">{b.parent_item_code}</TableCell>
                      <TableCell className="font-mono text-sm">{b.component_item_code}</TableCell>
                      <TableCell className="tabular-nums">{num(b.qty_per, 4)}</TableCell>
                      <TableCell className="tabular-nums">{num(b.scrap_pct, 3)}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{b.revision}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {bom.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                        No BOM lines yet.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ------------------------------- DEMAND ------------------------------- */}
        <TabsContent value="demands">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Independent demand</CardTitle>
                <CardDescription>
                  Sales orders, forecasts and manual requirements that drive the explosion.
                </CardDescription>
              </div>
              <Button onClick={() => setDemandOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                Raise demand
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reference</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead>Qty</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {demands.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-mono text-sm">{d.ref_number}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{d.source.replace(/_/g, ' ')}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-sm">{d.item_code}</TableCell>
                      <TableCell className="tabular-nums">{num(d.qty, 4)}</TableCell>
                      <TableCell className="text-sm">{formatDate(d.due_date)}</TableCell>
                      <TableCell className="tabular-nums">{d.priority}</TableCell>
                      <TableCell>
                        <Badge
                          className={
                            d.status === 'open'
                              ? 'bg-amber-100 text-amber-800'
                              : d.status === 'consumed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-700'
                          }
                        >
                          {d.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {demands.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                        No demand raised yet.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ------------------------------ ANALYTICS ------------------------------ */}
        <TabsContent value="analytics" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Top shortages (latest run)</CardTitle>
                <CardDescription>Items with the largest net requirement.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {(analytics?.top_shortages ?? []).map((s) => (
                  <div key={s.item_code} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-mono">{s.item_code}</span>
                      <span className="tabular-nums">{num(s.net_qty, 4)}</span>
                    </div>
                    <Progress
                      value={Math.min(
                        100,
                        (Number(s.net_qty) /
                          Math.max(1, Number(s.net_qty) + Number(s.on_hand))) *
                          100,
                      )}
                    />
                    <p className="text-xs text-muted-foreground">
                      {s.description} · on hand {num(s.on_hand, 4)} · safety{' '}
                      {num(s.safety_stock, 4)} · lead {s.lead_time_days}d
                    </p>
                  </div>
                ))}
                {(analytics?.top_shortages ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No shortages — run MRP to compute requirements.
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Demand horizon</CardTitle>
                <CardDescription>Open demand ordered by how soon it is needed.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead>Week</TableHead>
                      <TableHead>Qty</TableHead>
                      <TableHead>Days</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(analytics?.upcoming_due ?? []).map((d) => (
                      <TableRow key={`${d.item_code}-${d.due_date}`}>
                        <TableCell className="font-mono text-sm">{d.item_code}</TableCell>
                        <TableCell className="text-sm">{formatDate(d.due_date)}</TableCell>
                        <TableCell className="font-mono text-xs">{d.week}</TableCell>
                        <TableCell className="tabular-nums">{num(d.qty, 4)}</TableCell>
                        <TableCell
                          className={`tabular-nums ${d.days_remaining < 0 ? 'text-red-600' : ''}`}
                        >
                          {d.days_remaining}
                        </TableCell>
                      </TableRow>
                    ))}
                    {(analytics?.upcoming_due ?? []).length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                          No open demand.
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Planning mix</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs uppercase text-muted-foreground">Demand by source</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {Object.entries(analytics?.demand_by_source ?? {}).map(([key, value]) => (
                    <li key={key} className="flex justify-between">
                      <span>{key.replace(/_/g, ' ')}</span>
                      <span className="tabular-nums">{value}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs uppercase text-muted-foreground">Demand by status</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {Object.entries(analytics?.demand_by_status ?? {}).map(([key, value]) => (
                    <li key={key} className="flex justify-between">
                      <span>{key}</span>
                      <span className="tabular-nums">{value}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs uppercase text-muted-foreground">Lot rule mix</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {Object.entries(analytics?.lot_rule_mix ?? {}).map(([key, value]) => (
                    <li key={key} className="flex justify-between">
                      <span>{key}</span>
                      <span className="tabular-nums">{value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ------------------------------ ITEM DIALOG ------------------------------ */}
      <Dialog open={itemOpen} onOpenChange={setItemOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Planning item</DialogTitle>
            <DialogDescription>
              Planning parameters drive netting, lot sizing and the order-release date.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Item code</Label>
              <Input
                className="mt-1"
                value={itemForm.item_code}
                onChange={(e) => setItemForm({ ...itemForm, item_code: e.target.value })}
              />
            </div>
            <div>
              <Label>Description</Label>
              <Input
                className="mt-1"
                value={itemForm.description}
                onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
              />
            </div>
            <div>
              <Label>Lead time (days)</Label>
              <Input
                className="mt-1"
                type="number"
                value={itemForm.lead_time_days}
                onChange={(e) => setItemForm({ ...itemForm, lead_time_days: e.target.value })}
              />
            </div>
            <div>
              <Label>Lot rule</Label>
              <Select
                value={itemForm.lot_rule}
                onValueChange={(v) => setItemForm({ ...itemForm, lot_rule: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LOT_RULES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>On hand</Label>
              <Input
                className="mt-1"
                type="number"
                value={itemForm.on_hand_qty}
                onChange={(e) => setItemForm({ ...itemForm, on_hand_qty: e.target.value })}
              />
            </div>
            <div>
              <Label>Safety stock</Label>
              <Input
                className="mt-1"
                type="number"
                value={itemForm.safety_stock}
                onChange={(e) => setItemForm({ ...itemForm, safety_stock: e.target.value })}
              />
            </div>
            <div>
              <Label>Fixed order qty</Label>
              <Input
                className="mt-1"
                type="number"
                value={itemForm.fixed_order_qty}
                onChange={(e) => setItemForm({ ...itemForm, fixed_order_qty: e.target.value })}
              />
            </div>
            <div>
              <Label>EOQ qty</Label>
              <Input
                className="mt-1"
                type="number"
                value={itemForm.eoq_qty}
                onChange={(e) => setItemForm({ ...itemForm, eoq_qty: e.target.value })}
              />
            </div>
            <div>
              <Label>Minimum order qty</Label>
              <Input
                className="mt-1"
                type="number"
                value={itemForm.moq}
                onChange={(e) => setItemForm({ ...itemForm, moq: e.target.value })}
              />
            </div>
            <div>
              <Label>Unit cost</Label>
              <Input
                className="mt-1"
                type="number"
                value={itemForm.unit_cost}
                onChange={(e) => setItemForm({ ...itemForm, unit_cost: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setItemOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void upsertItem()} disabled={busy}>
              Save item
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------- BOM DIALOG ------------------------------- */}
      <Dialog open={bomOpen} onOpenChange={setBomOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>BOM line</DialogTitle>
            <DialogDescription>
              The server rejects any parent/component pair that would create a circular structure.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Parent item</Label>
              <Input
                className="mt-1"
                value={bomForm.parent_item_code}
                onChange={(e) =>
                  setBomForm({ ...bomForm, parent_item_code: e.target.value.toUpperCase() })
                }
              />
            </div>
            <div>
              <Label>Component item</Label>
              <Input
                className="mt-1"
                value={bomForm.component_item_code}
                onChange={(e) =>
                  setBomForm({ ...bomForm, component_item_code: e.target.value.toUpperCase() })
                }
              />
            </div>
            <div>
              <Label>Qty per parent</Label>
              <Input
                className="mt-1"
                type="number"
                step="0.0001"
                value={bomForm.qty_per}
                onChange={(e) => setBomForm({ ...bomForm, qty_per: e.target.value })}
              />
            </div>
            <div>
              <Label>Scrap %</Label>
              <Input
                className="mt-1"
                type="number"
                step="0.1"
                value={bomForm.scrap_pct}
                onChange={(e) => setBomForm({ ...bomForm, scrap_pct: e.target.value })}
              />
            </div>
            <div>
              <Label>Revision</Label>
              <Input
                className="mt-1"
                value={bomForm.revision}
                onChange={(e) => setBomForm({ ...bomForm, revision: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBomOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void createBomLine()} disabled={busy}>
              Add line
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ----------------------------- DEMAND DIALOG ----------------------------- */}
      <Dialog open={demandOpen} onOpenChange={setDemandOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Raise demand</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Source</Label>
              <Select
                value={demandForm.source}
                onValueChange={(v) => setDemandForm({ ...demandForm, source: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEMAND_SOURCES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Reference</Label>
              <Input
                className="mt-1"
                value={demandForm.ref_number}
                onChange={(e) => setDemandForm({ ...demandForm, ref_number: e.target.value })}
                placeholder="SO-2026-0001"
              />
            </div>
            <div>
              <Label>Item code</Label>
              <Input
                className="mt-1"
                value={demandForm.item_code}
                onChange={(e) =>
                  setDemandForm({ ...demandForm, item_code: e.target.value.toUpperCase() })
                }
              />
            </div>
            <div>
              <Label>Quantity</Label>
              <Input
                className="mt-1"
                type="number"
                value={demandForm.qty}
                onChange={(e) => setDemandForm({ ...demandForm, qty: e.target.value })}
              />
            </div>
            <div>
              <Label>Due date</Label>
              <Input
                className="mt-1"
                type="date"
                value={demandForm.due_date}
                onChange={(e) => setDemandForm({ ...demandForm, due_date: e.target.value })}
              />
            </div>
            <div>
              <Label>Priority (1 = highest)</Label>
              <Input
                className="mt-1"
                type="number"
                min={1}
                max={10}
                value={demandForm.priority}
                onChange={(e) => setDemandForm({ ...demandForm, priority: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDemandOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void createDemand()} disabled={busy}>
              Raise demand
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
