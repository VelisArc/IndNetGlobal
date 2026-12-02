'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, CalendarClock, ClipboardCheck, PackageCheck, Plus, RefreshCw, Truck } from 'lucide-react';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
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

type Tab = 'overview' | 'acknowledgements' | 'asns' | 'appointments' | 'events';
type Action = 'ack' | 'confirm' | 'reject' | 'asn' | 'asn-status' | 'appointment' | 'appointment-status';

const LINE_STATUSES = ['confirmed', 'backordered', 'rejected'];
const ASN_STATUSES = ['sent', 'received', 'cancelled'];
const APPOINTMENT_STATUSES = ['confirmed', 'checked_in', 'completed', 'missed', 'cancelled'];

const variant = (status: string): any => {
  if (['confirmed', 'checked_in', 'completed', 'received', 'sent'].includes(status)) return 'default';
  if (['pending', 'requested', 'draft'].includes(status)) return 'secondary';
  if (['rejected', 'cancelled', 'missed'].includes(status)) return 'destructive';
  return 'secondary';
};

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const isoNow = () => new Date().toISOString().slice(0, 16);

interface AckLineDraft { product_sku: string; ordered_qty: string }
interface PackageDraft { package_number: string; quantity: string; weight_kg: string; length_cm: string; width_cm: string; height_cm: string }
interface ConfirmLineDraft { line_id: string; confirmed_qty: string; status: string; notes: string }

interface Form {
  purchase_order_id: string;
  po_number: string;
  supplier_id: string;
  supplier_name: string;
  lines: AckLineDraft[];
  reason: string;
  confirmed_date: string;
  confirmLines: ConfirmLineDraft[];
  acknowledgement_id: string;
  shipment_date: string;
  estimated_arrival: string;
  carrier_name: string;
  tracking_number: string;
  packages: PackageDraft[];
  status: string;
  site_code: string;
  dock_code: string;
  slot_start: string;
  slot_end: string;
  checked_in_at: string;
}

const emptyForm = (): Form => ({
  purchase_order_id: '', po_number: '', supplier_id: '', supplier_name: '',
  lines: [{ product_sku: '', ordered_qty: '' }], reason: '', confirmed_date: new Date().toISOString().slice(0, 10),
  confirmLines: [], acknowledgement_id: '', shipment_date: new Date().toISOString().slice(0, 10),
  estimated_arrival: '', carrier_name: '', tracking_number: '',
  packages: [{ package_number: 'PKG-1', quantity: '', weight_kg: '0', length_cm: '0', width_cm: '0', height_cm: '0' }],
  status: '', site_code: 'MAIN', dock_code: 'D1', slot_start: isoNow(), slot_end: isoNow(), checked_in_at: isoNow(),
});

export default function OrderCollaborationPage() {
  const [summary, setSummary] = useState<any>(null);
  const [acknowledgements, setAcknowledgements] = useState<any[]>([]);
  const [asns, setAsns] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [detail, setDetail] = useState<any>(null);
  const [selectedAck, setSelectedAck] = useState<string>('');
  const [selectedAsn, setSelectedAsn] = useState<string>('');
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState<string>('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, a, n, p, e] = await Promise.all([
        apiGet<any>('/private/order-collaboration/summary'),
        apiGet<any[]>('/private/order-collaboration/acknowledgements'),
        apiGet<any[]>('/private/order-collaboration/asns'),
        apiGet<any[]>('/private/order-collaboration/appointments'),
        apiGet<any[]>('/private/order-collaboration/events'),
      ]);
      setSummary(s);
      setAcknowledgements(Array.isArray(a) ? a : []);
      setAsns(Array.isArray(n) ? n : []);
      setAppointments(Array.isArray(p) ? p : []);
      setEvents(Array.isArray(e) ? e : []);
      setSelectedAck((previous) => previous || (Array.isArray(a) ? a[0]?.id || '' : ''));
      setSelectedAsn((previous) => previous || (Array.isArray(n) ? n[0]?.id || '' : ''));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load order collaboration'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!selectedAck) { setDetail(null); return; }
    apiGet<any>(`/private/order-collaboration/acknowledgements/${selectedAck}`)
      .then(setDetail)
      .catch((error) => toast.error(apiErrorMessage(error, 'Failed to load acknowledgement lines')));
  }, [selectedAck]);

  const open = (next: Action, id = '') => {
    const ack = acknowledgements.find((a: any) => a.id === id);
    const asn = asns.find((a: any) => a.id === id);
    setForm({
      ...emptyForm(),
      acknowledgement_id: ack?.id || '',
      purchase_order_id: ack?.purchase_order_id || asn?.purchase_order_id || '',
      po_number: ack?.po_number || '',
      supplier_name: ack?.supplier_name || asn?.supplier_name || '',
      carrier_name: asn?.carrier_name || '',
      tracking_number: asn?.tracking_number || '',
      confirmLines: (detail?.lines || []).map((line: any) => ({
        line_id: line.id,
        confirmed_qty: String(line.confirmed_qty || line.ordered_qty),
        status: line.status === 'pending' ? 'confirmed' : line.status,
        notes: line.notes || '',
      })),
    });
    setTargetId(id);
    setAction(next);
  };

  const close = () => { setAction(null); setTargetId(''); setSaving(false); };
  const set = (key: keyof Form, value: any) => setForm((previous) => ({ ...previous, [key]: value }));

  const submit = async () => {
    setSaving(true);
    try {
      if (action === 'ack') {
        await apiPost('/private/order-collaboration/acknowledgements', {
          purchase_order_id: form.purchase_order_id,
          po_number: form.po_number,
          supplier_id: form.supplier_id,
          supplier_name: form.supplier_name,
          lines: form.lines.map((line) => ({ product_sku: line.product_sku, ordered_qty: Number(line.ordered_qty) })),
        });
      } else if (action === 'confirm' || action === 'reject') {
        await apiPost(`/private/order-collaboration/acknowledgements/${targetId}/${action}`,
          action === 'confirm'
            ? { confirmed_date: form.confirmed_date, lines: form.confirmLines.map((line) => ({ ...line, confirmed_qty: Number(line.confirmed_qty) })) }
            : { reason: form.reason });
      } else if (action === 'asn') {
        await apiPost('/private/order-collaboration/asns', {
          purchase_order_id: form.purchase_order_id,
          acknowledgement_id: form.acknowledgement_id || undefined,
          supplier_name: form.supplier_name,
          shipment_date: form.shipment_date,
          estimated_arrival: form.estimated_arrival || undefined,
          carrier_name: form.carrier_name,
          tracking_number: form.tracking_number,
          packages: form.packages.map((pkg) => ({
            package_number: pkg.package_number,
            quantity: Number(pkg.quantity),
            weight_kg: Number(pkg.weight_kg),
            length_cm: Number(pkg.length_cm),
            width_cm: Number(pkg.width_cm),
            height_cm: Number(pkg.height_cm),
          })),
        });
      } else if (action === 'asn-status' || action === 'appointment-status') {
        const base = action === 'asn-status' ? 'asns' : 'appointments';
        await apiPost(`/private/order-collaboration/${base}/${targetId}/status`, {
          status: form.status,
          ...(action === 'appointment-status' ? { checked_in_at: form.checked_in_at } : {}),
        });
      } else if (action === 'appointment') {
        await apiPost('/private/order-collaboration/appointments', {
          asn_id: targetId,
          site_code: form.site_code,
          dock_code: form.dock_code,
          slot_start: form.slot_start,
          slot_end: form.slot_end,
          notes: form.reason,
        });
      }
      toast.success('Operation completed');
      close();
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Operation failed'));
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ key: Tab; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <Activity className="h-4 w-4" /> },
    { key: 'acknowledgements', label: 'Acknowledgements', icon: <ClipboardCheck className="h-4 w-4" /> },
    { key: 'asns', label: 'Shipping notices', icon: <PackageCheck className="h-4 w-4" /> },
    { key: 'appointments', label: 'Dock schedule', icon: <CalendarClock className="h-4 w-4" /> },
    { key: 'events', label: 'Event timeline', icon: <Activity className="h-4 w-4" /> },
  ];

  if (loading && !summary) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-6">
      <Toaster richColors />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text">Supplier Order Collaboration</h1>
          <p className="text-sm text-text-light">PO confirmations, advance shipping notices and dock appointments — advisory pre-advice only.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()}><RefreshCw className="mr-1 h-4 w-4" /> Refresh</Button>
          <Button size="sm" onClick={() => open('ack')}><Plus className="mr-1 h-4 w-4" /> New acknowledgement</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        {[
          ['Acknowledgements', summary?.acknowledgements], ['Pending', summary?.pending_acknowledgements],
          ['Confirmed', summary?.confirmed_acknowledgements], ['ASNs', summary?.asns],
          ['Sent ASNs', summary?.sent_asns], ['Appointments', summary?.appointments], ['Events', summary?.events],
        ].map(([label, value]) => (
          <Card key={String(label)} className="p-3">
            <div className="text-xs text-text-light">{label}</div>
            <div className="text-lg font-semibold text-text">{String(value ?? '—')}</div>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-2">
        {tabs.map((item) => (
          <button key={item.key} type="button" onClick={() => setTab(item.key)}
            className={`flex items-center gap-1 rounded-md px-3 py-2 text-sm font-medium ${tab === item.key ? 'bg-primary-50 text-primary-700' : 'text-text-light hover:bg-surface'}`}>
            {item.icon}{item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="mb-3 font-semibold text-text">Awaiting supplier confirmation</h2>
            {acknowledgements.filter((a: any) => a.status === 'pending').length === 0 ? (
              <EmptyState title="Nothing pending" description="Create an acknowledgement to request supplier confirmation." />
            ) : (
              <div className="space-y-2">
                {acknowledgements.filter((a: any) => a.status === 'pending').slice(0, 8).map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between rounded border border-border p-2 text-sm">
                    <span className="font-medium text-text">{a.po_number || a.acknowledgement_number}</span>
                    <span className="text-text-light">{a.supplier_name || 'Supplier'}</span>
                    <Button size="sm" variant="ghost" onClick={() => { setSelectedAck(a.id); open('confirm', a.id); }}>Confirm</Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card className="p-4">
            <h2 className="mb-3 font-semibold text-text">Shipments in flight</h2>
            {asns.filter((a: any) => a.status === 'sent').length === 0 ? (
              <EmptyState title="No dispatched ASNs" description="Send a shipping notice to make it available for dock scheduling." />
            ) : (
              <div className="space-y-2">
                {asns.filter((a: any) => a.status === 'sent').slice(0, 8).map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between rounded border border-border p-2 text-sm">
                    <span className="font-medium text-text">{a.asn_number}</span>
                    <span className="text-text-light">{a.carrier_name} · {num(a.total_quantity)} units</span>
                    <Button size="sm" variant="ghost" onClick={() => open('appointment', a.id)}>Book dock</Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'acknowledgements' && (
        <div className="space-y-4">
          <Card className="overflow-hidden p-4">
            <h2 className="mb-3 font-semibold text-text">Purchase order acknowledgements</h2>
            {acknowledgements.length === 0 ? <EmptyState title="No acknowledgements" description="Request a supplier confirmation for a purchase order." /> : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-text-light"><tr><th className="py-2">Number</th><th>PO</th><th>Supplier</th><th>Date</th><th>Shortfall</th><th>Risk</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {acknowledgements.map((a: any) => (
                    <tr key={a.id} className="cursor-pointer border-t border-border hover:bg-surface" onClick={() => setSelectedAck(a.id)}>
                      <td className="py-2 font-mono text-xs text-text">{a.acknowledgement_number}</td>
                      <td className="text-text">{a.po_number || '—'}</td>
                      <td className="text-text-light">{a.supplier_name || '—'}</td>
                      <td className="text-text-light">{a.confirmed_date || '—'}</td>
                      <td className="text-text-light">{num(a.reconciliation?.shortfall_qty)}</td>
                      <td className="text-text-light">{a.reconciliation?.risk || '—'}</td>
                      <td><Badge variant={variant(a.status)}>{a.status}</Badge></td>
                      <td className="text-right" onClick={(e) => e.stopPropagation()}>
                        {a.status === 'pending' && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => open('confirm', a.id)}>Confirm</Button>
                            <Button variant="ghost" size="sm" onClick={() => open('reject', a.id)}>Reject</Button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          {detail && (
            <Card className="p-4">
              <h2 className="mb-3 font-semibold text-text">Lines · {detail.acknowledgement_number}</h2>
              {detail.lines?.length === 0 ? <EmptyState title="No lines" /> : (
                <div className="space-y-1">
                  {detail.lines?.map((line: any) => (
                    <div key={line.id} className="flex items-center justify-between rounded border border-border px-3 py-2 text-sm">
                      <span className="font-medium text-text">{line.product_sku}</span>
                      <span className="text-text-light">{num(line.ordered_qty)} ordered / {num(line.confirmed_qty)} confirmed</span>
                      <Badge variant={variant(line.status)}>{line.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {tab === 'asns' && (
        <Card className="overflow-hidden p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-text">Advance shipping notices</h2>
            <Button size="sm" variant="outline" onClick={() => open('asn')}><Plus className="mr-1 h-4 w-4" /> New ASN</Button>
          </div>
          {asns.length === 0 ? <EmptyState title="No ASNs" description="Declare packages before goods arrive at the dock." /> : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-text-light"><tr><th className="py-2">ASN</th><th>Supplier</th><th>Carrier</th><th>Packages</th><th>Quantity</th><th>Issues</th><th>Status</th><th /></tr></thead>
              <tbody>
                {asns.map((a: any) => (
                  <tr key={a.id} className="border-t border-border">
                    <td className="py-2 font-mono text-xs text-text">{a.asn_number}</td>
                    <td className="text-text-light">{a.supplier_name || '—'}</td>
                    <td className="text-text-light">{a.carrier_name || '—'}</td>
                    <td className="text-text">{num(a.package_count)}</td>
                    <td className="text-text">{num(a.total_quantity)}</td>
                    <td className="text-danger-600">{Array.isArray(a.validation_issues) ? a.validation_issues.length : 0}</td>
                    <td><Badge variant={variant(a.status)}>{a.status}</Badge></td>
                    <td className="text-right">
                      {ASN_STATUSES.filter((s) => s !== a.status).map((status) => (
                        <Button key={status} variant="ghost" size="sm" onClick={() => { setForm(emptyForm()); setForm((f) => ({ ...f, status })); setTargetId(a.id); setAction('asn-status'); }}>{status}</Button>
                      ))}
                      <Button variant="ghost" size="sm" onClick={() => open('appointment', a.id)}>Book dock</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'appointments' && (
        <Card className="overflow-hidden p-4">
          <h2 className="mb-3 font-semibold text-text">Dock appointments</h2>
          {appointments.length === 0 ? <EmptyState title="No dock bookings" description="Schedule a window against a sent ASN." /> : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-text-light"><tr><th className="py-2">Site</th><th>Dock</th><th>Window</th><th>Punctuality</th><th>Status</th><th /></tr></thead>
              <tbody>
                {appointments.map((a: any) => (
                  <tr key={a.id} className="border-t border-border">
                    <td className="py-2 text-text">{a.site_code}</td>
                    <td className="text-text-light">{a.dock_code}</td>
                    <td className="text-text-light">{a.slot_start ? new Date(a.slot_start).toLocaleString() : '—'} → {a.slot_end ? new Date(a.slot_end).toLocaleString() : '—'}</td>
                    <td className="text-text">{num(a.punctuality_score)}</td>
                    <td><Badge variant={variant(a.status)}>{a.status}</Badge></td>
                    <td className="text-right">
                      {APPOINTMENT_STATUSES.filter((s) => s !== a.status).map((status) => (
                        <Button key={status} variant="ghost" size="sm" onClick={() => { setForm(emptyForm()); setForm((f) => ({ ...f, status })); setTargetId(a.id); setAction('appointment-status'); }}>{status}</Button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === 'events' && (
        <Card className="p-4">
          <h2 className="mb-3 font-semibold text-text">Collaboration timeline</h2>
          {events.length === 0 ? <EmptyState title="No events" description="Acknowledgement, ASN and appointment actions are appended here." /> : (
            <div className="space-y-2">
              {events.map((event: any) => (
                <div key={event.id} className="flex items-center justify-between rounded border border-border px-3 py-2 text-sm">
                  <div><span className="font-medium text-text">{event.event_type}</span><span className="ml-2 text-text-light">{event.summary}</span></div>
                  <span className="text-xs text-text-light">{event.created_at ? new Date(event.created_at).toLocaleString() : ''}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Modal
        isOpen={action !== null}
        onClose={close}
        title={action === 'ack' ? 'Request acknowledgement' : action === 'confirm' ? 'Confirm order' : action === 'reject' ? 'Reject order' : action === 'asn' ? 'New shipping notice' : action === 'appointment' ? 'Book dock window' : 'Advance status'}
      >
        <div className="space-y-3">
          {action === 'ack' && (
            <>
              <Input label="Purchase order ID (UUID)" value={form.purchase_order_id} onChange={(e) => set('purchase_order_id', e.target.value)} />
              <Input label="PO number" value={form.po_number} onChange={(e) => set('po_number', e.target.value)} />
              <Input label="Supplier ID (UUID)" value={form.supplier_id} onChange={(e) => set('supplier_id', e.target.value)} />
              <Input label="Supplier name" value={form.supplier_name} onChange={(e) => set('supplier_name', e.target.value)} />
              <div className="space-y-2">
                <div className="text-xs font-semibold text-text">Order lines</div>
                {form.lines.map((line, index) => (
                  <div key={index} className="grid grid-cols-2 gap-2">
                    <Input label="SKU" value={line.product_sku} onChange={(e) => set('lines', form.lines.map((item, i) => i === index ? { ...item, product_sku: e.target.value } : item))} />
                    <Input label="Ordered qty" type="number" value={line.ordered_qty} onChange={(e) => set('lines', form.lines.map((item, i) => i === index ? { ...item, ordered_qty: e.target.value } : item))} />
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => set('lines', [...form.lines, { product_sku: '', ordered_qty: '' }])}>Add line</Button>
              </div>
            </>
          )}
          {action === 'confirm' && (
            <>
              <Input label="Confirmed date" type="date" value={form.confirmed_date} onChange={(e) => set('confirmed_date', e.target.value)} />
              {form.confirmLines.length === 0 && <p className="text-sm text-text-light">Open an acknowledgement from the list to load its lines.</p>}
              {form.confirmLines.map((line, index) => (
                <div key={line.line_id} className="grid grid-cols-3 gap-2 rounded border border-border p-2">
                  <Input label="SKU" value={detail?.lines?.[index]?.product_sku || ''} disabled />
                  <Input label="Confirmed qty" type="number" value={line.confirmed_qty} onChange={(e) => set('confirmLines', form.confirmLines.map((item, i) => i === index ? { ...item, confirmed_qty: e.target.value } : item))} />
                  <Select label="Status" value={line.status} onChange={(e) => set('confirmLines', form.confirmLines.map((item, i) => i === index ? { ...item, status: e.target.value } : item))} options={LINE_STATUSES.map((v) => ({ value: v, label: v }))} />
                </div>
              ))}
            </>
          )}
          {action === 'reject' && <Textarea label="Reason" value={form.reason} onChange={(e) => set('reason', e.target.value)} />}
          {action === 'asn' && (
            <>
              <Input label="Purchase order ID (UUID)" value={form.purchase_order_id} onChange={(e) => set('purchase_order_id', e.target.value)} />
              <Select label="Confirmed acknowledgement (optional)" value={form.acknowledgement_id} onChange={(e) => set('acknowledgement_id', e.target.value)} options={[{ value: '', label: 'None' }, ...acknowledgements.filter((a: any) => a.status === 'confirmed').map((a: any) => ({ value: a.id, label: a.acknowledgement_number }))]} />
              <div className="grid grid-cols-2 gap-2">
                <Input label="Shipment date" type="date" value={form.shipment_date} onChange={(e) => set('shipment_date', e.target.value)} />
                <Input label="Estimated arrival" type="date" value={form.estimated_arrival} onChange={(e) => set('estimated_arrival', e.target.value)} />
                <Input label="Carrier" value={form.carrier_name} onChange={(e) => set('carrier_name', e.target.value)} />
                <Input label="Tracking number" value={form.tracking_number} onChange={(e) => set('tracking_number', e.target.value)} />
              </div>
              <div className="space-y-2">
                <div className="text-xs font-semibold text-text">Packages</div>
                {form.packages.map((pkg, index) => (
                  <div key={index} className="grid grid-cols-3 gap-2 rounded border border-border p-2">
                    <Input label="Package no." value={pkg.package_number} onChange={(e) => set('packages', form.packages.map((item, i) => i === index ? { ...item, package_number: e.target.value } : item))} />
                    <Input label="Quantity" type="number" value={pkg.quantity} onChange={(e) => set('packages', form.packages.map((item, i) => i === index ? { ...item, quantity: e.target.value } : item))} />
                    <Input label="Weight kg" type="number" value={pkg.weight_kg} onChange={(e) => set('packages', form.packages.map((item, i) => i === index ? { ...item, weight_kg: e.target.value } : item))} />
                    <Input label="Length cm" type="number" value={pkg.length_cm} onChange={(e) => set('packages', form.packages.map((item, i) => i === index ? { ...item, length_cm: e.target.value } : item))} />
                    <Input label="Width cm" type="number" value={pkg.width_cm} onChange={(e) => set('packages', form.packages.map((item, i) => i === index ? { ...item, width_cm: e.target.value } : item))} />
                    <Input label="Height cm" type="number" value={pkg.height_cm} onChange={(e) => set('packages', form.packages.map((item, i) => i === index ? { ...item, height_cm: e.target.value } : item))} />
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => set('packages', [...form.packages, { package_number: `PKG-${form.packages.length + 1}`, quantity: '', weight_kg: '0', length_cm: '0', width_cm: '0', height_cm: '0' }])}>Add package</Button>
              </div>
            </>
          )}
          {action === 'appointment' && (
            <>
              <Input label="Site" value={form.site_code} onChange={(e) => set('site_code', e.target.value)} />
              <Input label="Dock" value={form.dock_code} onChange={(e) => set('dock_code', e.target.value)} />
              <Input label="Slot start" type="datetime-local" value={form.slot_start} onChange={(e) => set('slot_start', e.target.value)} />
              <Input label="Slot end" type="datetime-local" value={form.slot_end} onChange={(e) => set('slot_end', e.target.value)} />
              <Input label="Notes" value={form.reason} onChange={(e) => set('reason', e.target.value)} />
            </>
          )}
          {action === 'asn-status' && <Select label="New status" value={form.status} onChange={(e) => set('status', e.target.value)} options={ASN_STATUSES.map((v) => ({ value: v, label: v }))} />}
          {action === 'appointment-status' && (
            <>
              <Select label="New status" value={form.status} onChange={(e) => set('status', e.target.value)} options={APPOINTMENT_STATUSES.map((v) => ({ value: v, label: v }))} />
              <Input label="Checked in at" type="datetime-local" value={form.checked_in_at} onChange={(e) => set('checked_in_at', e.target.value)} />
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
