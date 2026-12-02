'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BellRing,
  Cpu,
  Gauge,
  Plus,
  Radio,
  RefreshCw,
  Send,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react';
import { apiErrorMessage, apiGet, apiPatch, apiPost } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Select } from '@/components/ui/select';
import { Tabs } from '@/components/ui/tabs';
import { Toaster, toast } from 'sonner';

const DEVICE_TYPES = ['sensor', 'gateway', 'meter', 'controller', 'camera', 'tracker', 'actuator'];
const OPERATORS = ['gt', 'gte', 'lt', 'lte', 'eq', 'neq', 'between', 'outside'];

interface Device {
  id: string;
  serial_number: string;
  name: string;
  device_type: string;
  status: string;
  location: string;
  metric_name: string;
  unit: string;
  reading_count: number;
  last_seen_at: string | null;
}

interface Alert {
  id: string;
  metric_name: string;
  severity: string;
  status: string;
  observed_value: number;
  message: string;
  created_at: string;
}

function shortDate(value: unknown): string {
  if (!value) return '—';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 16);
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function severityVariant(value: string): 'danger' | 'warning' | 'info' | 'default' {
  if (value === 'critical') return 'danger';
  if (value === 'warning') return 'warning';
  if (value === 'info') return 'info';
  return 'default';
}

export default function TelemetryPage() {
  const [tab, setTab] = useState('devices');
  const [summary, setSummary] = useState<any>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [commands, setCommands] = useState<any[]>([]);
  const [selected, setSelected] = useState<Device | null>(null);
  const [health, setHealth] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [readings, setReadings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [deviceModal, setDeviceModal] = useState(false);
  const [ruleModal, setRuleModal] = useState(false);
  const [ingestModal, setIngestModal] = useState(false);
  const [commandModal, setCommandModal] = useState(false);

  const [deviceForm, setDeviceForm] = useState({ serial_number: '', name: '', device_type: 'sensor', location: '', metric_name: 'temperature', unit: 'c' });
  const [ruleForm, setRuleForm] = useState({ name: '', metric_name: 'temperature', operator: 'gt', threshold: '', upper_threshold: '', severity: 'warning', cooldown_minutes: '15' });
  const [ingestForm, setIngestForm] = useState({ value: '', metric_name: '', recorded_at: '' });
  const [commandForm, setCommandForm] = useState({ command: '', arguments: '' });

  const load = useCallback(async () => {
    setLoading(true);
    const [sum, deviceList, alertList, ruleList, commandList] = await Promise.allSettled([
      apiGet<any>('/private/iot/summary'),
      apiGet<any>('/private/iot/devices', { limit: 200 }),
      apiGet<any>('/private/iot/alerts', { limit: 200 }),
      apiGet<any>('/private/iot/rules', { limit: 200 }),
      apiGet<any>('/private/iot/commands', { limit: 100 }),
    ]);
    if (sum.status === 'fulfilled') setSummary(sum.value);
    if (deviceList.status === 'fulfilled') setDevices(Array.isArray(deviceList.value?.items) ? deviceList.value.items : []);
    if (alertList.status === 'fulfilled') setAlerts(Array.isArray(alertList.value?.items) ? alertList.value.items : []);
    if (ruleList.status === 'fulfilled') setRules(Array.isArray(ruleList.value?.items) ? ruleList.value.items : []);
    if (commandList.status === 'fulfilled') setCommands(Array.isArray(commandList.value?.items) ? commandList.value.items : []);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const runAction = async (action: () => Promise<any>, message: string, after?: () => void) => {
    setBusy(true);
    try {
      const result = await action();
      toast.success(message);
      after?.();
      return result;
    } catch (err) {
      toast.error(apiErrorMessage(err, message));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const openDevice = async (device: Device) => {
    setSelected(device);
    setHealth(null);
    setAnalytics(null);
    setReadings([]);
    const [healthRes, analyticsRes, readingsRes] = await Promise.allSettled([
      apiGet<any>(`/private/iot/devices/${device.id}/health`),
      apiGet<any>(`/private/iot/devices/${device.id}/analytics`, { limit: 300 }),
      apiGet<any>(`/private/iot/devices/${device.id}/telemetry`, { limit: 100 }),
    ]);
    if (healthRes.status === 'fulfilled') setHealth(healthRes.value);
    if (analyticsRes.status === 'fulfilled') setAnalytics(analyticsRes.value);
    if (readingsRes.status === 'fulfilled') setReadings(Array.isArray(readingsRes.value?.items) ? readingsRes.value.items : []);
  };

  const registerDevice = async () => {
    const result = await runAction(
      () => apiPost('/private/iot/devices', deviceForm),
      'Device provisioned',
      () => setDeviceModal(false),
    );
    if (result) {
      setDeviceForm({ serial_number: '', name: '', device_type: 'sensor', location: '', metric_name: 'temperature', unit: 'c' });
      await load();
      await openDevice(result as Device);
    }
  };

  const createRule = async () => {
    await runAction(
      () => apiPost('/private/iot/rules', {
        ...ruleForm,
        threshold: Number(ruleForm.threshold),
        upper_threshold: ruleForm.upper_threshold ? Number(ruleForm.upper_threshold) : null,
        cooldown_minutes: Number(ruleForm.cooldown_minutes),
      }),
      'Alert rule created',
      () => setRuleModal(false),
    );
    await load();
  };

  const ingest = async () => {
    if (!selected) return;
    await runAction(
      () => apiPost(`/private/iot/devices/${selected.id}/telemetry`, {
        readings: [{
          value: Number(ingestForm.value),
          metric_name: ingestForm.metric_name || selected.metric_name,
          recorded_at: ingestForm.recorded_at || undefined,
        }],
      }),
      'Reading ingested',
      () => setIngestModal(false),
    );
    setIngestForm({ value: '', metric_name: '', recorded_at: '' });
    await openDevice(selected);
    await load();
  };

  const sendCommand = async () => {
    if (!selected) return;
    await runAction(
      () => apiPost(`/private/iot/devices/${selected.id}/commands`, {
        command: commandForm.command,
        arguments: commandForm.arguments ? JSON.parse(commandForm.arguments) : {},
      }),
      'Command queued for the device',
      () => setCommandModal(false),
    );
    setCommandForm({ command: '', arguments: '' });
    await load();
  };

  const toggleRule = async (id: string, isActive: boolean) => {
    await runAction(() => apiPatch(`/private/iot/rules/${id}/toggle`, { is_active: isActive }), 'Rule updated');
    await load();
  };

  const updateAlert = async (id: string, action: 'acknowledge' | 'resolve' | 'suppress') => {
    await runAction(() => apiPatch(`/private/iot/alerts/${id}/${action}`, {}), `Alert ${action}d`);
    await load();
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Radio className="h-6 w-6 text-primary-600" />
            <h1 className="text-2xl font-bold text-text">IoT Edge & Telemetry</h1>
          </div>
          <p className="mt-1 max-w-3xl text-sm text-text-muted">
            Provision edge devices, ingest deduplicated sensor readings, detect anomalies, evaluate threshold
            rules with cooldowns, and queue outbound device commands — all tenant isolated.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={() => void load()} disabled={loading}>Refresh</Button>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setDeviceModal(true)}>Provision device</Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Devices', value: summary?.devices ?? 0, icon: Cpu },
          { label: 'Online', value: summary?.online_devices ?? 0, icon: Radio },
          { label: 'Readings', value: summary?.readings ?? 0, icon: Activity },
          { label: 'Open alerts', value: summary?.open_alerts ?? 0, icon: TriangleAlert },
        ].map((card) => (
          <Card key={card.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">{card.label}</span>
              <card.icon className="h-4 w-4 text-text-muted" />
            </div>
            <div className="mt-2 text-2xl font-bold text-text">{card.value}</div>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <Tabs
          tabs={[
            { id: 'devices', label: 'Devices', count: devices.length },
            { id: 'analytics', label: 'Device analytics' },
            { id: 'rules', label: 'Alert rules', count: rules.length },
            { id: 'alerts', label: 'Alerts', count: alerts.length },
            { id: 'commands', label: 'Commands', count: commands.length },
          ]}
          activeTab={tab}
          onChange={setTab}
        />

        {tab === 'devices' && (
          <div className="overflow-x-auto p-4">
            {devices.length === 0 ? (
              <EmptyState title="No devices" description="Provision an edge device to start collecting telemetry." />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-text-muted">
                  <tr><th className="p-2">Device</th><th className="p-2">Type</th><th className="p-2">Status</th><th className="p-2">Metric</th><th className="p-2">Readings</th><th className="p-2">Last seen</th><th className="p-2" /></tr>
                </thead>
                <tbody>
                  {devices.map((device) => (
                    <tr key={device.id} className="border-t border-border-light hover:bg-surface-muted/50">
                      <td className="p-2"><div className="font-semibold">{device.name}</div><div className="text-xs text-text-muted">{device.serial_number}</div></td>
                      <td className="p-2">{device.device_type}</td>
                      <td className="p-2"><Badge variant={device.status === 'online' ? 'success' : device.status === 'offline' ? 'danger' : 'default'}>{device.status}</Badge></td>
                      <td className="p-2">{device.metric_name} <span className="text-text-muted">({device.unit})</span></td>
                      <td className="p-2">{device.reading_count}</td>
                      <td className="p-2 text-xs text-text-muted">{shortDate(device.last_seen_at)}</td>
                      <td className="p-2 text-right"><Button variant="ghost" size="sm" onClick={() => void openDevice(device)}>Open</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'analytics' && (
          <div className="space-y-4 p-4">
            {!selected ? (
              <EmptyState title="Select a device" description="Open a device from the Devices tab to inspect its telemetry." />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border-light p-3">
                  <div>
                    <div className="font-semibold">{selected.name}</div>
                    <div className="text-xs text-text-muted">{selected.serial_number} · {selected.metric_name}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" leftIcon={<Gauge className="h-4 w-4" />} onClick={() => setIngestModal(true)}>Ingest reading</Button>
                    <Button size="sm" variant="outline" leftIcon={<Send className="h-4 w-4" />} onClick={() => setCommandModal(true)}>Queue command</Button>
                  </div>
                </div>
                {health && (
                  <div className="grid gap-3 sm:grid-cols-4">
                    {[
                      { label: 'Health score', value: `${health.score}/100` },
                      { label: 'Band', value: health.band },
                      { label: 'Readings', value: health.readings },
                      { label: 'Anomalies', value: health.anomalies },
                    ].map((item) => (
                      <div key={item.label} className="rounded-md border border-border-light p-3">
                        <div className="text-xs uppercase text-text-muted">{item.label}</div>
                        <div className="mt-1 text-lg font-bold capitalize">{item.value}</div>
                      </div>
                    ))}
                  </div>
                )}
                {analytics?.stats && (
                  <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    {[
                      ['Average', analytics.stats.average], ['Min', analytics.stats.min], ['Max', analytics.stats.max],
                      ['P95', analytics.stats.p95], ['Std dev', analytics.stats.std_dev], ['Trend', analytics.stats.trend],
                    ].map(([label, value]) => (
                      <div key={String(label)} className="rounded-md bg-surface-muted p-3">
                        <div className="text-xs text-text-muted">{label}</div>
                        <div className="text-lg font-semibold">{String(value)}</div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase text-text-muted">
                      <tr><th className="p-2">Value</th><th className="p-2">Metric</th><th className="p-2">Anomaly</th><th className="p-2">Score</th><th className="p-2">Recorded</th></tr>
                    </thead>
                    <tbody>
                      {readings.slice(0, 40).map((reading) => (
                        <tr key={reading.id} className="border-t border-border-light">
                          <td className="p-2 font-semibold">{reading.value}</td>
                          <td className="p-2">{reading.metric_name}</td>
                          <td className="p-2">{reading.is_anomaly ? <Badge variant="danger">anomaly</Badge> : '—'}</td>
                          <td className="p-2">{reading.anomaly_score}</td>
                          <td className="p-2 text-xs text-text-muted">{shortDate(reading.recorded_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'rules' && (
          <div className="space-y-3 p-4">
            <div className="flex justify-end"><Button size="sm" onClick={() => setRuleModal(true)}>New rule</Button></div>
            {rules.length === 0 ? (
              <EmptyState title="No alert rules" description="Create a threshold rule to raise alerts automatically." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-text-muted">
                    <tr><th className="p-2">Name</th><th className="p-2">Condition</th><th className="p-2">Severity</th><th className="p-2">Cooldown</th><th className="p-2">Active</th><th className="p-2" /></tr>
                  </thead>
                  <tbody>
                    {rules.map((rule) => (
                      <tr key={rule.id} className="border-t border-border-light">
                        <td className="p-2 font-semibold">{rule.name}</td>
                        <td className="p-2">{rule.metric_name || 'any'} {rule.operator} {String(rule.threshold)}{rule.upper_threshold != null ? `..${String(rule.upper_threshold)}` : ''}</td>
                        <td className="p-2"><Badge variant={severityVariant(rule.severity)}>{rule.severity}</Badge></td>
                        <td className="p-2">{rule.cooldown_minutes}m</td>
                        <td className="p-2"><Badge variant={rule.is_active ? 'success' : 'default'}>{rule.is_active ? 'yes' : 'no'}</Badge></td>
                        <td className="p-2 text-right">
                          <Button variant="ghost" size="sm" onClick={() => void toggleRule(rule.id, !rule.is_active)}>
                            {rule.is_active ? 'Pause' : 'Activate'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'alerts' && (
          <div className="overflow-x-auto p-4">
            {alerts.length === 0 ? (
              <EmptyState title="No alerts" description="Alerts appear when a device reading breaches an active rule." />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-text-muted">
                  <tr><th className="p-2">Severity</th><th className="p-2">Message</th><th className="p-2">Observed</th><th className="p-2">Status</th><th className="p-2">When</th><th className="p-2" /></tr>
                </thead>
                <tbody>
                  {alerts.map((alert) => (
                    <tr key={alert.id} className="border-t border-border-light">
                      <td className="p-2"><Badge variant={severityVariant(alert.severity)}>{alert.severity}</Badge></td>
                      <td className="p-2">{alert.message}</td>
                      <td className="p-2 font-semibold">{alert.observed_value}</td>
                      <td className="p-2"><Badge variant={alert.status === 'open' ? 'warning' : alert.status === 'resolved' ? 'success' : 'default'}>{alert.status}</Badge></td>
                      <td className="p-2 text-xs text-text-muted">{shortDate(alert.created_at)}</td>
                      <td className="p-2 text-right">
                        {alert.status === 'open' && <Button variant="ghost" size="sm" onClick={() => void updateAlert(alert.id, 'acknowledge')}>Acknowledge</Button>}
                        {(alert.status === 'open' || alert.status === 'acknowledged') && <Button variant="ghost" size="sm" onClick={() => void updateAlert(alert.id, 'resolve')}>Resolve</Button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === 'commands' && (
          <div className="overflow-x-auto p-4">
            {commands.length === 0 ? (
              <EmptyState title="No commands" description="Queue a command against a device to see its delivery lifecycle." />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-text-muted">
                  <tr><th className="p-2">Command</th><th className="p-2">Status</th><th className="p-2">Result</th><th className="p-2">Queued</th></tr>
                </thead>
                <tbody>
                  {commands.map((command) => (
                    <tr key={command.id} className="border-t border-border-light">
                      <td className="p-2 font-mono text-xs">{command.command}</td>
                      <td className="p-2"><Badge variant={command.status === 'delivered' ? 'success' : command.status === 'failed' ? 'danger' : 'default'}>{command.status}</Badge></td>
                      <td className="p-2">{command.result_message || '—'}</td>
                      <td className="p-2 text-xs text-text-muted">{shortDate(command.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </Card>

      <Modal isOpen={deviceModal} onClose={() => setDeviceModal(false)} title="Provision an edge device" size="lg">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Serial number *" value={deviceForm.serial_number} onChange={(e) => setDeviceForm({ ...deviceForm, serial_number: e.target.value })} />
            <Input label="Name *" value={deviceForm.name} onChange={(e) => setDeviceForm({ ...deviceForm, name: e.target.value })} />
            <Select label="Device type" value={deviceForm.device_type} onChange={(e) => setDeviceForm({ ...deviceForm, device_type: e.target.value })} options={DEVICE_TYPES.map((type) => ({ value: type, label: type }))} />
            <Input label="Location" value={deviceForm.location} onChange={(e) => setDeviceForm({ ...deviceForm, location: e.target.value })} />
            <Input label="Primary metric" value={deviceForm.metric_name} onChange={(e) => setDeviceForm({ ...deviceForm, metric_name: e.target.value })} />
            <Input label="Unit" value={deviceForm.unit} onChange={(e) => setDeviceForm({ ...deviceForm, unit: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeviceModal(false)}>Cancel</Button>
            <Button onClick={() => void registerDevice()} isLoading={busy}>Provision</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={ruleModal} onClose={() => setRuleModal(false)} title="Create an alert rule" size="lg">
        <div className="space-y-4">
          <Input label="Rule name *" value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Metric" value={ruleForm.metric_name} onChange={(e) => setRuleForm({ ...ruleForm, metric_name: e.target.value })} />
            <Select label="Operator" value={ruleForm.operator} onChange={(e) => setRuleForm({ ...ruleForm, operator: e.target.value })} options={OPERATORS.map((op) => ({ value: op, label: op }))} />
            <Input label="Threshold *" type="number" value={ruleForm.threshold} onChange={(e) => setRuleForm({ ...ruleForm, threshold: e.target.value })} />
            <Input label="Upper threshold" type="number" value={ruleForm.upper_threshold} onChange={(e) => setRuleForm({ ...ruleForm, upper_threshold: e.target.value })} helperText="Required for between / outside" />
            <Select label="Severity" value={ruleForm.severity} onChange={(e) => setRuleForm({ ...ruleForm, severity: e.target.value })} options={['info', 'warning', 'critical'].map((v) => ({ value: v, label: v }))} />
            <Input label="Cooldown (minutes)" type="number" value={ruleForm.cooldown_minutes} onChange={(e) => setRuleForm({ ...ruleForm, cooldown_minutes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRuleModal(false)}>Cancel</Button>
            <Button onClick={() => void createRule()} isLoading={busy}>Create rule</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={ingestModal} onClose={() => setIngestModal(false)} title="Ingest a sensor reading" size="lg">
        <div className="space-y-4">
          <Input label="Value *" type="number" value={ingestForm.value} onChange={(e) => setIngestForm({ ...ingestForm, value: e.target.value })} />
          <Input label="Metric (blank uses device default)" value={ingestForm.metric_name} onChange={(e) => setIngestForm({ ...ingestForm, metric_name: e.target.value })} />
          <Input label="Recorded at (ISO, optional)" value={ingestForm.recorded_at} onChange={(e) => setIngestForm({ ...ingestForm, recorded_at: e.target.value })} />
          <p className="flex items-center gap-1 text-xs text-text-muted"><SlidersHorizontal className="h-3 w-3" /> Readings are deduplicated by a stable key and evaluated against active rules.</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIngestModal(false)}>Cancel</Button>
            <Button onClick={() => void ingest()} isLoading={busy}>Ingest</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={commandModal} onClose={() => setCommandModal(false)} title="Queue a device command" size="lg">
        <div className="space-y-4">
          <Input label="Command *" value={commandForm.command} onChange={(e) => setCommandForm({ ...commandForm, command: e.target.value })} placeholder="reboot, recalibrate, sample_rate" />
          <Input label="Arguments (JSON)" value={commandForm.arguments} onChange={(e) => setCommandForm({ ...commandForm, arguments: e.target.value })} placeholder='{"interval": 60}' />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCommandModal(false)}>Cancel</Button>
            <Button onClick={() => void sendCommand()} isLoading={busy}>Queue command</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
