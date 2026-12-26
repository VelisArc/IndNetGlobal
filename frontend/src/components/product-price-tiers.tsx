'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiErrorMessage, apiGet, apiPut } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';

type Tier = { min_quantity: number | string; max_quantity: number | string; unit_price: number | string; is_active: boolean };
type Response = { tiers: Tier[]; revision: string };

export function ProductPriceTiers({ productId, name, onClose }: { productId: string; name: string; onClose: () => void }) {
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [revision, setRevision] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const url = `/public/catalog/admin/products/${productId}/price-tiers`;
  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const data = await apiGet<Response>(url);
      setTiers(data.tiers); setRevision(data.revision);
    } catch (err) { setError(apiErrorMessage(err, 'Unable to load price tiers.')); }
    finally { setBusy(false); }
  }, [url]);
  useEffect(() => { void load(); }, [load]);
  const change = (index: number, field: keyof Tier, value: string | boolean) =>
    setTiers(rows => rows.map((row, i) => i === index ? { ...row, [field]: value } : row));
  const save = async () => {
    if (!revision || busy) return;
    setBusy(true); setError('');
    try {
      const data = await apiPut<Response>(url, { tiers, revision });
      setTiers(data.tiers); setRevision(data.revision);
      onClose();
    } catch (err) { setError(apiErrorMessage(err, 'Unable to save price tiers.')); }
    finally { setBusy(false); }
  };
  return <Modal isOpen onClose={onClose} title={`Quantity pricing · ${name}`} size="lg">
    <div className="space-y-4">
      <p className="text-sm text-text-muted">Set inclusive quantity ranges. A maximum of 0 has no upper limit. Quantities outside a range use the base price.</p>
      {tiers.map((tier, index) => <div key={index} className="grid grid-cols-2 gap-2 rounded border border-border p-3 sm:grid-cols-5">
        {(['min_quantity', 'max_quantity', 'unit_price'] as const).map((field, i) =>
          <label key={field} className="text-xs">{['Minimum', 'Maximum', 'Unit price'][i]}
            <input className="mt-1 w-full rounded border border-border px-2 py-1" type="number"
              min={field === 'max_quantity' ? 0 : field === 'unit_price' ? 0.01 : 1}
              step={field === 'unit_price' ? '0.01' : '1'} value={tier[field]}
              onChange={event => change(index, field, event.target.value)} /></label>)}
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={tier.is_active}
          onChange={event => change(index, 'is_active', event.target.checked)} /> Active</label>
        <Button variant="outline" onClick={() => setTiers(rows => rows.filter((_, i) => i !== index))}>Remove</Button>
      </div>)}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy || !revision || tiers.length >= 100}
          onClick={() => setTiers(rows => [...rows, { min_quantity: 1, max_quantity: 0, unit_price: '', is_active: true }])}>Add tier</Button>
        <Button variant="outline" disabled={busy} onClick={load}>Reload</Button>
        <Button disabled={busy || !revision} onClick={save}>Save tiers</Button>
      </div>
    </div>
  </Modal>;
}
