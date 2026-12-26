'use client';

import { useEffect, useState } from 'react';
import api, { apiGet } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const DIMENSIONS = ['supplier', 'category', 'time', 'department', 'region'] as const;
type Dimension = typeof DIMENSIONS[number];
type Cube = { dimensions: Dimension[]; start: string; end: string; data: Record<string, string | number | null>[] };
type Query = { dimensions: string; start?: string; end?: string };

export function SpendCube() {
  const [dimensions, setDimensions] = useState<Dimension[]>(['supplier', 'category']);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [applied, setApplied] = useState<Query>({ dimensions: 'supplier,category' });
  const [cube, setCube] = useState<Cube | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiGet<Cube>('/private/analytics/spend-cube', { dimensions: 'supplier,category' })
      .then(data => { if (active) setCube(data); })
      .catch(() => { if (active) setError('Unable to load spend analysis.'); });
    return () => { active = false; };
  }, []);

  const generate = async () => {
    if (busy) return;
    if (!dimensions.length || Boolean(start) !== Boolean(end) || (start && start > end)) {
      setError('Select at least one dimension and provide a valid date range or leave both dates empty.');
      return;
    }
    const query: Query = { dimensions: dimensions.join(','), ...(start ? { start, end } : {}) };
    setBusy(true);
    setError('');
    try {
      const data = await apiGet<Cube>('/private/analytics/spend-cube', query);
      setCube(data);
      setApplied(query);
    } catch { setError('Unable to generate spend analysis.'); }
    finally { setBusy(false); }
  };

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      const response = await api.get('/private/analytics/spend-cube/export', { params: applied, responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'spend-cube.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError('Unable to export spend analysis.'); }
    finally { setBusy(false); }
  };

  return <Card className="space-y-4 p-5">
    <div>
      <h3 className="text-lg font-semibold">Spend analysis</h3>
      <p className="text-sm text-text-muted">Group purchase orders by selected dimensions. Amounts are kept separate by currency.</p>
    </div>
    <form className="space-y-3" onSubmit={event => { event.preventDefault(); void generate(); }}>
      <fieldset className="flex flex-wrap gap-3">
        <legend className="mb-1 text-sm font-medium">Dimensions</legend>
        {DIMENSIONS.map(d => <label key={d} className="flex items-center gap-1 text-sm capitalize">
          <input type="checkbox" checked={dimensions.includes(d)} onChange={event => setDimensions(current =>
            event.target.checked ? [...current, d] : current.filter(value => value !== d))} />{d}
        </label>)}
      </fieldset>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">From (UTC)<input type="date" value={start} onChange={e => setStart(e.target.value)} className="block rounded border p-1" /></label>
        <label className="text-sm">Through (UTC)<input type="date" value={end} onChange={e => setEnd(e.target.value)} className="block rounded border p-1" /></label>
        <Button type="submit" disabled={busy}>Generate</Button>
        <Button type="button" variant="outline" disabled={busy || !cube} onClick={() => void download()}>Export CSV</Button>
      </div>
    </form>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {cube && <>
      <p className="text-xs text-text-muted">Period {cube.start.slice(0, 10)} to {cube.end.slice(0, 10)} UTC</p>
      {cube.data.length === 0 ? <p className="text-sm">No purchase orders in this period.</p> :
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr>{[...cube.dimensions, 'currency', 'po_count', 'total_spend', 'avg_spend'].map(key =>
            <th key={key} className="p-2 capitalize">{key.replaceAll('_', ' ')}</th>)}</tr></thead>
          <tbody>{cube.data.map((row, index) => <tr key={index} className="border-t">
            {[...cube.dimensions, 'currency', 'po_count', 'total_spend', 'avg_spend'].map(key =>
              <td key={key} className="p-2">{String(row[key] ?? '—')}</td>)}
          </tr>)}</tbody>
        </table></div>}
    </>}
  </Card>;
}
