'use client';

import { useCallback, useEffect, useState } from 'react';
import api, { apiDelete, apiGet, apiPost } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

const TYPES = [
  ['procurement', 'Procurement'], ['supplier_performance', 'Supplier performance'],
  ['inventory', 'Inventory'], ['financial', 'Financial'],
] as const;
type ReportType = typeof TYPES[number][0];
interface Report {
  id: string; name: string; type: ReportType; status: 'saved' | 'generated';
  parameters: { range?: string; currency?: string }; created_at: string; data?: unknown;
}

export function WorkspaceReports({ range, currency }: { range: string; currency: string }) {
  const role = useAuthStore(state => state.user?.role);
  const canManage = ['owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager'].includes(role || '');
  const [type, setType] = useState<ReportType>('procurement');
  const [reports, setReports] = useState<Report[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Report | null>(null);

  const reload = useCallback(async () => {
    const rows = await apiGet<Report[]>('/private/analytics/reports', { type, summary: true });
    setReports(rows);
  }, [type]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setReports([]);
    setPreview(null);
    setError('');
    apiGet<Report[]>('/private/analytics/reports', { type, summary: true })
      .then(rows => { if (active) setReports(rows); })
      .catch(() => { if (active) setError('Unable to load reports.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [type]);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (err: any) {
      setError(typeof err?.response?.data?.message === 'string'
        ? err.response.data.message : 'Unable to complete the report action.');
    } finally { setBusy(false); }
  };

  const save = () => run(async () => {
    await apiPost('/private/analytics/reports', {
      name: name.trim(), type, parameters: type === 'procurement' ? { range, currency } : {},
    });
    setName('');
    await reload();
  });
  const generate = (id: string) => run(async () => {
    await apiPost(`/private/analytics/reports/${id}/generate`);
    await reload();
  });
  const remove = (id: string) => {
    if (!window.confirm('Delete this report? This cannot be undone.')) return;
    void run(async () => {
      await apiDelete(`/private/analytics/reports/${id}`);
      setPreview(null);
      await reload();
    });
  };
  const download = (report: Report) => run(async () => {
    const response = await api.get(`/private/analytics/reports/${report.id}/export`, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${report.type}-${report.id}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  return <Card className="space-y-4 p-5">
    <div>
      <h3 className="text-lg font-semibold">Workspace reports</h3>
      <p className="text-sm text-text-muted">Save report definitions and generate downloadable snapshots of current workspace data.</p>
    </div>
    <label className="block text-sm font-medium">Report type
      <select value={type} disabled={busy} onChange={event => setType(event.target.value as ReportType)}
        className="ml-2 rounded border border-border px-3 py-2">
        {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {canManage && <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); void save(); }}>
      <input aria-label="Report name" className="rounded border border-border px-3 py-2 text-sm"
        value={name} maxLength={200} onChange={event => setName(event.target.value)} placeholder="Report name" required />
      <Button type="submit" disabled={busy || !name.trim()}>Save definition</Button>
      {type === 'procurement' && <span className="self-center text-xs text-text-muted">Uses {range} · {currency}</span>}
    </form>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {loading ? <p>Loading reports…</p> : reports.length === 0 ? <p className="text-sm text-text-muted">No reports of this type yet.</p> :
      <ul className="divide-y divide-border">{reports.map(report => <li key={report.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><p className="font-medium">{report.name}</p>
          <p className="text-xs text-text-muted">{report.status} · {new Date(report.created_at).toLocaleString()}
            {report.type === 'procurement' && ` · ${report.parameters?.range || 'all'} · ${report.parameters?.currency || 'INR'}`}</p></div>
        <div className="flex flex-wrap gap-2">
          {report.status === 'saved' && canManage && <Button variant="outline" disabled={busy} onClick={() => void generate(report.id)}>Generate</Button>}
          {report.status === 'generated' && <>
            <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
              setPreview(await apiGet<Report>(`/private/analytics/reports/${report.id}`));
            })}>Preview</Button>
            <Button variant="outline" disabled={busy} onClick={() => void download(report)}>Download CSV</Button>
          </>}
          {canManage && <Button variant="outline" disabled={busy} onClick={() => remove(report.id)}>Delete</Button>}
        </div>
      </li>)}</ul>}
    {preview && <section className="space-y-2">
      <div className="flex justify-between"><h4 className="font-semibold">{preview.name} snapshot</h4>
        <Button variant="outline" onClick={() => setPreview(null)}>Close</Button></div>
      <pre className="max-h-96 overflow-auto rounded bg-slate-50 p-3 text-xs">{JSON.stringify(preview.data, null, 2)}</pre>
    </section>}
  </Card>;
}
