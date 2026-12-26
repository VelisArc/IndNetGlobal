'use client';

import { useState } from 'react';
import api, { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

type Check = { verified: boolean; baseline_created: boolean; checksum_version: number | null; full_field_coverage: boolean; authentication_status?: 'unsigned' | 'valid' | 'invalid' | 'key_unavailable' | null; total_logs: number; checksum: string | null; checkpoint_at?: string; evidence?: Record<string, unknown> };
type Report = { total_actions: number; unique_actors: number; unique_resources: number; actions_by_domain: Record<string, number> };
type CheckpointPage = {
  items: { id: string; range_start: string | null; range_end: string; created_at: string; checksum_version: number; total_logs: number }[];
  page: number; totalPages: number; total: number;
};

export function AuditEvidence() {
  const { user } = useAuthStore();
  const admin = !!user && ['owner', 'super_admin', 'workspace_owner', 'org_admin'].includes(user.role);
  const [start, setStart] = useState(''); const [end, setEnd] = useState('');
  const [check, setCheck] = useState<Check | null>(null); const [report, setReport] = useState<Report | null>(null);
  const [history, setHistory] = useState<CheckpointPage | null>(null);
  const [verifiedId, setVerifiedId] = useState('');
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
  async function loadHistory(page: number) {
    setHistory(await apiGet<CheckpointPage>('/private/audit/checkpoints', { page, limit: 20 }));
  }
  function downloadEvidence() {
    if (!check?.evidence) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(check.evidence, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'audit-checkpoint-' + verifiedId + '.json';
    document.body.appendChild(link); link.click(); link.remove();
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
        <Button variant="outline" disabled={busy} onClick={() => void run(async () => { setVerifiedId(''); setCheck(await apiGet<Check>('/private/audit/verify-immutability')); })}>Verify latest checkpoint</Button>
        <Button variant="outline" disabled={busy} onClick={() => void run(() => loadHistory(1))}>Checkpoint history</Button>
        <Button variant="outline" disabled={busy} onClick={() => { if (window.confirm('Create a new checkpoint for the selected date range? The previous checkpoint will be verified first.')) void run(async () => { setVerifiedId(''); setCheck(await apiPost<Check>('/private/audit/checkpoints?' + new URLSearchParams(dates()).toString())); }); }}>Create checkpoint</Button></>}
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {check && <p role="status" className="text-sm">{check.checksum_version === null ? 'No checkpoint exists yet.' :
      (check.verified ? 'Verified' : 'Verification failed') + ' · version ' + check.checksum_version + ' · ' + check.total_logs + ' records' +
      (check.full_field_coverage ? '' : ' · legacy coverage') +
      (check.authentication_status === 'valid' ? ' · authenticated' :
        check.authentication_status === 'invalid' ? ' · signature invalid' :
        check.authentication_status === 'key_unavailable' ? ' · signing key unavailable' : ' · unsigned')} {check.checkpoint_at && '· through ' + new Date(check.checkpoint_at).toLocaleString()} {verifiedId && '· ' + verifiedId}</p>}
    {check?.evidence && <Button variant="outline" onClick={downloadEvidence}>Download checkpoint evidence</Button>}
    {history && <div className="space-y-2 text-sm">
      <p>{history.total} checkpoints · page {history.page} of {history.totalPages}</p>
      {history.items.map(item => <div key={item.id} className="flex flex-wrap items-center gap-2">
        <span>{new Date(item.created_at).toLocaleString()} · {item.range_start ? new Date(item.range_start).toLocaleString() : 'Beginning'} – {new Date(item.range_end).toLocaleString()} · v{item.checksum_version} · {item.total_logs} records</span>
        <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
          setCheck(await apiGet<Check>('/private/audit/checkpoints/' + item.id + '/verify')); setVerifiedId(item.id);
        })}>Verify</Button>
      </div>)}
      <div className="flex gap-2">
        <Button variant="outline" disabled={busy || history.page <= 1} onClick={() => void run(() => loadHistory(history.page - 1))}>Previous</Button>
        <Button variant="outline" disabled={busy || history.page >= history.totalPages} onClick={() => void run(() => loadHistory(history.page + 1))}>Next</Button>
      </div>
    </div>}
    {report && <div className="text-sm"><p>{report.total_actions} actions · {report.unique_actors} actors · {report.unique_resources} resources</p>
      <ul className="list-inside list-disc">{Object.entries(report.actions_by_domain).map(([name, count]) => <li key={name}>{name}: {count}</li>)}</ul></div>}
  </Card>;
}
