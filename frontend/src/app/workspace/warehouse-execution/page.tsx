'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Download,
  MapPin,
  PackageCheck,
  PackagePlus,
  Plus,
  RefreshCw,
  Route,
  Search,
  Truck,
  Warehouse,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Toaster, toast } from 'sonner';

interface Location {
  id: string;
  barcode: string;
  zone: string;
  aisle: string;
  bay: string;
  level: string;
  location_type: string;
  velocity_class: string;
  status: string;
  max_weight_kg: number;
  max_volume_m3: number;
}

interface Wave {
  id: string;
  wave_number: string;
  priority: string;
  status: string;
  order_refs: string[];
  total_lines: number;
  total_units: number;
  picked_lines: number;
  short_lines: number;
  released_at: string | null;
  created_at: string;
}

interface PickTask {
  id: string;
  task_number: string;
  location_code: string;
  sku: string;
  quantity: number;
  picked_quantity: number;
  sequence: number;
  direction?: string;
  status: string;
  assigned_to: string;
}

interface PackTask {
  id: string;
  pack_number: string;
  order_ref: string;
  items: Array<{ sku: string; name: string; quantity: number }>;
  carton_count: number;
  status: string;
}

interface PutawayTask {
  id: string;
  putaway_number: string;
  inbound_ref: string;
  sku: string;
  quantity: number;
  suggested_location_code: string;
  status: string;
}

interface CycleCount {
  id: string;
  count_number: string;
  location_code: string;
  expected_quantity: number;
  counted_quantity: number;
  variance: number;
  blind: boolean;
  status: string;
  assigned_to: string;
}

interface Appointment {
  id: string;
  appointment_number: string;
  dock_code: string;
  direction: string;
  carrier_name: string;
  scheduled_start: string;
  scheduled_end: string;
  status: string;
}

interface StockRow {
  id: string;
  location_code: string;
  sku: string;
  lot_number: string;
  quantity: number;
  reserved: number;
}

interface Summary {
  locations: number;
  active_locations: number;
  blocked_locations: number;
  waves: number;
  wave_status: Record<string, number>;
  open_picks: number;
  short_picks: number;
  pick_status: Record<string, number>;
  packs: number;
  open_putaways: number;
  pending_counts: number;
  appointments_today: number;
  capacity_m3: number;
  indicative_used_m3: number;
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: Warehouse },
  { id: 'locations', label: 'Locations', icon: MapPin },
  { id: 'waves', label: 'Waves', icon: Route },
  { id: 'packing', label: 'Packing', icon: PackageCheck },
  { id: 'putaway', label: 'Putaway', icon: PackagePlus },
  { id: 'counts', label: 'Cycle Counts', icon: ClipboardList },
  { id: 'docks', label: 'Dock Appointments', icon: Truck },
  { id: 'stock', label: 'Location Stock', icon: Boxes },
];

const emptyLocation = {
  barcode: '',
  zone: 'A',
  aisle: '1',
  bay: '1',
  level: '1',
  location_type: 'storage',
  velocity_class: 'medium',
  max_weight_kg: '100',
  max_volume_m3: '10',
};
const emptyWave = { order_refs: '', priority: 'normal', total_units: '0', notes: '' };
const emptyPutaway = { sku: '', quantity: '1', weight_kg: '1', volume_m3: '1', category: 'general', daily_velocity: '1', inbound_ref: '' };
const emptyAppointment = { dock_code: 'D1', direction: 'inbound', carrier_name: '', scheduled_start: '', scheduled_end: '' };

function num(value: unknown, digits = 2): string {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '0';
  return Number(parsed.toFixed(digits)).toLocaleString('en-IN', { maximumFractionDigits: digits });
}

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['critical', 'short', 'blocked', 'cancelled', 'no_show'].includes(status)) return 'destructive';
  if (['completed', 'picked', 'packed', 'shipped', 'active', 'reconciled'].includes(status)) return 'default';
  if (['released', 'picking', 'in_progress', 'assigned', 'loading', 'checked_in'].includes(status)) return 'secondary';
  return 'outline';
}

export default function WarehouseExecutionPage() {
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [waves, setWaves] = useState<Wave[]>([]);
  const [packs, setPacks] = useState<PackTask[]>([]);
  const [putaways, setPutaways] = useState<PutawayTask[]>([]);
  const [counts, setCounts] = useState<CycleCount[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [stock, setStock] = useState<StockRow[]>([]);
  const [selectedWave, setSelectedWave] = useState<{ wave: Wave; picks: PickTask[]; packs: PackTask[] } | null>(null);
  const [query, setQuery] = useState('');
  const [showLocation, setShowLocation] = useState(false);
  const [showWave, setShowWave] = useState(false);
  const [showPutaway, setShowPutaway] = useState(false);
  const [showAppointment, setShowAppointment] = useState(false);
  const [locationForm, setLocationForm] = useState(emptyLocation);
  const [waveForm, setWaveForm] = useState(emptyWave);
  const [putawayForm, setPutawayForm] = useState(emptyPutaway);
  const [appointmentForm, setAppointmentForm] = useState(emptyAppointment);
  const [countForm, setCountForm] = useState({ warehouse_id: '', blind: true, medium_limit: '50', slow_limit: '25' });
  const [bulkLocations, setBulkLocations] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, l, w, p, pu, c, a, st] = await Promise.all([
        apiGet<Summary>('/private/wms/summary'),
        apiGet<Location[]>('/private/wms/locations'),
        apiGet<Wave[]>('/private/wms/waves'),
        apiGet<PackTask[]>('/private/wms/packs'),
        apiGet<PutawayTask[]>('/private/wms/putaways'),
        apiGet<CycleCount[]>('/private/wms/counts'),
        apiGet<Appointment[]>('/private/wms/appointments'),
        apiGet<StockRow[]>('/private/wms/stock'),
      ]);
      setSummary(s);
      setLocations(l || []);
      setWaves(w || []);
      setPacks(p || []);
      setPutaways(pu || []);
      setCounts(c || []);
      setAppointments(a || []);
      setStock(st || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load warehouse execution data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredLocations = useMemo(
    () => locations.filter((row) => `${row.barcode} ${row.zone} ${row.aisle} ${row.location_type || ''}`.toLowerCase().includes(query.toLowerCase())),
    [locations, query],
  );

  const openWave = async (id: string) => {
    try {
      setSelectedWave(await apiGet<{ wave: Wave; picks: PickTask[]; packs: PackTask[] }>(`/private/wms/waves/${id}`));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to open wave'));
    }
  };

  const act = async (url: string, body: unknown, message: string) => {
    try {
      await apiPost(url, body);
      toast.success(message);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, message));
    }
  };

  const createLocation = async () => {
    await act('/private/wms/locations', {
      ...locationForm,
      max_weight_kg: Number(locationForm.max_weight_kg),
      max_volume_m3: Number(locationForm.max_volume_m3),
    }, 'Location created');
    setShowLocation(false);
    setLocationForm(emptyLocation);
  };

  const importLocations = async () => {
    let rows: unknown;
    try {
      rows = JSON.parse(bulkLocations);
    } catch {
      toast.error('Enter a valid JSON array of locations');
      return;
    }
    const result = await apiPost<{ created: number; skipped: string[] }>('/private/wms/locations/bulk', { rows });
    toast.success(`${result.created} locations created, ${result.skipped.length} skipped`);
    setBulkLocations('');
    await load();
  };

  const createWave = async () => {
    const refs = waveForm.order_refs.split(/[\n,]/).map((row) => row.trim()).filter(Boolean);
    await act('/private/wms/waves', { ...waveForm, order_refs: refs, total_units: Number(waveForm.total_units) }, 'Wave created');
    setShowWave(false);
    setWaveForm(emptyWave);
  };

  const createPutaway = async () => {
    try {
      const result = await apiPost<{ task: PutawayTask | null; ranked: Array<{ code: string; score: number }> }>('/private/wms/putaways/suggest', {
        ...putawayForm,
        quantity: Number(putawayForm.quantity),
        weight_kg: Number(putawayForm.weight_kg),
        volume_m3: Number(putawayForm.volume_m3),
        daily_velocity: Number(putawayForm.daily_velocity),
      });
      if (!result.task) {
        toast.error('No eligible location is available for this item');
      } else {
        toast.success(`Putaway suggested at ${result.task.suggested_location_code}`);
      }
      setShowPutaway(false);
      setPutawayForm(emptyPutaway);
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to suggest putaway'));
    }
  };

  const createAppointment = async () => {
    await act('/private/wms/appointments', {
      ...appointmentForm,
      scheduled_start: new Date(appointmentForm.scheduled_start).toISOString(),
      scheduled_end: new Date(appointmentForm.scheduled_end).toISOString(),
    }, 'Dock appointment created');
    setShowAppointment(false);
    setAppointmentForm(emptyAppointment);
  };

  const exportWaves = async () => {
    try {
      const csv = await apiGet<string>('/private/wms/waves/export.csv');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'wms-waves.csv';
      link.click();
      URL.revokeObjectURL(url);
      toast.success('Wave register exported');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to export waves'));
    }
  };

  if (loading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-4"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <Toaster richColors position="top-right" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Warehouse Execution</h1>
          <p className="text-sm text-muted-foreground">Slotting, waves, directed picking, putaway, cycle counts and dock scheduling.</p>
        </div>
        <Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
      </div>

      <Tabs tabs={TABS} activeTab={tab} onChange={setTab} />

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4"><p className="text-xs text-muted-foreground">Active locations</p><p className="text-2xl font-semibold">{num(summary?.active_locations)}</p><p className="text-xs text-muted-foreground">{num(summary?.blocked_locations)} blocked</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Open pick lines</p><p className="text-2xl font-semibold">{num(summary?.open_picks)}</p><p className="text-xs text-muted-foreground">{num(summary?.short_picks)} short</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Active waves</p><p className="text-2xl font-semibold">{num(summary?.waves)}</p><p className="text-xs text-muted-foreground">{num(summary?.wave_status?.picking)} picking now</p></Card>
            <Card className="p-4"><p className="text-xs text-muted-foreground">Dock appointments today</p><p className="text-2xl font-semibold">{num(summary?.appointments_today)}</p><p className="text-xs text-muted-foreground">{num(summary?.pending_counts)} counts pending</p></Card>
          </div>
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold">Wave register</h2>
              <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => void exportWaves()}><Download className="mr-2 h-4 w-4" />CSV</Button><Button size="sm" onClick={() => setShowWave(true)}><Plus className="mr-2 h-4 w-4" />New wave</Button></div>
            </div>
            {waves.length === 0 ? <EmptyState title="No waves yet. Create a wave to start directed picking." /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Wave</th><th>Priority</th><th>Orders</th><th>Lines</th><th>Picked</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {waves.map((wave) => (
                      <tr key={wave.id} className="border-b last:border-0">
                        <td className="py-2 font-medium">{wave.wave_number}</td>
                        <td>{wave.priority}</td>
                        <td>{wave.order_refs.length}</td>
                        <td>{wave.total_lines}</td>
                        <td>{wave.picked_lines}/{wave.short_lines} short</td>
                        <td><Badge variant={statusVariant(wave.status)}>{wave.status}</Badge></td>
                        <td><Button size="sm" variant="ghost" onClick={() => void openWave(wave.id)}>Open</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'locations' && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="relative w-full max-w-sm"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search barcode or zone" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
            <div className="flex gap-2"><Button variant="outline" onClick={() => setShowLocation(true)}><Plus className="mr-2 h-4 w-4" />Add location</Button></div>
          </div>
          <Textarea placeholder="Bulk import: paste a JSON array of locations" value={bulkLocations} onChange={(event) => setBulkLocations(event.target.value)} rows={2} />
          <Button className="mt-2" size="sm" variant="secondary" onClick={() => void importLocations()} disabled={!bulkLocations.trim()}>Import JSON</Button>
          <div className="mt-4 overflow-x-auto">
            {filteredLocations.length === 0 ? <EmptyState title="No locations match this view." /> : (
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Barcode</th><th>Zone</th><th>Aisle</th><th>Bay</th><th>Type</th><th>Velocity</th><th>Capacity</th><th>Status</th></tr></thead>
                <tbody>
                  {filteredLocations.map((row) => (
                    <tr key={row.id} className="border-b last:border-0">
                      <td className="py-2 font-medium">{row.barcode}</td><td>{row.zone}</td><td>{row.aisle}</td><td>{row.bay}</td><td>{row.location_type}</td><td>{row.velocity_class}</td><td>{num(row.max_weight_kg)} kg / {num(row.max_volume_m3)} m³</td><td><Badge variant={statusVariant(row.status)}>{row.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      )}

      {tab === 'waves' && (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center justify-between"><h2 className="font-semibold">Wave register</h2><Button size="sm" onClick={() => setShowWave(true)}><Plus className="mr-2 h-4 w-4" />New wave</Button></div>
            {waves.length === 0 ? <EmptyState title="Create a wave from a list of sales or transfer order references." /> : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Wave</th><th>Priority</th><th>Lines</th><th>Picked</th><th>Short</th><th>Status</th><th /></tr></thead>
                  <tbody>{waves.map((wave) => (
                    <tr key={wave.id} className="border-b last:border-0"><td className="py-2 font-medium">{wave.wave_number}</td><td>{wave.priority}</td><td>{wave.total_lines}</td><td>{wave.picked_lines}</td><td>{wave.short_lines}</td><td><Badge variant={statusVariant(wave.status)}>{wave.status}</Badge></td><td className="flex gap-1 py-2"><Button size="sm" variant="outline" onClick={() => void openWave(wave.id)}>Detail</Button>{wave.status === 'draft' && <Button size="sm" onClick={() => void act(`/private/wms/waves/${wave.id}/release`, { pickers: [] }, 'Wave released')}>Release</Button>}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </Card>
          {selectedWave && (
            <Card className="p-5">
              <div className="flex items-center justify-between"><div><h2 className="font-semibold">{selectedWave.wave.wave_number}</h2><p className="text-xs text-muted-foreground">{selectedWave.wave.order_refs.join(', ') || 'No linked orders'}</p></div><Badge variant={statusVariant(selectedWave.wave.status)}>{selectedWave.wave.status}</Badge></div>
              {selectedWave.picks.length === 0 ? <EmptyState title="Add pick lines to this draft wave." /> : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">#</th><th>Location</th><th>SKU</th><th>Qty</th><th>Picked</th><th>Picker</th><th>Status</th><th /></tr></thead>
                    <tbody>{selectedWave.picks.map((pick) => (
                      <tr key={pick.id} className="border-b last:border-0"><td>{pick.sequence}</td><td className="py-2 font-medium">{pick.location_code}</td><td>{pick.sku}</td><td>{num(pick.quantity)}</td><td>{num(pick.picked_quantity)}</td><td>{pick.assigned_to || '—'}</td><td><Badge variant={statusVariant(pick.status)}>{pick.status}</Badge></td><td>{(pick.status === 'pending' || pick.status === 'assigned') && <Button size="sm" variant="outline" onClick={() => void act(`/private/wms/picks/${pick.id}/record`, { picked_quantity: pick.quantity }, 'Pick recorded')}>Pick all</Button>}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {tab === 'packing' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Packing queue</h2>
          {packs.length === 0 ? <EmptyState title="No packing tasks yet." /> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Pack</th><th>Order</th><th>Items</th><th>Cartons</th><th>Status</th><th /></tr></thead><tbody>{packs.map((pack) => (
              <tr key={pack.id} className="border-b last:border-0"><td className="py-2 font-medium">{pack.pack_number}</td><td>{pack.order_ref}</td><td>{pack.items.length}</td><td>{pack.carton_count}</td><td><Badge variant={statusVariant(pack.status)}>{pack.status}</Badge></td><td className="flex gap-1 py-2">{pack.status === 'pending' && <Button size="sm" onClick={() => void act(`/private/wms/packs/${pack.id}/transition`, { status: 'packed' }, 'Packing completed')}>Pack</Button>}{pack.status === 'packed' && <Button size="sm" variant="outline" onClick={() => void act(`/private/wms/packs/${pack.id}/transition`, { status: 'shipped' }, 'Marked shipped')}>Ship</Button>}</td></tr>
            ))}</tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'putaway' && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Putaway tasks</h2><Button size="sm" onClick={() => setShowPutaway(true)}><Plus className="mr-2 h-4 w-4" />Suggest putaway</Button></div>
          {putaways.length === 0 ? <EmptyState title="No putaway tasks. Suggest a destination from an inbound receipt." /> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Task</th><th>Inbound</th><th>SKU</th><th>Qty</th><th>Suggested</th><th>Status</th><th /></tr></thead><tbody>{putaways.map((task) => (
              <tr key={task.id} className="border-b last:border-0"><td className="py-2 font-medium">{task.putaway_number}</td><td>{task.inbound_ref}</td><td>{task.sku}</td><td>{num(task.quantity)}</td><td>{task.suggested_location_code || '—'}</td><td><Badge variant={statusVariant(task.status)}>{task.status}</Badge></td><td>{['pending', 'assigned'].includes(task.status) && <Button size="sm" variant="outline" onClick={() => void act(`/private/wms/putaways/${task.id}/complete`, {}, 'Putaway completed')}>Complete</Button>}</td></tr>
            ))}</tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'counts' && (
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-end gap-2">
            <div><label className="text-xs text-muted-foreground">Medium sample cap</label><Input className="w-32" value={countForm.medium_limit} onChange={(event) => setCountForm({ ...countForm, medium_limit: event.target.value })} /></div>
            <div><label className="text-xs text-muted-foreground">Slow sample cap</label><Input className="w-32" value={countForm.slow_limit} onChange={(event) => setCountForm({ ...countForm, slow_limit: event.target.value })} /></div>
            <div><label className="text-xs text-muted-foreground">Warehouse ID</label><Input className="w-64" placeholder="Optional" value={countForm.warehouse_id} onChange={(event) => setCountForm({ ...countForm, warehouse_id: event.target.value })} /></div>
            <Button onClick={() => void act('/private/wms/counts/generate', { ...countForm, blind: countForm.blind, medium_limit: Number(countForm.medium_limit), slow_limit: Number(countForm.slow_limit) }, 'Cycle counts generated')}>Generate sample</Button>
          </div>
          {counts.length === 0 ? <EmptyState title="No cycle counts generated yet." /> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Count</th><th>Location</th><th>Expected</th><th>Counted</th><th>Variance</th><th>Status</th><th /></tr></thead><tbody>{counts.map((count) => (
              <tr key={count.id} className="border-b last:border-0"><td className="py-2 font-medium">{count.count_number}</td><td>{count.location_code}</td><td>{count.blind && count.status !== 'reconciled' ? 'Hidden' : num(count.expected_quantity)}</td><td>{num(count.counted_quantity)}</td><td className={count.variance !== 0 ? 'text-destructive' : ''}>{num(count.variance)}</td><td><Badge variant={statusVariant(count.status)}>{count.status}</Badge></td><td>{count.status === 'scheduled' && <Button size="sm" variant="outline" onClick={() => void act(`/private/wms/counts/${count.id}/start`, { assigned_to: 'me' }, 'Count started')}>Start</Button>}{count.status === 'in_progress' && <Button size="sm" onClick={() => void act(`/private/wms/counts/${count.id}/submit`, { counted_quantity: count.expected_quantity, adjust_stock: true }, 'Count reconciled')}>Reconcile</Button>}</td></tr>
            ))}</tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'docks' && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="font-semibold">Dock appointment board</h2><Button size="sm" onClick={() => setShowAppointment(true)}><Plus className="mr-2 h-4 w-4" />Book dock</Button></div>
          {appointments.length === 0 ? <EmptyState title="No dock appointments scheduled." /> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Appointment</th><th>Dock</th><th>Carrier</th><th>Direction</th><th>Window</th><th>Status</th><th /></tr></thead><tbody>{appointments.map((appointment) => (
              <tr key={appointment.id} className="border-b last:border-0"><td className="py-2 font-medium">{appointment.appointment_number}</td><td>{appointment.dock_code}</td><td>{appointment.carrier_name || '—'}</td><td>{appointment.direction}</td><td>{new Date(appointment.scheduled_start).toLocaleString('en-IN')}</td><td><Badge variant={statusVariant(appointment.status)}>{appointment.status}</Badge></td><td>{appointment.status === 'scheduled' && <Button size="sm" variant="outline" onClick={() => void act(`/private/wms/appointments/${appointment.id}/transition`, { status: 'checked_in' }, 'Carrier checked in')}>Check in</Button>}</td></tr>
            ))}</tbody></table></div>
          )}
        </Card>
      )}

      {tab === 'stock' && (
        <Card className="p-5">
          <h2 className="mb-4 font-semibold">Location stock ledger</h2>
          {stock.length === 0 ? <EmptyState title="No stock is recorded at WMS locations yet." /> : (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2">Location</th><th>SKU</th><th>Lot</th><th>On hand</th><th>Reserved</th><th>Available</th></tr></thead><tbody>{stock.map((row) => (
              <tr key={row.id} className="border-b last:border-0"><td className="py-2 font-medium">{row.location_code}</td><td>{row.sku}</td><td>{row.lot_number}</td><td>{num(row.quantity)}</td><td>{num(row.reserved)}</td><td>{num(Number(row.quantity) - Number(row.reserved))}</td></tr>
            ))}</tbody></table></div>
          )}
        </Card>
      )}

      <Modal isOpen={showLocation} onClose={() => setShowLocation(false)} title="Add location">
        <div className="space-y-3">
          <Input placeholder="Barcode" value={locationForm.barcode} onChange={(event) => setLocationForm({ ...locationForm, barcode: event.target.value })} />
          <div className="grid grid-cols-3 gap-2"><Input placeholder="Zone" value={locationForm.zone} onChange={(event) => setLocationForm({ ...locationForm, zone: event.target.value })} /><Input placeholder="Aisle" value={locationForm.aisle} onChange={(event) => setLocationForm({ ...locationForm, aisle: event.target.value })} /><Input placeholder="Bay" value={locationForm.bay} onChange={(event) => setLocationForm({ ...locationForm, bay: event.target.value })} /></div>
          <Select value={locationForm.velocity_class} onChange={(event) => setLocationForm({ ...locationForm, velocity_class: event.target.value })}><option value="fast">Fast</option><option value="medium">Medium</option><option value="slow">Slow</option></Select>
          <div className="grid grid-cols-2 gap-2"><Input placeholder="Max weight kg" value={locationForm.max_weight_kg} onChange={(event) => setLocationForm({ ...locationForm, max_weight_kg: event.target.value })} /><Input placeholder="Max volume m³" value={locationForm.max_volume_m3} onChange={(event) => setLocationForm({ ...locationForm, max_volume_m3: event.target.value })} /></div>
          <Button className="w-full" onClick={() => void createLocation()}><CheckCircle2 className="mr-2 h-4 w-4" />Save location</Button>
        </div>
      </Modal>

      <Modal isOpen={showWave} onClose={() => setShowWave(false)} title="Create picking wave">
        <div className="space-y-3">
          <Textarea placeholder="Order references, one per line" rows={4} value={waveForm.order_refs} onChange={(event) => setWaveForm({ ...waveForm, order_refs: event.target.value })} />
          <Select value={waveForm.priority} onChange={(event) => setWaveForm({ ...waveForm, priority: event.target.value })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></Select>
          <Input placeholder="Total units" value={waveForm.total_units} onChange={(event) => setWaveForm({ ...waveForm, total_units: event.target.value })} />
          <Button className="w-full" onClick={() => void createWave()}>Create wave</Button>
        </div>
      </Modal>

      <Modal isOpen={showPutaway} onClose={() => setShowPutaway(false)} title="Suggest putaway location">
        <div className="space-y-3">
          <Input placeholder="SKU" value={putawayForm.sku} onChange={(event) => setPutawayForm({ ...putawayForm, sku: event.target.value })} />
          <Input placeholder="Inbound reference" value={putawayForm.inbound_ref} onChange={(event) => setPutawayForm({ ...putawayForm, inbound_ref: event.target.value })} />
          <div className="grid grid-cols-2 gap-2"><Input placeholder="Quantity" value={putawayForm.quantity} onChange={(event) => setPutawayForm({ ...putawayForm, quantity: event.target.value })} /><Input placeholder="Weight kg" value={putawayForm.weight_kg} onChange={(event) => setPutawayForm({ ...putawayForm, weight_kg: event.target.value })} /><Input placeholder="Volume m³" value={putawayForm.volume_m3} onChange={(event) => setPutawayForm({ ...putawayForm, volume_m3: event.target.value })} /><Input placeholder="Daily velocity" value={putawayForm.daily_velocity} onChange={(event) => setPutawayForm({ ...putawayForm, daily_velocity: event.target.value })} /></div>
          <Button className="w-full" onClick={() => void createPutaway()}>Calculate best location</Button>
        </div>
      </Modal>

      <Modal isOpen={showAppointment} onClose={() => setShowAppointment(false)} title="Book dock appointment">
        <div className="space-y-3">
          <Input placeholder="Dock code" value={appointmentForm.dock_code} onChange={(event) => setAppointmentForm({ ...appointmentForm, dock_code: event.target.value })} />
          <Input placeholder="Carrier" value={appointmentForm.carrier_name} onChange={(event) => setAppointmentForm({ ...appointmentForm, carrier_name: event.target.value })} />
          <Select value={appointmentForm.direction} onChange={(event) => setAppointmentForm({ ...appointmentForm, direction: event.target.value })}><option value="inbound">Inbound</option><option value="outbound">Outbound</option></Select>
          <Input type="datetime-local" value={appointmentForm.scheduled_start} onChange={(event) => setAppointmentForm({ ...appointmentForm, scheduled_start: event.target.value })} />
          <Input type="datetime-local" value={appointmentForm.scheduled_end} onChange={(event) => setAppointmentForm({ ...appointmentForm, scheduled_end: event.target.value })} />
          <Button className="w-full" onClick={() => void createAppointment()}>Book dock</Button>
        </div>
      </Modal>

      <div className="flex items-center gap-2 text-xs text-muted-foreground"><AlertTriangle className="h-3 w-3" />Blind cycle counts hide expected quantities until reconciled.</div>
    </div>
  );
}
