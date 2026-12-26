'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiGet, apiPatch, apiPost } from '@/lib/api';

type Frequency = 'daily' | 'weekly' | 'monthly';
type Definition = { id: string; name: string; status: string };
type Schedule = {
  id: string; frequency: Frequency; next_due_at: string; enabled: boolean; version: number;
  failure_count: number; last_error: string | null;
};
type Run = { id: string; scheduled_at: string; snapshot_id: string; skipped: number };
type SchedulePage = { items: Schedule[]; total_pages: number };
type History = { items: Run[]; page: number; total_pages: number };
const BASE = '/private/analytics/report-schedules';

function localTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function ReportSchedulePanel({ definitions, openSnapshot }: {
  definitions: Definition[]; openSnapshot: (id: string) => void;
}) {
  const [definition, setDefinition] = useState('');
  const [rows, setRows] = useState<Schedule[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [frequency, setFrequency] = useState<Frequency>('weekly');
  const [next, setNext] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const [history, setHistory] = useState<{ id: string; data: History } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<{ payload: string; id: string } | null>(null);
  const reloadSeq = useRef(0);
  const validDefinition = definitions.some(d => d.id === definition && d.status === 'saved');

  useEffect(() => {
    setNext((prev) => prev || localTime(new Date(Date.now() + 3600000)));
  }, []);

  const reload = useCallback(async () => {
    if (!definition) return;
    const seq = ++reloadSeq.current;
    const data = await apiGet<SchedulePage>(BASE, { definition_id: definition, page, limit: 25 });
    if (seq !== reloadSeq.current) return;
    setRows(data.items);
    setTotalPages(data.total_pages);
  }, [definition, page]);

  useEffect(() => {
    let active = true;
    reloadSeq.current += 1;
    setRows([]); setEditing(null); setHistory(null); setError('');
    request.current = null;
    if (validDefinition) {
      apiGet<SchedulePage>(BASE, { definition_id: definition, page, limit: 25 })
        .then(data => { if (active) { setRows(data.items); setTotalPages(data.total_pages); } })
        .catch(() => { if (active) setError('Could not load report schedules.'); });
    }
    return () => { active = false; reloadSeq.current += 1; };
  }, [definition, validDefinition, page]);

  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError('');
    try { await action(); }
    catch (err: any) { setError(typeof err?.response?.data?.message === 'string'
      ? err.response.data.message : 'Could not complete the schedule action.'); }
    finally { setBusy(false); }
  }

  function reset() {
    setEditing(null); setFrequency('weekly'); setEnabled(true);
    setNext(localTime(new Date(Date.now() + 3600000))); request.current = null;
  }

  function edit(row: Schedule) {
    setEditing(row); setFrequency(row.frequency); setEnabled(row.enabled);
    setNext(localTime(new Date(row.next_due_at)));
  }

  async function save() {
    await act(async () => {
      const date = new Date(next);
      if (!Number.isFinite(date.getTime())) throw new Error('Invalid date');
      const payload = { frequency, next_due_at: date.toISOString(), enabled };
      if (editing) await apiPatch(BASE + '/' + editing.id, { ...payload, version: editing.version });
      else {
        const key = JSON.stringify([definition, payload]);
        if (request.current?.payload !== key) request.current = { payload: key, id: crypto.randomUUID() };
        await apiPost(BASE, { ...payload, definition_id: definition, request_id: request.current.id });
      }
      reset();
      if (!editing && page !== 1) setPage(1);
      else await reload();
    });
  }

  async function showHistory(id: string, page = 1) {
    await act(async () => {
      const data = await apiGet<History>(BASE + '/' + id + '/history', { page, limit: 25 });
      setHistory({ id, data });
    });
  }

  async function archive(row: Schedule) {
    if (!window.confirm('Archive this schedule? Existing snapshots will remain available.')) return;
    await act(async () => {
      await apiPost(BASE + '/' + row.id + '/archive', { version: row.version });
      if (editing?.id === row.id) reset();
      setHistory(null); await reload();
    });
  }

  return <section className="space-y-3 border-t border-slate-200 p-5">
    <h3 className="text-sm font-bold text-slate-900">Scheduled snapshots</h3>
    <p className="text-xs text-slate-600">Generate recurring snapshots and notify the schedule owner according to their preferences.</p>
    <label className="block text-xs font-semibold">Report definition
      <select className="mt-1 block w-full rounded border border-slate-300 p-2" value={validDefinition ? definition : ''}
        disabled={busy} onChange={e => { reset(); setPage(1); setDefinition(e.target.value); }}>
        <option value="">Choose a saved definition</option>
        {definitions.filter(d => d.status === 'saved').map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
    </label>
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    {validDefinition && <>
      <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); void save(); }}>
        <label className="text-xs font-semibold">Frequency
          <select className="mt-1 block rounded border p-2" value={frequency}
            onChange={e => setFrequency(e.target.value as Frequency)}>
            <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
          </select>
        </label>
        <label className="text-xs font-semibold">Next run (local time)
          <input required type="datetime-local" className="mt-1 block rounded border p-2"
            value={next} onChange={e => setNext(e.target.value)} />
        </label>
        <label className="text-xs"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> Enabled</label>
        <button disabled={busy} className="rounded bg-slate-900 px-3 py-2 text-xs text-white">{editing ? 'Update schedule' : 'Create schedule'}</button>
        {editing && <button type="button" onClick={reset} className="text-xs underline">Cancel edit</button>}
      </form>
      <ul className="divide-y rounded border">
        {rows.map(row => <li key={row.id} className="flex flex-wrap items-center gap-3 p-3 text-xs">
          <span className="grow">{row.frequency} · {row.enabled ? 'Enabled' : 'Paused'} · {new Date(row.next_due_at).toLocaleString()}
            {row.last_error && <span className="block text-red-700">{row.last_error} ({row.failure_count} failures)</span>}
          </span>
          <button disabled={busy} onClick={() => edit(row)} className="underline">Edit</button>
          <button disabled={busy} onClick={() => void showHistory(row.id)} className="underline">History</button>
          <button disabled={busy} onClick={() => void archive(row)} className="underline">Archive</button>
        </li>)}
      </ul>
      {totalPages > 1 && <div className="flex gap-3 text-xs">
        <button disabled={busy || page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page} of {totalPages}</span>
        <button disabled={busy || page >= totalPages} onClick={() => setPage(page + 1)}>Next</button>
      </div>}
      {history && <div className="space-y-2 rounded border p-3 text-xs">
        <h4 className="font-semibold">Scheduled runs</h4>
        {history.data.items.length === 0 && <p>No runs yet.</p>}
        {history.data.items.map(run => <div key={run.id}>
          <button className="underline" onClick={() => openSnapshot(run.snapshot_id)}>{new Date(run.scheduled_at).toLocaleString()}</button>
          {run.skipped > 0 && <span> · {run.skipped} earlier occurrences skipped</span>}
        </div>)}
        <button disabled={busy || history.data.page <= 1} onClick={() => void showHistory(history.id, history.data.page - 1)}>Previous</button>
        <button disabled={busy || history.data.page >= history.data.total_pages} onClick={() => void showHistory(history.id, history.data.page + 1)}>Next</button>
      </div>}
    </>}
  </section>;
}
