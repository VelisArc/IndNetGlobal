'use client';

import { useState } from 'react';
import { apiErrorMessage, apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';

type StockEvent = {
  id: string; sequence: number; type: 'opening' | 'adjustment' | 'reservation' | 'release';
  quantity_before: number; quantity_after: number; quantity_change: number;
  order_id: string | null; created_at: string;
};
type History = { items: StockEvent[]; next_before: number | null; current_quantity: number; history_matches_stock: boolean | null; history_continuous: boolean | null };

export function VariantStockHistory({ productId, variantId }: { productId: string; variantId: string }) {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<History | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = async (before?: number) => {
    setBusy(true); setError('');
    try {
      const result = await apiGet<History>(`/public/catalog/admin/products/${productId}/variants/${variantId}/stock-history${before ? `?before=${before}` : ''}`);
      setHistory(current => before && current ? { ...result, items: [...current.items, ...result.items] } : result);
    } catch (err) { setError(apiErrorMessage(err, 'Unable to load stock history.')); }
    finally { setBusy(false); }
  };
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
          </div>)}
          {!history.items.length && <p>No stock events recorded.</p>}
        </div>
        {history.next_before && <Button variant="outline" disabled={busy} onClick={() => void load(history.next_before!)}>Load older events</Button>}
      </>}
      {busy && <p>Loading stock history…</p>}
    </div>}
  </div>;
}
