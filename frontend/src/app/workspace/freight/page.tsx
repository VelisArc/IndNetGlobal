'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  FileSpreadsheet,
  Gauge,
  Plus,
  Receipt,
  Route,
  Truck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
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
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

type TabId = 'quotes' | 'lanes' | 'bookings' | 'invoices' | 'spend';

interface Lane {
  id: string;
  origin: string;
  destination: string;
  origin_state?: string | null;
  destination_state?: string | null;
  distance_km: number;
  mode: string;
  carrier_name: string;
  carrier_code?: string | null;
  service_level: string;
  rate_basis: string;
  rate: number;
  min_charge: number;
  fuel_surcharge_pct: number;
  surcharge_type: string;
  transit_days: number;
  is_active: boolean;
  notes?: string | null;
  version: number;
}

interface Booking {
  id: string;
  booking_number: string;
  lane_id: string | null;
  shipment_id: string | null;
  origin: string;
  destination: string;
  mode: string;
  carrier_name: string;
  service_level: string;
  actual_weight_kg: number;
  chargeable_weight_kg: number;
  pieces: number;
  declared_value: number;
  freight_cost: number;
  fuel_surcharge: number;
  tax_amount: number;
  total_cost: number;
  status: string;
  vehicle_number: string | null;
  lr_number: string | null;
  booking_date: string | null;
  expected_delivery: string | null;
  delivered_at: string | null;
  notes?: string | null;
}

interface FreightInvoice {
  id: string;
  invoice_number: string;
  booking_id: string | null;
  carrier_name: string;
  invoice_date: string;
  due_date: string | null;
  invoiced_amount: number;
  reconciled_amount: number;
  variance: number;
  status: string;
  settled_at: string | null;
  notes?: string | null;
}

interface Quote {
  lane_id: string;
  carrier_name: string;
  carrier_code: string | null;
  mode: string;
  service_level: string;
  transit_days: number;
  rate_basis: string;
  rate: number;
  chargeable_weight_kg: number;
  freight_cost: number;
  fuel_surcharge: number;
  risk_surcharge: number;
  tax_amount: number;
  total_cost: number;
  rate_source: string;
  is_recommended: boolean;
}

const MODES = [
  { value: 'road', label: 'Road' },
  { value: 'rail', label: 'Rail' },
  { value: 'air', label: 'Air' },
  { value: 'sea', label: 'Sea' },
  { value: 'courier', label: 'Courier' },
];

const SERVICE_LEVELS = [
  { value: 'economy', label: 'Economy' },
  { value: 'standard', label: 'Standard' },
  { value: 'express', label: 'Express' },
  { value: 'same_day', label: 'Same Day' },
];

const RATE_BASES = [
  { value: 'per_kg', label: 'Per Kg' },
  { value: 'per_cwt', label: 'Per CWT (100 kg)' },
  { value: 'per_cbm', label: 'Per CBM' },
  { value: 'per_km', label: 'Per Km' },
  { value: 'flat', label: 'Flat' },
];

const SURCHARGE_TYPES = [
  { value: 'none', label: 'None' },
  { value: 'fuel', label: 'Fuel' },
  { value: 'infrastructure', label: 'Infrastructure' },
];

const BOOKING_TRANSITIONS: Record<string, string[]> = {
  quote: ['booked', 'cancelled'],
  booked: ['in_transit', 'cancelled'],
  in_transit: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

const SETTLEABLE_STATUSES = ['matched', 'variance', 'disputed'];

const CHART_COLORS = ['#0f172a', '#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed'];

const money = (value: number | string | null | undefined): string => {
  const amount = Number(value || 0);
  return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const shortMoney = (value: number | string | null | undefined): string => {
  const amount = Number(value || 0);
  if (Math.abs(amount) >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (Math.abs(amount) >= 1000) return `₹${(amount / 1000).toFixed(1)}k`;
  return `₹${amount.toFixed(0)}`;
};

const statusVariant = (status: string): 'default' | 'success' | 'warning' | 'danger' | 'info' => {
  switch (status) {
    case 'booked':
    case 'matched':
    case 'delivered':
      return 'success';
    case 'in_transit':
    case 'unreconciled':
      return 'info';
    case 'quote':
      return 'warning';
    case 'cancelled':
    case 'disputed':
      return 'danger';
    case 'variance':
      return 'warning';
    case 'settled':
      return 'default';
    default:
      return 'default';
  }
};

const prettyStatus = (status: string): string =>
  status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export default function FreightPage() {
  const [tab, setTab] = useState<TabId>('quotes');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  const [summary, setSummary] = useState<any>(null);
  const [spendReport, setSpendReport] = useState<any>(null);
  const [lanes, setLanes] = useState<Lane[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [invoices, setInvoices] = useState<FreightInvoice[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [quoteSummary, setQuoteSummary] = useState<any>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  const [laneModeFilter, setLaneModeFilter] = useState('');
  const [laneActiveFilter, setLaneActiveFilter] = useState('');
  const [laneSearch, setLaneSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('');
  const [bookingModeFilter, setBookingModeFilter] = useState('');
  const [bookingCarrierFilter, setBookingCarrierFilter] = useState('');
  const [bookingSearch, setBookingSearch] = useState('');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('');
  const [spendMonths, setSpendMonths] = useState('6');

  const [laneModal, setLaneModal] = useState(false);
  const [editingLane, setEditingLane] = useState<Lane | null>(null);
  const [statusModal, setStatusModal] = useState<Booking | null>(null);
  const [reconcileTarget, setReconcileTarget] = useState<FreightInvoice | null>(null);
  const [invoiceModal, setInvoiceModal] = useState(false);

  const emptyLaneForm = {
    origin: '',
    destination: '',
    origin_state: '',
    destination_state: '',
    distance_km: '0',
    mode: 'road',
    carrier_name: '',
    carrier_code: '',
    service_level: 'standard',
    rate_basis: 'per_kg',
    rate: '',
    min_charge: '0',
    fuel_surcharge_pct: '0',
    surcharge_type: 'none',
    transit_days: '1',
    notes: '',
  };
  const [laneForm, setLaneForm] = useState(emptyLaneForm);

  const emptyQuoteForm = {
    origin: '',
    destination: '',
    actual_weight_kg: '',
    length_cm: '',
    width_cm: '',
    height_cm: '',
    pieces: '1',
    declared_value: '',
  };
  const [quoteForm, setQuoteForm] = useState(emptyQuoteForm);

  const [statusForm, setStatusForm] = useState({
    status: 'booked',
    lr_number: '',
    vehicle_number: '',
  });

  const [reconcileForm, setReconcileForm] = useState({
    invoiced_amount: '',
    reconciled_amount: '',
    notes: '',
  });

  const [invoiceForm, setInvoiceForm] = useState({
    booking_id: '',
    carrier_name: '',
    invoice_date: new Date().toISOString().slice(0, 10),
    due_date: '',
    invoiced_amount: '',
    notes: '',
  });

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const loadSummary = async () => {
    try {
      setSummary(await apiGet<any>('/private/freight/summary'));
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load freight summary'));
    }
  };

  const loadLanes = async () => {
    try {
      setLanes(
        await apiGet<Lane[]>('/private/freight/lanes', {
          mode: laneModeFilter || undefined,
          active: laneActiveFilter || undefined,
          q: laneSearch.trim() || undefined,
        }),
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load lane rate cards'));
    }
  };

  const loadBookings = async () => {
    try {
      setBookings(
        await apiGet<Booking[]>('/private/freight/bookings', {
          status: bookingStatusFilter || undefined,
          mode: bookingModeFilter || undefined,
          carrier: bookingCarrierFilter.trim() || undefined,
          q: bookingSearch.trim() || undefined,
        }),
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load freight bookings'));
    }
  };

  const loadInvoices = async () => {
    try {
      setInvoices(
        await apiGet<FreightInvoice[]>('/private/freight/invoices', {
          status: invoiceStatusFilter || undefined,
        }),
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load freight invoices'));
    }
  };

  const loadSpendReport = async () => {
    try {
      setSpendReport(
        await apiGet<any>('/private/freight/spend-report', { months: spendMonths }),
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to load spend analytics'));
    }
  };

  const loadAll = async () => {
    setLoading(true);
    await Promise.all([loadSummary(), loadLanes(), loadBookings(), loadInvoices()]);
    setLoading(false);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    void loadLanes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [laneModeFilter, laneActiveFilter, laneSearch]);

  useEffect(() => {
    void loadBookings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingStatusFilter, bookingModeFilter, bookingCarrierFilter, bookingSearch]);

  useEffect(() => {
    void loadInvoices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceStatusFilter]);

  useEffect(() => {
    if (tab === 'spend') void loadSpendReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, spendMonths]);

  // ----------------------------------------------------------
  // Actions
  // ----------------------------------------------------------

  const runQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuoteLoading(true);
    try {
      const result = await apiPost<any>('/private/freight/quotes', {
        origin: quoteForm.origin.trim(),
        destination: quoteForm.destination.trim(),
        actual_weight_kg: Number(quoteForm.actual_weight_kg || 0),
        length_cm: quoteForm.length_cm ? Number(quoteForm.length_cm) : undefined,
        width_cm: quoteForm.width_cm ? Number(quoteForm.width_cm) : undefined,
        height_cm: quoteForm.height_cm ? Number(quoteForm.height_cm) : undefined,
        pieces: Number(quoteForm.pieces || 1),
        declared_value: quoteForm.declared_value ? Number(quoteForm.declared_value) : undefined,
      });
      const rows = Array.isArray(result?.quotes) ? result.quotes : [];
      setQuotes(rows);
      setQuoteSummary(result?.summary || null);
      if (!rows.length) {
        toast.error('No active lane rate card is rated for this origin and destination');
      } else {
        toast.success(`${rows.length} carrier quotes · cheapest is ${rows[0].carrier_name}`);
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to rate this lane'));
    } finally {
      setQuoteLoading(false);
    }
  };

  const bookQuote = async (quote: Quote) => {
    setSaving(true);
    try {
      const created = await apiPost<Booking>('/private/freight/bookings', {
        lane_id: quote.lane_id,
        origin: quoteForm.origin.trim(),
        destination: quoteForm.destination.trim(),
        actual_weight_kg: Number(quoteForm.actual_weight_kg || 0),
        length_cm: quoteForm.length_cm ? Number(quoteForm.length_cm) : undefined,
        width_cm: quoteForm.width_cm ? Number(quoteForm.width_cm) : undefined,
        height_cm: quoteForm.height_cm ? Number(quoteForm.height_cm) : undefined,
        pieces: Number(quoteForm.pieces || 1),
        declared_value: quoteForm.declared_value ? Number(quoteForm.declared_value) : undefined,
      });
      toast.success(`Booking ${created.booking_number} confirmed with ${quote.carrier_name}`);
      await loadBookings();
      setTab('bookings');
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to confirm booking'));
    } finally {
      setSaving(false);
    }
  };

  const openLaneModal = (lane?: Lane) => {
    if (lane) {
      setEditingLane(lane);
      setLaneForm({
        origin: lane.origin,
        destination: lane.destination,
        origin_state: lane.origin_state || '',
        destination_state: lane.destination_state || '',
        distance_km: String(lane.distance_km ?? 0),
        mode: lane.mode,
        carrier_name: lane.carrier_name,
        carrier_code: lane.carrier_code || '',
        service_level: lane.service_level,
        rate_basis: lane.rate_basis,
        rate: String(lane.rate ?? ''),
        min_charge: String(lane.min_charge ?? 0),
        fuel_surcharge_pct: String(lane.fuel_surcharge_pct ?? 0),
        surcharge_type: lane.surcharge_type,
        transit_days: String(lane.transit_days ?? 1),
        notes: lane.notes || '',
      });
    } else {
      setEditingLane(null);
      setLaneForm(emptyLaneForm);
    }
    setLaneModal(true);
  };

  const saveLane = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      origin: laneForm.origin.trim(),
      destination: laneForm.destination.trim(),
      origin_state: laneForm.origin_state.trim() || undefined,
      destination_state: laneForm.destination_state.trim() || undefined,
      distance_km: Number(laneForm.distance_km || 0),
      mode: laneForm.mode,
      carrier_name: laneForm.carrier_name.trim(),
      carrier_code: laneForm.carrier_code.trim() || undefined,
      service_level: laneForm.service_level,
      rate_basis: laneForm.rate_basis,
      rate: Number(laneForm.rate),
      min_charge: Number(laneForm.min_charge || 0),
      fuel_surcharge_pct: Number(laneForm.fuel_surcharge_pct || 0),
      surcharge_type: laneForm.surcharge_type,
      transit_days: Number(laneForm.transit_days || 1),
      notes: laneForm.notes.trim() || undefined,
    };
    try {
      if (editingLane) {
        await apiPatch(`/private/freight/lanes/${editingLane.id}`, payload);
        toast.success(`Rate card ${editingLane.carrier_name} updated`);
      } else {
        await apiPost('/private/freight/lanes', payload);
        toast.success(`Rate card for ${payload.origin} → ${payload.destination} created`);
      }
      setLaneModal(false);
      await loadLanes();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to save lane rate card'));
    } finally {
      setSaving(false);
    }
  };

  const deactivateLane = async (lane: Lane) => {
    setSaving(true);
    try {
      await apiPost(`/private/freight/lanes/${lane.id}/deactivate`, {});
      toast.success(`${lane.carrier_name} rate card deactivated`);
      await loadLanes();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to deactivate lane rate card'));
    } finally {
      setSaving(false);
    }
  };

  const openStatusModal = (booking: Booking) => {
    const next = (BOOKING_TRANSITIONS[booking.status] || [])[0] || booking.status;
    setStatusForm({ status: next, lr_number: booking.lr_number || '', vehicle_number: booking.vehicle_number || '' });
    setStatusModal(booking);
  };

  const saveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModal) return;
    setSaving(true);
    try {
      const updated = await apiPost<Booking>(`/private/freight/bookings/${statusModal.id}/status`, {
        status: statusForm.status,
        lr_number: statusForm.lr_number.trim() || undefined,
        vehicle_number: statusForm.vehicle_number.trim() || undefined,
      });
      toast.success(`${updated.booking_number} moved to ${prettyStatus(updated.status)}`);
      setStatusModal(null);
      await loadBookings();
      await loadSummary();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to update booking status'));
    } finally {
      setSaving(false);
    }
  };

  const openReconcileModal = (invoice: FreightInvoice) => {
    setReconcileForm({
      invoiced_amount: String(invoice.invoiced_amount ?? 0),
      reconciled_amount: String(invoice.reconciled_amount ?? 0),
      notes: invoice.notes || '',
    });
    setReconcileTarget(invoice);
  };

  const liveVariance = useMemo(() => {
    const invoiced = Number(reconcileForm.invoiced_amount || 0);
    const reconciled = Number(reconcileForm.reconciled_amount || 0);
    return Math.round((invoiced - reconciled) * 100) / 100;
  }, [reconcileForm.invoiced_amount, reconcileForm.reconciled_amount]);

  const saveReconciliation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconcileTarget) return;
    setSaving(true);
    try {
      const updated = await apiPost<FreightInvoice>(
        `/private/freight/invoices/${reconcileTarget.id}/reconcile`,
        {
          invoiced_amount: Number(reconcileForm.invoiced_amount || 0),
          reconciled_amount: Number(reconcileForm.reconciled_amount || 0),
          notes: reconcileForm.notes.trim() || undefined,
        },
      );
      toast.success(
        `${updated.invoice_number} ${prettyStatus(updated.status)} · variance ${money(updated.variance)}`,
      );
      setReconcileTarget(null);
      await loadInvoices();
      await loadSummary();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to reconcile freight invoice'));
    } finally {
      setSaving(false);
    }
  };

  const settleInvoice = async (invoice: FreightInvoice) => {
    setSaving(true);
    try {
      const updated = await apiPost<FreightInvoice>(`/private/freight/invoices/${invoice.id}/settle`, {});
      toast.success(`${updated.invoice_number} settled`);
      await loadInvoices();
      await loadSummary();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to settle freight invoice'));
    } finally {
      setSaving(false);
    }
  };

  const createInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await apiPost<FreightInvoice>('/private/freight/invoices', {
        booking_id: invoiceForm.booking_id || undefined,
        carrier_name: invoiceForm.carrier_name.trim(),
        invoice_date: invoiceForm.invoice_date,
        due_date: invoiceForm.due_date || undefined,
        invoiced_amount: Number(invoiceForm.invoiced_amount || 0),
        notes: invoiceForm.notes.trim() || undefined,
      });
      toast.success(`Freight invoice ${created.invoice_number} logged`);
      setInvoiceModal(false);
      setInvoiceForm({
        booking_id: '',
        carrier_name: '',
        invoice_date: new Date().toISOString().slice(0, 10),
        due_date: '',
        invoiced_amount: '',
        notes: '',
      });
      await loadInvoices();
      await loadSummary();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to log freight invoice'));
    } finally {
      setSaving(false);
    }
  };

  const monthlyData = useMemo(
    () =>
      (spendReport?.monthly_series || []).map((row: any) => ({
        label: row.label,
        spend: Number(row.spend || 0),
        bookings: Number(row.bookings || 0),
      })),
    [spendReport],
  );

  const carrierData = useMemo(
    () => spendReport?.carrier_breakdown || [],
    [spendReport],
  );

  const tabs: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'quotes', label: 'Rate Quotes', icon: Gauge },
    { id: 'lanes', label: 'Lane Rate Cards', icon: Route },
    { id: 'bookings', label: 'Bookings', icon: Truck },
    { id: 'invoices', label: 'Invoice Reconciliation', icon: Receipt },
    { id: 'spend', label: 'Spend Analytics', icon: BarChart3 },
  ];

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Freight & Logistics Control Center</h2>
          <p className="mt-1 text-sm text-text-muted">
            Lane rate cards, multi-carrier rating, freight bookings and carrier invoice
            reconciliation — the cost side of delivery, complementing shipment tracking.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => openLaneModal()} leftIcon={<Plus className="h-4 w-4" />}>
            New Rate Card
          </Button>
          <Button variant="outline" onClick={() => setInvoiceModal(true)} leftIcon={<Receipt className="h-4 w-4" />}>
            Log Carrier Invoice
          </Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Freight Spend ({summary.current_period?.label})</p>
            <p className="mt-1 text-2xl font-bold text-text">{money(summary.current_period?.spend)}</p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.period_change_pct >= 0 ? '▲' : '▼'} {Math.abs(Number(summary.period_change_pct || 0))}% vs previous month
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Total Bookings</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.total_bookings}</p>
            <p className="mt-1 text-xs text-text-muted">{summary.billable_bookings} billable · {summary.cancelled_bookings} cancelled</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Avg Transit Days</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.avg_transit_days}</p>
            <p className="mt-1 text-xs text-text-muted">
              {summary.avg_transit_days_source === 'actual_deliveries' ? 'from delivered bookings' : 'from active rate cards'}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Open Invoice Variance</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{summary.open_invoice_variance?.count || 0}</p>
            <p className="mt-1 text-xs text-text-muted">{money(summary.open_invoice_variance?.value)} disputed over billed</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Cheapest / Costliest Carrier</p>
            <p className="mt-1 truncate text-sm font-bold text-success-700">{summary.cheapest_carrier?.carrier_name || '—'}</p>
            <p className="truncate text-xs text-danger-600">{summary.highest_carrier?.carrier_name || '—'}</p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === t.id ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'lanes' && (
          <div className="flex flex-wrap gap-2">
            <Select
              value={laneModeFilter}
              onChange={(e) => setLaneModeFilter(e.target.value)}
              options={[{ value: '', label: 'All modes' }, ...MODES]}
              className="w-36"
            />
            <Select
              value={laneActiveFilter}
              onChange={(e) => setLaneActiveFilter(e.target.value)}
              options={[
                { value: '', label: 'All statuses' },
                { value: 'true', label: 'Active only' },
                { value: 'false', label: 'Inactive only' },
              ]}
              className="w-36"
            />
            <input
              className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
              placeholder="Search origin, destination, carrier…"
              value={laneSearch}
              onChange={(e) => setLaneSearch(e.target.value)}
            />
          </div>
        )}
        {tab === 'bookings' && (
          <div className="flex flex-wrap gap-2">
            <Select
              value={bookingStatusFilter}
              onChange={(e) => setBookingStatusFilter(e.target.value)}
              options={[
                { value: '', label: 'All statuses' },
                ...Object.keys(BOOKING_TRANSITIONS).map((s) => ({ value: s, label: prettyStatus(s) })),
              ]}
              className="w-36"
            />
            <Select
              value={bookingModeFilter}
              onChange={(e) => setBookingModeFilter(e.target.value)}
              options={[{ value: '', label: 'All modes' }, ...MODES]}
              className="w-32"
            />
            <input
              className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
              placeholder="Search booking #, carrier, LR #…"
              value={bookingSearch}
              onChange={(e) => setBookingSearch(e.target.value)}
            />
          </div>
        )}
        {tab === 'invoices' && (
          <Select
            value={invoiceStatusFilter}
            onChange={(e) => setInvoiceStatusFilter(e.target.value)}
            options={[
              { value: '', label: 'All invoices' },
              { value: 'unreconciled', label: 'Unreconciled' },
              { value: 'matched', label: 'Matched' },
              { value: 'variance', label: 'Variance' },
              { value: 'disputed', label: 'Disputed' },
              { value: 'settled', label: 'Settled' },
            ]}
            className="w-44"
          />
        )}
        {tab === 'spend' && (
          <Select
            value={spendMonths}
            onChange={(e) => setSpendMonths(e.target.value)}
            options={[
              { value: '3', label: 'Last 3 months' },
              { value: '6', label: 'Last 6 months' },
              { value: '12', label: 'Last 12 months' },
            ]}
            className="w-44"
          />
        )}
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
      ) : tab === 'quotes' ? (
        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="text-base font-bold text-text">Rate a Shipment</h3>
            <p className="mb-4 text-xs text-text-muted">
              Volumetric weight = (L × W × H cm) ÷ 5000 per piece. The chargeable weight is the
              higher of actual and volumetric; 0.2% risk cover is added on declared value.
            </p>
            <form onSubmit={runQuote} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input label="Origin" required value={quoteForm.origin} onChange={(e) => setQuoteForm({ ...quoteForm, origin: e.target.value })} placeholder="Chennai Port" />
              <Input label="Destination" required value={quoteForm.destination} onChange={(e) => setQuoteForm({ ...quoteForm, destination: e.target.value })} placeholder="Bengaluru" />
              <Input label="Actual weight (kg)" type="number" min={0} step="0.001" required value={quoteForm.actual_weight_kg} onChange={(e) => setQuoteForm({ ...quoteForm, actual_weight_kg: e.target.value })} />
              <Input label="Pieces" type="number" min={1} value={quoteForm.pieces} onChange={(e) => setQuoteForm({ ...quoteForm, pieces: e.target.value })} />
              <Input label="Length (cm)" type="number" min={0} value={quoteForm.length_cm} onChange={(e) => setQuoteForm({ ...quoteForm, length_cm: e.target.value })} />
              <Input label="Width (cm)" type="number" min={0} value={quoteForm.width_cm} onChange={(e) => setQuoteForm({ ...quoteForm, width_cm: e.target.value })} />
              <Input label="Height (cm)" type="number" min={0} value={quoteForm.height_cm} onChange={(e) => setQuoteForm({ ...quoteForm, height_cm: e.target.value })} />
              <Input label="Declared value (INR)" type="number" min={0} value={quoteForm.declared_value} onChange={(e) => setQuoteForm({ ...quoteForm, declared_value: e.target.value })} />
              <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                <Button type="submit" isLoading={quoteLoading} leftIcon={<Gauge className="h-4 w-4" />}>
                  Compare Carriers
                </Button>
              </div>
            </form>
          </Card>

          {quoteSummary && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-4">
                <p className="text-xs uppercase text-text-muted">Chargeable Weight</p>
                <p className="text-lg font-bold text-text">{quoteSummary.chargeable_weight_kg} kg</p>
                <p className="text-xs text-text-muted">Actual {quoteSummary.actual_weight_kg} kg · Volumetric {quoteSummary.volumetric_weight_kg} kg</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs uppercase text-text-muted">Quotes Returned</p>
                <p className="text-lg font-bold text-text">{quoteSummary.quote_count}</p>
                <p className="text-xs text-text-muted">
                  {quoteSummary.rate_source === 'reverse_lane' ? 'Rated from the reverse lane' : 'Rated from direct lane cards'}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs uppercase text-text-muted">Recommended Carrier</p>
                <p className="truncate text-lg font-bold text-primary-700">{quoteSummary.recommended_carrier || '—'}</p>
                <p className="text-xs text-text-muted">Lowest landed cost incl. GST</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs uppercase text-text-muted">Lowest Total</p>
                <p className="text-lg font-bold text-text">{money(quoteSummary.lowest_total_cost)}</p>
                <p className="text-xs text-text-muted">GST @ {quoteSummary.tax_rate}%</p>
              </Card>
            </div>
          )}

          {quotes.length === 0 ? (
            <EmptyState
              icon={<Gauge className="h-8 w-8 text-text-light" />}
              title="No carrier quotes yet"
              description="Enter an origin and destination to price the lane across every active carrier rate card."
            />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Carrier</th>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3 text-right">Chargeable Kg</th>
                    <th className="px-4 py-3 text-right">Freight</th>
                    <th className="px-4 py-3 text-right">Fuel</th>
                    <th className="px-4 py-3 text-right">Risk</th>
                    <th className="px-4 py-3 text-right">GST</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Transit</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {quotes.map((q) => (
                    <tr key={q.lane_id} className={`border-b border-border last:border-0 ${q.is_recommended ? 'bg-success-50/50' : ''}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-text">{q.carrier_name}</span>
                          {q.is_recommended && <Badge variant="success">Recommended</Badge>}
                          {q.rate_source === 'reverse_lane' && <Badge variant="info">Reverse lane</Badge>}
                        </div>
                        <p className="text-xs text-text-muted capitalize">
                          {q.mode} · {q.rate_basis.replace('_', ' ')} @ {money(q.rate)}
                        </p>
                      </td>
                      <td className="px-4 py-3 capitalize text-text-muted">{q.service_level.replace('_', ' ')}</td>
                      <td className="px-4 py-3 text-right">{q.chargeable_weight_kg}</td>
                      <td className="px-4 py-3 text-right">{money(q.freight_cost)}</td>
                      <td className="px-4 py-3 text-right">{money(q.fuel_surcharge)}</td>
                      <td className="px-4 py-3 text-right">{money(q.risk_surcharge)}</td>
                      <td className="px-4 py-3 text-right">{money(q.tax_amount)}</td>
                      <td className="px-4 py-3 text-right font-semibold">{money(q.total_cost)}</td>
                      <td className="px-4 py-3 text-right">{q.transit_days} d</td>
                      <td className="px-4 py-3 text-right">
                        <Button size="sm" onClick={() => void bookQuote(q)} isLoading={saving}>
                          Book
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : tab === 'lanes' ? (
        lanes.length === 0 ? (
          <EmptyState
            icon={<Route className="h-8 w-8 text-text-light" />}
            title="No lane rate cards"
            description="Create a rate card for an origin/destination pair so the rating engine can price freight for that lane."
            action={{ label: 'New Rate Card', onClick: () => openLaneModal() }}
          />
        ) : (
          <>
            <div className="flex justify-end">
              <Button
                variant="outline"
                onClick={() =>
                  exportCsv('freight-lane-rate-cards.csv', [
                    ['Origin', 'Destination', 'Mode', 'Carrier', 'Carrier Code', 'Service', 'Rate Basis', 'Rate', 'Min Charge', 'Fuel %', 'Transit Days', 'Active'],
                    ...lanes.map((l) => [
                      l.origin,
                      l.destination,
                      l.mode,
                      l.carrier_name,
                      l.carrier_code || '',
                      l.service_level,
                      l.rate_basis,
                      Number(l.rate || 0),
                      Number(l.min_charge || 0),
                      Number(l.fuel_surcharge_pct || 0),
                      Number(l.transit_days || 0),
                      l.is_active ? 'yes' : 'no',
                    ]),
                  ])
                }
                leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              >
                Export CSV
              </Button>
            </div>
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Lane</th>
                    <th className="px-4 py-3">Carrier</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3 text-right">Rate</th>
                    <th className="px-4 py-3 text-right">Min</th>
                    <th className="px-4 py-3 text-right">Transit</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {lanes.map((lane) => (
                    <tr key={lane.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-medium text-text">{lane.origin} → {lane.destination}</p>
                        <p className="text-xs text-text-muted">{lane.distance_km} km</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-text">{lane.carrier_name}</p>
                        {lane.carrier_code && <p className="text-xs text-text-muted">{lane.carrier_code}</p>}
                      </td>
                      <td className="px-4 py-3 capitalize text-text-muted">{lane.mode}</td>
                      <td className="px-4 py-3 capitalize text-text-muted">{lane.service_level.replace('_', ' ')}</td>
                      <td className="px-4 py-3 text-right">
                        <p className="font-semibold">{money(lane.rate)}</p>
                        <p className="text-xs text-text-muted">{lane.rate_basis.replace('_', ' ')}</p>
                      </td>
                      <td className="px-4 py-3 text-right">{money(lane.min_charge)}</td>
                      <td className="px-4 py-3 text-right">
                        {lane.transit_days} d
                        {lane.fuel_surcharge_pct > 0 && (
                          <p className="text-xs text-text-muted">+{lane.fuel_surcharge_pct}% fuel</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={lane.is_active ? 'success' : 'default'}>
                          {lane.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" onClick={() => openLaneModal(lane)}>
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={!lane.is_active}
                            onClick={() => void deactivateLane(lane)}
                            leftIcon={<XCircle className="h-3.5 w-3.5" />}
                          >
                            Deactivate
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </>
        )
      ) : tab === 'bookings' ? (
        bookings.length === 0 ? (
          <EmptyState
            icon={<Truck className="h-8 w-8 text-text-light" />}
            title="No freight bookings"
            description="Rate a lane on the Rate Quotes tab and confirm a booking against the carrier you prefer."
            action={{ label: 'Rate a Shipment', onClick: () => setTab('quotes') }}
          />
        ) : (
          <>
            <div className="flex justify-end">
              <Button
                variant="outline"
                onClick={() =>
                  exportCsv('freight-bookings.csv', [
                    ['Booking #', 'Lane', 'Carrier', 'Mode', 'Service', 'Chargeable Kg', 'Freight', 'Fuel', 'GST', 'Total', 'Status', 'LR #', 'Vehicle #', 'Booking Date', 'Expected Delivery'],
                    ...bookings.map((b) => [
                      b.booking_number,
                      `${b.origin} → ${b.destination}`,
                      b.carrier_name,
                      b.mode,
                      b.service_level,
                      Number(b.chargeable_weight_kg || 0),
                      Number(b.freight_cost || 0),
                      Number(b.fuel_surcharge || 0),
                      Number(b.tax_amount || 0),
                      Number(b.total_cost || 0),
                      b.status,
                      b.lr_number || '',
                      b.vehicle_number || '',
                      b.booking_date || '',
                      b.expected_delivery || '',
                    ]),
                  ])
                }
                leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              >
                Export CSV
              </Button>
            </div>
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Booking</th>
                    <th className="px-4 py-3">Lane</th>
                    <th className="px-4 py-3">Carrier</th>
                    <th className="px-4 py-3 text-right">Chargeable</th>
                    <th className="px-4 py-3 text-right">Freight Cost</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Expected</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((b) => (
                    <tr key={b.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-text">{b.booking_number}</p>
                        <p className="text-xs text-text-muted">
                          {b.pieces} piece(s) · {b.actual_weight_kg} kg actual
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-text">{b.origin} → {b.destination}</p>
                        <p className="text-xs capitalize text-text-muted">{b.mode} · {b.service_level.replace('_', ' ')}</p>
                      </td>
                      <td className="px-4 py-3 text-text-muted">{b.carrier_name}</td>
                      <td className="px-4 py-3 text-right">{b.chargeable_weight_kg} kg</td>
                      <td className="px-4 py-3 text-right">{money(b.freight_cost)}</td>
                      <td className="px-4 py-3 text-right font-semibold">{money(b.total_cost)}</td>
                      <td className="px-4 py-3"><Badge variant={statusVariant(b.status)}>{prettyStatus(b.status)}</Badge></td>
                      <td className="px-4 py-3 text-text-muted">
                        <p className="flex items-center gap-1">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {b.expected_delivery || '—'}
                        </p>
                        {b.lr_number && <p className="text-xs">LR {b.lr_number}</p>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {(BOOKING_TRANSITIONS[b.status] || []).length > 0 && (
                          <Button size="sm" variant="outline" onClick={() => openStatusModal(b)}>
                            Update Status
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </>
        )
      ) : tab === 'invoices' ? (
        invoices.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-8 w-8 text-text-light" />}
            title="No carrier invoices"
            description="Log a carrier freight invoice against a booking, then reconcile the billed amount against the rated cost."
            action={{ label: 'Log Carrier Invoice', onClick: () => setInvoiceModal(true) }}
          />
        ) : (
          <>
            <div className="flex justify-end">
              <Button
                variant="outline"
                onClick={() =>
                  exportCsv('freight-invoices.csv', [
                    ['Invoice #', 'Carrier', 'Invoice Date', 'Due Date', 'Invoiced', 'Reconciled', 'Variance', 'Status'],
                    ...invoices.map((i) => [
                      i.invoice_number,
                      i.carrier_name,
                      i.invoice_date,
                      i.due_date || '',
                      Number(i.invoiced_amount || 0),
                      Number(i.reconciled_amount || 0),
                      Number(i.variance || 0),
                      i.status,
                    ]),
                  ])
                }
                leftIcon={<FileSpreadsheet className="h-4 w-4" />}
              >
                Export CSV
              </Button>
            </div>
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Invoice</th>
                    <th className="px-4 py-3">Carrier</th>
                    <th className="px-4 py-3 text-right">Invoiced</th>
                    <th className="px-4 py-3 text-right">Reconciled</th>
                    <th className="px-4 py-3 text-right">Variance</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => (
                    <tr key={invoice.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-text">{invoice.invoice_number}</p>
                        <p className="text-xs text-text-muted">
                          Issued {invoice.invoice_date}
                          {invoice.due_date ? ` · Due ${invoice.due_date}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-text-muted">{invoice.carrier_name}</td>
                      <td className="px-4 py-3 text-right">{money(invoice.invoiced_amount)}</td>
                      <td className="px-4 py-3 text-right">{money(invoice.reconciled_amount)}</td>
                      <td className="px-4 py-3 text-right">
                        <Badge variant={Math.abs(Number(invoice.variance || 0)) < 1 ? 'success' : 'warning'}>
                          {money(invoice.variance)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3"><Badge variant={statusVariant(invoice.status)}>{prettyStatus(invoice.status)}</Badge></td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          {invoice.status !== 'settled' && (
                            <Button size="sm" variant="outline" onClick={() => openReconcileModal(invoice)}>
                              Reconcile
                            </Button>
                          )}
                          {SETTLEABLE_STATUSES.includes(invoice.status) && (
                            <Button size="sm" onClick={() => void settleInvoice(invoice)} isLoading={saving}>
                              Settle
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </>
        )
      ) : spendReport ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs uppercase text-text-muted">Freight Spend ({spendReport.months} mo)</p>
              <p className="text-lg font-bold text-text">{money(spendReport.total_freight_spend)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs uppercase text-text-muted">Billable Bookings</p>
              <p className="text-lg font-bold text-text">{spendReport.billable_bookings}</p>
              <p className="text-xs text-text-muted">{spendReport.cancelled_bookings} cancelled</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs uppercase text-text-muted">Avg Booking Cost</p>
              <p className="text-lg font-bold text-text">{money(spendReport.avg_booking_cost)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs uppercase text-text-muted">Open Invoice Variance</p>
              <p className="text-lg font-bold text-amber-600">{spendReport.invoice_variance?.count || 0}</p>
              <p className="text-xs text-text-muted">{money(spendReport.invoice_variance?.value)}</p>
            </Card>
          </div>

          {monthlyData.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="h-8 w-8 text-text-light" />}
              title="No spend trend yet"
              description="Confirmed freight bookings populate the monthly spend series."
            />
          ) : (
            <Card className="p-5">
              <h3 className="mb-3 text-base font-bold text-text">Monthly Freight Spend</h3>
              <div className="h-72 w-full">
                {isMounted ? (
                  <ResponsiveContainer width="99%" height="100%" minHeight={250}>
                    <BarChart data={monthlyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                      <YAxis tickFormatter={(value: number) => shortMoney(value)} tick={{ fontSize: 12 }} />
                      <Tooltip
                        formatter={(value: number) => money(value)}
                        labelFormatter={(label: string) => `Month ${label}`}
                      />
                      <Bar dataKey="spend" name="Freight spend" radius={[4, 4, 0, 0]}>
                        {monthlyData.map((entry: { label: string }, index: number) => (
                          <Cell key={entry.label} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <Skeleton variant="chart" />
                )}
              </div>
            </Card>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <Card padding={false} className="overflow-x-auto">
              <div className="border-b border-border px-4 py-3">
                <h3 className="text-base font-bold text-text">Carrier Breakdown</h3>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Carrier</th>
                    <th className="px-4 py-3 text-right">Spend</th>
                    <th className="px-4 py-3 text-right">Share</th>
                    <th className="px-4 py-3 text-right">Bookings</th>
                    <th className="px-4 py-3 text-right">Avg Transit</th>
                  </tr>
                </thead>
                <tbody>
                  {carrierData.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-sm text-text-muted">
                        No carrier spend recorded yet.
                      </td>
                    </tr>
                  ) : (
                    carrierData.map((row: any) => (
                      <tr key={row.carrier_name} className="border-b border-border last:border-0">
                        <td className="px-4 py-3 font-medium text-text">{row.carrier_name}</td>
                        <td className="px-4 py-3 text-right font-semibold">{money(row.spend)}</td>
                        <td className="px-4 py-3 text-right">{row.share_pct}%</td>
                        <td className="px-4 py-3 text-right">{row.bookings}</td>
                        <td className="px-4 py-3 text-right">{row.avg_transit_days} d</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </Card>

            <Card padding={false} className="overflow-x-auto">
              <div className="border-b border-border px-4 py-3">
                <h3 className="text-base font-bold text-text">Mode Breakdown</h3>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3 text-right">Spend</th>
                    <th className="px-4 py-3 text-right">Share</th>
                    <th className="px-4 py-3 text-right">Bookings</th>
                  </tr>
                </thead>
                <tbody>
                  {(spendReport.mode_breakdown || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-sm text-text-muted">
                        No mode-level spend recorded yet.
                      </td>
                    </tr>
                  ) : (
                    spendReport.mode_breakdown.map((row: any) => (
                      <tr key={row.mode} className="border-b border-border last:border-0">
                        <td className="px-4 py-3 font-medium capitalize text-text">{row.mode}</td>
                        <td className="px-4 py-3 text-right font-semibold">{money(row.spend)}</td>
                        <td className="px-4 py-3 text-right">{row.share_pct}%</td>
                        <td className="px-4 py-3 text-right">{row.bookings}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </Card>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={<BarChart3 className="h-8 w-8 text-text-light" />}
          title="Spend analytics unavailable"
          description="Freight spend analytics appear once bookings are confirmed against a rate card."
          action={{ label: 'Retry', onClick: () => void loadSpendReport() }}
        />
      )}

      {/* Lane rate card modal */}
      <Modal
        isOpen={laneModal}
        onClose={() => setLaneModal(false)}
        title={editingLane ? `Edit Rate Card · ${editingLane.carrier_name}` : 'New Lane Rate Card'}
        size="lg"
      >
        <form onSubmit={saveLane} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Origin" required value={laneForm.origin} onChange={(e) => setLaneForm({ ...laneForm, origin: e.target.value })} placeholder="Chennai Port" />
            <Input label="Destination" required value={laneForm.destination} onChange={(e) => setLaneForm({ ...laneForm, destination: e.target.value })} placeholder="Bengaluru" />
            <Input label="Origin state" value={laneForm.origin_state} onChange={(e) => setLaneForm({ ...laneForm, origin_state: e.target.value })} />
            <Input label="Destination state" value={laneForm.destination_state} onChange={(e) => setLaneForm({ ...laneForm, destination_state: e.target.value })} />
            <Input label="Distance (km)" type="number" min={0} value={laneForm.distance_km} onChange={(e) => setLaneForm({ ...laneForm, distance_km: e.target.value })} />
            <Select label="Mode" value={laneForm.mode} options={MODES} onChange={(e) => setLaneForm({ ...laneForm, mode: e.target.value })} />
            <Input label="Carrier name" required value={laneForm.carrier_name} onChange={(e) => setLaneForm({ ...laneForm, carrier_name: e.target.value })} />
            <Input label="Carrier code" value={laneForm.carrier_code} onChange={(e) => setLaneForm({ ...laneForm, carrier_code: e.target.value })} />
            <Select label="Service level" value={laneForm.service_level} options={SERVICE_LEVELS} onChange={(e) => setLaneForm({ ...laneForm, service_level: e.target.value })} />
            <Select label="Rate basis" value={laneForm.rate_basis} options={RATE_BASES} onChange={(e) => setLaneForm({ ...laneForm, rate_basis: e.target.value })} />
            <Input label="Rate (INR)" type="number" min={0.0001} step="0.0001" required value={laneForm.rate} onChange={(e) => setLaneForm({ ...laneForm, rate: e.target.value })} />
            <Input label="Minimum charge" type="number" min={0} step="0.01" value={laneForm.min_charge} onChange={(e) => setLaneForm({ ...laneForm, min_charge: e.target.value })} />
            <Input label="Fuel surcharge %" type="number" min={0} max={100} step="0.01" value={laneForm.fuel_surcharge_pct} onChange={(e) => setLaneForm({ ...laneForm, fuel_surcharge_pct: e.target.value })} />
            <Select label="Surcharge type" value={laneForm.surcharge_type} options={SURCHARGE_TYPES} onChange={(e) => setLaneForm({ ...laneForm, surcharge_type: e.target.value })} />
            <Input label="Transit days" type="number" min={0} value={laneForm.transit_days} onChange={(e) => setLaneForm({ ...laneForm, transit_days: e.target.value })} />
          </div>
          <Textarea label="Notes" value={laneForm.notes} onChange={(e) => setLaneForm({ ...laneForm, notes: e.target.value })} rows={2} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLaneModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>{editingLane ? 'Save Rate Card' : 'Create Rate Card'}</Button>
          </div>
        </form>
      </Modal>

      {/* Booking status modal */}
      <Modal isOpen={!!statusModal} onClose={() => setStatusModal(null)} title={`Update Booking · ${statusModal?.booking_number || ''}`} size="md">
        {statusModal && (
          <form onSubmit={saveStatus} className="space-y-4">
            <Select
              label="Next status"
              value={statusForm.status}
              options={(BOOKING_TRANSITIONS[statusModal.status] || [statusModal.status]).map((s) => ({
                value: s,
                label: prettyStatus(s),
              }))}
              onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
            />
            <Input label="LR number" value={statusForm.lr_number} onChange={(e) => setStatusForm({ ...statusForm, lr_number: e.target.value })} placeholder="Lorry receipt number" />
            <Input label="Vehicle number" value={statusForm.vehicle_number} onChange={(e) => setStatusForm({ ...statusForm, vehicle_number: e.target.value })} placeholder="TN 09 AB 1234" />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setStatusModal(null)}>Cancel</Button>
              <Button type="submit" isLoading={saving}>Update Status</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reconcile modal */}
      <Modal isOpen={!!reconcileTarget} onClose={() => setReconcileTarget(null)} title={`Reconcile · ${reconcileTarget?.invoice_number || ''}`} size="md">
        {reconcileTarget && (
          <form onSubmit={saveReconciliation} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Invoiced amount"
                type="number"
                min={0}
                step="0.01"
                required
                value={reconcileForm.invoiced_amount}
                onChange={(e) => setReconcileForm({ ...reconcileForm, invoiced_amount: e.target.value })}
              />
              <Input
                label="Reconciled amount"
                type="number"
                min={0}
                step="0.01"
                value={reconcileForm.reconciled_amount}
                onChange={(e) => setReconcileForm({ ...reconcileForm, reconciled_amount: e.target.value })}
              />
            </div>
            <div className="rounded-lg border border-border bg-surface-muted p-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-text-muted">Live variance</span>
                <span className={`font-bold ${Math.abs(liveVariance) < 1 ? 'text-success-700' : 'text-amber-600'}`}>
                  {money(liveVariance)}
                </span>
              </div>
              <p className="mt-1 text-xs text-text-muted">
                {Math.abs(liveVariance) < 1
                  ? 'Variance within ₹1 — the invoice will be marked Matched and become settleable.'
                  : 'Variance beyond ₹1 — the invoice will be marked Variance for follow-up with the carrier.'}
              </p>
            </div>
            <Textarea label="Reconciliation notes" value={reconcileForm.notes} onChange={(e) => setReconcileForm({ ...reconcileForm, notes: e.target.value })} rows={2} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setReconcileTarget(null)}>Cancel</Button>
              <Button type="submit" isLoading={saving}>Reconcile Invoice</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Carrier invoice modal */}
      <Modal isOpen={invoiceModal} onClose={() => setInvoiceModal(false)} title="Log Carrier Freight Invoice" size="md">
        <form onSubmit={createInvoice} className="space-y-4">
          <Select
            label="Link booking (optional)"
            value={invoiceForm.booking_id}
            options={[{ value: '', label: 'No linked booking' }, ...bookings.map((b) => ({ value: b.id, label: `${b.booking_number} · ${b.carrier_name}` }))]}
            onChange={(e) => {
              const booking = bookings.find((b) => b.id === e.target.value);
              setInvoiceForm({
                ...invoiceForm,
                booking_id: e.target.value,
                carrier_name: booking ? booking.carrier_name : invoiceForm.carrier_name,
                invoiced_amount: booking && !invoiceForm.invoiced_amount ? String(booking.total_cost ?? '') : invoiceForm.invoiced_amount,
              });
            }}
          />
          <Input label="Carrier name" required value={invoiceForm.carrier_name} onChange={(e) => setInvoiceForm({ ...invoiceForm, carrier_name: e.target.value })} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Invoice date" type="date" required value={invoiceForm.invoice_date} onChange={(e) => setInvoiceForm({ ...invoiceForm, invoice_date: e.target.value })} />
            <Input label="Due date" type="date" value={invoiceForm.due_date} onChange={(e) => setInvoiceForm({ ...invoiceForm, due_date: e.target.value })} />
          </div>
          <Input label="Invoiced amount" type="number" min={0.01} step="0.01" required value={invoiceForm.invoiced_amount} onChange={(e) => setInvoiceForm({ ...invoiceForm, invoiced_amount: e.target.value })} />
          <Textarea label="Notes" value={invoiceForm.notes} onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })} rows={2} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setInvoiceModal(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving} leftIcon={<Wallet className="h-4 w-4" />}>Log Invoice</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}