'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiErrorMessage, apiGet, apiPut } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { VariantStockHistory } from '@/components/variant-stock-history';

type Variant = { id?: string; name: string; sku: string; price: number | string; stock_quantity: number | string; is_active: boolean };
type Response = { variants: Variant[]; revision: string };

export function ProductVariants({ productId, name, onClose, focusVariantId }: { productId: string; name: string; onClose: () => void; focusVariantId?: string }) {
  const [rows, setRows] = useState<Variant[]>([]);
  const [revision, setRevision] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const url = `/public/catalog/admin/products/${productId}/variants`;
  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const result = await apiGet<Response>(url);
      setRows(result.variants); setRevision(result.revision);
    } catch (err) { setError(apiErrorMessage(err, 'Unable to load variants.')); }
    finally { setBusy(false); }
  }, [url]);
  useEffect(() => { void load(); }, [load]);
  const change = (index: number, patch: Partial<Variant>) =>
    setRows(current => current.map((row, i) => i === index ? { ...row, ...patch } : row));
  const save = async () => {
    setBusy(true); setError('');
    try { await apiPut<Response>(url, { variants: rows, revision }); onClose(); }
    catch (err) { setError(apiErrorMessage(err, 'Unable to save variants.')); }
    finally { setBusy(false); }
  };
  return <Modal isOpen onClose={onClose} title={`Variants · ${name}`} size="lg">
    <div className="space-y-4">
      <p className="text-sm text-text-muted">Each variant has its own price and available stock. Deactivate a variant to retire it. Existing SKUs cannot be changed.</p>
      {rows.map((row, index) => <div key={row.id || `new-${index}`} className="grid grid-cols-2 gap-3 rounded border border-border p-3">
        {(['name', 'sku', 'price', 'stock_quantity'] as const).map((field, i) =>
          <label key={field} className="text-xs">{['Name', 'SKU', 'Unit price', 'Available stock'][i]}
            <input className="mt-1 w-full rounded border border-border px-2 py-1"
              disabled={busy || (field === 'sku' && Boolean(row.id))}
              type={i >= 2 ? 'number' : 'text'} min={field === 'price' ? 0.01 : 0}
              step={field === 'price' ? '0.01' : '1'} value={row[field]}
              onChange={event => change(index, { [field]: event.target.value })} />
          </label>)}
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={row.is_active}
          onChange={event => change(index, { is_active: event.target.checked })} /> Active</label>
        {!row.id && <Button variant="outline" onClick={() => setRows(current => current.filter((_, i) => i !== index))}>Remove new variant</Button>}
        {row.id && <VariantStockHistory productId={productId} variantId={row.id} initialOpen={row.id === focusVariantId} />}
      </div>)}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy || !revision || rows.length >= 100}
          onClick={() => setRows(current => [...current, { name: '', sku: '', price: '', stock_quantity: 0, is_active: true }])}>Add variant</Button>
        <Button variant="outline" disabled={busy} onClick={load}>Reload</Button>
        <Button disabled={busy || !revision} onClick={save}>Save variants</Button>
      </div>
    </div>
  </Modal>;
}
