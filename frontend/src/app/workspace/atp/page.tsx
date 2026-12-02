'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Search,
  Package,
  Truck,
  Factory,
  Calendar,
  AlertTriangle,
  ChevronRight,
  Edit,
  Trash2,
  BarChart2,
  ArrowUpRight,
  ArrowDownRight,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiDelete, apiErrorMessage } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Modal } from '@/components/ui/modal';
import { Toaster, toast } from 'sonner';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const DEMAND_TYPE_COLORS: Record<string, string> = {
  sales_order: 'primary',
  purchase_order: 'blue',
  production_order: 'amber',
  transfer_order: 'purple',
  forecast: 'secondary',
  manual: 'outline',
};

const SUPPLY_TYPE_COLORS: Record<string, string> = {
  purchase_order: 'blue',
  production_order: 'amber',
  transfer_in: 'purple',
  stock_receipt: 'green',
  on_hand: 'primary',
  safety_stock: 'destructive',
};

type Tab = 'overview' | 'demands' | 'supplies' | 'snapshots' | 'policies' | 'promises';

export default function AtpPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<{
    totalDemands: number;
    totalSupplies: number;
    totalPromises: number;
    itemsAtRisk: number;
  } | null>(null);
  const [demands, setDemands] = useState<any[]>([]);
  const [supplies, setSupplies] = useState<any[]>([]);
  const [snapshots, setSnapshots] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [promises, setPromises] = useState<any[]>([]);
  const [atpResult, setAtpResult] = useState<any>(null);
  const [calcItemId, setCalcItemId] = useState('');
  const [calcWarehouseId, setCalcWarehouseId] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([
        fetchDemands(),
        fetchSupplies(),
        fetchSnapshots(),
        fetchPolicies(),
        fetchPromises(),
      ]);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchDemands = async () => {
    const res = await apiGet<any>('/api/v1/private/atp/demands', { params: { page: 1, limit: 200 } });
    setDemands(res?.data ?? res ?? []);
  };

  const fetchSupplies = async () => {
    const res = await apiGet<any>('/api/v1/private/atp/supplies', { params: { page: 1, limit: 200 } });
    setSupplies(res?.data ?? res ?? []);
  };

  const fetchSnapshots = async () => {
    const res = await apiGet<any>('/api/v1/private/atp/snapshots', { params: { page: 1, limit: 200 } });
    setSnapshots(res?.data ?? res ?? []);
  };

  const fetchPolicies = async () => {
    const res = await apiGet<any>('/api/v1/private/atp/policies');
    setPolicies(res ?? []);
  };

  const fetchPromises = async () => {
    const res = await apiGet<any>('/api/v1/private/atp/promises', { params: { page: 1, limit: 200 } });
    setPromises(res?.data ?? res ?? []);
  };

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const calculateAtp = async () => {
    if (!calcItemId) {
      toast.error('Select an item to calculate ATP');
      return;
    }
    try {
      const result = await apiPost<any>('/api/v1/private/atp/calculate', {
        itemId: calcItemId,
        warehouseId: calcWarehouseId || undefined,
        horizon: 'daily',
      });
      setAtpResult(result);
      toast.success('ATP/CTP calculated');
      await fetchData();
    } catch (err) {
      toast.error(apiErrorMessage(err));
    }
  };


  const totalDemands = demands.length;
  const totalSupplies = supplies.length;
  const totalPromises = promises.length;

  // Items at risk: where latest snapshot ATP <= 0
  let itemsAtRisk = 0;
  const latestSnapshots = new Map<string, any>();
  for (const s of snapshots) {
    const key = `${s.itemId}-${s.warehouseId || 'none'}`;
    if (!latestSnapshots.has(key) || new Date(s.snapshotDate) > new Date(latestSnapshots.get(key).snapshotDate)) {
      latestSnapshots.set(key, s);
    }
  }
  for (const s of latestSnapshots.values()) {
    if (Number(s.availableToPromise || 0) <= 0) itemsAtRisk++;
  }

  return (
    <div className="space-y-6">
      <Toaster />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Available-to-Promise / CTP</h1>
          <p className="text-muted-foreground">
            Real-time supply/demand netting across daily, weekly and monthly horizons.
          </p>
        </div>
        <Button onClick={fetchData} size="sm" disabled={loading}>
          <RefreshCw className="mr-2 h-4 w-4 animate-[spin_1s_linear]" /> Refresh
        </Button>
      </div>

      {!loading && stats ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Total Demands" value={totalDemands} subtitle="Open demand lines" icon={Package} color="blue" />
          <StatCard title="Total Supplies" value={totalSupplies} subtitle="Supply sources" icon={Truck} color="green" />
          <StatCard title="Promised Orders" value={totalPromises} subtitle="Pegged commitments" icon={Factory} color="amber" />
          <StatCard title="Items At Risk" value={itemsAtRisk} subtitle="ATP ≤ 0" icon={AlertTriangle} color="red" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-32" />)}
        </div>
      )}

      <Tabs defaultValue="overview" value={tab} onValueChange={(v) => setTab(v as Tab)} className="mt-4">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="demands">Demands</TabsTrigger>
          <TabsTrigger value="supplies">Supplies</TabsTrigger>
          <TabsTrigger value="snapshots">Snapshots</TabsTrigger>
          <TabsTrigger value="policies">Policies</TabsTrigger>
          <TabsTrigger value="promises">Promises</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2 p-6">
              <h3 className="text-lg font-bold mb-4">ATP Calculator</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <Input
                  label="Item ID (UUID)"
                  placeholder="Select an item"
                  value={calcItemId}
                  onChange={(e) => setCalcItemId(e.target.value)}
                />
                <Input
                  label="Warehouse ID (UUID, optional)"
                  placeholder="All warehouses"
                  value={calcWarehouseId}
                  onChange={(e) => setCalcWarehouseId(e.target.value)}
                />
                <Select label="Horizon" value="daily" onValueChange={() => {}} options={['daily', 'weekly', 'monthly']} className="md:col-span-1" />
              </div>
              <Button onClick={calculateAtp} disabled={!calcItemId || loading}>
                <BarChart2 className="mr-2 h-4 w-4" /> Calculate ATP/CTP
              </Button>

              {atpResult && (
                <div className="mt-6 space-y-4">
                  <h4 className="font-semibold">Results for Item {atpResult.itemCode || atpResult.itemId}</h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="p-3 bg-muted/50 rounded-lg">
                      <p className="text-xs text-muted-foreground">On Hand</p>
                      <p className="text-xl font-bold">{Number(atpResult.onHand || 0).toLocaleString()}</p>
                    </div>
                    <div className="p-3 bg-green-50 rounded-lg border border-green-200">
                      <p className="text-xs text-green-700">ATP</p>
                      <p className="text-xl font-bold text-green-700">{Number(atpResult.availableToPromise || 0).toLocaleString()}</p>
                    </div>
                    <div className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                      <p className="text-xs text-amber-700">CTP</p>
                      <p className="text-xl font-bold text-amber-700">{Number(atpResult.capableToPromise || 0).toLocaleString()}</p>
                    </div>
                    <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                      <p className="text-xs text-blue-700">Net Change</p>
                      <p className="text-xl font-bold text-blue-700">{Number(atpResult.netChange || 0).toLocaleString()}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-3 bg-muted/50 rounded-lg">
                      <p className="text-xs text-muted-foreground">First Promise Date</p>
                      <p className="font-medium">{atpResult.firstPromiseDate || '—'}</p>
                    </div>
                    <div className="p-3 bg-muted/50 rounded-lg">
                      <p className="text-xs text-muted-foreground">First CTP Date</p>
                      <p className="font-medium">{atpResult.firstCpPromiseDate || '—'}</p>
                    </div>
                  </div>
                </div>
              )}
            </Card>

            <Card className="p-6">
              <h3 className="text-lg font-bold mb-4">Latest Snapshots</h3>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {loading || latestSnapshots.size === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">No snapshots available. Calculate ATP to generate.</div>
                ) : (
                  Array.from(latestSnapshots.values())
                    .sort((a, b) => Number(b.availableToPromise || 0) - Number(a.availableToPromise || 0))
                    .slice(0, 10)
                    .map((s) => (
                      <div key={s.id} className="flex items-center justify-between p-2 bg-muted/50 rounded">
                        <div>
                          <p className="text-sm font-medium">{s.itemCode || s.itemId}</p>
                          <p className="text-xs text-muted-foreground">{s.itemName}</p>
                        </div>
                        <div className="text-right">
                          <p className={`text-sm font-bold ${Number(s.availableToPromise || 0) <= 0 ? 'text-red-600' : 'text-green-600'}`}>
                            {Number(s.availableToPromise || 0).toLocaleString()}
                          </p>
                          <p className="text-xs text-muted-foreground">ATP</p>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="demands" className="mt-4 space-y-4">
          <DemandSection demands={demands} loading={loading} onCreate={fetchData} />
        </TabsContent>
        <TabsContent value="supplies" className="mt-4 space-y-4">
          <SupplySection supplies={supplies} loading={loading} onCreate={fetchData} />
        </TabsContent>
        <TabsContent value="snapshots" className="mt-4 space-y-4">
          <SnapshotSection snapshots={snapshots} loading={loading} />
        </TabsContent>
        <TabsContent value="policies" className="mt-4 space-y-4">
          <PolicySection policies={policies} loading={loading} onCreate={fetchData} />
        </TabsContent>
        <TabsContent value="promises" className="mt-4 space-y-4">
          <PromiseSection promises={promises} loading={loading} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function StatCard({ title, value, subtitle, icon: Icon, color }: { title: string; value: React.ReactNode; subtitle: string; icon: any; color: string }) {
  const borderColor = color === 'primary' ? 'border-primary' : color === 'blue' ? 'border-blue-500' : color === 'green' ? 'border-green-500' : color === 'amber' ? 'border-amber-500' : 'border-red-500';
  return (
    <Card className="border p-5">
      <div className="flex flex-row items-center justify-between space-y-0 pb-2">
        <div className="space-y-1">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <div className={`w-9 h-9 rounded-lg bg-${color}-50 flex items-center justify-center text-${color}-600 border ${borderColor}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}

/* ---------- Demands ---------- */

function DemandSection({ demands, loading, onCreate }: { demands: any[]; loading: boolean; onCreate: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    itemId: '', itemCode: '', itemName: '',
    warehouseId: '', warehouseCode: '',
    demandType: 'sales_order', sourceId: '', sourceCode: '',
    quantity: '', requiredDate: '', priority: 0, notes: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/v1/private/atp/demands', {
        ...form,
        quantity: Number(form.quantity),
        priority: Number(form.priority),
      });
      toast.success('Demand created');
      setOpen(false);
      setForm({ itemId: '', itemCode: '', itemName: '', warehouseId: '', warehouseCode: '', demandType: 'sales_order', sourceId: '', sourceCode: '', quantity: '', requiredDate: '', priority: 0, notes: '' });
      onCreate();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to create demand'));
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-4 items-end">
      <div className="flex w-full flex-col lg:flex-row gap-2 items-end lg:items-center">
        <Input placeholder="Search demands…" className="w-full md:w-80" />
        <Select placeholder="Type" value="" onValueChange={() => {}} className="w-48" />
      </div>
      <Button onClick={() => setOpen(true)}><Plus className="mr-2 h-4 w-4" /> Add Demand</Button>
      <div className="w-full overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b">
              <th className="text-left pb-2 font-medium">Item</th>
              <th className="text-left pb-2 font-medium">Type</th>
              <th className="text-right pb-2 font-medium">Qty</th>
              <th className="text-center pb-2 font-medium">Required</th>
              <th className="text-left pb-2 font-medium">Source</th>
              <th className="text-center pb-2 font-medium">Priority</th>
            </tr>
          </thead>
          <tbody>
            {loading ? <tr><td colSpan={6}><Skeleton className="h-48 w-full" /></td></tr> : demands.length === 0 ? <tr><td colSpan={6} className="text-center py-8 text-muted-foreground">No demands.</td></tr> : demands.map((d) => (
              <tr key={d.id} className="border-b hover:bg-muted/50">
                <td className="font-medium">{d.itemCode}</td>
                <td><Badge variant={DEMAND_TYPE_COLORS[d.demandType] || 'secondary'}>{d.demandType}</Badge></td>
                <td className="text-right font-mono text-xs">{Number(d.quantity || 0).toLocaleString()}</td>
                <td className="text-center text-xs">{d.requiredDate}</td>
                <td className="text-xs text-muted-foreground">{d.sourceCode || '—'}</td>
                <td className="text-center text-xs">{d.priority}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={open} onOpenChange={setOpen}>
        <div className="p-6">
          <h2 className="text-lg font-bold mb-4">Create Demand</h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input label="Item ID" value={form.itemId} onChange={(e) => setForm({...form, itemId: e.target.value})} />
            <Input label="Item Code" value={form.itemCode} onChange={(e) => setForm({...form, itemCode: e.target.value})} />
            <Input label="Item Name" value={form.itemName} onChange={(e) => setForm({...form, itemName: e.target.value})} />
            <Input label="Warehouse ID" value={form.warehouseId} onChange={(e) => setForm({...form, warehouseId: e.target.value})} />
            <Select label="Demand Type" value={form.demandType} onValueChange={(v) => setForm({...form, demandType: v})} options={['sales_order','purchase_order','production_order','transfer_order','forecast','manual']} />
            <Input label="Source ID" value={form.sourceId} onChange={(e) => setForm({...form, sourceId: e.target.value})} />
            <Input type="number" step="0.0001" label="Quantity" value={form.quantity} onChange={(e) => setForm({...form, quantity: e.target.value})} />
            <Input type="date" label="Required Date" value={form.requiredDate} onChange={(e) => setForm({...form, requiredDate: e.target.value})} />
            <Input type="number" label="Priority" value={form.priority} onChange={(e) => setForm({...form, priority: Number(e.target.value) || 0})} />
            <Input label="Notes" value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})} className="md:col-span-2" />
            <div className="md:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Create Demand</Button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}

/* ---------- Supplies ---------- */

function SupplySection({ supplies, loading, onCreate }: { supplies: any[]; loading: boolean; onCreate: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    itemId: '', itemCode: '', itemName: '',
    warehouseId: '', warehouseCode: '',
    supplyType: 'purchase_order', sourceId: '', sourceCode: '',
    quantity: '', availableDate: '', expiresOn: '', notes: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiPost('/api/v1/private/atp/supplies', {
        ...form,
        quantity: Number(form.quantity),
      });
      toast.success('Supply created');
      setOpen(false);
      setForm({ itemId: '', itemCode: '', itemName: '', warehouseId: '', warehouseCode: '', supplyType: 'purchase_order', sourceId: '', sourceCode: '', quantity: '', availableDate: '', expiresOn: '', notes: '' });
      onCreate();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to create supply'));
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-4 items-end">
      <div className="flex w-full flex-col lg:flex-row gap-2 items-end lg:items-center">
        <Input placeholder="Search supplies…" className="w-full md:w-80" />
        <Select placeholder="Type" value="" onValueChange={() => {}} className="w-48" />
      </div>
      <Button onClick={() => setOpen(true)}><Plus className="mr-2 h-4 w-4" /> Add Supply</Button>
      <div className="w-full overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b">
              <th className="text-left pb-2 font-medium">Item</th>
              <th className="text-left pb-2 font-medium">Type</th>
              <th className="text-right pb-2 font-medium">Qty</th>
              <th className="text-center pb-2 font-medium">Available</th>
              <th className="text-right pb-2 font-medium">Committed</th>
              <th className="text-left pb-2 font-medium">Source</th>
            </tr>
          </thead>
          <tbody>
            {loading ? <tr><td colSpan={6}><Skeleton className="h-48 w-full" /></td></tr> : supplies.length === 0 ? <tr><td colSpan={6} className="text-center py-8 text-muted-foreground">No supplies.</td></tr> : supplies.map((s) => (
              <tr key={s.id} className="border-b hover:bg-muted/50">
                <td className="font-medium">{s.itemCode}</td>
                <td><Badge variant={SUPPLY_TYPE_COLORS[s.supplyType] || 'secondary'}>{s.supplyType}</Badge></td>
                <td className="text-right font-mono text-xs">{Number(s.quantity || 0).toLocaleString()}</td>
                <td className="text-center text-xs">{s.availableDate}</td>
                <td className="text-right font-mono text-xs">{Number(s.committedQuantity || 0).toLocaleString()}</td>
                <td className="text-xs text-muted-foreground">{s.sourceCode || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={open} onOpenChange={setOpen}>
        <div className="p-6">
          <h2 className="text-lg font-bold mb-4">Create Supply</h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input label="Item ID" value={form.itemId} onChange={(e) => setForm({...form, itemId: e.target.value})} />
            <Input label="Item Code" value={form.itemCode} onChange={(e) => setForm({...form, itemCode: e.target.value})} />
            <Input label="Item Name" value={form.itemName} onChange={(e) => setForm({...form, itemName: e.target.value})} />
            <Input label="Warehouse ID" value={form.warehouseId} onChange={(e) => setForm({...form, warehouseId: e.target.value})} />
            <Select label="Supply Type" value={form.supplyType} onValueChange={(v) => setForm({...form, supplyType: v})} options={['purchase_order','production_order','transfer_in','stock_receipt','on_hand','safety_stock']} />
            <Input label="Source ID" value={form.sourceId} onChange={(e) => setForm({...form, sourceId: e.target.value})} />
            <Input type="number" step="0.0001" label="Quantity" value={form.quantity} onChange={(e) => setForm({...form, quantity: e.target.value})} />
            <Input type="date" label="Available Date" value={form.availableDate} onChange={(e) => setForm({...form, availableDate: e.target.value})} />
            <Input type="date" label="Expires On (optional)" value={form.expiresOn} onChange={(e) => setForm({...form, expiresOn: e.target.value})} />
            <Input label="Notes" value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})} className="md:col-span-2" />
            <div className="md:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Create Supply</Button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}

/* ---------- Snapshots ---------- */

function SnapshotSection({ snapshots, loading }: { snapshots: any[]; loading: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th className="text-left pb-2 font-medium">Item</th>
            <th className="text-left pb-2 font-medium">Horizon</th>
            <th className="text-right pb-2 font-medium">On Hand</th>
            <th className="text-right pb-2 font-medium">ATP</th>
            <th className="text-right pb-2 font-medium">CTP</th>
            <th className="text-center pb-2 font-medium">Snapshot Date</th>
          </tr>
        </thead>
        <tbody>
          {loading ? <tr><td colSpan={6}><Skeleton className="h-48 w-full" /></td></tr> : snapshots.length === 0 ? <tr><td colSpan={6} className="text-center py-8 text-muted-foreground">No snapshots.</td></tr> : snapshots.map((s) => (
            <tr key={s.id} className="border-b">
              <td className="font-medium">{s.itemCode}</td>
              <td><Badge variant="outline">{s.horizon}</Badge></td>
              <td className="text-right font-mono text-xs">{Number(s.onHand || 0).toLocaleString()}</td>
              <td className={`text-right font-mono text-xs ${Number(s.availableToPromise || 0) <= 0 ? 'text-red-600' : 'text-green-600'}`}>{Number(s.availableToPromise || 0).toLocaleString()}</td>
              <td className="text-right font-mono text-xs">{Number(s.capableToPromise || 0).toLocaleString()}</td>
              <td className="text-center text-xs">{s.snapshotDate}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Policies ---------- */

function PolicySection({ policies, loading, onCreate }: { policies: any[]; loading: boolean; onCreate: () => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th className="text-left pb-2 font-medium">Item</th>
            <th className="text-left pb-2 font-medium">Warehouse</th>
            <th className="text-right pb-2 font-medium">Horizon (days)</th>
            <th className="text-center pb-2 font-medium">Time Fence</th>
            <th className="text-center pb-2 font-medium">Incl. Forecasts</th>
            <th className="text-center pb-2 font-medium">Pegging</th>
          </tr>
        </thead>
        <tbody>
          {loading ? <tr><td colSpan={6}><Skeleton className="h-32 w-full" /></td></tr> : policies.length === 0 ? <tr><td colSpan={6} className="text-center py-8 text-muted-foreground">No custom policies. Using defaults.</td></tr> : policies.map((p) => (
            <tr key={p.id} className="border-b">
              <td className="font-medium">{p.itemId || 'Global'}</td>
              <td className="text-xs text-muted-foreground">{p.warehouseId || 'All'}</td>
              <td className="text-right font-mono text-xs">{p.horizonDays}</td>
              <td className="text-center text-xs">{p.timeFenceDays}d</td>
              <td className="text-center"><Badge variant={p.includeForecasts ? 'success' : 'secondary'}>{p.includeForecasts ? 'Yes' : 'No'}</Badge></td>
              <td className="text-center"><Badge variant={p.peggingEnabled ? 'success' : 'secondary'}>{p.peggingEnabled ? 'On' : 'Off'}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Promises ---------- */

function PromiseSection({ promises, loading }: { promises: any[]; loading: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th className="text-left pb-2 font-medium">Demand ID</th>
            <th className="text-left pb-2 font-medium">Item</th>
            <th className="text-right pb-2 font-medium">Qty</th>
            <th className="text-center pb-2 font-medium">Promised</th>
            <th className="text-center pb-2 font-medium">Type</th>
            <th className="text-center pb-2 font-medium">Pegs</th>
          </tr>
        </thead>
        <tbody>
          {loading ? <tr><td colSpan={6}><Skeleton className="h-48 w-full" /></td></tr> : promises.length === 0 ? <tr><td colSpan={6} className="text-center py-8 text-muted-foreground">No promises.</td></tr> : promises.map((p) => (
            <tr key={p.id} className="border-b">
              <td className="font-mono text-xs">{p.demandId.slice(0, 8)}…</td>
              <td className="font-medium">{p.itemId.slice(0, 8)}…</td>
              <td className="text-right font-mono text-xs">{Number(p.quantity || 0).toLocaleString()}</td>
              <td className="text-center text-xs">{p.promisedDate}</td>
              <td className="text-center"><Badge variant={p.isCtp ? 'warning' : 'default'}>{p.isCtp ? 'CTP' : 'ATP'}</Badge></td>
              <td className="text-center text-xs">{Array.isArray(p.pegChain) ? p.pegChain.length : 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}