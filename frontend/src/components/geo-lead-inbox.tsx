'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiErrorMessage, apiGet, apiPut } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';

type Lead = {
  id: string; name: string; email: string; message?: string; phone?: string;
  status: string; follow_up_at: string | null; workflow_version: number;
  assigned_to?: string; created_at: string;
};
type Event = { id: string; kind: string; note?: string; created_at: string; actor_id: string };
type Detail = { lead: Lead; listing: { id: string; title: string }; events: Event[] };
type Inbox = { items: { lead: Lead; listing_title: string }[]; total: number; pages: number };
const statuses = ['new', 'contacted', 'follow_up', 'closed'];
const transitions: Record<string, string[]> = {
  new: ['contacted', 'follow_up', 'closed'],
  contacted: ['follow_up', 'closed'],
  follow_up: ['contacted', 'closed'],
  closed: ['new'],
};
const label = (s: string) => s.replaceAll('_', ' ');
const field = 'w-full rounded-md border border-border bg-white px-2.5 py-1.5 text-sm';
function localDate(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function WorkflowEditor({ detail, onSaved }: { detail: Detail; onSaved: () => void }) {
  const { lead } = detail;
  const [status, setStatus] = useState(lead.status);
  const [due, setDue] = useState(localDate(lead.follow_up_at));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiPut('/geo/leads/' + lead.id + '/workflow', {
        version: lead.workflow_version, status,
        follow_up_at: status === 'follow_up' && due ? new Date(due).toISOString() : null,
        note,
      });
      onSaved();
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not save enquiry'));
    } finally { setBusy(false); }
  }
  return (
    <div className="space-y-4 rounded-lg border border-border p-4">
      <div>
        <h3 className="font-semibold">{detail.listing.title}</h3>
        <p className="text-sm">{lead.name} · {lead.email} {lead.phone}</p>
        {lead.message && <p className="whitespace-pre-wrap text-sm">{lead.message}</p>}
      </div>
      <form className="space-y-3" onSubmit={save}>
        <label className="block text-sm">Status
          <select className={field} value={status} onChange={e => setStatus(e.target.value)}>
            {[lead.status, ...(transitions[lead.status] || [])].map(s =>
              <option key={s} value={s}>{label(s)}</option>)}
          </select>
        </label>
        {status === 'follow_up' && <label className="block text-sm">Follow-up time
          <input className={field} type="datetime-local" required value={due}
            onChange={e => setDue(e.target.value)} />
        </label>}
        <label className="block text-sm">Activity note
          <textarea className={field} maxLength={4000} value={note}
            onChange={e => setNote(e.target.value)} />
        </label>
        <Button type="submit" disabled={busy}>Save activity</Button>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>
      <div>
        <h4 className="font-semibold">Activity history</h4>
        {!detail.events.length && <p className="text-sm text-text-muted">No workflow activity yet.</p>}
        {detail.events.map(event => <div key={event.id} className="border-t border-border py-2 text-sm">
          <p>{new Date(event.created_at).toLocaleString()} · {label(event.kind)}</p>
          <p className="text-xs text-text-muted">Member {event.actor_id}</p>
          {event.note && <p className="whitespace-pre-wrap">{event.note}</p>}
        </div>)}
      </div>
    </div>
  );
}

export function GeoLeadInbox() {
  const { user } = useAuthStore();
  const allowed = ['owner', 'workspace_owner', 'org_admin', 'procurement_manager', 'platform_admin', 'super_admin'];
  const canManage = Boolean(user && allowed.includes(user.role));
  const [status, setStatus] = useState('');
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [selected, setSelected] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const refresh = useCallback(() => setRevision(n => n + 1), []);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('lead');
    if (id && /^[0-9a-f-]{36}$/i.test(id)) setSelected(id);
  }, []);
  useEffect(() => {
    if (!canManage) return;
    let live = true;
    apiGet<Inbox>('/geo/my/leads', { page, limit: 20, status, mine: filter === 'mine' ? 'true' : '',
      due: filter === 'due' ? 'true' : '' })
      .then(data => { if (live) { setInbox(data); setError(''); } })
      .catch(err => { if (live) setError(apiErrorMessage(err, 'Could not load enquiries')); });
    return () => { live = false; };
  }, [canManage, page, status, filter, revision]);
  useEffect(() => {
    setDetail(null);
    if (!canManage || !selected) return;
    let live = true;
    apiGet<Detail>('/geo/leads/' + selected + '/workflow')
      .then(data => { if (live) setDetail(data); })
      .catch(err => { if (live) setError(apiErrorMessage(err, 'Could not load enquiry')); });
    return () => { live = false; };
  }, [canManage, selected, revision]);
  if (!canManage) return null;
  return <section className="space-y-3 rounded-md border border-border bg-white p-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-base font-bold">Geo enquiry inbox</h2>
      <Button variant="outline" size="sm" onClick={refresh}>Refresh</Button>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">Status
        <select className={field} value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option>
          {statuses.map(s => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </label>
      <label className="text-sm">View
        <select className={field} value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }}>
          <option value="">All enquiries</option><option value="mine">Assigned to me</option>
          <option value="due">Follow-ups due</option>
        </select>
      </label>
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {inbox?.items.map(({ lead, listing_title }) => <button key={lead.id} type="button"
      className="block w-full rounded-lg border border-border p-3 text-left text-sm"
      onClick={() => { setError(''); setSelected(lead.id); }}>
      <span className="font-semibold">{listing_title} · {lead.name}</span>
      <span className="block text-text-muted">{label(lead.status)}
        {lead.follow_up_at && ' · ' + new Date(lead.follow_up_at).toLocaleString()}</span>
    </button>)}
    {inbox?.total === 0 && <p className="text-sm text-text-muted">No matching enquiries.</p>}
    <div className="flex items-center gap-3">
      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
      <span className="text-sm">Page {page} of {Math.max(1, inbox?.pages || 1)}</span>
      <Button size="sm" variant="outline" disabled={page >= (inbox?.pages || 1)}
        onClick={() => setPage(page + 1)}>Next</Button>
    </div>
    {selected && !detail && <p role="status" className="text-sm">Loading enquiry details…</p>}
    {detail && <WorkflowEditor key={detail.lead.id + ':' + detail.lead.workflow_version}
      detail={detail} onSaved={refresh} />}
  </section>;
}
