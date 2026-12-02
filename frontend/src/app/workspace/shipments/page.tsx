'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Truck,
  PackageCheck,
  Clock,
  AlertTriangle,
  Plus,
  MapPin,
  ExternalLink,
  Container,
  FileText,
  Anchor,
  ShieldCheck,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost } from '@/lib/api';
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

const CARRIERS = ['DHL', 'FedEx', 'BlueDart', 'Delhivery', 'DTDC', 'India Post', 'Maersk', 'Other'];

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
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModal, setCreateModal] = useState(false);
  const [statusShipment, setStatusShipment] = useState<any | null>(null);
  const [trackShipment, setTrackShipment] = useState<any | null>(null);
  const [logisticsShipment, setLogisticsShipment] = useState<any | null>(null);
  const [manifestData, setManifestData] = useState<any | null>(null);
  const [containerForm, setContainerForm] = useState({
    container_type: '40ft_std',
    container_number: '',
    seal_number: '',
  });
  const [freightForm, setFreightForm] = useState({
    incoterm: 'FOB',
    bl_number: '',
  });
  const [customsForm, setCustomsForm] = useState({
    hs_code: '',
    declared_value: '',
    duty_paid: '',
    cleared_at: '',
  });
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    po_id: '',
    carrier: 'Delhivery',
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
    const [ship, po] = await Promise.allSettled([
      apiGet<any[]>('/private/shipments'),
      apiGet<any[]>('/private/procurement/purchase-orders'),
    ]);
    if (ship.status === 'fulfilled' && Array.isArray(ship.value)) setShipments(ship.value);
    if (po.status === 'fulfilled' && Array.isArray(po.value)) setOrders(po.value);
    if (ship.status === 'rejected') toast.error('Failed to load shipments');
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const stats = useMemo(() => {
    const active = shipments.filter((s) => !['delivered', 'returned', 'lost'].includes(s.status)).length;
    const delivered = shipments.filter((s) => s.status === 'delivered').length;
    const exceptions = shipments.filter((s) => ['returned', 'lost'].includes(s.status)).length;
    const spend = shipments.reduce((sum, s) => sum + Number(s.shipping_cost || 0), 0);
    return { active, delivered, exceptions, spend };
  }, [shipments]);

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
        weight_kg: Number(form.weight_kg) || 0,
        shipping_cost: Number(form.shipping_cost) || 0,
      });
      toast.success('Shipment created');
      setCreateModal(false);
      setForm({
        po_id: '',
        carrier: 'Delhivery',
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

  const openLogistics = (shipment: any) => {
    setLogisticsShipment(shipment);
    setContainerForm({
      container_type: shipment.container_type || '40ft_std',
      container_number: shipment.container_number || '',
      seal_number: shipment.seal_number || '',
    });
    setFreightForm({
      incoterm: shipment.incoterm || 'FOB',
      bl_number: shipment.bl_number || '',
    });
    setCustomsForm({
      hs_code: shipment.hs_code || '',
      declared_value: shipment.declared_value ? String(shipment.declared_value) : '',
      duty_paid: shipment.duty_paid ? String(shipment.duty_paid) : '',
      cleared_at: shipment.customs_cleared_at ? String(shipment.customs_cleared_at).slice(0, 10) : '',
    });
  };

  const saveContainer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logisticsShipment) return;
    setSaving(true);
    try {
      await apiPost(`/private/shipments/${logisticsShipment.id}/container`, containerForm);
      toast.success('Container details saved');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save container');
    } finally {
      setSaving(false);
    }
  };

  const saveFreight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logisticsShipment) return;
    setSaving(true);
    try {
      await apiPost(`/private/shipments/${logisticsShipment.id}/freight`, freightForm);
      toast.success('Freight & B/L saved');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save freight');
    } finally {
      setSaving(false);
    }
  };

  const saveCustoms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logisticsShipment) return;
    setSaving(true);
    try {
      await apiPost(`/private/shipments/${logisticsShipment.id}/customs`, {
        hs_code: customsForm.hs_code,
        declared_value: Number(customsForm.declared_value || 0),
        duty_paid: Number(customsForm.duty_paid || 0),
        cleared_at: customsForm.cleared_at || undefined,
      });
      toast.success('Customs clearance saved');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to save customs info');
    } finally {
      setSaving(false);
    }
  };

  const openManifest = async (shipment: any) => {
    try {
      const manifest = await apiGet<any>(`/private/shipments/${shipment.id}/manifest`);
      setManifestData(manifest);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not load manifest');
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
          { label: 'Freight spend', value: money(stats.spend), icon: Clock },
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
                    <Button variant="ghost" size="sm" onClick={() => openTrack(shipment)} leftIcon={<ExternalLink className="h-3 w-3" />}>
                      Track
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void openManifest(shipment)} leftIcon={<FileText className="h-3 w-3" />}>
                      Manifest
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openLogistics(shipment)} leftIcon={<Container className="h-3 w-3" />}>
                      Freight &amp; Customs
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
            <Select
              label="Carrier"
              value={form.carrier}
              options={CARRIERS.map((c) => ({ value: c, label: c }))}
              onChange={(e) => setForm({ ...form, carrier: e.target.value })}
            />
            <Select
              label="Service level"
              value={form.service_level}
              options={serviceLevels}
              onChange={(e) => setForm({ ...form, service_level: e.target.value })}
            />
          </div>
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

      <Modal isOpen={!!logisticsShipment} onClose={() => setLogisticsShipment(null)} title={`Container, Freight & Customs — ${logisticsShipment?.tracking_number || ''}`} size="lg">
        {logisticsShipment && (
          <div className="space-y-6">
            <form onSubmit={saveContainer} className="space-y-3 rounded-lg border border-border p-4">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-text">
                <Container className="h-4 w-4 text-primary-600" /> Container Assignment
              </h4>
              <div className="grid gap-3 sm:grid-cols-3">
                <Select
                  label="Container Type"
                  options={[
                    { value: '20ft_std', label: '20ft Standard' },
                    { value: '40ft_std', label: '40ft Standard' },
                    { value: '40ft_hc', label: '40ft High Cube' },
                    { value: '20ft_refrigerated', label: '20ft Reefer' },
                    { value: '40ft_refrigerated', label: '40ft Reefer' },
                  ]}
                  value={containerForm.container_type}
                  onChange={(e) => setContainerForm({ ...containerForm, container_type: e.target.value })}
                />
                <Input label="Container Number" value={containerForm.container_number} onChange={(e) => setContainerForm({ ...containerForm, container_number: e.target.value })} placeholder="MSCU1234567" />
                <Input label="Seal Number" value={containerForm.seal_number} onChange={(e) => setContainerForm({ ...containerForm, seal_number: e.target.value })} placeholder="SEAL-9910" />
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm" isLoading={saving}>Save Container</Button>
              </div>
            </form>

            <form onSubmit={saveFreight} className="space-y-3 rounded-lg border border-border p-4">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-text">
                <Anchor className="h-4 w-4 text-primary-600" /> Freight &amp; Bill of Lading
              </h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label="Incoterm"
                  options={[
                    { value: 'EXW', label: 'EXW' },
                    { value: 'FOB', label: 'FOB' },
                    { value: 'CIF', label: 'CIF' },
                    { value: 'CFR', label: 'CFR' },
                    { value: 'DAP', label: 'DAP' },
                    { value: 'DDP', label: 'DDP' },
                  ]}
                  value={freightForm.incoterm}
                  onChange={(e) => setFreightForm({ ...freightForm, incoterm: e.target.value })}
                />
                <Input label="Bill of Lading / AWB #" required value={freightForm.bl_number} onChange={(e) => setFreightForm({ ...freightForm, bl_number: e.target.value })} placeholder="BL-2026-8812" />
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm" isLoading={saving}>Save Freight</Button>
              </div>
            </form>

            <form onSubmit={saveCustoms} className="space-y-3 rounded-lg border border-border p-4">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-text">
                <ShieldCheck className="h-4 w-4 text-primary-600" /> Customs Clearance
              </h4>
              <div className="grid gap-3 sm:grid-cols-4">
                <Input label="HS Code" required value={customsForm.hs_code} onChange={(e) => setCustomsForm({ ...customsForm, hs_code: e.target.value })} placeholder="7318.15" />
                <Input label="Declared Value" type="number" min={0} step="0.01" required value={customsForm.declared_value} onChange={(e) => setCustomsForm({ ...customsForm, declared_value: e.target.value })} />
                <Input label="Duty Paid" type="number" min={0} step="0.01" required value={customsForm.duty_paid} onChange={(e) => setCustomsForm({ ...customsForm, duty_paid: e.target.value })} />
                <Input label="Cleared Date" type="date" value={customsForm.cleared_at} onChange={(e) => setCustomsForm({ ...customsForm, cleared_at: e.target.value })} />
              </div>
              <div className="flex justify-end">
                <Button type="submit" size="sm" isLoading={saving}>Save Customs</Button>
              </div>
            </form>
          </div>
        )}
      </Modal>

      <Modal isOpen={!!manifestData} onClose={() => setManifestData(null)} title={`Shipping Manifest — ${manifestData?.tracking_number || ''}`} size="lg">
        {manifestData && (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 rounded-lg border border-border bg-slate-50 p-4 sm:grid-cols-3 text-xs">
              <div><p className="text-text-muted">Carrier / Mode</p><p className="font-semibold text-text">{manifestData.carrier} ({manifestData.transport_mode || 'road'})</p></div>
              <div><p className="text-text-muted">Container</p><p className="font-semibold text-text">{manifestData.container_number || 'Unassigned'}</p></div>
              <div><p className="text-text-muted">B/L &amp; Incoterm</p><p className="font-semibold text-text">{manifestData.bl_number || '—'} · {manifestData.incoterm || '—'}</p></div>
              <div><p className="text-text-muted">Origin</p><p className="font-semibold text-text">{manifestData.origin_country} · {manifestData.origin_address || '—'}</p></div>
              <div><p className="text-text-muted">Destination</p><p className="font-semibold text-text">{manifestData.destination_country} · {manifestData.destination_address || '—'}</p></div>
              <div><p className="text-text-muted">Customs HS / Duty</p><p className="font-semibold text-text">{manifestData.hs_code || '—'} · {money(manifestData.duty_paid, manifestData.currency)}</p></div>
            </div>
            {Array.isArray(manifestData.items) && manifestData.items.length > 0 && (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-text-muted">
                    <th className="py-2">Item</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Unit Value</th>
                  </tr>
                </thead>
                <tbody>
                  {manifestData.items.map((item: any, i: number) => (
                    <tr key={item.id || i} className="border-b border-border">
                      <td className="py-2 font-medium">{item.component_name || item.description || `Line ${i + 1}`}</td>
                      <td className="py-2 text-right">{item.quantity}</td>
                      <td className="py-2 text-right">{money(item.unit_price, manifestData.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
