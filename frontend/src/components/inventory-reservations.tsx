'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';

type Reservation = { id: string; reference: string; reference_type: string; quantity: number | string;
  released_quantity: number | string; origin: string; created_at: string };
type Ledger = { reservations: Reservation[]; total: number; unallocated_quantity: number };
type Release = { id: string; quantity: number | string; created_at: string; request_id: string };
type Fulfillment = { id: string; lot_id: string | null; quantity: number | string; reference: string; created_at: string; reversed_at: string | null };
const field = 'w-full rounded-lg border border-border bg-white px-3 py-2 text-sm';
const base = (id: string) => '/private/inventory/items/' + id;

export function inventoryRequestId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

function ReservationRow({ itemId, row, refresh }: { itemId: string; row: Reservation; refresh: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<{ releases: Release[]; total: number } | null>(null);
  const [page, setPage] = useState(1);
  const [fulfillments, setFulfillments] = useState<{ items: Fulfillment[]; total: number; page: number } | null>(null);
  const pending = useRef<{ id: string; quantity: number } | null>(null);
  const pendingFulfillment = useRef<{ id: string; details: string } | null>(null);
  const [reverseId, setReverseId] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [reverseReason, setReverseReason] = useState('');
  const remaining = Math.round((Number(row.quantity) - Number(row.released_quantity)) * 10000) / 10000;
  async function release(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const quantity = Number(new FormData(e.currentTarget).get('quantity'));
    if (!pending.current || pending.current.quantity !== quantity) pending.current = { id: inventoryRequestId(), quantity };
    setBusy(true); setError('');
    try {
      await apiPost(base(itemId) + '/release-reservation', { quantity, reference: row.reference,
        reference_type: row.reference_type, request_id: pending.current.id });
      pending.current = null;
      refresh();
    } catch (err) { setError(apiErrorMessage(err, 'Could not release reservation')); }
    finally { setBusy(false); }
  }
  async function loadHistory(next: number) {
    setError(''); setBusy(true);
    try {
      setHistory(await apiGet(base(itemId) + '/reservations/' + row.id + '/releases', { page: next }));
      setPage(next);
    } catch (err) { setError(apiErrorMessage(err, 'Could not load release history')); }
    finally { setBusy(false); }
  }
  async function loadFulfillments(next: number) {
    setError(''); setBusy(true);
    try { setFulfillments(await apiGet(base(itemId) + '/reservations/' + row.id + '/fulfillments', { page: next })); }
    catch (err) { setError(apiErrorMessage(err, 'Could not load fulfillment history')); }
    finally { setBusy(false); }
  }
  async function fulfill(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, data = new FormData(form);
    const details = { quantity: Number(data.get('quantity')), reference: String(data.get('reference')), reason: String(data.get('reason')) };
    const fingerprint = JSON.stringify(details);
    if (!pendingFulfillment.current || pendingFulfillment.current.details !== fingerprint)
      pendingFulfillment.current = { id: inventoryRequestId(), details: fingerprint };
    setBusy(true); setError('');
    try {
      await apiPost(base(itemId) + '/reservations/' + row.id + '/fulfill', {
        ...details, client_request_id: pendingFulfillment.current.id,
      });
      pendingFulfillment.current = null; form.reset(); refresh();
    } catch (err) { setError(apiErrorMessage(err, 'Could not fulfill reservation')); }
    finally { setBusy(false); }
  }
  async function reverse(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await apiPost(base(itemId) + '/lot-issues/' + reverseId + '/reverse', { reason: reverseReason, physical_stock_confirmed: confirmed });
      setReverseId(''); setConfirmed(false); setReverseReason('');
      await loadFulfillments(fulfillments?.page || 1); refresh();
    } catch (err) { setError(apiErrorMessage(err, 'Could not reverse fulfillment')); }
    finally { setBusy(false); }
  }
  return <article className="space-y-3 rounded-lg border border-border p-3">
    <div><strong>{row.reference}</strong> · {row.reference_type} · {row.origin}
      <p className="text-sm text-text-muted">{remaining} remaining of {Number(row.quantity)}</p></div>
    {remaining > 0 && <form className="flex flex-wrap items-end gap-2" onSubmit={release}>
      <label className="text-sm">Release quantity<input className={field} name="quantity" type="number"
        min="0.0001" max={remaining} step="0.0001" defaultValue={remaining} required /></label>
      <Button type="submit" size="sm" disabled={busy}>Release</Button>
    </form>}
    {remaining > 0 && <details className="space-y-2 text-sm"><summary>Fulfill stock without a lot</summary>
      <p className="text-text-muted">For lot-tracked stock, use the lot issue workflow.</p>
      <form className="space-y-2" onSubmit={fulfill}>
        <label className="block">Quantity<input className={field} name="quantity" type="number" min="0.0001" max={remaining} step="0.0001" required /></label>
        <label className="block">Dispatch reference<input className={field} name="reference" maxLength={200} required /></label>
        <label className="block">Reason<input className={field} name="reason" minLength={3} maxLength={2000} required /></label>
        <Button type="submit" size="sm" disabled={busy}>Fulfill reservation</Button>
      </form>
    </details>}
    <Button variant="outline" size="sm" disabled={busy} onClick={() => void loadHistory(1)}>Release history</Button>
    <Button variant="outline" size="sm" disabled={busy} onClick={() => void loadFulfillments(1)}>Fulfillment history</Button>
    {fulfillments && <div className="space-y-1 text-sm">
      {fulfillments.items.length ? fulfillments.items.map(f => <div key={f.id} className="space-y-2 border-t py-2">
        <p>{Number(f.quantity)} · {f.reference} · {f.lot_id ? 'Lot' : 'Untracked'} ·
          {f.reversed_at ? ' Reversed' : ' Fulfilled'} · {new Date(f.created_at).toLocaleString()}</p>
        {!f.reversed_at && (reverseId === f.id ? <form className="space-y-2" onSubmit={reverse}>
          <label className="block">Reason<input className={field} value={reverseReason} onChange={e => setReverseReason(e.target.value)} minLength={3} maxLength={2000} required /></label>
          <label className="flex gap-2"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} required />Physical stock returned</label>
          <Button type="submit" size="sm" disabled={busy || !confirmed}>Confirm reversal</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setReverseId('')}>Cancel</Button>
        </form> : <Button size="sm" variant="outline" onClick={() => { setReverseId(f.id); setConfirmed(false); setReverseReason(''); }}>Reverse fulfillment</Button>)}
      </div>) : <p>No fulfillments recorded.</p>}
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" disabled={busy || fulfillments.page <= 1} onClick={() => void loadFulfillments(fulfillments.page - 1)}>Previous</Button>
        <span>Page {fulfillments.page}</span>
        <Button size="sm" variant="outline" disabled={busy || fulfillments.page * 25 >= fulfillments.total} onClick={() => void loadFulfillments(fulfillments.page + 1)}>Next</Button>
      </div>
    </div>}
    {history && <div className="space-y-1 text-sm">
      {history.releases.length ? history.releases.map(r => <p key={r.id}>{Number(r.quantity)} · {new Date(r.created_at).toLocaleString()}</p>) : <p>No releases recorded.</p>}
      <div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={busy || page <= 1} onClick={() => void loadHistory(page - 1)}>Previous</Button>
        <span>Page {page}</span><Button size="sm" variant="outline" disabled={busy || page * 25 >= history.total} onClick={() => void loadHistory(page + 1)}>Next</Button></div>
    </div>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </article>;
}

export function InventoryReservations({ item, onClose, onChange }: {
  item: { id: string; name: string }; onClose: () => void; onChange: () => void;
}) {
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'reserve' | 'claim'>('reserve');
  const refresh = useCallback(() => { setRevision(n => n + 1); onChange(); }, [onChange]);
  useEffect(() => {
    let live = true;
    apiGet<Ledger>(base(item.id) + '/reservations', { page }).then(data => {
      if (live) { setLedger(data); setError(''); }
    }).catch(err => { if (live) setError(apiErrorMessage(err, 'Could not load reservations')); });
    return () => { live = false; };
  }, [item.id, page, revision]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setBusy(true); setError('');
    try {
      await apiPost(base(item.id) + (mode === 'claim' ? '/reservations/claim-legacy' : '/reserve'), {
        reference: data.get('reference'), reference_type: data.get('reference_type'), quantity: Number(data.get('quantity')),
      });
      form.reset(); setPage(1); refresh();
    } catch (err) { setError(apiErrorMessage(err, 'Could not save reservation')); }
    finally { setBusy(false); }
  }
  return <Modal isOpen onClose={onClose} title={'Reservations · ' + item.name} size="lg">
    <div className="space-y-4">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <p className="text-sm">Unallocated legacy quantity {ledger?.unallocated_quantity ?? '…'}</p>
      <form className="space-y-2 rounded-lg border border-border p-3" onSubmit={submit}>
        <label className="block text-sm">Action<select className={field} value={mode} onChange={e => setMode(e.target.value as 'reserve' | 'claim')}>
          <option value="reserve">Reserve available stock</option><option value="claim">Assign legacy reserved stock</option>
        </select></label>
        {mode === 'claim' && <p className="text-xs text-text-muted">Assign only a verified existing reservation. The stock balance stays unchanged.</p>}
        <label className="block text-sm">Reference type<input className={field} name="reference_type" maxLength={50} required placeholder="sales_order" /></label>
        <label className="block text-sm">Reference<input className={field} name="reference" maxLength={200} required /></label>
        <label className="block text-sm">Quantity<input className={field} name="quantity" type="number" min="0.0001" step="0.0001" required /></label>
        <Button type="submit" disabled={busy}>Save reservation</Button>
      </form>
      {ledger?.reservations.map(row => <ReservationRow key={row.id + ':' + row.released_quantity} itemId={item.id} row={row} refresh={refresh} />)}
      {ledger?.total === 0 && <p className="text-sm text-text-muted">No recorded reservations.</p>}
      <div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span>Page {page}</span><Button size="sm" variant="outline" disabled={!ledger || page * 25 >= ledger.total} onClick={() => setPage(page + 1)}>Next</Button></div>
    </div>
  </Modal>;
}
