'use client';

import { useState } from 'react';
import api, { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

type Check = { verified: boolean; baseline_created: boolean; checksum_version: number | null; full_field_coverage: boolean; total_logs: number; checksum: string | null; checkpoint_at?: string };
type Report = { total_actions: number; unique_actors: number; unique_resources: number; actions_by_domain: Record<string, number> };

export function AuditEvidence() {
  const { user } = useAuthStore();
  const admin = !!user && ['owner', 'super_admin', 'workspace_owner', 'org_admin'].includes(user.role);
  const [start, setStart] = useState(''); const [end, setEnd] = useState('');
  const [check, setCheck] = useState<Check | null>(null); const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const dates = () => {
    const params: Record<string, string> = {};
    if (start) params.start_date = new Date(start).toISOString();
    if (end) params.end_date = new Date(end).toISOString();
    if (start && end && new Date(start) > new Date(end)) throw new Error('Start must precede end');
    return params;
  };
  async function run(action: () => Promise<void>) {
    setBusy(true); setError('');
    try { await action(); } catch (e) { setError(apiErrorMessage(e, 'Could not complete audit action')); }
    finally { setBusy(false); }
  }
  async function download() {
    const response = await api.get('/private/audit/export', { params: dates(), responseType: 'blob', timeout: 0 });
    const url = URL.createObjectURL(response.data); const link = document.createElement('a');
    link.href = url; link.download = 'audit-logs.csv'; document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <Card className="space-y-3">
    <h3 className="font-semibold">Audit evidence</h3>
    <div className="grid gap-3 sm:grid-cols-2">
      <Input label="Start (optional)" type="datetime-local" value={start} onChange={e => setStart(e.target.value)} />
      <Input label="End (optional)" type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} />
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={busy} onClick={() => void run(async () => setReport(await apiGet<Report>('/private/audit/report', dates())))}>Generate report</Button>
      {admin && <><Button variant="outline" disabled={busy} onClick={() => void run(download)}>Export CSV</Button>
        <Button variant="outline" disabled={busy} onClick={() => void run(async () => setCheck(await apiGet<Check>('/private/audit/verify-immutability')))}>Verify latest checkpoint</Button>
        <Button variant="outline" disabled={busy} onClick={() => { if (window.confirm('Create a new checkpoint for the selected date range? The previous checkpoint will be verified first.')) void run(async () => setCheck(await apiPost<Check>('/private/audit/checkpoints?' + new URLSearchParams(dates()).toString()))); }}>Create checkpoint</Button></>}
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {check && <p role="status" className="text-sm">{check.checksum_version === null ? 'No checkpoint exists yet.' :
      (check.verified ? 'Verified' : 'Verification failed') + ' · version ' + check.checksum_version + ' · ' + check.total_logs + ' records' +
      (check.full_field_coverage ? '' : ' · legacy coverage')} {check.checkpoint_at && '· through ' + new Date(check.checkpoint_at).toLocaleString()}</p>}
    {report && <div className="text-sm"><p>{report.total_actions} actions · {report.unique_actors} actors · {report.unique_resources} resources</p>
      <ul className="list-inside list-disc">{Object.entries(report.actions_by_domain).map(([name, count]) => <li key={name}>{name}: {count}</li>)}</ul></div>}
  </Card>;
}
