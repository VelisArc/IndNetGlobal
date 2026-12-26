'use client';

import { useCallback, useEffect, useState } from 'react';
import api, { apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

interface Report {
  id: string;
  name: string;
  type: string;
  status: string;
  parameters: { range?: string; currency?: string };
  created_at: string;
}

export function ProcurementReports({ range, currency }: { range: string; currency: string }) {
  const [reports, setReports] = useState<Report[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    const rows = await apiGet<Report[]>('/private/analytics/reports', { type: 'procurement' });
    setReports(rows);
  }, []);

  useEffect(() => {
    reload().catch(() => setError('Unable to load saved reports.'));
  }, [reload]);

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
      name: name.trim(), type: 'procurement', parameters: { range, currency },
    });
    setName('');
    await reload();
  });

  const generate = (id: string) => run(async () => {
    await apiPost(`/private/analytics/reports/${id}/generate`);
    await reload();
  });

  const download = (report: Report) => run(async () => {
    const response = await api.get(`/private/analytics/reports/${report.id}/export`, { responseType: 'blob' });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = `procurement-${report.id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  });

  return (
    <Card className="space-y-4 p-5">
      <div>
        <h3 className="text-lg font-semibold">Procurement reports</h3>
        <p className="text-sm text-text-muted">Save the selected range and currency as a report definition. Generated snapshots retain the values at generation time.</p>
      </div>
      <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); void save(); }}>
        <input aria-label="Report name" className="rounded-lg border border-border px-3 py-2 text-sm"
          value={name} maxLength={200} onChange={event => setName(event.target.value)} placeholder="Report name" required />
        <Button type="submit" disabled={busy || !name.trim()}>Save definition</Button>
      </form>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {reports.length === 0 && <p className="text-sm text-text-muted">No saved reports yet.</p>}
      <ul className="divide-y divide-border">
        {reports.map(report => (
          <li key={report.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="font-medium">{report.name}</p>
              <p className="text-xs text-text-muted">{report.status} · {report.parameters?.currency || 'INR'} · {report.parameters?.range || 'all'} · {new Date(report.created_at).toLocaleString()}</p>
            </div>
            {report.status === 'saved'
              ? <Button variant="outline" disabled={busy} onClick={() => generate(report.id)}>Generate snapshot</Button>
              : <Button variant="outline" disabled={busy} onClick={() => download(report)}>Download CSV</Button>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
