'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/data-table';
import { RotateCcw, RefreshCw, Plus, Truck, AlertTriangle, ClipboardCheck } from '@/components/icons/lucide-fallback';

const money = (v: any) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(v || 0));

const statusVariant = (s: string): 'default' | 'secondary' | 'destructive' | 'outline' => {
  if (['completed', 'approved', 'received'].includes(s)) return 'default';
  if (['requested', 'inspected'].includes(s)) return 'secondary';
  if (['rejected', 'cancelled'].includes(s)) return 'destructive';
  return 'outline';
};

export default function RmaLifecyclePage() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState<any>({});
  const [rmas, setRmas] = useState<any[]>([]);
  const [reasons, setReasons] = useState<any[]>([]);
  const [shipments, setShipments] = useState<any[]>([]);
  const [byReason, setByReason] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [reasonForm, setReasonForm] = useState({ code: '', label: '', category: 'quality', default_disposition: 'return_to_supplier' });
  const [rmaForm, setRmaForm] = useState({
    type: 'supplier_return', reference_type: 'purchase_order', reference_id: '',
    supplier_id: '', reason_code: 'DEFECT', description: '', qty: '1', unit_cost: '',
  });
  const [shipmentForm, setShipmentForm] = useState({ rma_id: '', carrier: '', tracking_number: '', cost: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const paths = [
        '/private/rma-lifecycle/analytics/overview',
        '/private/rma-lifecycle/rmas?limit=100',
        '/private/rma-lifecycle/reasons',
        '/private/rma-lifecycle/shipments',
        '/private/rma-lifecycle/analytics/by-reason',
      ];
      const results = await Promise.allSettled(paths.map((p) => api.get(p)));
      const data = results.map((r) => (r.status === 'fulfilled' ? r.value.data : null));
      setOverview(data[0] || {});
      setRmas(data[1]?.items ?? []);
      setReasons(Array.isArray(data[2]) ? data[2] : []);
      setShipments(Array.isArray(data[3]) ? data[3] : []);
      setByReason(Array.isArray(data[4]) ? data[4] : []);
      if (!shipmentForm.rma_id && data[1]?.items?.[0]) {
        setShipmentForm((f) => ({ ...f, rma_id: data[1].items[0].id }));
      }
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Unable to load RMA data');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void load(); }, [load]);

  const post = async (path: string, body: any, message: string) => {
    try {
      await api.post(`/private/rma-lifecycle/${path}`, body);
      await load();
      alert(message);
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Request failed');
    }
  };

  const open = async (id: string) => {
    try {
      const { data } = await api.get(`/private/rma-lifecycle/rmas/${id}`);
      setSelected(data);
      setTab('detail');
    } catch (e: any) {
      alert(e?.response?.data?.message || 'Unable to load RMA');
    }
  };

  const createRma = () => post('rmas', {
    type: rmaForm.type,
    reference_type: rmaForm.reference_type,
    reference_id: rmaForm.reference_id || undefined,
    supplier_id: rmaForm.supplier_id || undefined,
    reason_code: rmaForm.reason_code,
    items: [{
      description: rmaForm.description || 'Return item',
      qty_requested: Number(rmaForm.qty),
      unit_cost: Number(rmaForm.unit_cost),
    }],
  }, 'RMA created');

  if (loading) return <div className="p-8 text-muted-foreground">Loading reverse logistics…</div>;

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">RMA & Reverse Logistics</h1>
          <p className="text-sm text-muted-foreground">
            Returns authorisations, inspections, dispositions, recovery and restock in one flow
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>
      {error && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Total RMAs</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{overview.total_rmas ?? 0}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Open</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{overview.open_rmas ?? 0}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Overdue</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold text-destructive">{overview.overdue_rmas ?? 0}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Recovered</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{money(overview.recovered_amount)}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Recovery Rate</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{Number(overview.recovery_rate_pct || 0).toFixed(1)}%</CardContent></Card>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="overview"><ClipboardCheck className="mr-1 h-4 w-4" />Overview</TabsTrigger>
          <TabsTrigger value="rmas"><RotateCcw className="mr-1 h-4 w-4" />RMAs</TabsTrigger>
          <TabsTrigger value="detail" disabled={!selected}>Detail</TabsTrigger>
          <TabsTrigger value="reasons">Reasons</TabsTrigger>
          <TabsTrigger value="shipments"><Truck className="mr-1 h-4 w-4" />Shipments</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Returns by Reason</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Reason</TableHead><TableHead>Count</TableHead><TableHead>Recovered</TableHead><TableHead>Refunded</TableHead></TableRow></TableHeader>
                <TableBody>{byReason.map((r) => (
                  <TableRow key={r.reason_code}><TableCell>{r.reason_code}</TableCell><TableCell>{r.count}</TableCell><TableCell>{money(r.recovered_amount)}</TableCell><TableCell>{money(r.refund_amount)}</TableCell></TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="rmas" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">New Return Authorisation</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Select value={rmaForm.type} onValueChange={(v) => setRmaForm({ ...rmaForm, type: v })}>
                <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="supplier_return">Supplier return</SelectItem><SelectItem value="customer_return">Customer return</SelectItem></SelectContent>
              </Select>
              <Input placeholder="Reference ID" className="w-40" value={rmaForm.reference_id} onChange={(e) => setRmaForm({ ...rmaForm, reference_id: e.target.value })} />
              <Input placeholder="Supplier ID" className="w-40" value={rmaForm.supplier_id} onChange={(e) => setRmaForm({ ...rmaForm, supplier_id: e.target.value })} />
              <Select value={rmaForm.reason_code} onValueChange={(v) => setRmaForm({ ...rmaForm, reason_code: v })}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Reason" /></SelectTrigger>
                <SelectContent>{reasons.map((r) => <SelectItem key={r.id} value={r.code}>{r.label}</SelectItem>)}</SelectContent>
              </Select>
              <Input placeholder="Item description" className="w-52" value={rmaForm.description} onChange={(e) => setRmaForm({ ...rmaForm, description: e.target.value })} />
              <Input type="number" placeholder="Qty" className="w-20" value={rmaForm.qty} onChange={(e) => setRmaForm({ ...rmaForm, qty: e.target.value })} />
              <Input type="number" placeholder="Unit cost" className="w-32" value={rmaForm.unit_cost} onChange={(e) => setRmaForm({ ...rmaForm, unit_cost: e.target.value })} />
              <Button onClick={createRma}><Plus className="mr-2 h-4 w-4" />Create RMA</Button>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">RMAs</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>RMA #</TableHead><TableHead>Type</TableHead><TableHead>Reason</TableHead><TableHead>Status</TableHead><TableHead>SLA</TableHead><TableHead>Refund</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{rmas.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.rma_number}</TableCell><TableCell>{r.type}</TableCell>
                    <TableCell>{r.reason_code}</TableCell>
                    <TableCell><Badge variant={statusVariant(r.status)}>{r.status}</Badge></TableCell>
                    <TableCell><Badge variant={r.sla_state === 'overdue' ? 'destructive' : 'secondary'}>{r.sla_state}</Badge></TableCell>
                    <TableCell>{money(r.refund_amount)}</TableCell>
                    <TableCell><Button size="sm" variant="outline" onClick={() => void open(r.id)}>Open</Button></TableCell>
                  </TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="detail">
          {selected && <div className="space-y-4">
            <Card><CardHeader><CardTitle className="flex items-center justify-between text-base">
              <span>{selected.rma_number} · {selected.status}</span>
              <Badge variant={statusVariant(selected.status)}>{selected.status}</Badge>
            </CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">Reason: {selected.reason_code} · SLA: {selected.sla_state}</p>
                <div className="flex flex-wrap gap-2">
                  {selected.status === 'requested' && <>
                    <Button size="sm" onClick={() => void post(`rmas/${selected.id}/approve`, {}, 'RMA approved')}>Approve</Button>
                    <Button size="sm" variant="destructive" onClick={() => void post(`rmas/${selected.id}/reject`, { reason: 'Not approved' }, 'RMA rejected')}>Reject</Button>
                  </>}
                  {['approved', 'requested'].includes(selected.status) && <Button size="sm" variant="outline" onClick={() => void post(`rmas/${selected.id}/receive`, {}, 'Goods received')}>Receive</Button>}
                  {['received', 'inspected'].includes(selected.status) && <>
                    <Button size="sm" variant="outline" onClick={() => void post(`rmas/${selected.id}/inspect`, { passed: true, findings: 'Inspected in workspace' }, 'Inspection recorded')}>Pass Inspection</Button>
                    <Button size="sm" variant="outline" onClick={() => void post(`rmas/${selected.id}/disposition`, { items: selected.items.map((i: any) => ({ item_id: i.id, disposition: 'restock' })) }, 'Disposition applied')}>Restock All</Button>
                    <Button size="sm" onClick={() => void post(`rmas/${selected.id}/complete`, {}, 'RMA completed')}>Complete</Button>
                  </>}
                  {!['completed', 'cancelled'].includes(selected.status) && <Button size="sm" variant="ghost" onClick={() => void post(`rmas/${selected.id}/cancel`, { reason: 'Cancelled from workspace' }, 'RMA cancelled')}>Cancel</Button>}
                </div>
              </CardContent></Card>
            <Card><CardHeader><CardTitle className="text-base">Line Items</CardTitle></CardHeader>
              <CardContent>
                <Table><TableHeader><TableRow><TableHead>Description</TableHead><TableHead>SKU</TableHead><TableHead>Requested</TableHead><TableHead>Received</TableHead><TableHead>Accepted</TableHead><TableHead>Disposition</TableHead><TableHead>Recovery</TableHead></TableRow></TableHeader>
                  <TableBody>{selected.items?.map((i: any) => (
                    <TableRow key={i.id}><TableCell>{i.description}</TableCell><TableCell>{i.sku || '-'}</TableCell><TableCell>{i.qty_requested}</TableCell><TableCell>{i.qty_received}</TableCell><TableCell>{i.qty_accepted}</TableCell><TableCell>{i.disposition}</TableCell><TableCell>{money(i.line_recovery)}</TableCell></TableRow>
                  ))}</TableBody></Table>
              </CardContent></Card>
            <Card><CardHeader><CardTitle className="text-base">Inspections & Shipments</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {selected.inspections?.map((i: any) => <p key={i.id} className="text-sm">Inspection: {i.passed ? 'PASSED' : 'FAILED'} — {i.findings || '-'}</p>)}
                {selected.shipments?.map((s: any) => <p key={s.id} className="text-sm">Shipment: {s.carrier || '-'} · {s.tracking_number || '-'}</p>)}
                {!selected.inspections?.length && !selected.shipments?.length && <p className="text-sm text-muted-foreground">No inspections or shipments yet.</p>}
              </CardContent></Card>
          </div>}
        </TabsContent>

        <TabsContent value="reasons" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Add Reason</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Input placeholder="Code" className="w-32" value={reasonForm.code} onChange={(e) => setReasonForm({ ...reasonForm, code: e.target.value })} />
              <Input placeholder="Label" className="w-56" value={reasonForm.label} onChange={(e) => setReasonForm({ ...reasonForm, label: e.target.value })} />
              <Input placeholder="Category" className="w-36" value={reasonForm.category} onChange={(e) => setReasonForm({ ...reasonForm, category: e.target.value })} />
              <Select value={reasonForm.default_disposition} onValueChange={(v) => setReasonForm({ ...reasonForm, default_disposition: v })}>
                <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="return_to_supplier">Return to supplier</SelectItem>
                  <SelectItem value="restock">Restock</SelectItem>
                  <SelectItem value="scrap">Scrap</SelectItem>
                  <SelectItem value="repair">Repair</SelectItem>
                  <SelectItem value="liquidate">Liquidate</SelectItem>
                </SelectContent>
              </Select>
              <Button onClick={() => post('reasons', reasonForm, 'Reason created')}><Plus className="mr-2 h-4 w-4" />Add</Button>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Reason Catalogue</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Label</TableHead><TableHead>Category</TableHead><TableHead>Disposition</TableHead><TableHead>Restockable</TableHead><TableHead>Active</TableHead></TableRow></TableHeader>
                <TableBody>{reasons.map((r) => (
                  <TableRow key={r.id}><TableCell>{r.code}</TableCell><TableCell>{r.label}</TableCell><TableCell>{r.category}</TableCell><TableCell>{r.default_disposition}</TableCell><TableCell>{r.restockable ? 'Yes' : 'No'}</TableCell><TableCell>{r.is_active ? 'Yes' : 'No'}</TableCell></TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="shipments" className="space-y-4">
          <Card><CardHeader><CardTitle className="text-base">Add Shipment</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Input placeholder="Carrier" className="w-40" value={shipmentForm.carrier} onChange={(e) => setShipmentForm({ ...shipmentForm, carrier: e.target.value })} />
              <Input placeholder="Tracking #" className="w-48" value={shipmentForm.tracking_number} onChange={(e) => setShipmentForm({ ...shipmentForm, tracking_number: e.target.value })} />
              <Input type="number" placeholder="Cost" className="w-28" value={shipmentForm.cost} onChange={(e) => setShipmentForm({ ...shipmentForm, cost: e.target.value })} />
              <Button onClick={() => post(`rmas/${shipmentForm.rma_id}/shipments`, shipmentForm, 'Shipment added')}><Plus className="mr-2 h-4 w-4" />Add</Button>
            </CardContent></Card>
          <Card><CardHeader><CardTitle className="text-base">Return Shipments</CardTitle></CardHeader>
            <CardContent>
              <Table><TableHeader><TableRow><TableHead>RMA</TableHead><TableHead>Direction</TableHead><TableHead>Carrier</TableHead><TableHead>Tracking</TableHead><TableHead>Cost</TableHead><TableHead>Shipped</TableHead></TableRow></TableHeader>
                <TableBody>{shipments.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{rmas.find((r) => r.id === s.rma_id)?.rma_number || s.rma_id.slice(0, 8)}</TableCell>
                    <TableCell>{s.direction}</TableCell><TableCell>{s.carrier || '-'}</TableCell><TableCell>{s.tracking_number || '-'}</TableCell>
                    <TableCell>{money(s.cost)}</TableCell><TableCell>{s.shipped_at ? new Date(s.shipped_at).toLocaleDateString() : '-'}</TableCell>
                  </TableRow>
                ))}</TableBody></Table>
            </CardContent></Card>
        </TabsContent>
      </Tabs>
      {overview.overdue_rmas > 0 && <p className="flex items-center gap-2 text-sm text-destructive"><AlertTriangle className="h-4 w-4" />{overview.overdue_rmas} RMA(s) are past their expected receipt date.</p>}
    </div>
  );
}
