'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';

type Item = { id?: string; text?: string; label?: string; name?: string; required?: boolean };
type Checklist = {
  id: string; name: string; status: string; due_date?: string | null;
  items: (Item | string)[];
};
type Review = { id: string; result: string; created_at: string; notes?: string; review_data: unknown[] };
type Outcome = 'passed' | 'failed' | 'pending';
const base = '/private/documents/compliance/checklists';
const field = 'w-full rounded-lg border border-border bg-white px-3 py-2 text-sm';
const button = 'rounded-lg border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50';
const itemId = (item: Item | string, index: number) =>
  (typeof item === 'object' && item?.id) || `legacy-${index}`;
const itemText = (item: Item | string) =>
  typeof item === 'string' ? item : item?.text || item?.label || item?.name || 'Checklist item';

export function ComplianceChecklists() {
  const [lists, setLists] = useState<Checklist[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [history, setHistory] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [lines, setLines] = useState('');
  const [due, setDue] = useState('');
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const current = lists.find((list) => list.id === selected);

  async function reload() {
    try {
      const data = await apiGet<Checklist[]>(base);
      setLists(Array.isArray(data) ? data : []);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not load compliance checklists'));
    } finally { setLoading(false); }
  }
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('checklist');
    if (id) setSelected(id);
    void reload();
  }, []);
  useEffect(() => {
    let active = true;
    setHistory([]);
    setOutcomes({});
    setNotes('');
    setReason('');
    if (selected) {
      apiGet<Review[]>(`${base}/${selected}/reviews`)
        .then((rows) => { if (active) setHistory(Array.isArray(rows) ? rows : []); })
        .catch((error) => { if (active) toast.error(apiErrorMessage(error, 'Could not load review history')); });
    }
    return () => { active = false; };
  }, [selected]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    const items = lines.split('\n').map((line) => line.trim()).filter(Boolean);
    if (!name.trim() || !items.length || busy) return;
    setBusy(true);
    try {
      const saved = await apiPost<Checklist>(base, { name: name.trim(), items, due_date: due || undefined });
      setCreating(false); setName(''); setLines(''); setDue('');
      await reload(); setSelected(saved.id); toast.success('Checklist created');
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not create checklist')); }
    finally { setBusy(false); }
  }
  async function review(event: React.FormEvent) {
    event.preventDefault();
    if (!current || busy) return;
    const review_data = current.items.map((item, index) => {
      const id = itemId(item, index);
      return { item_id: id, outcome: outcomes[id] || 'pending' };
    });
    setBusy(true);
    try {
      const saved = await apiPost<Review>(`${base}/${current.id}/review`, { review_data, notes: notes || undefined });
      setHistory((rows) => [saved, ...rows]); setOutcomes({}); setNotes('');
      await reload(); toast.success('Review recorded');
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not record review')); }
    finally { setBusy(false); }
  }
  async function reopen() {
    if (!current || !reason.trim() || busy) return;
    setBusy(true);
    try {
      await apiPost(`${base}/${current.id}/reopen`, { reason: reason.trim() });
      setReason(''); await reload(); toast.success('Checklist reopened');
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not reopen checklist')); }
    finally { setBusy(false); }
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-semibold text-text">Compliance checklists</h3>
          <p className="text-sm text-text-muted">Record item reviews and track compliance deadlines.</p></div>
        <button type="button" className={button} onClick={() => setCreating(!creating)}>
          {creating ? 'Cancel' : 'New checklist'}
        </button>
      </div>
      {creating && <form onSubmit={create} className="space-y-3 rounded-lg bg-surface-muted p-3">
        <label className="block text-sm">Name<input className={field} required maxLength={300} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block text-sm">Items, one per line<textarea className={field} required rows={4} value={lines} onChange={(e) => setLines(e.target.value)} /></label>
        <label className="block text-sm">Due date<input className={field} type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        <button className={button} disabled={busy}>Create checklist</button>
      </form>}
      {loading ? <p className="text-sm">Loading checklists…</p> :
        lists.length === 0 ? <p className="text-sm text-text-muted">No compliance checklists yet.</p> :
        <div className="space-y-2">{lists.map((list) => (
          <button key={list.id} type="button" className={`${button} block w-full text-left ${selected === list.id ? 'bg-primary-50' : ''}`}
            onClick={() => setSelected(selected === list.id ? null : list.id)}>
            {list.name} · {list.status.replaceAll('_', ' ')}{list.due_date ? ` · Due ${new Date(list.due_date).toLocaleDateString()}` : ''}
          </button>
        ))}</div>}
      {current && <div className="space-y-4 border-t border-border pt-4">
        <h4 className="font-semibold">{current.name}</h4>
        {current.status !== 'completed' ? <form className="space-y-3" onSubmit={review}>
          {current.items.map((item, index) => {
            const id = itemId(item, index);
            return <label key={id} className="block text-sm">{itemText(item)}
              <select className={field} value={outcomes[id] || 'pending'}
                onChange={(e) => setOutcomes({ ...outcomes, [id]: e.target.value as Outcome })}>
                <option value="pending">Pending</option><option value="passed">Passed</option><option value="failed">Failed</option>
              </select></label>;
          })}
          <label className="block text-sm">Review notes<textarea className={field} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <button className={button} disabled={busy}>Record review</button>
        </form> : <div className="space-y-2">
          <label className="block text-sm">Reason to reopen<input className={field} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          <button type="button" className={button} disabled={busy || !reason.trim()} onClick={reopen}>Reopen checklist</button>
        </div>}
        <div><h5 className="font-semibold">Review history</h5>
          {history.length === 0 ? <p className="text-sm text-text-muted">No reviews recorded.</p> :
            history.map((entry) => <p key={entry.id} className="text-sm">
              {new Date(entry.created_at).toLocaleString()} · {entry.result}{entry.notes ? ` · ${entry.notes}` : ''}
            </p>)}
        </div>
      </div>}
    </section>
  );
}
