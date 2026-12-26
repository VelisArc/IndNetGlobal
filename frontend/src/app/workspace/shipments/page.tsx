'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Truck,
  PackageCheck,
  Clock,
  AlertTriangle,
  Plus,
  MapPin,
  ExternalLink,
} from 'lucide-react';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { COUNTRY_ISO_OPTIONS } from '@/lib/country-codes';
import { Toaster, toast } from 'sonner';
import { ShipmentIncidents } from '@/components/shipment-incidents';
import { CarrierIntegrations } from '@/components/carrier-integrations';

const money = (value: number | string | undefined | null, currency = 'INR') => {
  const amount = Number(value || 0);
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

const dateLabel = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const CARRIERS = ['DHL', 'FedEx', 'BlueDart', 'Delhivery', 'DTDC', 'Maersk', 'MSC', 'Air India Cargo'];

const statusOptions = [
  'pending',
  'picked_up',
  'in_transit',
  'customs',
  'out_for_delivery',
  'delivered',
  'returned',
  'lost',
];

const serviceLevels = [
  { value: 'standard', label: 'Standard' },
  { value: 'express', label: 'Express' },
  { value: 'overnight', label: 'Overnight' },
  { value: 'economy', label: 'Economy' },
  { value: 'freight', label: 'Freight' },
];

const transportModes = [
  { value: 'road', label: 'Road' },
  { value: 'rail', label: 'Rail' },
  { value: 'air', label: 'Air' },
  { value: 'sea', label: 'Sea' },
  { value: 'multimodal', label: 'Multimodal' },
];

export default function ShipmentsPage() {
  const [shipments, setShipments] = useState<any[]>([]);
  const [summary, setSummary] = useState<Array<{ status: string; currency: string; count: string; cost: string }>>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [draftSearch, setDraftSearch] = useState('');
  const [search, setSearch] = useState('');
  const requestVersion = useRef(0);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModal, setCreateModal] = useState(false);
  const [statusShipment, setStatusShipment] = useState<any | null>(null);
  const [trackShipment, setTrackShipment] = useState<any | null>(null);
  const [incidentShipment, setIncidentShipment] = useState<any | null>(null);
  const [initialIncidentId, setInitialIncidentId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    po_id: '',
    carrier: 'Delhivery',
    tracking_number: '',
    estimated_delivery: '',
    service_level: 'standard',
    transport_mode: 'road',
    origin_country: 'IN',
    destination_country: 'IN',
    origin_address: '',
    destination_address: '',
    weight_kg: '',
    shipping_cost: '',
    currency: 'INR',
    notes: '',
  });
  const [statusForm, setStatusForm] = useState({ status: 'in_transit', location: '', description: '' });

  const fetchAll = async () => {
    const version = ++requestVersion.current;
    const [ship, po] = await Promise.allSettled([
      apiGet<{ items: any[]; pages: number; summary: typeof summary }>(
        `/private/shipments?page=${page}&limit=25&q=${encodeURIComponent(search)}`,
      ),
      apiGet<any[]>('/private/procurement/purchase-orders'),
    ]);
    if (version !== requestVersion.current) return;
    if (ship.status === 'fulfilled') {
      setShipments(ship.value.items); setSummary(ship.value.summary); setPages(Math.max(1, ship.value.pages));
    }
    if (po.status === 'fulfilled' && Array.isArray(po.value)) setOrders(po.value);
    if (ship.status === 'rejected') toast.error('Failed to load shipments');
    setLoading(false);
  };

  useEffect(() => {
    const reqRef = requestVersion;
    void fetchAll();
    return () => { reqRef.current++; };
    // Search is applied only on submission.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search]);

  useEffect(() => {
    const incidentId = new URLSearchParams(window.location.search).get('incident');
    if (!incidentId) return;
    let cancelled = false;
    void apiGet<{ incident: { shipment_id: string } }>(`/private/shipment-incidents/${encodeURIComponent(incidentId)}`)
      .then(result => apiGet<any>(`/private/shipments/${result.incident.shipment_id}`))
      .then(shipment => { if (!cancelled) { setInitialIncidentId(incidentId); setIncidentShipment(shipment); } })
      .catch(err => { if (!cancelled) toast.error(apiErrorMessage(err, 'Could not open shipment incident')); });
    return () => { cancelled = true; };
  }, []);

  const stats = useMemo(() => {
    const count = (statuses: string[]) => summary.filter(s => statuses.includes(s.status)).reduce((n, s) => n + Number(s.count), 0);
    const active = summary.filter(s => !['delivered', 'returned', 'lost'].includes(s.status)).reduce((n, s) => n + Number(s.count), 0);
    const delivered = count(['delivered']);
    const exceptions = count(['returned', 'lost']);
    const currencies = new Map<string, number>();
    summary.forEach(s => currencies.set(s.currency, (currencies.get(s.currency) || 0) + Number(s.cost || 0)));
    const spend = [...currencies].map(([currency, amount]) => money(amount, currency)).join(' · ') || money(0);
    return { active, delivered, exceptions, spend };
  }, [summary]);

  const createShipment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.po_id) {
      toast.error('Select a purchase order');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/private/shipments', {
        ...form,
        estimated_delivery: form.estimated_delivery ? new Date(form.estimated_delivery).toISOString() : undefined,
        weight_kg: Number(form.weight_kg) || 0,
        shipping_cost: Number(form.shipping_cost) || 0,
      });
      toast.success('Shipment created');
      setCreateModal(false);
      setForm({
        po_id: '',
        carrier: 'Delhivery',
        tracking_number: '',
        estimated_delivery: '',
        service_level: 'standard',
        transport_mode: 'road',
        origin_country: 'IN',
        destination_country: 'IN',
        origin_address: '',
        destination_address: '',
        weight_kg: '',
        shipping_cost: '',
        currency: 'INR',
        notes: '',
      });
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create shipment');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!statusShipment) return;
    setSaving(true);
    try {
      await apiPost(`/private/shipments/${statusShipment.id}/status`, {
        status: statusForm.status,
        location: statusForm.location,
        description: statusForm.description || `Status updated to ${statusForm.status}`,
      });
      toast.success('Shipment status updated');
      setStatusShipment(null);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update shipment');
    } finally {
      setSaving(false);
    }
  };

  const openStatus = (shipment: any) => {
    setStatusShipment(shipment);
    setStatusForm({
      status: shipment.status === 'delivered' ? 'delivered' : 'in_transit',
      location: shipment.destination_address || '',
      description: '',
    });
  };

  const openTrack = async (shipment: any) => {
    setTrackShipment(shipment);
    try {
      const detail = await apiGet<any>(`/private/shipments/${shipment.id}`);
      setTrackShipment(detail);
    } catch {
      // Keep the list payload - it already contains the tracking events.
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Shipments</h2>
          <p className="mt-1 text-sm text-text-muted">
            Track carrier handovers, customs clearance, delivery events and freight cost.
          </p>
        </div>
        <Button onClick={() => setCreateModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
          New shipment
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Active shipments', value: stats.active, icon: Truck },
          { label: 'Delivered', value: stats.delivered, icon: PackageCheck },
          { label: 'Exceptions', value: stats.exceptions, icon: AlertTriangle },
          { label: 'Freight spend', value: stats.spend, icon: Clock },
        ].map((stat) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{stat.label}</p>
                <p className="mt-1 text-2xl font-bold text-text">{stat.value}</p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-50 text-slate-700">
                <stat.icon className="h-5 w-5" />
              </div>
            </div>
          </Card>
        ))}
      </div>

      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); setPage(1); setSearch(draftSearch.trim()); }}>
        <input aria-label="Search tracking number or carrier" className="min-w-0 flex-1 rounded border px-3 py-2"
          placeholder="Search tracking number or carrier" maxLength={200} value={draftSearch} onChange={e => setDraftSearch(e.target.value)} />
        <Button type="submit">Search</Button>
      </form>
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <Skeleton variant="text" className="mb-2 w-1/3" />
              <Skeleton variant="text" className="w-2/3" />
            </Card>
          ))}
        </div>
      ) : shipments.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-8 w-8 text-text-light" />}
          title="No shipments yet"
          description="Create a shipment from a purchase order to start tracking carrier milestones."
        />
      ) : (
        <div className="space-y-4">
          {shipments.map((shipment) => {
            const exception = ['returned', 'lost'].includes(shipment.status);
            return (
              <Card key={shipment.id} hover className={exception ? 'border-danger-200' : ''}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-text">{shipment.tracking_number}</h3>
                      {getStatusBadge(shipment.status)}
                      <Badge>{shipment.carrier}</Badge>
                      <Badge variant="info">{shipment.service_level}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {shipment.origin_country} → {shipment.destination_country}
                      </span>
                      <span>ETA: <strong className="text-text">{dateLabel(shipment.estimated_delivery)}</strong></span>
                      <span>Weight: {Number(shipment.weight_kg || 0)} kg</span>
                      <span>Cost: <strong className="text-text">{money(shipment.shipping_cost, shipment.currency)}</strong></span>
                    </div>
                    {shipment.destination_address && (
                      <p className="mt-1 truncate text-xs text-text-muted">Deliver to: {shipment.destination_address}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => { setInitialIncidentId(null); setIncidentShipment(shipment); }}>
                      Incidents &amp; ETA
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => openTrack(shipment)} leftIcon={<ExternalLink className="h-3 w-3" />}>
                      Track
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openStatus(shipment)}>
                      Update status
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {pages > 1 && <div className="flex items-center gap-3">
        <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span className="text-sm">Page {page} of {pages}</span>
        <Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
      </div>}

      <CarrierIntegrations />
      <ShipmentIncidents shipment={incidentShipment} initialIncidentId={initialIncidentId}
        onClose={() => { setIncidentShipment(null); setInitialIncidentId(null); }} onChanged={() => void fetchAll()} />
      <Modal isOpen={createModal} onClose={() => setCreateModal(false)} title="Create shipment" size="lg">
        <form onSubmit={createShipment} className="space-y-4">
          <Select
            label="Purchase order"
            required
            placeholder={orders.length ? 'Select purchase order' : 'No purchase orders available'}
            value={form.po_id}
            options={orders.map((po) => ({ value: po.id, label: `${po.po_number} — ${money(po.total_amount, po.currency)}` }))}
            onChange={(e) => setForm({ ...form, po_id: e.target.value })}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">Carrier
              <input className="mt-1 w-full rounded border px-3 py-2" list="shipment-carriers" required maxLength={100}
                value={form.carrier} onChange={e => setForm({ ...form, carrier: e.target.value })} />
              <datalist id="shipment-carriers">{CARRIERS.map(c => <option key={c} value={c} />)}</datalist>
            </label>
            <Select
              label="Service level"
              value={form.service_level}
              options={serviceLevels}
              onChange={(e) => setForm({ ...form, service_level: e.target.value })}
            />
          </div>
          <Input label="Carrier tracking number (optional)" value={form.tracking_number} maxLength={200}
            onChange={e => setForm({ ...form, tracking_number: e.target.value })} />
          <Input label="Estimated delivery (required for unlisted carriers)" type="datetime-local"
            value={form.estimated_delivery} onChange={e => setForm({ ...form, estimated_delivery: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Transport mode"
              value={form.transport_mode}
              options={transportModes}
              onChange={(e) => setForm({ ...form, transport_mode: e.target.value })}
            />
            <Input
              label="Currency"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })}
              maxLength={3}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Origin country"
              value={form.origin_country}
              options={COUNTRY_ISO_OPTIONS}
              onChange={(e) => setForm({ ...form, origin_country: e.target.value })}
            />
            <Select
              label="Destination country"
              value={form.destination_country}
              options={COUNTRY_ISO_OPTIONS}
              onChange={(e) => setForm({ ...form, destination_country: e.target.value })}
            />
          </div>
          <Input label="Origin address" value={form.origin_address} onChange={(e) => setForm({ ...form, origin_address: e.target.value })} />
          <Input label="Destination address" value={form.destination_address} onChange={(e) => setForm({ ...form, destination_address: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Weight (kg)" type="number" min={0} step="0.01" value={form.weight_kg} onChange={(e) => setForm({ ...form, weight_kg: e.target.value })} />
            <Input label="Shipping cost" type="number" min={0} step="0.01" value={form.shipping_cost} onChange={(e) => setForm({ ...form, shipping_cost: e.target.value })} />
          </div>
          <Input label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving} disabled={!orders.length}>Create shipment</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!statusShipment} onClose={() => setStatusShipment(null)} title={`Update status — ${statusShipment?.tracking_number || ''}`} size="md">
        <form onSubmit={updateStatus} className="space-y-4">
          <Select
            label="Status"
            value={statusForm.status}
            options={statusOptions.map((s) => ({ value: s, label: s.replace(/_/g, ' ') }))}
            onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
          />
          <Input
            label="Location"
            value={statusForm.location}
            onChange={(e) => setStatusForm({ ...statusForm, location: e.target.value })}
            placeholder="City / hub / customs office"
          />
          <Input
            label="Description"
            value={statusForm.description}
            onChange={(e) => setStatusForm({ ...statusForm, description: e.target.value })}
            placeholder="What happened at this checkpoint?"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setStatusShipment(null)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Save status</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!trackShipment} onClose={() => setTrackShipment(null)} title={`Tracking — ${trackShipment?.tracking_number || ''}`} size="lg">
        {trackShipment && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-text-muted">Carrier</p>
                <p className="font-semibold text-text">{trackShipment.carrier} · {trackShipment.service_level}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-text-muted">Status</p>
                <div className="mt-1">{getStatusBadge(trackShipment.status)}</div>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-text-muted">Route</p>
                <p className="text-sm text-text">{trackShipment.origin_country} → {trackShipment.destination_country}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-text-muted">ETA</p>
                <p className="text-sm text-text">{dateLabel(trackShipment.estimated_delivery)}</p>
              </div>
            </div>

            <div>
              <h4 className="mb-3 text-sm font-semibold text-text">Tracking timeline</h4>
              {Array.isArray(trackShipment.tracking_events) && trackShipment.tracking_events.length > 0 ? (
                <ol className="space-y-3 border-l border-border pl-4">
                  {[...trackShipment.tracking_events].reverse().map((event: any, index: number) => (
                    <li key={`${event.timestamp || index}-${index}`} className="relative">
                      <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-primary-500" />
                      <p className="text-sm font-semibold capitalize text-text">{String(event.status || '').replace(/_/g, ' ')}</p>
                      <p className="text-xs text-text-muted">
                        {event.location || '—'} · {event.timestamp ? new Date(event.timestamp).toLocaleString('en-IN') : ''}
                      </p>
                      {event.description && <p className="mt-0.5 text-xs text-text-muted">{event.description}</p>}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-text-muted">No tracking events recorded yet. Update the status to add one.</p>
              )}
            </div>

            <div className="flex justify-end">
              <Button variant="outline" onClick={() => { setTrackShipment(null); openStatus(trackShipment); }}>
                Add status event
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
