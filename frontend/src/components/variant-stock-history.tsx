'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';

type StockEvent = {
  id: string; sequence: number; type: 'opening' | 'adjustment' | 'reservation' | 'release' | 'reconciliation';
  quantity_before: number; quantity_after: number; quantity_change: number;
  order_id: string | null; reason: string | null; created_at: string;
};
type History = { items: StockEvent[]; next_before: number | null; current_quantity: number; history_matches_stock: boolean | null; history_continuous: boolean | null };

export function VariantStockHistory({ productId, variantId, initialOpen = false }: { productId: string; variantId: string; initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  const [history, setHistory] = useState<History | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reason, setReason] = useState('');
  const reconcile = async () => {
    setBusy(true); setError('');
    try {
      await apiPost(`/public/catalog/admin/products/${productId}/variants/${variantId}/stock-history/reconcile`, { reason });
      setReason('');
      await load();
    } catch (err) { setError(apiErrorMessage(err, 'Unable to reconcile stock.')); }
    finally { setBusy(false); }
  };
  const load = useCallback(async (before?: number) => {
    setBusy(true); setError('');
    try {
      const result = await apiGet<History>(`/public/catalog/admin/products/${productId}/variants/${variantId}/stock-history${before ? `?before=${before}` : ''}`);
      setHistory(current => before && current ? { ...result, items: [...current.items, ...result.items] } : result);
    } catch (err) { setError(apiErrorMessage(err, 'Unable to load stock history.')); }
    finally { setBusy(false); }
  }, [productId, variantId]);
  useEffect(() => { if (initialOpen) void load(); }, [initialOpen, load]);
  return <div className="col-span-2 space-y-2">
    <Button variant="outline" disabled={busy} onClick={() => { setOpen(!open); if (!open) void load(); }}>
      {open ? 'Hide stock history' : 'Stock history'}
    </Button>
    {open && <div className="space-y-2 text-xs">
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {history && <>
        <p>Current stock: {history.current_quantity}</p>
        {history.history_matches_stock !== true && <p role="alert" className="text-amber-700">{history.history_matches_stock === null ? 'No opening balance recorded.' : 'History differs from current stock. Review the balance.'}</p>}
        {history.history_continuous === false && <p role="alert" className="text-amber-700">A gap was found in the stock history. Review earlier adjustments.</p>}
        <div className="max-h-48 overflow-auto">
          {history.items.map(event => <div key={event.id} className="border-b border-border py-1">
            <span className="capitalize">{event.type}</span> · {event.quantity_before} → {event.quantity_after} ({event.quantity_change > 0 ? '+' : ''}{event.quantity_change}) · {new Date(event.created_at).toLocaleString()}
            {event.order_id && <span className="block">Order {event.order_id}</span>}
            {event.reason && <span className="block">Reason: {event.reason}</span>}
          </div>)}
          {!history.items.length && <p>No stock events recorded.</p>}
        </div>
        {history.next_before && <Button variant="outline" disabled={busy} onClick={() => void load(history.next_before!)}>Load older events</Button>}
        {history.history_matches_stock !== true && <div className="space-y-2">
          <p>After checking the physical balance, record the current stock in the history.</p>
          <label className="block">Reconciliation reason
            <input className="mt-1 w-full rounded border border-border px-2 py-1" value={reason} maxLength={500}
              onChange={event => setReason(event.target.value)} />
          </label>
          <Button variant="outline" disabled={busy || reason.trim().length < 10} onClick={() => void reconcile()}>Record reconciliation</Button>
        </div>}
      </>}
      {busy && <p>Loading stock history…</p>}
    </div>}
  </div>;
}
