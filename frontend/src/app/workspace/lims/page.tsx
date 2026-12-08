'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  Beaker,
  Calendar,
  CheckCircle2,
  ClipboardList,
  FileText,
  Microscope,
  Plus,
  RefreshCw,
  Settings,
  Target,
  Users,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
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

type Tab =
  | 'overview'
  | 'samples'
  | 'tests'
  | 'instruments'
  | 'certificates'
  | 'events';

type Action =
  | 'sample'
  | 'sample_status'
  | 'test'
  | 'test_result'
  | 'test_status'
  | 'instrument'
  | 'instrument_calibrate'
  | 'certificate';

const SAMPLE_STATUSES = ['received', 'in_progress', 'completed', 'rejected', 'cancelled'];
const TEST_STATUSES = ['pending', 'in_progress', 'passed', 'failed', 'flagged', 'cancelled'];
const INSTRUMENT_STATUSES = ['active', 'maintenance', 'calibration', 'out_of_service'];
const QC_RESULTS = ['pass', 'fail', 'warning'];

const today = () => new Date().toISOString().slice(0, 10);
const now = () => new Date().toISOString().slice(0, 16);

const num = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const tone = (status: string): any => {
  if (['active', 'completed', 'passed', 'received', 'valid', 'scheduled'].includes(status)) return 'default';
  if (['draft', 'in_progress', 'pending', 'normal', 'received'].includes(status)) return 'secondary';
  if (['on_hold', 'offer', 'expiring', 'high', 'flagged', 'warning'].includes(status)) return 'outline';
  if (['closed', 'cancelled', 'rejected', 'withdrawn', 'blacklisted', 'expired', 'declined', 'failed', 'overdue'].includes(status)) return 'destructive';
  return 'outline';
};

interface Form {
  [key: string]: string;
}

const emptyForm = (): Form => ({
  code: '',
  title: '',
  source: '',
  matrix: '',
  collected_at: today(),
  status: 'received',
  priority: 'normal',
  instrument_id: '',
  technician: '',
  due_date: today(),
  notes: '',
  sample_id: '',
  name: '',
  method: '',
  target_value: '',
  lower_limit: '',
  upper_limit: '',
  units: '',
  measured_value: '',
  test_status: 'pending',
  qc_result: '',
  tested_by: '',
  test_notes: '',
  instrument_code: '',
  instrument_name: '',
  manufacturer: '',
  model: '',
  serial_number: '',
  instrument_status: 'active',
  last_calibrated: today(),
  calibration_interval_days: '365',
  instrument_notes: '',
  cert_sample_id: '',
  issued_by: '',
  summary: '',
  cert_notes: '',
  action_status: '',
  action_notes: '',
  action_measured_value: '',
  action_qc_result: '',
});

export default function LimsPage() {
  const [stats, setStats] = useState<any>(null);
  const [samples, setSamples] = useState<any[]>([]);
  const [tests, setTests] = useState<any[]>([]);
  const [instruments, setInstruments] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState<Action | null>(null);
  const [targetId, setTargetId] = useState('');
  const [form, setForm] = useState<Form>(emptyForm());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, s, t, i, c, e] = await Promise.all([
        apiGet<any>('/private/lims/dashboard'),
        apiGet<any>('/private/lims/samples'),
        apiGet<any>('/private/lims/tests'),
        apiGet<any>('/private/lims/instruments'),
        apiGet<any>('/private/lims/certificates'),
        apiGet<any>('/private/lims/events'),
      ]);
      setStats(d);
      setSamples(s?.items || []);
      setTests(t?.items || []);
      setInstruments(i?.items || []);
      setCertificates(c?.items || []);
      setEvents(e?.items || []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load LIMS data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const open = async (next: Action | null, id = '') => {
    setAction(next);
    setTargetId(id);
    setForm(emptyForm());
    setSaving(false);
  };

  const renderFields = (
    fields: Array<{ label: string; key: string; type?: string; options?: string[] }>,
  ) =>
    fields.map((f) => {
      if (f.type === 'select') {
        return (
          <Select
            key={f.key}
            label={f.label}
            value={form[f.key] ?? ''}
            onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
          >
            <option value="">Select {f.label}</option>
            {(f.options ?? []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </Select>
        );
      }
      if (f.type === 'textarea') {
        return (
          <Textarea
            key={f.key}
            label={f.label}
            value={form[f.key] ?? ''}
            onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
          />
        );
      }
      return (
        <Input
          key={f.key}
          label={f.label}
          type={f.type ?? 'text'}
          value={form[f.key] ?? ''}
          onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
        />
      );
    });

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      switch (action) {
        case 'sample':
          await apiPost('/private/lims/samples', {
            code: form.code,
            title: form.title,
            source: form.source || undefined,
            matrix: form.matrix || undefined,
            collected_at: form.collected_at || undefined,
            status: form.status,
            priority: form.priority,
            instrument_id: form.instrument_id || undefined,
            technician: form.technician || undefined,
            due_date: form.due_date || undefined,
            notes: form.notes || undefined,
          });
          break;
        case 'sample_status':
          await apiPost(`/private/lims/samples/${targetId}/status`, {
            status: form.action_status,
          });
          break;
        case 'test':
          await apiPost('/private/lims/tests', {
            sample_id: form.sample_id,
            name: form.name,
            method: form.method || undefined,
            target_value: form.target_value ? Number(form.target_value) : undefined,
            lower_limit: form.lower_limit ? Number(form.lower_limit) : undefined,
            upper_limit: form.upper_limit ? Number(form.upper_limit) : undefined,
            units: form.units || undefined,
            measured_value: form.measured_value ? Number(form.measured_value) : undefined,
            status: form.test_status,
            qc_result: form.qc_result || undefined,
            tested_by: form.tested_by || undefined,
            notes: form.test_notes || undefined,
          });
          break;
        case 'test_result':
          await apiPost(`/private/lims/tests/${targetId}/result`, {
            measured_value: Number(form.action_measured_value),
            qc_result: form.action_qc_result || undefined,
            notes: form.action_notes || undefined,
            tested_by: form.tested_by || undefined,
          });
          break;
        case 'test_status':
          await apiPost(`/private/lims/tests/${targetId}/status`, {
            status: form.action_status,
          });
          break;
        case 'instrument':
          await apiPost('/private/lims/instruments', {
            code: form.instrument_code,
            name: form.instrument_name,
            manufacturer: form.manufacturer || undefined,
            model: form.model || undefined,
            serial_number: form.serial_number || undefined,
            status: form.instrument_status,
            last_calibrated: form.last_calibrated || undefined,
            calibration_interval_days: Number(form.calibration_interval_days),
            notes: form.instrument_notes || undefined,
          });
          break;
        case 'instrument_calibrate':
          await apiPost(`/private/lims/instruments/${targetId}/calibrate`, {
            last_calibrated: form.last_calibrated || undefined,
            calibration_interval_days: form.calibration_interval_days ? Number(form.calibration_interval_days) : undefined,
          });
          break;
        case 'certificate':
          await apiPost('/private/lims/certificates', {
            sample_id: form.cert_sample_id,
            issued_by: form.issued_by || undefined,
            summary: form.summary || undefined,
            notes: form.cert_notes || undefined,
          });
          break;
      }
      toast.success('Saved');
      setAction(null);
      void load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to save'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <Toaster />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-8 w-64" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lims-surface">
      <Toaster />
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Laboratory (LIMS)</h1>
          <p className="text-muted-foreground">Samples, tests, instruments, calibration and certificates of analysis.</p>
        </div>
        <Button onClick={() => open('sample')} className="ml-auto">
          <Plus size={18} strokeWidth={2.5} /> New Sample
        </Button>
      </div>

      <div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Total Samples</div>
          <div className="text-2xl font-bold">{stats?.samples?.total ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Completed</div>
          <div className="text-2xl font-bold text-green-600">{stats?.samples?.completed ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Tests Passed</div>
          <div className="text-2xl font-bold text-green-600">{stats?.tests?.passed ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">Instruments Due</div>
          <div className="text-2xl font-bold text-red-600">{stats?.instruments?.calibration_due ?? 0}</div>
        </Card>
      </div>

      <div className="mt-6 flex gap-2">
        {(['overview', 'samples', 'tests', 'instruments', 'certificates', 'events'] as Tab[]).map((t) => (
          <Button key={t} variant={tab === t ? 'default' : 'outline'} size="sm" onClick={() => setTab(t)}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </Button>
        ))}
      </div>

      {tab === 'overview' && (
        <section className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader>Sample Status Breakdown</CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span>Received</span><span>{stats?.samples?.received ?? 0}</span></div>
                <div className="flex justify-between"><span>In Progress</span><span>{stats?.samples?.in_progress ?? 0}</span></div>
                <div className="flex justify-between"><span>Completed</span><span>{stats?.samples?.completed ?? 0}</span></div>
                <div className="flex justify-between"><span>Rejected</span><span>{stats?.samples?.rejected ?? 0}</span></div>
                <div className="flex justify-between"><span>Cancelled</span><span>{stats?.samples?.cancelled ?? 0}</span></div>
                <div className="flex justify-between"><span>Completion Rate</span><span>{stats?.samples?.completion_pct ?? 0}%</span></div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>Test Status Breakdown</CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span>Total Tests</span><span>{stats?.tests?.total ?? 0}</span></div>
                <div className="flex justify-between"><span>Pending</span><span>{stats?.tests?.pending ?? 0}</span></div>
                <div className="flex justify-between"><span>Passed</span><span className="text-green-600">{stats?.tests?.passed ?? 0}</span></div>
                <div className="flex justify-between"><span>Failed</span><span className="text-red-600">{stats?.tests?.failed ?? 0}</span></div>
                <div className="flex justify-between"><span>Flagged</span><span className="text-amber-600">{stats?.tests?.flagged ?? 0}</span></div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>Instrument Status</CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span>Total</span><span>{stats?.instruments?.total ?? 0}</span></div>
                <div className="flex justify-between"><span>Active</span><span>{stats?.instruments?.active ?? 0}</span></div>
                <div className="flex justify-between"><span>Maintenance</span><span>{stats?.instruments?.maintenance ?? 0}</span></div>
                <div className="flex justify-between"><span>Calibration Due</span><span className="text-red-600">{stats?.instruments?.calibration_due ?? 0}</span></div>
                <div className="flex justify-between"><span>Certificates Issued</span><span>{stats?.certificates ?? 0}</span></div>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {tab === 'samples' && (
        <section className="mt-6">
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="text-left p-3">Code</th>
                      <th className="text-left p-3">Title</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-left p-3">Priority</th>
                      <th className="text-left p-3">Due Date</th>
                      <th className="text-right p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {samples.length === 0 ? (
                      <tr><td colSpan={6} className="p-4 text-center text-muted-foreground">No samples</td></tr>
                    ) : (
                      samples.map((s: any) => (
                        <tr key={s.id} className="border-b">
                          <td className="p-3 font-mono">{s.code}</td>
                          <td className="p-3">{s.title}</td>
                          <td className="p-3"><Badge variant={tone(s.status)}>{s.status}</Badge></td>
                          <td className="p-3"><Badge variant={tone(s.priority)}>{s.priority}</Badge></td>
                          <td className="p-3 text-muted-foreground">{s.dueDate ? s.dueDate.slice(0,10) : '—'}</td>
                          <td className="text-right p-3">
                            <Button variant="ghost" size="sm" onClick={() => open('sample_status', s.id)}>Status</Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {tab === 'tests' && (
        <section className="mt-6">
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="text-left p-3">Sample</th>
                      <th className="text-left p-3">Test</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-left p-3">QC</th>
                      <th className="text-right p-3">Measured</th>
                      <th className="text-right p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tests.length === 0 ? (
                      <tr><td colSpan={6} className="p-4 text-center text-muted-foreground">No tests</td></tr>
                    ) : (
                      tests.map((t: any) => (
                        <tr key={t.id} className="border-b">
                          <td className="p-3 font-mono">{t.sample_id?.slice(0,8)}</td>
                          <td className="p-3">{t.name}</td>
                          <td className="p-3"><Badge variant={tone(t.status)}>{t.status}</Badge></td>
                          <td className="p-3">{t.qc_result ? <Badge variant={t.qc_result === 'fail' ? 'destructive' : t.qc_result === 'warning' ? 'outline' : 'default'}>{t.qc_result}</Badge> : '—'}</td>
                          <td className="text-right p-3">{t.measured_value ?? '—'}</td>
                          <td className="text-right p-3">
                            {['pending', 'in_progress'].includes(t.status) && (
                              <>
                                <Button variant="ghost" size="sm" onClick={() => open('test_result', t.id)}>Record Result</Button>
                                <Button variant="ghost" size="sm" onClick={() => open('test_status', t.id)}>Status</Button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {tab === 'instruments' && (
        <section className="mt-6">
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="text-left p-3">Code</th>
                      <th className="text-left p-3">Name</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-left p-3">Last Calibrated</th>
                      <th className="text-left p-3">Interval (days)</th>
                      <th className="text-right p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {instruments.length === 0 ? (
                      <tr><td colSpan={6} className="p-4 text-center text-muted-foreground">No instruments</td></tr>
                    ) : (
                      instruments.map((i: any) => (
                        <tr key={i.id} className="border-b">
                          <td className="p-3 font-mono">{i.code}</td>
                          <td className="p-3">{i.name}</td>
                          <td className="p-3"><Badge variant={tone(i.status)}>{i.status}</Badge></td>
                          <td className="p-3 text-muted-foreground">{i.last_calibrated ? i.last_calibrated.slice(0,10) : '—'}</td>
                          <td className="p-3">{i.calibration_interval_days}</td>
                          <td className="text-right p-3">
                            <Button variant="ghost" size="sm" onClick={() => open('instrument_calibrate', i.id)}>Calibrate</Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {tab === 'certificates' && (
        <section className="mt-6">
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="text-left p-3">Certificate No.</th>
                      <th className="text-left p-3">Sample</th>
                      <th className="text-left p-3">Issued</th>
                      <th className="text-left p-3">Issued By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {certificates.length === 0 ? (
                      <tr><td colSpan={4} className="p-4 text-center text-muted-foreground">No certificates</td></tr>
                    ) : (
                      certificates.map((c: any) => (
                        <tr key={c.id} className="border-b">
                          <td className="p-3 font-mono">{c.certificate_number}</td>
                          <td className="p-3 font-mono">{c.sample_id?.slice(0,8)}</td>
                          <td className="p-3">{c.issued_at?.slice(0,10)}</td>
                          <td className="p-3 text-muted-foreground">{c.issued_by || '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      <Modal open={action !== null} onOpenChange={() => void open(null)}>
        <ModalTrigger asChild>
          <Button variant="outline" disabled>{action ? `Save ${action.replace('_', ' ')}` : ''}</Button>
        </ModalTrigger>
        <ModalContent>
          <ModalHeader>{action ? action.replace(/_/g, ' ') : ''}</ModalHeader>
          <ModalContentBody>
            <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
              <div className="space-y-3 p-4">
                {action === 'sample' && renderFields([
                  { label: 'Code', key: 'code' },
                  { label: 'Title', key: 'title' },
                  { label: 'Source', key: 'source' },
                  { label: 'Matrix', key: 'matrix' },
                  { label: 'Collected At', key: 'collected_at', type: 'date' },
                  { label: 'Status', key: 'status', type: 'select', options: SAMPLE_STATUSES },
                  { label: 'Priority', key: 'priority', type: 'select', options: ['low','normal','high','urgent'] },
                  { label: 'Instrument ID', key: 'instrument_id' },
                  { label: 'Technician', key: 'technician' },
                  { label: 'Due Date', key: 'due_date', type: 'date' },
                  { label: 'Notes', key: 'notes', type: 'textarea' },
                ])}
                {action === 'test' && renderFields([
                  { label: 'Sample ID', key: 'sample_id' },
                  { label: 'Test Name', key: 'name' },
                  { label: 'Method', key: 'method' },
                  { label: 'Target Value', key: 'target_value', type: 'number' },
                  { label: 'Lower Limit', key: 'lower_limit', type: 'number' },
                  { label: 'Upper Limit', key: 'upper_limit', type: 'number' },
                  { label: 'Units', key: 'units' },
                  { label: 'Measured Value', key: 'measured_value', type: 'number' },
                  { label: 'Status', key: 'test_status', type: 'select', options: TEST_STATUSES },
                  { label: 'QC Result', key: 'qc_result', type: 'select', options: QC_RESULTS },
                  { label: 'Tested By', key: 'tested_by' },
                  { label: 'Notes', key: 'test_notes', type: 'textarea' },
                ])}
                {action === 'test_result' && renderFields([
                  { label: 'Measured Value', key: 'action_measured_value', type: 'number' },
                  { label: 'QC Result', key: 'action_qc_result', type: 'select', options: QC_RESULTS },
                  { label: 'Tested By', key: 'tested_by' },
                  { label: 'Notes', key: 'action_notes', type: 'textarea' },
                ])}
                {action === 'instrument' && renderFields([
                  { label: 'Code', key: 'instrument_code' },
                  { label: 'Name', key: 'instrument_name' },
                  { label: 'Manufacturer', key: 'manufacturer' },
                  { label: 'Model', key: 'model' },
                  { label: 'Serial Number', key: 'serial_number' },
                  { label: 'Status', key: 'instrument_status', type: 'select', options: INSTRUMENT_STATUSES },
                  { label: 'Last Calibrated', key: 'last_calibrated', type: 'date' },
                  { label: 'Calibration Interval (days)', key: 'calibration_interval_days', type: 'number' },
                  { label: 'Notes', key: 'instrument_notes', type: 'textarea' },
                ])}
                {action === 'instrument_calibrate' && renderFields([
                  { label: 'Last Calibrated', key: 'last_calibrated', type: 'date' },
                  { label: 'Calibration Interval (days)', key: 'calibration_interval_days', type: 'number' },
                ])}
                {action === 'certificate' && renderFields([
                  { label: 'Sample ID', key: 'cert_sample_id' },
                  { label: 'Issued By', key: 'issued_by' },
                  { label: 'Summary', key: 'summary', type: 'textarea' },
                  { label: 'Notes', key: 'cert_notes', type: 'textarea' },
                ])}
                {(['sample_status','test_status'] as Action[]).includes(action as Action) && renderFields([
                  { label: 'Status', key: 'action_status' },
                  { label: 'Notes', key: 'action_notes', type: 'textarea' },
                ])}
              </div>
              <div className="flex justify-end gap-2 mt-4">
                <Button type="button" variant="outline" onClick={() => open(null)}>Cancel</Button>
                <Button type="submit" disabled={saving}>Save</Button>
              </div>
            </form>
          </ModalContentBody>
        </ModalContent>
      </Modal>

      <style>{`
        .lims-surface table th { background: #f8fafc; }
      `}</style>
    </div>
  );
}

function CardHeader(props: { children: React.ReactNode }) {
  return <div className="px-4 py-3 font-semibold border-b">{props.children}</div>;
}
function CardContent(props: { children: React.ReactNode; className?: string }) {
  return <div className={['p-4', props.className].filter(Boolean).join(' ')}>{props.children}</div>;
}
function ModalTrigger(props: { asChild: boolean; children: React.ReactNode }) {
  return <>{props.children}</>;
}
function ModalContent(props: { children: React.ReactNode }) {
  return <div className="p-4">{props.children}</div>;
}
function ModalHeader(props: { children: React.ReactNode }) {
  return <div className="text-lg font-semibold mb-3">{props.children}</div>;
}
function ModalContentBody(props: { children: React.ReactNode }) {
  return <div>{props.children}</div>;
}