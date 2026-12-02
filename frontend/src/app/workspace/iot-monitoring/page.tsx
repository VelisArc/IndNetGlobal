'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Thermometer,
  Cpu,
  Bell,
  RefreshCw,
  Plus,
  Download,
  AlertCircle,
  CheckCircle2,
  Smartphone,
  Wifi,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { exportCsv } from '@/lib/export-csv';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton, SkeletonTable } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

type DeviceType = 'temperature_sensor' | 'humidity_sensor' | 'pressure_sensor' | 'weight_sensor' | 'vibration_sensor' | 'energy_meter' | 'gps_tracker' | 'rfid_reader' | 'camera' | 'plc_controller';
type DeviceStatus = 'online' | 'offline' | 'maintenance' | 'error' | 'decommissioned';
type ReadingType = 'temperature' | 'humidity' | 'pressure' | 'weight' | 'vibration' | 'energy' | 'location' | 'rfid' | 'custom';
type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';
type AlertStatus = 'open' | 'acknowledged' | 'resolved' | 'suppressed';

interface IotDevice {
  id: string;
  device_id: string;
  device_name: string;
  type: DeviceType;
  status: DeviceStatus;
  warehouse_id: string;
  location: string;
  manufacturer: string;
  model: string;
  firmware_version: string;
  ip_address: string;
  mac_address: string;
  last_seen_at: Date | null;
  error_count: number;
  created_at: string;
}

interface IotSensorReading {
  id: string;
  device_id: string;
  type: ReadingType;
  value: number;
  unit: string;
  reading_time: Date;
  quality: string;
  created_at: string;
}

interface IotAlert {
  id: string;
  device_id: string;
  device_name?: string;
  title: string;
  description: string;
  severity: AlertSeverity;
  status: AlertStatus;
  value?: number;
  created_at: string;
  acknowledged_at: Date | null;
  resolved_at: Date | null;
}

interface IotSummary {
  total_devices: number;
  online_devices: number;
  offline_devices: number;
  error_devices: number;
  maintenance_devices: number;
  total_readings: number;
  total_rules: number;
  enabled_rules: number;
  total_alerts: number;
  open_alerts: number;
  acknowledged_alerts: number;
  resolved_alerts: number;
  critical_alerts: number;
}

const DEVICE_STATUS_TONE: Record<DeviceStatus, 'default' | 'success' | 'outline' | 'destructive' | 'secondary'> = {
  online: 'success',
  offline: 'outline',
  maintenance: 'secondary',
  error: 'destructive',
  decommissioned: 'destructive',
};

const ALERT_SEVERITY_TONE: Record<AlertSeverity, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  low: 'outline',
  medium: 'secondary',
  high: 'destructive',
  critical: 'destructive',
};

const ALERT_STATUS_TONE: Record<AlertStatus, 'default' | 'success' | 'outline' | 'secondary' | 'destructive'> = {
  open: 'outline',
  acknowledged: 'secondary',
  resolved: 'success',
  suppressed: 'destructive',
};

const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export default function IotMonitoringPage() {
  const [summary, setSummary] = useState<IotSummary | null>(null);
  const [devices, setDevices] = useState<IotDevice[]>([]);
  const [readings, setReadings] = useState<IotSensorReading[]>([]);
  const [alerts, setAlerts] = useState<IotAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'devices' | 'readings' | 'alerts'>('devices');
  const [deviceModal, setDeviceModal] = useState(false);
  const [readingModal, setReadingModal] = useState(false);
  const [alertModal, setAlertModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filterStatus, setFilterStatus] = useState('');

  const emptyDevice = {
    device_id: '',
    device_name: '',
    type: 'temperature_sensor' as DeviceType,
    warehouse_id: '',
    location: '',
    manufacturer: '',
    model: '',
    firmware_version: '',
    ip_address: '',
    mac_address: '',
  };
  const [deviceForm, setDeviceForm] = useState(emptyDevice);

  const loadAll = useCallback(async () => {
    try {
      const [sumRes, devRes, readRes, alertRes] = await Promise.all([
        apiGet<IotSummary>('/private/iot-monitoring/summary'),
        apiGet<IotDevice[]>('/private/iot-monitoring/devices'),
        apiGet<IotSensorReading[]>('/private/iot-monitoring/readings'),
        apiGet<IotAlert[]>('/private/iot-monitoring/alerts'),
      ]);
      setSummary(sumRes || null);
      setDevices(Array.isArray(devRes) ? devRes : []);
      setReadings(Array.isArray(readRes) ? readRes : []);
      setAlerts(Array.isArray(alertRes) ? alertRes : []);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not load IoT monitoring data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const registerDevice = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/iot-monitoring/devices', {
        device_id: deviceForm.device_id,
        device_name: deviceForm.device_name,
        type: deviceForm.type,
        warehouse_id: deviceForm.warehouse_id || undefined,
        location: deviceForm.location || undefined,
        manufacturer: deviceForm.manufacturer || undefined,
        model: deviceForm.model || undefined,
        firmware_version: deviceForm.firmware_version || undefined,
        ip_address: deviceForm.ip_address || undefined,
        mac_address: deviceForm.mac_address || undefined,
      });
      toast.success('IoT device registered');
      setDeviceModal(false);
      setDeviceForm(emptyDevice);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to register IoT device'));
    } finally {
      setSaving(false);
    }
  };

  const ingestReading = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiPost('/private/iot-monitoring/readings', {});
      toast.success('Sensor reading ingested');
      setReadingModal(false);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to ingest reading'));
    } finally {
      setSaving(false);
    }
  };

  const updateDeviceStatus = async (device: IotDevice, status: DeviceStatus) => {
    setSaving(true);
    try {
      await apiPatch(`/private/iot-monitoring/devices/${device.id}/status`, { status });
      toast.success(`Device status updated to ${status}`);
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to update device status'));
    } finally {
      setSaving(false);
    }
  };

  const acknowledgeAlert = async (alert: IotAlert) => {
    setSaving(true);
    try {
      await apiPost(`/private/iot-monitoring/alerts/${alert.id}/acknowledge`);
      toast.success('Alert acknowledged');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to acknowledge alert'));
    } finally {
      setSaving(false);
    }
  };

  const resolveAlert = async (alert: IotAlert) => {
    setSaving(true);
    try {
      await apiPost(`/private/iot-monitoring/alerts/${alert.id}/resolve`, { resolution_note: '' });
      toast.success('Alert resolved');
      await loadAll();
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to resolve alert'));
    } finally {
      setSaving(false);
    }
  };

  const exportDevices = () => {
    if (!devices.length) { toast.error('No devices to export'); return; }
    exportCsv('iot-devices.csv', [
      ['Device ID', 'Name', 'Type', 'Status', 'Location', 'Warehouse', 'Last Seen'],
      ...devices.map((d) => [d.device_id, d.device_name, d.type, d.status, d.location, d.warehouse_id, d.last_seen_at || '-']),
    ]);
  };

  const exportAlerts = () => {
    if (!alerts.length) { toast.error('No alerts to export'); return; }
    exportCsv('iot-alerts.csv', [
      ['Title', 'Device', 'Severity', 'Status', 'Created'],
      ...alerts.map((a) => [a.title, a.device_id, a.severity, a.status, a.created_at]),
    ]);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-12 w-full" />
        <SkeletonTable rows={6} />
      </div>
    );
  }

  const visibleDevices = filterStatus ? devices.filter((d) => d.status === filterStatus) : devices;

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">IoT Sensor Monitoring</h1>
          <p className="mt-1 text-sm text-slate-500">
            Register IoT devices, ingest sensor readings, and manage alerts across your facilities.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={loadAll}>Refresh</Button>
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={exportDevices}>Export Devices</Button>
          <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={exportAlerts}>Export Alerts</Button>
          <Button onClick={() => setDeviceModal(true)} leftIcon={<Plus className="h-4 w-4" />}>Register Device</Button>
        </div>
      </div>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Total Devices', value: summary.total_devices, icon: Cpu },
            { label: 'Online', value: summary.online_devices, icon: Wifi },
            { label: 'Offline', value: summary.offline_devices, icon: Smartphone },
            { label: 'Errors', value: summary.error_devices, icon: AlertCircle },
            { label: 'Open Alerts', value: summary.open_alerts, icon: Bell },
          ].map((kpi) => (
            <Card key={kpi.label} className="p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{kpi.label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{kpi.value}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          {[['devices', 'Devices'], ['readings', 'Readings'], ['alerts', 'Alerts'] as const].map(
            ([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key as 'devices' | 'readings' | 'alerts')}
                className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded-none ${
                  tab === key ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-500 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            )
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Select label="Status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="">All statuses</option>
            {['online', 'offline', 'maintenance', 'error', 'decommissioned'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
        </div>
      </div>

      {tab === 'devices' ? (
        <div className="space-y-3">
          {visibleDevices.length === 0 ? (
            <EmptyState icon={<Cpu className="h-8 w-8" />} title="No IoT devices" description="Register your first IoT device to begin monitoring." action={<Button onClick={() => setDeviceModal(true)} leftIcon={<Plus className="h-4 w-4" />}>Register Device</Button>} />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 text-left">Device ID</th>
                    <th className="px-4 py-3 text-left">Name</th>
                    <th className="px-4 py-3 text-left">Type</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Location</th>
                    <th className="px-4 py-3 text-left">Warehouse</th>
                    <th className="px-4 py-3 text-left">Last Seen</th>
                    <th className="px-4 py-3 text-right">Errors</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleDevices.map((d) => (
                    <tr key={d.id}>
                      <td className="px-4 py-3 font-medium">{d.device_id}</td>
                      <td className="px-4 py-3 text-text-muted">{d.device_name}</td>
                      <td className="px-4 py-3 text-text-muted">{d.type}</td>
                      <td className="px-4 py-3"><Badge variant={DEVICE_STATUS_TONE[d.status] || 'default'}>{d.status}</Badge></td>
                      <td className="px-4 py-3 text-text-muted">{d.location || '-'}</td>
                      <td className="px-4 py-3 text-text-muted">{d.warehouse_id || '-'}</td>
                      <td className="px-4 py-3 text-text-muted">{d.last_seen_at ? new Date(d.last_seen_at).toLocaleString() : '-'}</td>
                      <td className="px-4 py-3 text-right">{d.error_count}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="outline" onClick={() => updateDeviceStatus(d, d.status === 'online' ? 'offline' : 'online')}>
                            Toggle Status
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : null}

      {tab === 'readings' ? (
        <div className="space-y-3">
          {readings.length === 0 ? (
            <EmptyState icon={<Thermometer className="h-8 w-8" />} title="No sensor readings" description="Ingest sensor readings from your IoT devices." action={<Button onClick={() => setReadingModal(true)} leftIcon={<Plus className="h-4 w-4" />}>Ingest Reading</Button>} />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 text-left">Device</th>
                    <th className="px-4 py-3 text-left">Type</th>
                    <th className="px-4 py-3 text-right">Value</th>
                    <th className="px-4 py-3 text-left">Unit</th>
                    <th className="px-4 py-3 text-left">Reading Time</th>
                    <th className="px-4 py-3 text-left">Quality</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {readings.slice(0, 100).map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-medium text-text-muted">{r.device_id}</td>
                      <td className="px-4 py-3 text-text-muted">{r.type}</td>
                      <td className="px-4 py-3 text-right">{r.value}</td>
                      <td className="px-4 py-3 text-text-muted">{r.unit || '-'}</td>
                      <td className="px-4 py-3 text-text-muted">{new Date(r.reading_time).toLocaleString()}</td>
                      <td className="px-4 py-3 text-text-muted">{r.quality}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : null}

      {tab === 'alerts' ? (
        <div className="space-y-3">
          {alerts.length === 0 ? (
            <EmptyState icon={<Bell className="h-8 w-8" />} title="No alerts" description="Alerts appear when sensor readings exceed configured thresholds." />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[9px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 text-left">Title</th>
                    <th className="px-4 py-3 text-left">Device</th>
                    <th className="px-4 py-3 text-left">Severity</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Created</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alerts.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-medium">{a.title}</td>
                      <td className="px-4 py-3 text-text-muted">{a.device_id}</td>
                      <td className="px-4 py-3"><Badge variant={ALERT_SEVERITY_TONE[a.severity] || 'default'}>{a.severity}</Badge></td>
                      <td className="px-4 py-3"><Badge variant={ALERT_STATUS_TONE[a.status] || 'default'}>{a.status}</Badge></td>
                      <td className="px-4 py-3 text-text-muted">{a.created_at}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          {a.status === 'open' && <Button size="sm" variant="outline" onClick={() => acknowledgeAlert(a)}>Acknowledge</Button>}
                          {a.status !== 'resolved' && <Button size="sm" variant="outline" onClick={() => resolveAlert(a)}>Resolve</Button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : null}

      {/* Register Device Modal */}
      <Modal isOpen={deviceModal} onClose={() => setDeviceModal(false)} title="Register IoT Device" size="lg">
        <form onSubmit={registerDevice} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Device ID" value={deviceForm.device_id} onChange={(e) => setDeviceForm({ ...deviceForm, device_id: e.target.value })} required />
            <Input label="Device Name" value={deviceForm.device_name} onChange={(e) => setDeviceForm({ ...deviceForm, device_name: e.target.value })} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Type" value={deviceForm.type} onChange={(e) => setDeviceForm({ ...deviceForm, type: e.target.value as DeviceType })} required>
              {['temperature_sensor', 'humidity_sensor', 'pressure_sensor', 'weight_sensor', 'vibration_sensor', 'energy_meter', 'gps_tracker', 'rfid_reader', 'camera', 'plc_controller'].map((t) => (
                <option key={t} value={t}>{t.replace('_', ' ')}</option>
              ))}
            </Select>
            <Input label="Warehouse ID" value={deviceForm.warehouse_id} onChange={(e) => setDeviceForm({ ...deviceForm, warehouse_id: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Location" value={deviceForm.location} onChange={(e) => setDeviceForm({ ...deviceForm, location: e.target.value })} />
            <Input label="Manufacturer" value={deviceForm.manufacturer} onChange={(e) => setDeviceForm({ ...deviceForm, manufacturer: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Model" value={deviceForm.model} onChange={(e) => setDeviceForm({ ...deviceForm, model: e.target.value })} />
            <Input label="Firmware Version" value={deviceForm.firmware_version} onChange={(e) => setDeviceForm({ ...deviceForm, firmware_version: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="IP Address" value={deviceForm.ip_address} onChange={(e) => setDeviceForm({ ...deviceForm, ip_address: e.target.value })} />
            <Input label="MAC Address" value={deviceForm.mac_address} onChange={(e) => setDeviceForm({ ...deviceForm, mac_address: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDeviceModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" isLoading={saving}>Register Device</Button>
          </div>
        </form>
      </Modal>

      {/* Ingest Reading Modal */}
      <Modal isOpen={readingModal} onClose={() => setReadingModal(false)} title="Ingest Sensor Reading" size="md">
        <form onSubmit={ingestReading} className="space-y-4">
          <Input label="Device ID" required />
          <Select label="Reading Type" required>
            {['temperature', 'humidity', 'pressure', 'weight', 'vibration', 'energy', 'location', 'rfid', 'custom'].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </Select>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Value" type="number" step="0.001" required />
            <Input label="Unit" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReadingModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" isLoading={saving}>Ingest Reading</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
