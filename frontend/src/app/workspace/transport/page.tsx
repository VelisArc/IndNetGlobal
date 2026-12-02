'use client';

import React, { useEffect, useState } from 'react';
import {
  Truck,
  Plus,
  CheckCircle2,
  FileSpreadsheet,
  Download,
  MapPin,
  AlertCircle,
  Clock,
  X,
  ArrowRight,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost } from '@/lib/api';
import { apiErrorMessage } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

const VEHICLES = [
  { value: 'tata_ace', label: 'Tata Ace (mini, 750 kg)' },
  { value: 'pickup', label: 'Pick-up / Bolero (1,500 kg)' },
  { value: 'tempo_14ft', label: 'Tempo 14ft (3,000 kg)' },
  { value: 'truck_17ft', label: 'Truck 17ft (4,000 kg)' },
  { value: 'truck_22ft', label: 'Truck 22ft (7,000 kg)' },
  { value: 'truck_32ft', label: 'Truck 32ft SXL (15,000 kg)' },
  { value: 'container_20ft', label: 'Container 20ft (22,000 kg)' },
  { value: 'container_40ft', label: 'Container 40ft (26,000 kg)' },
  { value: 'trailer_40ft', label: 'Trailer 40ft (30,000 kg)' },
];

const STATUS_TRANSITIONS: Record<string, string[]> = {
  booked: ['assigned', 'cancelled'],
  assigned: ['picked_up', 'cancelled'],
  picked_up: ['in_transit'],
  in_transit: ['at_destination'],
  at_destination: ['delivered'],
  delivered: [],
  cancelled: [],
};

const STATUSES = ['booked', 'assigned', 'picked_up', 'in_transit', 'at_destination', 'delivered', 'cancelled'];

const inr = (value: number): string =>
  `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const nextStatusLabel = (status: string): string | null => {
  const allowed = STATUS_TRANSITIONS[status];
  return allowed && allowed.length ? allowed[0] : null;
};

export default function TransportPage() {
  const [summary, setSummary] = useState<any>(null);
  const [bookings, setBookings] = useState<any[]>([]);
  const [carriers, setCarriers] = useState<any[]>([]);
  const [rateCards, setRateCards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'bookings' | 'carriers' | 'rates' | 'quote'>('bookings');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [search, setSearch] = useState('');

  const [carrierForm, setCarrierForm] = useState({
    name: '',
    code: '',
    gstin: '',
    contact_name: '',
    contact_phone: '',
    contact_email: '',
    modes: ['road'],
  });
  const [carrierModal, setCarrierModal] = useState(false);

  const [rateForm, setRateForm] = useState({
    carrier_id: '',
    origin_zone: '',
    dest_zone: '',
    vehicle_type: 'truck_17ft',
    basis: 'per_kg',
    rate: '',
    min_charge: '0',
    fuel_surcharge_percent: '8',
    docket_charge: '60',
    transit_days: '3',
  });
  const [rateModal, setRateModal] = useState(false);

  const [bookingForm, setBookingForm] = useState({
    vehicle_type: 'truck_17ft',
    from_pincode: '',
    to_pincode: '',
    weight_kg: '',
    carrier_id: '',
    rate_card_id: '',
    mode: 'road',
    from_city: '',
    to_city: '',
    from_state: '',
    to_state: '',
    distance_km: '',
    hamali_charge: '0',
    other_charge: '0',
    declared_value: '0',
    reverse_charge: false,
    linked_inbound_plan_id: '',
    linked_inbound_receipt_id: '',
    linked_reference: '',
    notes: '',
    vehicle_number: '',
    driver_name: '',
    driver_phone: '',
    lr_number: '',
  });
  const [bookingModal, setBookingModal] = useState(false);

  const [quote, setQuote] = useState<any>(null);
  const [quoteForm, setQuoteForm] = useState({
    from_pincode: '',
    to_pincode: '',
    weight_kg: '1000',
    mode: 'road',
    hamali_charge: '0',
    other_charge: '0',
    ship_date: new Date().toISOString().slice(0, 10),
    distance_km: '0',
    reverse_charge: false,
  });
  const [quoteLoading, setQuoteLoading] = useState(false);

  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sumRes, bookingsRes, carriersRes, cardsRes] = await Promise.allSettled([
        apiGet<any>('/private/freight/summary'),
        apiGet<any[]>('/private/freight/bookings'),
        apiGet<any[]>('/private/freight/carriers'),
        apiGet<any[]>('/private/freight/rate-cards'),
      ]);
      if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
      if (bookingsRes.status === 'fulfilled' && Array.isArray(bookingsRes.value)) setBookings(bookingsRes.value);
      if (carriersRes.status === 'fulfilled' && Array.isArray(carriersRes.value)) setCarriers(carriersRes.value);
      if (cardsRes.status === 'fulfilled' && Array.isArray(cardsRes.value)) setRateCards(cardsRes.value);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const filteredBookings = bookings.filter((b) => {
    if (statusFilter && b.status !== statusFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      b.booking_number.toLowerCase().includes(q) ||
      b.lr_number.toLowerCase().includes(q) ||
      b.carrier_name.toLowerCase().includes(q)
    );
  });

  const createCarrier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/freight/carriers', { ...carrierForm, modes: carrierForm.modes });
      toast.success('Carrier added');
      setCarrierModal(false);
      setCarrierForm({ name: '', code: '', gstin: '', contact_name: '', contact_phone: '', contact_email: '', modes: ['road'] });
      await loadAll();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not create carrier'));
    } finally {
      setSaving(false);
    }
  };

  const createRateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/freight/rate-cards', {
        ...rateForm,
        rate: Number(rateForm.rate),
        min_charge: Number(rateForm.min_charge || 0),
        fuel_surcharge_percent: Number(rateForm.fuel_surcharge_percent || 8),
        docket_charge: Number(rateForm.docket_charge || 60),
        transit_days: Number(rateForm.transit_days || 3),
      });
      toast.success('Rate card created');
      setRateModal(false);
      setRateForm({ carrier_id: '', origin_zone: '', dest_zone: '', vehicle_type: 'truck_17ft', basis: 'per_kg', rate: '', min_charge: '0', fuel_surcharge_percent: '8', docket_charge: '60', transit_days: '3' });
      await loadAll();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not create rate card'));
    } finally {
      setSaving(false);
    }
  };

  const createBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/freight/bookings', {
        ...bookingForm,
        weight_kg: Number(bookingForm.weight_kg),
        distance_km: Number(bookingForm.distance_km || 0),
        hamali_charge: Number(bookingForm.hamali_charge || 0),
        other_charge: Number(bookingForm.other_charge || 0),
        declared_value: Number(bookingForm.declared_value || 0),
      });
      toast.success('Booking created');
      setBookingModal(false);
      await loadAll();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not create booking'));
    } finally {
      setSaving(false);
    }
  };

  const runQuote = async () => {
    if (!quoteForm.from_pincode || !quoteForm.to_pincode || !quoteForm.weight_kg) {
      toast.error('Enter from/to pincodes and weight');
      return;
    }
    setQuoteLoading(true);
    try {
      const res = await apiPost<any>('/private/freight/quote', {
        from_pincode: quoteForm.from_pincode,
        to_pincode: quoteForm.to_pincode,
        weight_kg: Number(quoteForm.weight_kg),
        mode: quoteForm.mode,
        hamali_charge: Number(quoteForm.hamali_charge || 0),
        other_charge: Number(quoteForm.other_charge || 0),
        ship_date: quoteForm.ship_date,
        distance_km: Number(quoteForm.distance_km || 0),
        reverse_charge: quoteForm.reverse_charge,
      });
      setQuote(res);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Quote failed'));
    } finally {
      setQuoteLoading(false);
    }
  };

  const transitionBooking = async (id: string, toStatus: string) => {
    // The backend rejects a pick-up without the lorry receipt number, so it
    // is collected here instead of at booking time (a booking has no LR yet).
    let payload: { status: string; lr_number?: string } = { status: toStatus };
    if (toStatus === 'picked_up') {
      const lrNumber = window.prompt('Lorry receipt (LR) number for this consignment');
      if (!lrNumber || !lrNumber.trim()) {
        toast.error('Pick-up needs the lorry receipt number');
        return;
      }
      payload = { status: toStatus, lr_number: lrNumber.trim().toUpperCase() };
    }
    setSaving(true);
    try {
      await apiPost(`/private/freight/bookings/${id}/transition`, payload);
      toast.success(`Booking moved to ${toStatus}`);
      await loadAll();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Transition rejected'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const tabs: { key: typeof tab; label: string }[] = [
    { key: 'bookings', label: 'Consignment Bookings' },
    { key: 'carriers', label: 'Carriers' },
    { key: 'rates', label: 'Rate Cards' },
    { key: 'quote', label: 'Instant Quote' },
  ];

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Truck className="text-slate-700" size={24} /> Transport & Freight
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Carrier master, lane rate cards, consignment bookings with status lifecycle,
          landed-cost linkage and e-way distance estimates.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Total bookings</p>
            <p className="text-lg font-bold text-slate-900">{summary?.total_bookings ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Active</p>
            <p className="text-lg font-bold text-slate-900">{summary?.active_bookings ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Delivered</p>
            <p className="text-lg font-bold text-slate-900">{summary?.delivered_bookings ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Freight spend</p>
            <p className="text-lg font-bold text-slate-900">{inr(summary?.freight_spend ?? 0)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Active carriers / cards</p>
            <p className="text-lg font-bold text-slate-900">
              {summary?.active_carriers ?? 0} / {summary?.active_rate_cards ?? 0}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-2 border-b border-slate-200 overflow-x-auto">
        {tabs.map((entry) => (
          <button
            key={entry.key}
            onClick={() => setTab(entry.key)}
            className={`px-3 py-2 text-sm font-medium border-b-2 whitespace-nowrap ${
              tab === entry.key
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {tab === 'bookings' && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Consignment bookings</CardTitle>
                <CardDescription>
                  Book → Assign → Pick-up → In-transit → At-destination → Delivered.
                  POD document and LR number required at pick-up.
                </CardDescription>
              </div>
              <div className="flex gap-2 items-end">
                <Select
                  label="Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  options={[{ value: '', label: 'All' }, ...STATUSES.map((s) => ({ value: s, label: s }))]}
                />
                <Button onClick={() => setBookingModal(true)} icon={<Plus size={16} />}>New booking</Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {filteredBookings.length === 0 ? (
              <EmptyState title="No bookings" description="Create your first consignment booking." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2">Booking</th>
                      <th>Status</th>
                      <th>Vehicle</th>
                      <th>Lane</th>
                      <th>Weight</th>
                      <th>Carrier</th>
                      <th>Value</th>
                      <th>Expected</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBookings.map((b) => {
                      const next = nextStatusLabel(b.status);
                      return (
                        <tr key={b.id} className="border-b border-slate-100">
                          <td className="py-2 font-medium text-slate-900">{b.booking_number}</td>
                          <td>{getStatusBadge(b.status)}</td>
                          <td>{b.vehicle_type}</td>
                          <td className="flex items-center gap-1 text-sm">
                            <MapPin size={12} className="text-slate-400" />
                            {b.from_pincode} → {b.to_pincode}
                          </td>
                          <td>{Number(b.consignment_weight_kg).toLocaleString()} kg</td>
                          <td>{b.carrier_name}</td>
                          <td className="font-bold">{inr(b.grand_total)}</td>
                          <td>{b.expected_delivery ? String(b.expected_delivery).slice(0, 10) : '—'}</td>
                          <td className="flex gap-1">
                            {next && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void transitionBooking(b.id, next)}
                                disabled={saving}
                                loading={saving}
                              >
                                {next === 'picked_up' ? (
                                  <span className="flex items-center gap-1">LR <ArrowRight size={12} /></span>
                                ) : next}
                              </Button>
                            )}
                            {b.status === 'delivered' && <Clock size={14} className="mt-1.5 text-emerald-600" />}
                            {b.status === 'cancelled' && <AlertCircle size={14} className="mt-1.5 text-red-600" />}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'carriers' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Carriers</CardTitle>
                <CardDescription>Transport partners with GSTIN and contact details.</CardDescription>
              </div>
              <Button onClick={() => setCarrierModal(true)} icon={<Plus size={16} />}>Add carrier</Button>
            </div>
          </CardHeader>
          <CardContent>
            {carriers.length === 0 ? (
              <EmptyState title="No carriers" description="Add a transport carrier to start booking freight." />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-slate-500 border-b border-slate-200">
                  <tr><th className="py-2">Name</th><th>Code</th><th>GSTIN</th><th>Modes</th><th>Contact</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {carriers.map((c) => (
                    <tr key={c.id} className="border-b border-slate-100">
                      <td className="py-2 font-medium">{c.name}</td>
                      <td>{c.code || '—'}</td>
                      <td className="font-mono text-xs">{c.gstin || '—'}</td>
                      <td>{(c.modes ?? []).join(', ')}</td>
                      <td>{c.contact_name} {c.contact_phone && `(${c.contact_phone})`}</td>
                      <td>{getStatusBadge(c.is_active ? 'active' : 'inactive')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'rates' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Lane rate cards</CardTitle>
                <CardDescription>
                  Origin/destination zone cards with vehicle-specific pricing.
                  Wildcard zones (*) act as marketplace defaults.
                </CardDescription>
              </div>
              <Button onClick={() => setRateModal(true)} icon={<Plus size={16} />}>Create rate card</Button>
            </div>
          </CardHeader>
          <CardContent>
            {rateCards.length === 0 ? (
              <EmptyState title="No rate cards" description="Define a lane and vehicle type to enable instant quotes." />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-slate-500 border-b border-slate-200">
                  <tr><th className="py-2">Lane</th><th>Vehicle</th><th>Basis</th><th>Rate</th><th>Min charge</th><th>Fuel %</th><th>Transit</th><th>Active</th></tr>
                </thead>
                <tbody>
                  {rateCards.map((c) => (
                    <tr key={c.id} className="border-b border-slate-100">
                      <td className="py-2">{c.origin_zone} → {c.dest_zone}</td>
                      <td>{c.vehicle_type}</td>
                      <td>{c.basis}</td>
                      <td>₹{Number(c.rate).toFixed(2)}</td>
                      <td>₹{Number(c.min_charge).toFixed(2)}</td>
                      <td>{Number(c.fuel_surcharge_percent).toFixed(1)}%</td>
                      <td>{c.transit_days} days</td>
                      <td>{getStatusBadge(c.is_active ? 'active' : 'inactive')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'quote' && (
        <Card>
          <CardHeader>
            <CardTitle>Instant freight quote</CardTitle>
            <CardDescription>
              Enter origin/destination pincodes and weight; the engine finds the
              matching rate card and returns a ranked list with transit days.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={(e) => { e.preventDefault(); void runQuote(); }} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <Input label="From pincode" value={quoteForm.from_pincode} onChange={(e) => setQuoteForm({ ...quoteForm, from_pincode: e.target.value })} />
              <Input label="To pincode" value={quoteForm.to_pincode} onChange={(e) => setQuoteForm({ ...quoteForm, to_pincode: e.target.value })} />
              <Input label="Weight (kg)" value={quoteForm.weight_kg} onChange={(e) => setQuoteForm({ ...quoteForm, weight_kg: e.target.value })} />
              <div className="flex items-end">
                <Button type="submit" loading={quoteLoading} icon={<FileSpreadsheet size={16} />}>Get quotes</Button>
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Input label="Mode" value={quoteForm.mode} onChange={(e) => setQuoteForm({ ...quoteForm, mode: e.target.value })} />
              <Input label="Hamali charge" value={quoteForm.hamali_charge} onChange={(e) => setQuoteForm({ ...quoteForm, hamali_charge: e.target.value })} />
              <Input label="Other charge" value={quoteForm.other_charge} onChange={(e) => setQuoteForm({ ...quoteForm, other_charge: e.target.value })} />
              <Input label="Ship date" type="date" value={quoteForm.ship_date} onChange={(e) => setQuoteForm({ ...quoteForm, ship_date: e.target.value })} />
              <Input label="Distance (km, optional)" value={quoteForm.distance_km} onChange={(e) => setQuoteForm({ ...quoteForm, distance_km: e.target.value })} />
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={quoteForm.reverse_charge} onChange={(e) => setQuoteForm({ ...quoteForm, reverse_charge: e.target.checked })} />
                Reverse charge
              </label>
            </div>

            {quote && (
              <div className="space-y-3">
                <p className="text-sm text-slate-600">
                  Lane: <strong>{quote.from_zone} → {quote.to_zone}</strong> • {quote.quotes.length} quote(s)
                </p>
                {quote.quotes.map((q: any) => (
                  <div key={q.rate_card_id} className="p-4 border border-slate-200 rounded-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{q.vehicle_label}</p>
                        <p className="text-xs text-slate-500">{q.carrier_name} • {q.transit_days} transit day(s) → {q.expected_delivery}</p>
                      </div>
                      <Badge variant="success">{inr(q.breakdown.grand_total)}</Badge>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-slate-600">
                      <span>Base: {inr(q.breakdown.base_amount)}</span>
                      <span>Fuel: {inr(q.breakdown.fuel_surcharge)}</span>
                      <span>Docket: {inr(q.breakdown.docket_charge)}</span>
                      <span>GST ({q.breakdown.gst_percent}%): {inr(q.breakdown.gst_amount)}</span>
                      <span>Chargeable wt: {Number(q.breakdown.chargeable_weight_kg).toLocaleString()} kg</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Modal isOpen={carrierModal} onClose={() => setCarrierModal(false)} title="Add carrier">
        <form onSubmit={createCarrier} className="space-y-3">
          <Input label="Name" value={carrierForm.name} onChange={(e) => setCarrierForm({ ...carrierForm, name: e.target.value })} />
          <Input label="Code" value={carrierForm.code} onChange={(e) => setCarrierForm({ ...carrierForm, code: e.target.value.toUpperCase() })} />
          <Input label="GSTIN" value={carrierForm.gstin} onChange={(e) => setCarrierForm({ ...carrierForm, gstin: e.target.value.toUpperCase() })} />
          <Input label="Contact name" value={carrierForm.contact_name} onChange={(e) => setCarrierForm({ ...carrierForm, contact_name: e.target.value })} />
          <Input label="Contact phone" value={carrierForm.contact_phone} onChange={(e) => setCarrierForm({ ...carrierForm, contact_phone: e.target.value })} />
          <Input label="Contact email" type="email" value={carrierForm.contact_email} onChange={(e) => setCarrierForm({ ...carrierForm, contact_email: e.target.value })} />
          <div className="flex gap-4">
            {['road', 'rail', 'air', 'sea', 'courier'].map((mode) => (
              <label key={mode} className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={carrierForm.modes.includes(mode)}
                  onChange={(e) =>
                    setCarrierForm({
                      ...carrierForm,
                      modes: e.target.checked
                        ? [...carrierForm.modes, mode]
                        : carrierForm.modes.filter((m) => m !== mode),
                    })
                  }
                />
                {mode}
              </label>
            ))}
          </div>
          <Button type="submit" loading={saving}>Add carrier</Button>
        </form>
      </Modal>

      <Modal isOpen={rateModal} onClose={() => setRateModal(false)} title="Create rate card">
        <form onSubmit={createRateCard} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Select
              label="Origin zone"
              value={rateForm.origin_zone}
              onChange={(e) => setRateForm({ ...rateForm, origin_zone: e.target.value })}
              options={[
                { value: 'ncr', label: 'NCR' },
                { value: 'north', label: 'North' },
                { value: 'west', label: 'West' },
                { value: 'south', label: 'South' },
                { value: 'central', label: 'Central' },
                { value: 'east', label: 'East' },
                { value: 'northeast', label: 'North-East' },
                { value: 'north_hill', label: 'North Hill' },
                { value: 'islands', label: 'Islands' },
                { value: '*', label: 'Marketplace default (*)' },
              ]}
            />
            <Select
              label="Destination zone"
              value={rateForm.dest_zone}
              onChange={(e) => setRateForm({ ...rateForm, dest_zone: e.target.value })}
              options={[
                { value: 'ncr', label: 'NCR' },
                { value: 'north', label: 'North' },
                { value: 'west', label: 'West' },
                { value: 'south', label: 'South' },
                { value: 'central', label: 'Central' },
                { value: 'east', label: 'East' },
                { value: 'northeast', label: 'North-East' },
                { value: 'north_hill', label: 'North Hill' },
                { value: 'islands', label: 'Islands' },
                { value: '*', label: 'Marketplace default (*)' },
              ]}
            />
          </div>
          <Select
            label="Vehicle type"
            value={rateForm.vehicle_type}
            onChange={(e) => setRateForm({ ...rateForm, vehicle_type: e.target.value })}
            options={VEHICLES}
          />
          <Select
            label="Rate basis"
            value={rateForm.basis}
            onChange={(e) => setRateForm({ ...rateForm, basis: e.target.value })}
            options={[
              { value: 'per_kg', label: 'Per kg' },
              { value: 'per_quintal', label: 'Per quintal' },
              { value: 'per_trip', label: 'Per trip' },
              { value: 'per_km', label: 'Per km' },
            ]}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input label="Rate (per unit)" value={rateForm.rate} onChange={(e) => setRateForm({ ...rateForm, rate: e.target.value })} />
            <Input label="Min charge" value={rateForm.min_charge} onChange={(e) => setRateForm({ ...rateForm, min_charge: e.target.value })} />
            <Input label="Fuel surcharge %" value={rateForm.fuel_surcharge_percent} onChange={(e) => setRateForm({ ...rateForm, fuel_surcharge_percent: e.target.value })} />
            <Input label="Docket charge" value={rateForm.docket_charge} onChange={(e) => setRateForm({ ...rateForm, docket_charge: e.target.value })} />
            <Input label="Transit days" value={rateForm.transit_days} onChange={(e) => setRateForm({ ...rateForm, transit_days: e.target.value })} />
          </div>
          <Button type="submit" loading={saving}>Create rate card</Button>
        </form>
      </Modal>

      <Modal isOpen={bookingModal} onClose={() => setBookingModal(false)} title="Create booking">
        <form onSubmit={createBooking} className="space-y-3">
          <Select
            label="Vehicle type"
            value={bookingForm.vehicle_type}
            onChange={(e) => setBookingForm({ ...bookingForm, vehicle_type: e.target.value })}
            options={VEHICLES}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input label="From pincode" value={bookingForm.from_pincode} onChange={(e) => setBookingForm({ ...bookingForm, from_pincode: e.target.value })} />
            <Input label="To pincode" value={bookingForm.to_pincode} onChange={(e) => setBookingForm({ ...bookingForm, to_pincode: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input label="Weight (kg)" value={bookingForm.weight_kg} onChange={(e) => setBookingForm({ ...bookingForm, weight_kg: e.target.value })} />
            <Input label="Distance (km, optional)" value={bookingForm.distance_km} onChange={(e) => setBookingForm({ ...bookingForm, distance_km: e.target.value })} />
          </div>
          <Select
            label="Carrier"
            value={bookingForm.carrier_id}
            onChange={(e) => setBookingForm({ ...bookingForm, carrier_id: e.target.value })}
            options={[{ value: '', label: 'Marketplace carrier' }, ...carriers.map((c) => ({ value: c.id, label: c.name }))]}
          />
          <Select
            label="Rate card (optional, auto-matched)"
            value={bookingForm.rate_card_id}
            onChange={(e) => setBookingForm({ ...bookingForm, rate_card_id: e.target.value })}
            options={[{ value: '', label: 'Auto-match' }, ...rateCards.map((c) => ({ value: c.id, label: `${c.origin_zone}→${c.dest_zone} ${c.vehicle_type}` }))]}
          />
          <Input label="LR number (on pick-up)" value={bookingForm.lr_number} onChange={(e) => setBookingForm({ ...bookingForm, lr_number: e.target.value.toUpperCase() })} />
          <div className="grid grid-cols-2 gap-2">
            <Input label="Vehicle number" value={bookingForm.vehicle_number} onChange={(e) => setBookingForm({ ...bookingForm, vehicle_number: e.target.value.toUpperCase() })} />
            <Input label="Driver name" value={bookingForm.driver_name} onChange={(e) => setBookingForm({ ...bookingForm, driver_name: e.target.value })} />
          </div>
          <Input label="Driver phone" value={bookingForm.driver_phone} onChange={(e) => setBookingForm({ ...bookingForm, driver_phone: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <Input label="From city" value={bookingForm.from_city} onChange={(e) => setBookingForm({ ...bookingForm, from_city: e.target.value })} />
            <Input label="To city" value={bookingForm.to_city} onChange={(e) => setBookingForm({ ...bookingForm, to_city: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input label="From state" value={bookingForm.from_state} onChange={(e) => setBookingForm({ ...bookingForm, from_state: e.target.value })} />
            <Input label="To state" value={bookingForm.to_state} onChange={(e) => setBookingForm({ ...bookingForm, to_state: e.target.value })} />
          </div>
          <Input label="Linked inbound plan ID" value={bookingForm.linked_inbound_plan_id} onChange={(e) => setBookingForm({ ...bookingForm, linked_inbound_plan_id: e.target.value })} />
          <Input label="Linked inbound receipt ID" value={bookingForm.linked_inbound_receipt_id} onChange={(e) => setBookingForm({ ...bookingForm, linked_inbound_receipt_id: e.target.value })} />
          <Textarea label="Notes" value={bookingForm.notes} onChange={(e) => setBookingForm({ ...bookingForm, notes: e.target.value })} />
          <Button type="submit" loading={saving}>Create booking</Button>
        </form>
      </Modal>

      <Toaster position="top-right" />
    </div>
  );
}