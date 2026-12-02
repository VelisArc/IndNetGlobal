'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Boxes, CircleAlert, GitBranch, Layers3, PackageCheck, Plus, RefreshCw, Wrench } from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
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

type Tab = 'overview' | 'boms' | 'explosion' | 'kits' | 'assembly';
type Action = 'bom' | 'status' | 'kit' | 'order' | 'issue' | 'complete';

const variant = (status: string): any => {
  if (['active', 'completed', 'issued', 'verified'].includes(status)) return 'default';
  if (['draft', 'released', 'planned', 'in_progress'].includes(status)) return 'secondary';
  if (['obsolete', 'scrapped', 'cancelled', 'short', 'retired'].includes(status)) return 'destructive';
  return 'secondary';
};
const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

interface Form {
  product_sku: string; product_name: string; version: string; uom: string;
  yield_pct: string; lines: string; status: string; kit_code: string; kit_name: string;
  pack_size: string; bom_id: string; quantity_to_build: string; warehouse_code: string;
  stock: string; issues: string; produced_quantity: string; scrapped_quantity: string;
  quantity: string;
}
const emptyForm = (): Form => ({
  product_sku: '', product_name: '', version: '1.0', uom: 'EA', yield_pct: '100',
  lines: '[{"component_sku":"PART-A","component_name":"Part A","quantity":2,"unit_cost":100}]',
  status: 'active', kit_code: '', kit_name: '', pack_size: '1', bom_id: '',
  quantity_to_build: '10', warehouse_code: 'MAIN', stock: '{"PART-A":100}',
  issues: '[]', produced_quantity: '10', scrapped_quantity: '0', quantity: '10',
});

export default function BomPage() {
  const [summary, setSummary] = useState<any>(null);
  const [boms, setBoms] = useState<any[]>([]);
  const [kits, setKits] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [selectedBom, setSelectedBom] = useState<string>('');
  const [selectedOrder, setSelectedOrder] = useState<string>('');
  const [explosion, setExplosion] = useState<any>(null);
  const [orderDetail, setOrderDetail] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [busy, setBusy] = useState(false);
  const set = (key: keyof Form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const loadLists = useCallback(async () => {
    setLoading(true);
    try {
      const [s, b, k, o] = await Promise.all([
        apiGet<any>('/private/bom/dashboard'),
        apiGet<any>('/private/bom/boms?limit=100'),
        apiGet<any>('/private/bom/kits?limit=100'),
        apiGet<any>('/private/bom/assembly-orders?limit=100'),
      ]);
      setSummary(s);
      setBoms(b?.items || []);
      setKits(k?.items || []);
      setOrders(o?.items || []);
      if (!selectedBom && b?.items?.length) setSelectedBom(b.items[0].id);
      if (!selectedOrder && o?.items?.length) setSelectedOrder(o.items[0].id);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [selectedBom, selectedOrder]);
  useEffect(() => { void loadLists(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const explode = async (id = selectedBom, quantity = form.quantity) => {
    if (!id) return;
    try {
      const result = await apiGet<any>(`/private/bom/boms/${id}/explosion?quantity=${quantity}`);
      setExplosion(result);
    } catch (error) {
      toast.error(apiErrorMessage(error));
    }
  };
  const openOrder = async (id: string) => {
    setSelectedOrder(id);
    try {
      const detail = await apiGet<any>(`/private/bom/assembly-orders/${id}`);
      setOrderDetail(detail);
    } catch (error) { toast.error(apiErrorMessage(error)); }
  };
  const run = async (url: string, method: 'post' | 'patch' = 'post', body?: any, success = 'Saved successfully') => {
    setBusy(true);
    try {
      if (method === 'post') await apiPost(url, body || {});
      else await apiPatch(url, body || {});
      toast.success(success);
      setAction(null);
      await loadLists();
      if (selectedOrder) await openOrder(selectedOrder);
      if (selectedBom) await explode(selectedBom);
    } catch (error) { toast.error(apiErrorMessage(error)); }
    finally { setBusy(false); }
  };

  const open = (next: Action, target: any = {}) => {
    setForm({
      ...emptyForm(), bom_id: selectedBom || '',
      ...target,
    });
    setAction(next);
  };
  const parseJson = (value: string, label: string): any => {
    try { return JSON.parse(value); } catch { toast.error(`${label} must be valid JSON`); return null; }
  };
  const submit = async () => {
    if (!action) return;
    switch (action) {
      case 'bom': {
        const lines = parseJson(form.lines, 'Lines');
        if (!lines) return;
        await run('/private/bom/boms', 'post', {
          product_sku: form.product_sku, product_name: form.product_name, version: form.version,
          uom: form.uom, yield_pct: num(form.yield_pct, 100), lines,
        }, 'BOM created');
        break;
      }
      case 'status':
        await run(`/private/bom/boms/${form.bom_id}/status`, 'patch', { status: form.status }, 'BOM status updated');
        break;
      case 'kit':
        await run('/private/bom/kits', 'post', {
          kit_code: form.kit_code, kit_name: form.kit_name, pack_size: num(form.pack_size, 1),
          bom_id: form.bom_id || undefined,
        }, 'Kit created');
        break;
      case 'order': {
        const stock = parseJson(form.stock, 'Stock');
        if (!stock) return;
        await run('/private/bom/assembly-orders', 'post', {
          bom_id: form.bom_id, quantity_to_build: num(form.quantity_to_build),
          warehouse_code: form.warehouse_code, stock,
        }, 'Assembly order created');
        break;
      }
      case 'issue': {
        const issues = parseJson(form.issues, 'Issue lines');
        if (!issues) return;
        await run(`/private/bom/assembly-orders/${form.bom_id}/issue`, 'post', { lines: issues }, 'Components issued');
        break;
      }
      case 'complete':
        await run(`/private/bom/assembly-orders/${form.bom_id}/complete`, 'post', {
          produced_quantity: num(form.produced_quantity), scrapped_quantity: num(form.scrapped_quantity),
        }, 'Assembly completed');
        break;
    }
  };

  const statCards = [
    { label: 'Active BOMs', value: summary?.active_boms ?? '—', icon: GitBranch },
    { label: 'Draft BOMs', value: summary?.draft_boms ?? '—', icon: Layers3 },
    { label: 'In-progress orders', value: summary?.in_progress_orders ?? '—', icon: Wrench },
    { label: 'Short components', value: summary?.short_components ?? '—', icon: CircleAlert },
  ];

  return (
    <div className="space-y-6 p-6">
      <Toaster />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Bill of Materials & Assembly</h1>
          <p className="text-sm text-muted-foreground">Multi-level BOM explosion, kitting, feasibility and yield-tracked assembly orders.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void loadLists()}><RefreshCw className="h-4 w-4" /> Refresh</Button>
          <Button onClick={() => open('bom')}><Plus className="h-4 w-4" /> New BOM</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => (
          <Card key={card.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{card.label}</span>
              <card.icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-2 text-2xl font-semibold">{card.value}</div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {(['overview', 'boms', 'explosion', 'kits', 'assembly'] as Tab[]).map((item) => (
          <Button key={item} size="sm" variant={tab === item ? 'primary' : 'outline'} onClick={() => setTab(item)}>
            {item[0].toUpperCase() + item.slice(1)}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : (
        <>
          {tab === 'overview' && (
            <div className="grid gap-4 md:grid-cols-2">
              <Card className="p-5">
                <h2 className="mb-3 font-medium">Assembly throughput</h2>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span>Released orders</span><span className="font-medium">{summary?.released_orders ?? '—'}</span></div>
                  <div className="flex justify-between"><span>Average yield</span><span className="font-medium">{num(summary?.average_yield_pct).toFixed(2)}%</span></div>
                  <div className="flex justify-between"><span>Short components</span><span className="font-medium">{summary?.short_components ?? '—'}</span></div>
                </div>
              </Card>
              <Card className="p-5">
                <h2 className="mb-3 font-medium">Quick actions</h2>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => open('bom')}>New BOM</Button>
                  <Button size="sm" variant="outline" onClick={() => open('kit')}>New kit</Button>
                  <Button size="sm" variant="outline" onClick={() => open('order')}>New assembly order</Button>
                </div>
              </Card>
            </div>
          )}

          {tab === 'boms' && (
            <Card className="overflow-hidden">
              <div className="flex justify-end p-3"><Button size="sm" onClick={() => open('bom')}><Plus className="h-4 w-4" /> New BOM</Button></div>
              {boms.length === 0 ? <div className="p-5"><EmptyState title="No BOMs" description="Create a multi-level BOM with component lines." /></div> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground"><tr><th className="py-2">Number</th><th>Product</th><th>SKU</th><th>Yield</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {boms.map((bom) => (
                      <tr key={bom.id} className="border-t">
                        <td className="py-2 font-medium">{bom.bom_number}</td>
                        <td>{bom.product_name}</td><td>{bom.product_sku}</td>
                        <td>{num(bom.yield_pct)}%</td>
                        <td><Badge variant={variant(bom.status)}>{bom.status}</Badge></td>
                        <td className="text-right space-x-1">
                          <Button size="sm" variant="ghost" onClick={() => { setSelectedBom(bom.id); void explode(bom.id); setTab('explosion'); }}>Explode</Button>
                          {bom.status === 'draft' && <Button size="sm" variant="ghost" onClick={() => open('status', { bom_id: bom.id, status: 'active' })}>Activate</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          )}

          {tab === 'explosion' && (
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-end gap-2">
                <div className="min-w-[220px]">
                  <label className="text-xs text-muted-foreground">BOM</label>
                  <Select value={selectedBom} onValueChange={(value) => { setSelectedBom(value); void explode(value); }}>
                    <option value="">Select BOM</option>
                    {boms.map((bom) => <option key={bom.id} value={bom.id}>{bom.bom_number} — {bom.product_name}</option>)}
                  </Select>
                </div>
                <div className="w-32">
                  <label className="text-xs text-muted-foreground">Quantity</label>
                  <Input value={form.quantity} onChange={(e) => set('quantity', e.target.value)} />
                </div>
                <Button size="sm" onClick={() => void explode()}>Explode</Button>
              </div>
              {!explosion ? <EmptyState title="No explosion yet" description="Select a BOM and explode it to see component requirements." /> : (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-4 text-sm">
                    <span>Levels: <strong>{num(explosion.max_depth)}</strong></span>
                    <span>Material cost: <strong>₹{num(explosion.total_cost).toLocaleString('en-IN')}</strong></span>
                    <span>Cycles: <strong>{explosion.cycles?.length || 0}</strong></span>
                  </div>
                  {(explosion.cycles || []).length > 0 && <div className="rounded-lg border border-destructive p-3 text-sm text-destructive">{explosion.cycles[0]}</div>}
                  <table className="w-full text-sm">
                    <thead className="text-left text-muted-foreground"><tr><th className="py-2">Level</th><th>Component</th><th>SKU</th><th>Qty</th><th>Wastage</th><th>Unit cost</th><th>Extended</th></tr></thead>
                    <tbody>
                      {(explosion.lines || []).map((line: any, index: number) => (
                        <tr key={`${line.sku}-${index}`} className="border-t">
                          <td className="py-1">{line.level}</td>
                          <td className="pl-[calc(var(--level,0)*1rem)]">{line.path?.join(' › ')}</td>
                          <td>{line.sku}</td>
                          <td>{num(line.quantity).toFixed(4)} {line.uom}</td>
                          <td>{num(line.wastage_pct)}%</td>
                          <td>₹{num(line.unit_cost).toFixed(2)}</td>
                          <td>₹{num(line.extended_cost).toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {tab === 'kits' && (
            <Card className="overflow-hidden">
              <div className="flex justify-end p-3"><Button size="sm" onClick={() => open('kit')}><Plus className="h-4 w-4" /> New kit</Button></div>
              {kits.length === 0 ? <div className="p-5"><EmptyState title="No kits" description="Define a kit bound to an active BOM." /></div> : (
                <table className="w-full text-sm">
                  <thead className="text-left text-muted-foreground"><tr><th className="py-2">Code</th><th>Name</th><th>Pack</th><th>Status</th></tr></thead>
                  <tbody>{kits.map((kit) => (
                    <tr key={kit.id} className="border-t"><td className="py-2 font-medium">{kit.kit_code}</td><td>{kit.kit_name}</td><td>{num(kit.pack_size)}</td><td><Badge variant={variant(kit.status)}>{kit.status}</Badge></td></tr>
                  ))}</tbody>
                </table>
              )}
            </Card>
          )}

          {tab === 'assembly' && (
            <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
              <Card className="overflow-hidden">
                <div className="flex justify-end p-3"><Button size="sm" onClick={() => open('order')}><Plus className="h-4 w-4" /> New order</Button></div>
                {orders.length === 0 ? <div className="p-5"><EmptyState title="No assembly orders" description="Create an order to check component feasibility." /></div> : (
                  <table className="w-full text-sm">
                    <thead className="text-left text-muted-foreground"><tr><th className="py-2">Order</th><th>Build qty</th><th>Produced</th><th>Yield</th><th>Status</th></tr></thead>
                    <tbody>{orders.map((order) => (
                      <tr key={order.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => void openOrder(order.id)}>
                        <td className="py-2 font-medium">{order.order_number}</td>
                        <td>{num(order.quantity_to_build)}</td><td>{num(order.produced_quantity)}</td>
                        <td>{num(order.yield_pct)}%</td>
                        <td><Badge variant={variant(order.status)}>{order.status}</Badge></td>
                      </tr>
                    ))}</tbody>
                  </table>
                )}
              </Card>
              <Card className="p-4">
                {!orderDetail ? <EmptyState title="Select an order" description="Choose a row to release, issue components and complete assembly." /> : (
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between"><span className="font-medium">{orderDetail.order_number}</span><Badge variant={variant(orderDetail.status)}>{orderDetail.status}</Badge></div>
                    <div className="rounded-lg bg-muted/50 p-3 text-xs">Build {num(orderDetail.quantity_to_build)} {orderDetail.unit} · Warehouse {orderDetail.warehouse_code || '—'}</div>
                    <div className="flex flex-wrap gap-2">
                      {orderDetail.status === 'draft' && <Button size="sm" onClick={() => void run(`/private/bom/assembly-orders/${orderDetail.id}/release`)}>Release</Button>}
                      {orderDetail.status === 'released' && <Button size="sm" onClick={() => void run(`/private/bom/assembly-orders/${orderDetail.id}/start`)}>Start</Button>}
                      {orderDetail.status === 'in_progress' && <Button size="sm" variant="outline" onClick={() => open('issue', { bom_id: orderDetail.id })}>Issue</Button>}
                      {orderDetail.status === 'in_progress' && <Button size="sm" onClick={() => open('complete', { bom_id: orderDetail.id })}>Complete</Button>}
                    </div>
                    <div className="space-y-2 border-t pt-3">
                      <div className="font-medium">Components</div>
                      {(orderDetail.consumptions || []).length === 0 ? <p className="text-xs text-muted-foreground">None</p> : orderDetail.consumptions.map((item: any) => (
                        <div key={item.id} className="flex justify-between rounded border p-2 text-xs">
                          <span>{item.component_sku}</span>
                          <span>{num(item.consumed_quantity)} / {num(item.required_quantity)} <Badge variant={variant(item.status)}>{item.status}</Badge></span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            </div>
          )}
        </>
      )}

      <Modal open={Boolean(action)} onClose={() => setAction(null)} title={
        action === 'bom' ? 'New bill of materials' : action === 'status' ? 'BOM status' : action === 'kit' ? 'New kit' :
        action === 'order' ? 'New assembly order' : action === 'issue' ? 'Issue components' : 'Complete assembly'
      }>
        <div className="space-y-3">
          {action === 'bom' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Product SKU" value={form.product_sku} onChange={(e) => set('product_sku', e.target.value)} />
              <Input placeholder="Product name" value={form.product_name} onChange={(e) => set('product_name', e.target.value)} />
              <Input placeholder="Version" value={form.version} onChange={(e) => set('version', e.target.value)} />
              <Input placeholder="UOM" value={form.uom} onChange={(e) => set('uom', e.target.value)} />
              <Input type="number" placeholder="Yield %" value={form.yield_pct} onChange={(e) => set('yield_pct', e.target.value)} />
              <Textarea className="sm:col-span-2" rows={4} value={form.lines} onChange={(e) => set('lines', e.target.value)} />
            </div>
          )}
          {action === 'status' && (
            <Select value={form.status} onValueChange={(value) => set('status', value)}>
              {['draft', 'active', 'obsolete'].map((value) => <option key={value}>{value}</option>)}
            </Select>
          )}
          {action === 'kit' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Kit code" value={form.kit_code} onChange={(e) => set('kit_code', e.target.value)} />
              <Input placeholder="Kit name" value={form.kit_name} onChange={(e) => set('kit_name', e.target.value)} />
              <Input type="number" placeholder="Pack size" value={form.pack_size} onChange={(e) => set('pack_size', e.target.value)} />
              <Select value={form.bom_id} onValueChange={(value) => set('bom_id', value)}>
                <option value="">No BOM</option>{boms.map((bom) => <option key={bom.id} value={bom.id}>{bom.bom_number}</option>)}
              </Select>
            </div>
          )}
          {action === 'order' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Select value={form.bom_id} onValueChange={(value) => set('bom_id', value)}>
                <option value="">Select BOM</option>{boms.map((bom) => <option key={bom.id} value={bom.id}>{bom.bom_number}</option>)}
              </Select>
              <Input type="number" placeholder="Build quantity" value={form.quantity_to_build} onChange={(e) => set('quantity_to_build', e.target.value)} />
              <Input placeholder="Warehouse" value={form.warehouse_code} onChange={(e) => set('warehouse_code', e.target.value)} />
              <Textarea className="sm:col-span-2" rows={3} value={form.stock} onChange={(e) => set('stock', e.target.value)} />
            </div>
          )}
          {action === 'issue' && <Textarea rows={5} value={form.issues} onChange={(e) => set('issues', e.target.value)} />}
          {action === 'complete' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input type="number" placeholder="Produced quantity" value={form.produced_quantity} onChange={(e) => set('produced_quantity', e.target.value)} />
              <Input type="number" placeholder="Scrapped quantity" value={form.scrapped_quantity} onChange={(e) => set('scrapped_quantity', e.target.value)} />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
