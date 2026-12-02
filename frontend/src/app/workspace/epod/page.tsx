'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Truck, AlertTriangle, ShieldCheck, Download, FileText, Activity, MapPin, CheckCircle } from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPost, apiPatch } from '@/lib/api';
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

type Tab = 'overview' | 'deliveries' | 'exceptions' | 'documents' | 'performance';

const STATUS_OPTIONS = [
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'out_for_delivery', label: 'Out for Delivery' },
  { value: 'arrived', label: 'Arrived' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'failed', label: 'Failed' },
  { value: 'exception', label: 'Exception' },
  { value: 'closed', label: 'Closed' },
];

const EXCEPTION_TYPE_OPTIONS = [
  { value: 'damaged', label: 'Damaged' },
  { value: 'shortage', label: 'Shortage' },
  { value: 'refused', label: 'Refused' },
  { value: 'weather', label: 'Weather' },
  { value: 'access_denied', label: 'Access Denied' },
  { value: 'address_not_found', label: 'Address Not Found' },
  { value: 'vehicle_breakdown', label: 'Vehicle Breakdown' },
  { value: 'other', label: 'Other' },
];

interface EpodDelivery {
  id: string;
  delivery_code: string;
  shipment_reference: string | null;
  order_reference: string | null;
  status: string;
  delivery_address: string;
  expected_lat: number | null;
  expected_lng: number | null;
  geofence_verified: boolean;
  geofence_distance_meters: number | null;
  recorded_lat: number | null;
  recorded_lng: number | null;
  exception_types: string[];
  recipient_name: string;
  driver_name: string;
  vehicle_id: string;
  created_at: string;
  delivered_at: string | null;
}

interface EpodException {
  id: string;
  delivery_id: string;
  exception_type: string;
  description: string;
  resolution: string;
  resolved: boolean;
  created_at: string;
}

interface EpodDocument {
  id: string;
  document_code: string;
  file_name: string;
  file_size_bytes: number;
  generated_at: string | null;
}

interface EpodPerformance {
  totalDeliveries: number;
  onTime: number;
  failed: number;
  exceptions: number;
  onTimeRate: number;
  exceptionRate: number;
  averageTransitMinutes: number | null;
}

interface EpodSummary {
  total: number;
  byStatus: Record<string, number>;
  byExceptionType: Record<string, number>;
  onTimeRate: number;
}

export default function EpodPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<EpodSummary | null>(null);
  const [performance, setPerformance] = useState<EpodPerformance | null>(null);
  const [deliveries, setDeliveries] = useState<EpodDelivery[]>([]);
  const [exceptions, setExceptions] = useState<EpodException[]>([]);
  const [documents, setDocuments] = useState<EpodDocument[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [busy, setBusy] = useState(false);
  const [deliveryModal, setDeliveryModal] = useState(false);
  const [exceptionModal, setExceptionModal] = useState(false);
  const [documentModal, setDocumentModal] = useState(false);

  const [deliveryForm, setDeliveryForm] = useState({
    shipment_reference: '',
    order_reference: '',
    delivery_address: '',
    expected_lat: '',
    expected_lng: '',
    geofence_tolerance_meters: '100',
    scheduled_at: '',
    driver_name: '',
    vehicle_id: '',
    notes: '',
  });

  const [exceptionForm, setExceptionForm] = useState({
    exception_type: 'damaged',
    description: '',
    resolution: '',
  });

  const [documentForm, setDocumentForm] = useState({
    file_url: '',
    file_name: '',
    mime_type: 'application/pdf',
    checksum_sha256: '',
  });

  const filteredDeliveries = useMemo(() => {
    const term = search.trim().toLowerCase();
    return deliveries.filter((d) => {
      if (statusFilter && d.status !== statusFilter) return false;
      if (!term) return true;
      return [d.delivery_code, d.recipient_name, d.shipment_reference || '', d.order_reference || '', d.driver_name]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(term));
    });
  }, [deliveries, search, statusFilter]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [sumRes, perfRes, delRes, excRes, docRes] = await Promise.allSettled([
      apiGet<EpodSummary>('/private/epod/summary'),
      apiGet<EpodPerformance>('/private/epod/performance'),
      apiGet<EpodDelivery[]>('/private/epod/deliveries'),
      apiGet<EpodException[]>('/private/epod/exceptions'),
      apiGet<EpodDocument[]>('/private/epod/documents'),
    ]);
    if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
    if (perfRes.status === 'fulfilled') setPerformance(perfRes.value);
    if (delRes.status === 'fulfilled' && Array.isArray(delRes.value)) setDeliveries(delRes.value);
    if (excRes.status === 'fulfilled' && Array.isArray(excRes.value)) setExceptions(excRes.value);
    if (docRes.status === 'fulfilled' && Array.isArray(docRes.value)) setDocuments(docRes.value);
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const createDelivery = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const created = await apiPost<EpodDelivery>('/private/epod/deliveries', {
        shipment_reference: deliveryForm.shipment_reference.trim() || undefined,
        order_reference: deliveryForm.order_reference.trim() || undefined,
        delivery_address: deliveryForm.delivery_address.trim(),
        expected_lat: Number(deliveryForm.expected_lat),
        expected_lng: Number(deliveryForm.expected_lng),
        geofence_tolerance_meters: Number(deliveryForm.geofence_tolerance_meters || 100),
        scheduled_at: deliveryForm.scheduled_at.trim() || undefined,
        driver_name: deliveryForm.driver_name.trim() || undefined,
        vehicle_id: deliveryForm.vehicle_id.trim() || undefined,
        notes: deliveryForm.notes.trim() || undefined,
      });
      toast.success(`Delivery ${created.delivery_code} created`);
      setDeliveryModal(false);
      setDeliveryForm({ shipment_reference: '', order_reference: '', delivery_address: '', expected_lat: '', expected_lng: '', geofence_tolerance_meters: '100', scheduled_at: '', driver_name: '', vehicle_id: '', notes: '' });
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to create delivery'));
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = async (id: string, status: string, recordedLat?: number, recordedLng?: number) => {
    setBusy(true);
    try {
      await apiPatch(`/private/epod/deliveries/${id}/status`, { status, recorded_lat: recordedLat, recorded_lng: recordedLng });
      toast.success(`Delivery updated to ${status}`);
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to update delivery status'));
    } finally {
      setBusy(false);
    }
  };

  const addException = async (event: React.FormEvent, deliveryId: string) => {
    event.preventDefault();
    setBusy(true);
    try {
      await apiPost(`/private/epod/deliveries/${deliveryId}/exceptions`, {
        exception_type: exceptionForm.exception_type,
        description: exceptionForm.description.trim(),
        resolution: exceptionForm.resolution.trim() || undefined,
      });
      toast.success('Exception recorded');
      setExceptionModal(false);
      setExceptionForm({ exception_type: 'damaged', description: '', resolution: '' });
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to record exception'));
    } finally {
      setBusy(false);
    }
  };

  const resolveException = async (id: string) => {
    setBusy(true);
    try {
      await apiPost(`/private/epod/exceptions/${id}/resolve`, { resolution: exceptionForm.resolution.trim() });
      toast.success('Exception resolved');
      setExceptionModal(false);
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to resolve exception'));
    } finally {
      setBusy(false);
    }
  };

  const generateDocument = async (event: React.FormEvent, deliveryId: string) => {
    event.preventDefault();
    setBusy(true);
    try {
      await apiPost(`/private/epod/deliveries/${deliveryId}/documents`, {
        file_url: documentForm.file_url.trim(),
        file_name: documentForm.file_name.trim(),
        mime_type: documentForm.mime_type,
        checksum_sha256: documentForm.checksum_sha256.trim() || undefined,
      });
      toast.success('Proof-of-delivery document generated');
      setDocumentModal(false);
      setDocumentForm({ file_url: '', file_name: '', mime_type: 'application/pdf', checksum_sha256: '' });
      await fetchAll();
    } catch (error: unknown) {
      toast.error(apiErrorMessage(error, 'Failed to generate document'));
    } finally {
      setBusy(false);
    }
  };

  const exportDeliveries = () => {
    exportCsv('epod-deliveries.csv', [
      ['Delivery Code', 'Shipment Reference', 'Order Reference', 'Status', 'Recipient', 'Driver', 'Vehicle', 'Geofence Verified', 'Created'],
      ...filteredDeliveries.map((d) => [
        d.delivery_code, d.shipment_reference || '', d.order_reference || '', d.status, d.recipient_name, d.driver_name, d.vehicle_id, d.geofence_verified ? 'Yes' : 'No', d.created_at,
      ]),
    ]);
  };

  const exportExceptions = () => {
    exportCsv('epod-exceptions.csv', [
      ['Delivery Code', 'Exception Type', 'Description', 'Resolution', 'Resolved', 'Created'],
      ...exceptions.map((e) => {
        const d = deliveries.find((x) => x.id === e.delivery_id);
        return [d?.delivery_code || '', e.exception_type, e.description, e.resolution, e.resolved ? 'Yes' : 'No', e.created_at];
      }),
    ]);
  };

  const statusVariant: Record<string, 'default' | 'success' | 'warning' | 'danger' | 'info'> = {
    scheduled: 'info',
    out_for_delivery: 'info',
    arrived: 'info',
    delivered: 'success',
    failed: 'danger',
    exception: 'warning',
    closed: 'default',
  };

  const tabs: Array<{ id: Tab; label: string; icon: React.ElementType; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: Activity, count: summary?.total },
    { id: 'deliveries', label: 'Deliveries', icon: Truck, count: deliveries.length },
    { id: 'exceptions', label: 'Exceptions', icon: AlertTriangle, count: exceptions.length },
    { id: 'documents', label: 'POD Documents', icon: FileText, count: documents.length },
    { id: 'performance', label: 'Performance', icon: CheckCircle },
  ];

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Electronic Proof of Delivery (ePOD)</h2>
          <p className="mt-1 text-sm text-text-muted">
            Geofence-verified deliveries, photo evidence, exception handling and signed proof-of-delivery documents.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void fetchAll()} leftIcon={<Activity className="h-4 w-4" />}>
            Refresh
          </Button>
          <Button variant="outline" onClick={exportDeliveries} leftIcon={<Download className="h-4 w-4" />}>
            Export Deliveries
          </Button>
          <Button onClick={() => setDeliveryModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
            New Delivery
          </Button>
        </div>
      </div>

      {summary && performance && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Total Deliveries</p>
            <p className="mt-1 text-2xl font-bold text-text">{summary.total}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">On-Time Rate</p>
            <p className="mt-1 text-2xl font-bold text-text">{performance.onTimeRate}%</p>
            <p className="mt-1 text-xs text-text-muted">{performance.onTime} of {performance.totalDeliveries} delivered</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Exceptions</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{summary.byExceptionType?.damaged + summary.byExceptionType?.shortage + summary.byExceptionType?.refused + summary.byExceptionType?.other || exceptions.length}</p>
            <p className="mt-1 text-xs text-text-muted">{performance.exceptionRate}% exception rate</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-text-muted">Avg Transit Time</p>
            <p className="mt-1 text-2xl font-bold text-text">{performance.averageTransitMinutes ?? '—'} min</p>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              onClick={() => setTab(entry.id)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === entry.id
                  ? 'bg-primary-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <entry.icon className="h-4 w-4" />
              {entry.label}
            </button>
          ))}
        </div>
        <input
          className="w-full max-w-xs rounded-lg border border-border bg-white px-3 py-2 text-sm"
          placeholder="Search delivery code, recipient, driver…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((index) => (
            <Card key={index}><Skeleton variant="text" className="w-2/3" /></Card>
          ))}
        </div>
      ) : tab === 'overview' ? (
        <div className="space-y-4">
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                  <th className="px-4 py-3">Delivery Code</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Recipient</th>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3 text-right">Geofence</th>
                </tr>
              </thead>
              <tbody>
                {filteredDeliveries.slice(0, 10).map((d) => (
                  <tr key={d.id} className="border-b border-border last:border-0 cursor-pointer" onClick={() => setTab('deliveries')}>
                    <td className="px-4 py-3 font-mono text-text-muted">{d.delivery_code}</td>
                    <td className="px-4 py-3"><Badge variant={statusVariant[d.status] || 'default'}>{d.status.replace(/_/g, ' ')}</Badge></td>
                    <td className="px-4 py-3 text-text">{d.recipient_name || '—'}</td>
                    <td className="px-4 py-3 text-text-muted">{d.driver_name || '—'}</td>
                    <td className="px-4 py-3 text-right">{d.geofence_verified ? <CheckCircle className="h-3 w-3 text-green-600 fill-current" /> : <AlertTriangle className="h-3 w-3 text-amber-600 fill-current" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      ) : tab === 'deliveries' ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
            <div className="min-w-[200px]">
              <Select label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" />
            </div>
            <Button variant="outline" onClick={exportDeliveries} leftIcon={<Download className="h-4 w-4" />}>
              Export CSV
            </Button>
            <Button onClick={() => setDeliveryModal(true)} leftIcon={<Plus className="h-4 w-4" />}>
              New Delivery
            </Button>
          </Card>
          {filteredDeliveries.length === 0 ? (
            <EmptyState icon={<Truck className="h-8 w-8 text-text-light" />} title="No deliveries" description="Schedule deliveries with expected location and geofence tolerance so drivers can capture GPS-verified proof of delivery." action={{ label: 'New Delivery', onClick: () => setDeliveryModal(true) }} />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Delivery Code</th>
                    <th className="px-4 py-3">Shipment Reference</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Recipient</th>
                    <th className="px-4 py-3">Driver / Vehicle</th>
                    <th className="px-4 py-3 text-right">Geofence</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDeliveries.map((d) => (
                    <tr key={d.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3 font-mono text-text-muted">{d.delivery_code}</td>
                      <td className="px-4 py-3 text-text-muted">{d.shipment_reference || '—'}</td>
                      <td className="px-4 py-3"><Badge variant={statusVariant[d.status] || 'default'}>{d.status.replace(/_/g, ' ')}</Badge></td>
                      <td className="px-4 py-3 text-text">{d.recipient_name || '—'}</td>
                      <td className="px-4 py-3 text-text-muted">{d.driver_name || '—'} / {d.vehicle_id || '—'}</td>
                      <td className="px-4 py-3 text-right">{d.geofence_verified ? 'Verified' : 'Not verified'} {d.geofence_distance_meters !== null ? `(${d.geofence_distance_meters}m)` : ''}</td>
                      <td className="px-4 py-3">
                        <Button size="sm" onClick={() => setExceptionModal(true)}>Add Exception</Button>{' '}
                        {d.status !== 'closed' && (
                          <Button size="sm" variant="outline" onClick={() => updateStatus(d.id, 'delivered')}>
                            Mark Delivered
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : tab === 'exceptions' ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-end gap-3 p-4">
            <Button variant="outline" onClick={exportExceptions} leftIcon={<Download className="h-4 w-4" />}>
              Export Exceptions
            </Button>
          </Card>
          {exceptions.length === 0 ? (
            <EmptyState icon={<AlertTriangle className="h-8 w-8 text-text-light" />} title="No delivery exceptions" description="Exceptions are recorded against deliveries when there is damage, shortage, refusal or other delivery issues." />
          ) : (
            <Card padding={false} className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                    <th className="px-4 py-3">Delivery</th>
                    <th className="px-4 py-3">Exception Type</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3 text-right">Resolved</th>
                    <th className="px-4 py-3">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {exceptions.map((e) => {
                    const d = deliveries.find((x) => x.id === e.delivery_id);
                    return (
                      <tr key={e.id} className="border-b border-border last:border-0">
                        <td className="px-4 py-3 font-mono text-text-muted">{d?.delivery_code || ''}</td>
                        <td className="px-4 py-3 uppercase text-text-muted">{e.exception_type}</td>
                        <td className="px-4 py-3 text-text">{e.description}</td>
                        <td className="px-4 py-3 text-right"><Badge variant={e.resolved ? 'success' : 'warning'}>{e.resolved ? 'Resolved' : 'Open'}</Badge></td>
                        <td className="px-4 py-3 text-text-muted">{e.created_at}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : tab === 'documents' ? (
        <div className="space-y-4">
          <Card padding={false} className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-muted text-left text-xs uppercase text-text-muted">
                  <th className="px-4 py-3">Document Code</th>
                  <th className="px-4 py-3">File Name</th>
                  <th className="px-4 py-3 text-right">Size (bytes)</th>
                  <th className="px-4 py-3">Generated</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-mono text-text-muted">{doc.document_code}</td>
                    <td className="px-4 py-3 text-text">{doc.file_name}</td>
                    <td className="px-4 py-3 text-right">{doc.file_size_bytes}</td>
                    <td className="px-4 py-3 text-text-muted">{doc.generated_at || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="font-semibold text-text mb-2">Delivery Performance</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase text-text-muted">On-Time Rate</p>
                <p className="text-2xl font-bold text-text">{performance?.onTimeRate ?? 0}%</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-text-muted">Exception Rate</p>
                <p className="text-2xl font-bold text-amber-600">{performance?.exceptionRate ?? 0}%</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-text-muted">Total Deliveries</p>
                <p className="text-2xl font-bold text-text">{performance?.totalDeliveries ?? 0}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase text-text-muted">Failed Deliveries</p>
                <p className="text-2xl font-bold text-danger-600">{performance?.failed ?? 0}</p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Delivery Modal */}
      <Modal open={deliveryModal} onOpenChange={setDeliveryModal}>
        <div className="p-6">
          <h3 className="text-lg font-bold text-text mb-4">New Delivery</h3>
          <form onSubmit={createDelivery} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="col-span-2 lg:col-span-3">
              <Input label="Shipment Reference" placeholder="SHIP-1001" value={deliveryForm.shipment_reference} onChange={(e) => setDeliveryForm({ ...deliveryForm, shipment_reference: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Input label="Order Reference" placeholder="SO-5001" value={deliveryForm.order_reference} onChange={(e) => setDeliveryForm({ ...deliveryForm, order_reference: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Input label="Delivery Address" placeholder="123 Industrial Area, Mumbai" value={deliveryForm.delivery_address} onChange={(e) => setDeliveryForm({ ...deliveryForm, delivery_address: e.target.value })} required />
            </div>
            <div>
              <Input label="Expected Latitude" placeholder="19.0760" value={deliveryForm.expected_lat} onChange={(e) => setDeliveryForm({ ...deliveryForm, expected_lat: e.target.value })} required />
            </div>
            <div>
              <Input label="Expected Longitude" placeholder="72.8777" value={deliveryForm.expected_lng} onChange={(e) => setDeliveryForm({ ...deliveryForm, expected_lng: e.target.value })} required />
            </div>
            <div>
              <Input label="Geofence Tolerance (m)" placeholder="100" value={deliveryForm.geofence_tolerance_meters} onChange={(e) => setDeliveryForm({ ...deliveryForm, geofence_tolerance_meters: e.target.value })} />
            </div>
            <div>
              <Input label="Scheduled At" placeholder="2026-01-15T09:00:00Z" value={deliveryForm.scheduled_at} onChange={(e) => setDeliveryForm({ ...deliveryForm, scheduled_at: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Input label="Driver Name" placeholder="Rajesh Kumar" value={deliveryForm.driver_name} onChange={(e) => setDeliveryForm({ ...deliveryForm, driver_name: e.target.value })} />
            </div>
            <div>
              <Input label="Vehicle ID" placeholder="MH-01-AB-1234" value={deliveryForm.vehicle_id} onChange={(e) => setDeliveryForm({ ...deliveryForm, vehicle_id: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Textarea label="Notes" value={deliveryForm.notes} onChange={(e) => setDeliveryForm({ ...deliveryForm, notes: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3 flex items-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDeliveryModal(false)}>Cancel</Button>
              <Button type="submit" isLoading={busy}>Create Delivery</Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Exception Modal */}
      <Modal open={exceptionModal} onOpenChange={setExceptionModal}>
        <div className="p-6">
          <h3 className="text-lg font-bold text-text mb-4">Record Delivery Exception</h3>
          <form onSubmit={(e) => addException(e, '')} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Select label="Exception Type" value={exceptionForm.exception_type} onValueChange={(value) => setExceptionForm({ ...exceptionForm, exception_type: value as string })} options={EXCEPTION_TYPE_OPTIONS} required />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Textarea label="Description" placeholder="Describe the exception…" value={exceptionForm.description} onChange={(e) => setExceptionForm({ ...exceptionForm, description: e.target.value })} required />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Textarea label="Resolution (optional)" placeholder="How was this resolved…" value={exceptionForm.resolution} onChange={(e) => setExceptionForm({ ...exceptionForm, resolution: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3 flex items-end gap-2">
              <Button type="button" variant="outline" onClick={() => setExceptionModal(false)}>Cancel</Button>
              <Button type="submit" isLoading={busy}>Record Exception</Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Document Modal */}
      <Modal open={documentModal} onOpenChange={setDocumentModal}>
        <div className="p-6">
          <h3 className="text-lg font-bold text-text mb-4">Generate Proof-of-Delivery Document</h3>
          <form onSubmit={(e) => generateDocument(e, '')} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="col-span-2 lg:col-span-3">
              <Input label="File URL" placeholder="https://storage.example.com/pod/abc.pdf" value={documentForm.file_url} onChange={(e) => setDocumentForm({ ...documentForm, file_url: e.target.value })} required />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Input label="File Name" placeholder="POD-20260115-12345.pdf" value={documentForm.file_name} onChange={(e) => setDocumentForm({ ...documentForm, file_name: e.target.value })} required />
            </div>
            <div>
              <Select label="MIME Type" value={documentForm.mime_type} onValueChange={(value) => setDocumentForm({ ...documentForm, mime_type: value as string })} options={[{ value: 'application/pdf', label: 'PDF' }, { value: 'image/png', label: 'PNG' }, { value: 'image/jpeg', label: 'JPEG' }]} required />
            </div>
            <div className="col-span-2 lg:col-span-3">
              <Input label="SHA-256 Checksum" placeholder="Optional checksum" value={documentForm.checksum_sha256} onChange={(e) => setDocumentForm({ ...documentForm, checksum_sha256: e.target.value })} />
            </div>
            <div className="col-span-2 lg:col-span-3 flex items-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDocumentModal(false)}>Cancel</Button>
              <Button type="submit" isLoading={busy}>Generate Document</Button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
