'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { inventoryRequestId } from './inventory-reservations';

type Warehouse = { id: string; name: string };
type Item = { id: string; warehouse_id: string; sku: string; name: string; quantity_available: number | string };
type Lot = { id: string; lot_number: string; quantity: number | string; expiry_date: string | null };
type TransferLine = { item_id: string; quantity: string; lot_id?: string };
type Transfer = { transfer_id: string; status: string; from_warehouse_id: string; to_warehouse_id: string;
  created_at: string; expected_arrival?: string; carrier?: string; tracking_number?: string;
  lines: { id: string; item_id: string; quantity: number | string; lot_transfer?: { lot_number: string; destination_lot_id: string | null } }[] };
const field = 'w-full rounded-lg border border-border bg-white px-3 py-2 text-sm';
const base = '/private/inventory/transfers';

function TransferLotSelector({ itemId, value, onChange }: { itemId: string; value?: string; onChange: (value: string) => void }) {
  const [lots, setLots] = useState<Lot[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    setLots([]); setError(''); setLoading(true);
    apiGet<Lot[]>('/private/inventory/items/' + itemId + '/lots').then(data => {
      if (live) setLots(data);
    }).catch(err => { if (live) setError(apiErrorMessage(err, 'Could not load lots')); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [itemId]);
  const today = new Date().toISOString().slice(0, 10);
  return <label className="flex-1 text-sm">Stock lot
    <select className={field} disabled={loading || !!error} value={value || ''} onChange={e => onChange(e.target.value)}>
      <option value="">{loading ? 'Loading lots' : 'Untracked stock'}</option>
      {lots.filter(l => Number(l.quantity) > 0 && (!l.expiry_date || l.expiry_date.slice(0, 10) >= today))
        .map(l => <option key={l.id} value={l.id}>{l.lot_number} · {Number(l.quantity)} units{l.expiry_date ? ' · ' + l.expiry_date.slice(0, 10) : ''}</option>)}
    </select>
    {error && <span role="alert" className="text-red-700">{error}</span>}
  </label>;
}

export function InventoryTransfers({ warehouses, items, onChange }: {
  warehouses: Warehouse[]; items: Item[]; onChange: () => void;
}) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [lines, setLines] = useState<TransferLine[]>([{ item_id: '', quantity: '1' }]);
  const [rows, setRows] = useState<Transfer[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<{ fingerprint: string; id: string } | null>(null);
  const name = (id: string) => warehouses.find(w => w.id === id)?.name || id;
  useEffect(() => {
    let live = true;
    apiGet<{ transfers: Transfer[]; total: number }>(base, { page }).then(data => {
      if (live) { setRows(data.transfers); setTotal(data.total); }
    }).catch(err => { if (live) setError(apiErrorMessage(err, 'Could not load transfers')); });
    return () => { live = false; };
  }, [page, revision]);
  const refresh = () => { setRevision(n => n + 1); onChange(); };
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const payload = { from_warehouse_id: from, to_warehouse_id: to,
      items: lines.map(l => ({ item_id: l.item_id, quantity: Number(l.quantity), lot_id: l.lot_id || undefined })),
      expected_arrival: data.get('arrival') ? new Date(String(data.get('arrival')) + 'T12:00:00Z').toISOString() : undefined,
      carrier: data.get('carrier') || undefined, tracking_number: data.get('tracking') || undefined,
      notes: data.get('notes') || undefined };
    const fingerprint = JSON.stringify(payload);
    if (!pending.current || pending.current.fingerprint !== fingerprint) pending.current = { fingerprint, id: inventoryRequestId() };
    setBusy(true); setError('');
    try {
      await apiPost(base, { ...payload, request_id: pending.current.id });
      pending.current = null; form.reset(); setFrom(''); setTo(''); setLines([{ item_id: '', quantity: '1' }]); setPage(1); refresh();
    } catch (err) { setError(apiErrorMessage(err, 'Could not create transfer')); }
    finally { setBusy(false); }
  }
  async function receive(id: string) {
    setBusy(true); setError('');
    try { await apiPost(base + '/' + id + '/receive', {}); refresh(); }
    catch (err) { setError(apiErrorMessage(err, 'Could not receive transfer')); }
    finally { setBusy(false); }
  }
  return <section className="space-y-5">
    <h3 className="text-xl font-semibold">Warehouse transfers</h3>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <form onSubmit={create} className="space-y-3 rounded-lg border border-border bg-white p-4">
      <h4 className="font-semibold">Create transfer order</h4>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Source warehouse<select required className={field} value={from} onChange={e => {
          setFrom(e.target.value); setLines([{ item_id: '', quantity: '1' }]); if (to === e.target.value) setTo('');
        }}><option value="">Choose source</option>{warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
        <label className="text-sm">Destination warehouse<select required className={field} value={to} onChange={e => setTo(e.target.value)}>
          <option value="">Choose destination</option>{warehouses.filter(w => w.id !== from).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
      </div>
      {lines.map((line, index) => <div key={index} className="flex flex-wrap items-end gap-2">
        <label className="flex-1 text-sm">Stock item<select required className={field} value={line.item_id}
          onChange={e => setLines(lines.map((l, i) => i === index ? { item_id: e.target.value, quantity: l.quantity } : l))}>
          <option value="">Choose item</option>{items.filter(i => i.warehouse_id === from).map(i => <option key={i.id} value={i.id}>
            {i.sku} · {i.name} · {Number(i.quantity_available)} available</option>)}</select></label>
        {line.item_id && <TransferLotSelector key={line.item_id} itemId={line.item_id} value={line.lot_id}
          onChange={value => setLines(lines.map((l, i) => i === index ? { ...l, lot_id: value } : l))} />}
        <label className="text-sm">Quantity<input required className={field} type="number" min="0.0001" step="0.0001" value={line.quantity}
          onChange={e => setLines(lines.map((l, i) => i === index ? { ...l, quantity: e.target.value } : l))} /></label>
        <Button type="button" variant="outline" disabled={lines.length <= 1} onClick={() => setLines(lines.filter((_, i) => i !== index))}>Remove</Button>
      </div>)}
      <Button type="button" variant="outline" disabled={!from || lines.length >= 500} onClick={() => setLines([...lines, { item_id: '', quantity: '1' }])}>Add line</Button>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">Expected arrival<input className={field} type="date" name="arrival" /></label>
        <label className="text-sm">Carrier<input className={field} name="carrier" maxLength={100} /></label>
        <label className="text-sm">Tracking number<input className={field} name="tracking" maxLength={200} /></label>
      </div>
      <label className="block text-sm">Notes<textarea className={field} name="notes" maxLength={5000} /></label>
      <Button type="submit" disabled={busy || !from || !to}>Dispatch transfer</Button>
    </form>
    <div className="space-y-3">{rows.map(row => <article key={row.transfer_id} className="space-y-2 rounded-lg border border-border bg-white p-4">
      <strong>{row.transfer_id}</strong><p className="text-sm">{name(row.from_warehouse_id)} → {name(row.to_warehouse_id)} · {row.status}</p>
      <p className="text-xs text-text-muted">{new Date(row.created_at).toLocaleString()} {row.expected_arrival && '· Expected ' + new Date(row.expected_arrival).toLocaleDateString()}
        {row.carrier && ' · ' + row.carrier} {row.tracking_number && '· ' + row.tracking_number}</p>
      {row.lines.map(line => <p key={line.id} className="text-sm">{items.find(i => i.id === line.item_id)?.sku || line.item_id} · {Number(line.quantity)}
        {line.lot_transfer && ' · Lot ' + line.lot_transfer.lot_number}</p>)}
      {row.status === 'in_transit' && <Button disabled={busy} onClick={() => void receive(row.transfer_id)}>Receive transfer</Button>}
    </article>)}</div>
    {!total && <p className="text-sm text-text-muted">No transfers recorded.</p>}
    <div className="flex items-center gap-3"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
      <span>Page {page}</span><Button variant="outline" disabled={page * 25 >= total} onClick={() => setPage(page + 1)}>Next</Button></div>
  </section>;
}
