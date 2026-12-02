'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Truck,
  Route,
  Calculator,
  Package,
  FileSpreadsheet,
  BarChart3,
  Plus,
  CheckCircle2,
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

const MODES = ['road', 'rail', 'air', 'ocean', 'sea', 'courier'];
const BOOKING_STATUSES = ['quote', 'booked', 'in_transit', 'delivered', 'cancelled'];
const INVOICE_STATUSES = ['unreconciled', 'matched', 'variance', 'disputed', 'settled'];

function money(value: unknown): string {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return '₹0';
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function shortDate(value: unknown): string {
  if (!value) return '—';
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function toneFor(status: string): 'success' | 'warning' | 'danger' | 'default' | 'info' {
  if (['delivered', 'matched', 'settled', 'active'].includes(status)) return 'success';
  if (['variance', 'disputed', 'in_transit', 'booked'].includes(status)) return 'warning';
  if (['cancelled', 'unreconciled'].includes(status)) return 'danger';
  return 'default';
}

const emptyLane = {
  origin: '',
  destination: '',
  carrier_name: '',
  mode: 'road',
  rate: '',
  rate_basis: 'per_kg',
  min_charge: '',
  transit_days: '',
  is_reverse_lane: false,
};

const emptyQuote = {
  origin: '',
  destination: '',
  actual_weight_kg: '',
  length_cm: '',
  width_cm: '',
  height_cm: '',
  pieces: '1',
  declared_value: '',
};

const emptyBooking = {
  lane_id: '',
  vehicle_number: '',
  lr_number: '',
  notes: '',
};

const emptyInvoice = {
  carrier_name: '',
  invoice_date: new Date().toISOString().slice(0, 10),
  invoice_number: '',
  invoiced_amount: '',
  booking_id: '',
};

export default function FreightPage() {
  const [tab, setTab] = useState<'lanes' | 'quote' | 'bookings' | 'invoices' | 'spend'>('lanes');
  const [summary, setSummary] = useState<any>(null);
  const [lanes, setLanes] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [spend, setSpend] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [laneForm, setLaneForm] = useState({ ...emptyLane });
  const [laneOpen, setLaneOpen] = useState(false);
  const [quoteForm, setQuoteForm] = useState({ ...emptyQuote });
  const [quotes, setQuotes] = useState<any[]>([]);
  const [bookingForm, setBookingForm] = useState({ ...emptyBooking });
  const [bookingOpen, setBookingOpen] = useState(false);
  const [invoiceForm, setInvoiceForm] = useState({ ...emptyInvoice });
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [sum, laneList, bookingList, invoiceList] = await Promise.allSettled([
      apiGet<any>('/private/freight/summary'),
      apiGet<any[]>('/private/freight/lanes'),
      apiGet<any[]>('/private/freight/bookings'),
      apiGet<any[]>('/private/freight/invoices'),
    ]);
    if (sum.status === 'fulfilled') setSummary(sum.value);
    if (laneList.status === 'fulfilled') setLanes(Array.isArray(laneList.value) ? laneList.value : []);
    if (bookingList.status === 'fulfilled') setBookings(Array.isArray(bookingList.value) ? bookingList.value : []);
    if (invoiceList.status === 'fulfilled') setInvoices(Array.isArray(invoiceList.value) ? invoiceList.value : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const createLane = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/freight/lanes', {
        origin: laneForm.origin.trim(),
        destination: laneForm.destination.trim(),
        carrier_name: laneForm.carrier_name.trim(),
        mode: laneForm.mode,
        rate: Number(laneForm.rate),
        rate_basis: laneForm.rate_basis,
        min_charge: laneForm.min_charge ? Number(laneForm.min_charge) : undefined,
        transit_days: laneForm.transit_days ? Number(laneForm.transit_days) : undefined,
        is_reverse_lane: laneForm.is_reverse_lane,
      });
      toast.success('Lane rate card created');
      setLaneForm({ ...emptyLane });
      setLaneOpen(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not create the lane');
    } finally {
      setSaving(false);
    }
  };

  const quoteFreight = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await apiPost<any>('/private/freight/quotes', {
        origin: quoteForm.origin.trim(),
        destination: quoteForm.destination.trim(),
        actual_weight_kg: Number(quoteForm.actual_weight_kg),
        length_cm: quoteForm.length_cm ? Number(quoteForm.length_cm) : undefined,
        width_cm: quoteForm.width_cm ? Number(quoteForm.width_cm) : undefined,
        height_cm: quoteForm.height_cm ? Number(quoteForm.height_cm) : undefined,
        pieces: quoteForm.pieces ? Number(quoteForm.pieces) : undefined,
        declared_value: quoteForm.declared_value ? Number(quoteForm.declared_value) : undefined,
      });
      const list = Array.isArray(result) ? result : result?.quotes || [];
      setQuotes(list);
      if (!list.length) toast('No lane matched this route');
      else toast.success(`${list.length} carrier quote${list.length > 1 ? 's' : ''}`);
    } catch (err: any) {
      setQuotes([]);
      toast.error(err?.response?.data?.message || 'Freight quote failed');
    } finally {
      setSaving(false);
    }
  };

  const createBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/freight/bookings', {
        lane_id: bookingForm.lane_id,
        vehicle_number: bookingForm.vehicle_number.trim() || undefined,
        lr_number: bookingForm.lr_number.trim() || undefined,
        notes: bookingForm.notes.trim() || undefined,
      });
      toast.success('Freight booked');
      setBookingForm({ ...emptyBooking });
      setBookingOpen(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Booking failed');
    } finally {
      setSaving(false);
    }
  };

  const updateBookingStatus = async (booking: any, status: string) => {
    try {
      await apiPost(`/private/freight/bookings/${booking.id}/status`, { status });
      toast.success(`Booking marked ${status.replace('_', ' ')}`);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Status update failed');
    }
  };

  const createInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/freight/invoices', {
        carrier_name: invoiceForm.carrier_name.trim(),
        invoice_date: invoiceForm.invoice_date,
        invoice_number: invoiceForm.invoice_number.trim() || undefined,
        invoiced_amount: Number(invoiceForm.invoiced_amount),
        booking_id: invoiceForm.booking_id.trim() || undefined,
      });
      toast.success('Freight invoice recorded');
      setInvoiceForm({ ...emptyInvoice });
      setInvoiceOpen(false);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Could not record the invoice');
    } finally {
      setSaving(false);
    }
  };

  const reconcileInvoice = async (invoice: any) => {
    try {
      await apiPost(`/private/freight/invoices/${invoice.id}/reconcile`, {});
      toast.success('Invoice reconciled against the booking');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Reconciliation failed');
    }
  };

  const settleInvoice = async (invoice: any) => {
    try {
      await apiPost(`/private/freight/invoices/${invoice.id}/settle`, {});
      toast.success('Freight invoice settled');
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Settlement failed');
    }
  };

  const loadSpend = async () => {
    try {
      const result = await apiGet<any>('/private/freight/spend-report', { months: 6 });
      setSpend(result);
    } catch (err: any) {
      setSpend(null);
      toast.error(err?.response?.data?.message || 'Spend report unavailable');
    }
  };

  const tabs: Array<[typeof tab, string, React.ComponentType<{ className?: string }>]> = [
    ['lanes', 'Lane Rate Cards', Route],
    ['quote', 'Freight Quote', Calculator],
    ['bookings', 'Bookings', Package],
    ['invoices', 'Freight Invoices', FileSpreadsheet],
    ['spend', 'Spend Report', BarChart3],
  ];

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Freight & Transport</h2>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">
            Carrier lane rate cards, instant freight quotes, consignment bookings and
            three-way invoice reconciliation against booked rates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setLaneOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Lane Rate Card
          </Button>
          <Button variant="outline" onClick={() => setInvoiceOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
            Freight Invoice
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Active Lanes</p>
          <p className="mt-1 text-2xl font-bold text-text">{lanes.filter((l) => l.is_active !== false).length}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Bookings</p>
          <p className="mt-1 text-2xl font-bold text-primary-700">{bookings.length}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Freight Spend</p>
          <p className="mt-1 text-2xl font-bold text-success-700">{money(summary?.total_spend)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase text-text-muted">Unreconciled Invoices</p>
          <p className="mt-1 text-2xl font-bold text-amber-600">
            {invoices.filter((i) => i.status === 'unreconciled' || i.status === 'variance').length}
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {tabs.map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => {
              setTab(key);
              if (key === 'spend' && !spend) void loadSpend();
            }}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === key ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      {loading ? (
        <Card className="p-6">
          <Skeleton variant="text" className="mb-3 w-1/3" />
          <Skeleton variant="text" className="mb-2" />
          <Skeleton variant="text" className="w-2/3" />
        </Card>
      ) : tab === 'lanes' ? (
        lanes.length === 0 ? (
          <EmptyState
            icon={<Route className="h-8 w-8 text-text-light" />}
            title="No lane rate cards"
            description="Add a carrier rate card to enable instant freight quoting."
            action={{ label: 'Create Lane', onClick: () => setLaneOpen(true) }}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {lanes.map((lane: any) => (
              <Card key={lane.id} className="p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-bold text-text">
                      {lane.origin} → {lane.destination}
                    </p>
                    <p className="text-xs text-text-muted">{lane.carrier_name}</p>
                  </div>
                  <Badge variant={lane.is_active === false ? 'default' : 'success'}>
                    {lane.is_active === false ? 'Inactive' : 'Active'}
                  </Badge>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-text-muted">Rate</p>
                    <p className="font-semibold text-text">
                      {money(lane.rate)} / {lane.rate_basis === 'per_kg' ? 'kg' : lane.rate_basis}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-text-muted">Transit</p>
                    <p className="font-semibold text-text">{lane.transit_days ?? '—'} days</p>
                  </div>
                  <div>
                    <p className="text-xs text-text-muted">Mode</p>
                    <p className="font-semibold capitalize text-text">{lane.mode}</p>
                  </div>
                  <div>
                    <p className="text-xs text-text-muted">Min charge</p>
                    <p className="font-semibold text-text">{money(lane.min_charge)}</p>
                  </div>
                </div>
                {lane.is_reverse_lane && (
                  <p className="mt-3 text-xs text-text-muted">Reverse lane (return freight eligible)</p>
                )}
                {lane.is_active !== false && (
                  <div className="mt-4">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setBookingForm({ ...emptyBooking, lane_id: lane.id });
                        setBookingOpen(true);
                      }}
                    >
                      Book this lane
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )
      ) : tab === 'quote' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h3 className="mb-4 text-sm font-bold text-text">Shipment particulars</h3>
            <form className="space-y-4" onSubmit={quoteFreight}>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-text">Origin *</label>
                  <Input
                    required
                    value={quoteForm.origin}
                    onChange={(e) => setQuoteForm({ ...quoteForm, origin: e.target.value })}
                    placeholder="Pune, MH"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-text">Destination *</label>
                  <Input
                    required
                    value={quoteForm.destination}
                    onChange={(e) => setQuoteForm({ ...quoteForm, destination: e.target.value })}
                    placeholder="Bengaluru, KA"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-text">Actual weight (kg) *</label>
                  <Input
                    required
                    type="number"
                    min={0}
                    value={quoteForm.actual_weight_kg}
                    onChange={(e) => setQuoteForm({ ...quoteForm, actual_weight_kg: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-text">Pieces</label>
                  <Input
                    type="number"
                    min={1}
                    value={quoteForm.pieces}
                    onChange={(e) => setQuoteForm({ ...quoteForm, pieces: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-text">Length (cm)</label>
                  <Input
                    type="number"
                    min={0}
                    value={quoteForm.length_cm}
                    onChange={(e) => setQuoteForm({ ...quoteForm, length_cm: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-text">Width (cm)</label>
                  <Input
                    type="number"
                    min={0}
                    value={quoteForm.width_cm}
                    onChange={(e) => setQuoteForm({ ...quoteForm, width_cm: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-text">Height (cm)</label>
                  <Input
                    type="number"
                    min={0}
                    value={quoteForm.height_cm}
                    onChange={(e) => setQuoteForm({ ...quoteForm, height_cm: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-text">Declared value (₹)</label>
                  <Input
                    type="number"
                    min={0}
                    value={quoteForm.declared_value}
                    onChange={(e) => setQuoteForm({ ...quoteForm, declared_value: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <Button type="submit" isLoading={saving} leftIcon={<Calculator className="h-4 w-4" />}>
                  Get quotes
                </Button>
              </div>
            </form>
          </Card>
          <Card className="p-5">
            <h3 className="mb-4 text-sm font-bold text-text">Carrier quotes</h3>
            {quotes.length === 0 ? (
              <p className="text-sm text-text-muted">
                Quotes appear here sorted by total cost, with chargeable weight and transit time.
              </p>
            ) : (
              <div className="space-y-3">
                {quotes.map((quote: any, index: number) => (
                  <div key={index} className="rounded-lg border border-border p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-bold text-text">{quote.carrier_name}</p>
                        <p className="text-xs capitalize text-text-muted">{quote.mode} freight</p>
                      </div>
                      <p className="text-lg font-bold text-success-700">{money(quote.total_cost)}</p>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-text-muted">
                      <span>Chargeable {quote.chargeable_weight_kg ?? '—'} kg</span>
                      <span>{quote.transit_days ?? '—'} days transit</span>
                      <span>{quote.rate_source === 'reverse_lane' ? 'Reverse lane' : 'Direct lane'}</span>
                    </div>
                    <div className="mt-3">
                      <Button
                        size="sm"
                        onClick={() => {
                          setBookingForm({ ...emptyBooking, lane_id: quote.lane_id });
                          setBookingOpen(true);
                        }}
                      >
                        Book
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : tab === 'bookings' ? (
        bookings.length === 0 ? (
          <EmptyState
            icon={<Package className="h-8 w-8 text-text-light" />}
            title="No bookings yet"
            description="Quote a lane and book the consignment to track it here."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                <tr>
                  <th className="px-4 py-3">Booking</th>
                  <th className="px-4 py-3">Carrier</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Chargeable</th>
                  <th className="px-4 py-3">Cost</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {bookings.map((booking: any) => (
                  <tr key={booking.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-text">{booking.booking_number}</p>
                      <p className="text-xs text-text-muted">{shortDate(booking.created_at)}</p>
                    </td>
                    <td className="px-4 py-3 text-text-muted">{booking.carrier_name}</td>
                    <td className="px-4 py-3 text-text-muted">
                      {booking.origin} → {booking.destination}
                    </td>
                    <td className="px-4 py-3 text-text-muted">{booking.chargeable_weight_kg} kg</td>
                    <td className="px-4 py-3 font-semibold text-text">{money(booking.total_cost)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={toneFor(booking.status)}>{booking.status.replace('_', ' ')}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Select
                        value={booking.status}
                        onChange={(e) => void updateBookingStatus(booking, e.target.value)}
                        options={BOOKING_STATUSES.map((s) => ({ value: s, label: s.replace('_', ' ') }))}
                        className="min-w-[150px]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : tab === 'invoices' ? (
        invoices.length === 0 ? (
          <EmptyState
            icon={<FileSpreadsheet className="h-8 w-8 text-text-light" />}
            title="No freight invoices"
            description="Record carrier invoices to reconcile them against booked rates."
            action={{ label: 'Record Invoice', onClick: () => setInvoiceOpen(true) }}
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-surface-muted text-left text-xs font-semibold uppercase text-text-muted">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Carrier</th>
                  <th className="px-4 py-3">Booked</th>
                  <th className="px-4 py-3">Invoiced</th>
                  <th className="px-4 py-3">Variance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {invoices.map((invoice: any) => (
                  <tr key={invoice.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-text">{invoice.invoice_number || invoice.id.slice(0, 8)}</p>
                      <p className="text-xs text-text-muted">{shortDate(invoice.invoice_date)}</p>
                    </td>
                    <td className="px-4 py-3 text-text-muted">{invoice.carrier_name}</td>
                    <td className="px-4 py-3 text-text-muted">{money(invoice.booked_amount)}</td>
                    <td className="px-4 py-3 font-semibold text-text">{money(invoice.invoiced_amount)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          Number(invoice.variance_amount || 0) > 0 ? 'font-semibold text-danger-600' : 'text-success-700'
                        }
                      >
                        {money(invoice.variance_amount)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={toneFor(invoice.status)}>{invoice.status.replace('_', ' ')}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        {invoice.status === 'unreconciled' && (
                          <Button size="sm" variant="outline" onClick={() => void reconcileInvoice(invoice)}>
                            Reconcile
                          </Button>
                        )}
                        {['matched', 'variance', 'disputed'].includes(invoice.status) && (
                          <Button size="sm" onClick={() => void settleInvoice(invoice)} leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                            Settle
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <Card className="p-5">
          {!spend ? (
            <div className="flex flex-col items-center gap-3 py-6">
              <BarChart3 className="h-8 w-8 text-text-light" />
              <p className="text-sm text-text-muted">Load the rolling six-month freight spend report.</p>
              <Button variant="outline" onClick={() => void loadSpend()}>
                Load report
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <p className="text-xs font-semibold uppercase text-text-muted">Total spend</p>
                  <p className="text-2xl font-bold text-text">{money(spend.total_spend)}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-text-muted">Bookings</p>
                  <p className="text-2xl font-bold text-text">{spend.total_bookings}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-text-muted">Avg per booking</p>
                  <p className="text-2xl font-bold text-text">{money(spend.average_cost)}</p>
                </div>
              </div>
              <pre className="max-h-72 overflow-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-100">
                {JSON.stringify(spend, null, 2)}
              </pre>
            </div>
          )}
        </Card>
      )}

      <Modal isOpen={laneOpen} onClose={() => setLaneOpen(false)} title="Create lane rate card" size="lg">
        <form className="space-y-4" onSubmit={createLane}>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Origin *</label>
              <Input
                required
                value={laneForm.origin}
                onChange={(e) => setLaneForm({ ...laneForm, origin: e.target.value })}
                placeholder="Pune, MH"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Destination *</label>
              <Input
                required
                value={laneForm.destination}
                onChange={(e) => setLaneForm({ ...laneForm, destination: e.target.value })}
                placeholder="Delhi, DL"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Carrier *</label>
              <Input
                required
                value={laneForm.carrier_name}
                onChange={(e) => setLaneForm({ ...laneForm, carrier_name: e.target.value })}
                placeholder="Blue Dart Freight"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Mode</label>
              <Select
                value={laneForm.mode}
                onChange={(e) => setLaneForm({ ...laneForm, mode: e.target.value })}
                options={MODES.map((m) => ({ value: m, label: m }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Rate (₹) *</label>
              <Input
                required
                type="number"
                min={0}
                value={laneForm.rate}
                onChange={(e) => setLaneForm({ ...laneForm, rate: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Rate basis</label>
              <Select
                value={laneForm.rate_basis}
                onChange={(e) => setLaneForm({ ...laneForm, rate_basis: e.target.value })}
                options={[
                  { value: 'per_kg', label: 'Per kg' },
                  { value: 'per_shipment', label: 'Per shipment' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Minimum charge (₹)</label>
              <Input
                type="number"
                min={0}
                value={laneForm.min_charge}
                onChange={(e) => setLaneForm({ ...laneForm, min_charge: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Transit days</label>
              <Input
                type="number"
                min={0}
                value={laneForm.transit_days}
                onChange={(e) => setLaneForm({ ...laneForm, transit_days: e.target.value })}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-text">
            <input
              type="checkbox"
              checked={laneForm.is_reverse_lane}
              onChange={(e) => setLaneForm({ ...laneForm, is_reverse_lane: e.target.checked })}
            />
            Reverse lane (also matches the return direction)
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLaneOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Create lane
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={bookingOpen} onClose={() => setBookingOpen(false)} title="Book freight" size="md">
        <form className="space-y-4" onSubmit={createBooking}>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Lane *</label>
            <Select
              required
              value={bookingForm.lane_id}
              onChange={(e) => setBookingForm({ ...bookingForm, lane_id: e.target.value })}
              options={lanes.map((lane) => ({
                value: lane.id,
                label: `${lane.origin} → ${lane.destination} (${lane.carrier_name})`,
              }))}
              placeholder="Select a lane"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Vehicle number</label>
            <Input
              value={bookingForm.vehicle_number}
              onChange={(e) => setBookingForm({ ...bookingForm, vehicle_number: e.target.value.toUpperCase() })}
              placeholder="MH12AB1234"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">LR / docket number</label>
            <Input
              value={bookingForm.lr_number}
              onChange={(e) => setBookingForm({ ...bookingForm, lr_number: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Notes</label>
            <Textarea
              rows={3}
              value={bookingForm.notes}
              onChange={(e) => setBookingForm({ ...bookingForm, notes: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setBookingOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Book freight
            </Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={invoiceOpen} onClose={() => setInvoiceOpen(false)} title="Record freight invoice" size="md">
        <form className="space-y-4" onSubmit={createInvoice}>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Carrier *</label>
            <Input
              required
              value={invoiceForm.carrier_name}
              onChange={(e) => setInvoiceForm({ ...invoiceForm, carrier_name: e.target.value })}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Invoice date *</label>
              <Input
                required
                type="date"
                value={invoiceForm.invoice_date}
                onChange={(e) => setInvoiceForm({ ...invoiceForm, invoice_date: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-text">Invoiced amount (₹) *</label>
              <Input
                required
                type="number"
                min={0}
                value={invoiceForm.invoiced_amount}
                onChange={(e) => setInvoiceForm({ ...invoiceForm, invoiced_amount: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Invoice number</label>
            <Input
              value={invoiceForm.invoice_number}
              onChange={(e) => setInvoiceForm({ ...invoiceForm, invoice_number: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-text">Related booking ID</label>
            <Input
              value={invoiceForm.booking_id}
              onChange={(e) => setInvoiceForm({ ...invoiceForm, booking_id: e.target.value })}
              placeholder="Booking UUID for reconciliation"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setInvoiceOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Record invoice
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}