'use client';

import { useEffect, useState } from 'react';
import { Calendar, Check, Download, Layers, RefreshCw, X } from 'lucide-react';
import api, { apiGet } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const DIMENSIONS = [
  { key: 'supplier', label: 'Supplier' },
  { key: 'category', label: 'Category' },
  { key: 'time', label: 'Time (month)' },
  { key: 'department', label: 'Department' },
  { key: 'region', label: 'Region' },
] as const;

type Dimension = (typeof DIMENSIONS)[number]['key'];
type Cube = {
  dimensions: Dimension[];
  start: string;
  end: string;
  data: Record<string, string | number | null>[];
};
type Query = { dimensions: string; start?: string; end?: string };

const NUMERIC_COLS = new Set(['po_count', 'total_spend', 'avg_spend']);

export function SpendCube() {
  const [dimensions, setDimensions] = useState<Dimension[]>(['supplier', 'category']);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [applied, setApplied] = useState<Query>({ dimensions: 'supplier,category' });
  const [cube, setCube] = useState<Cube | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiGet<Cube>('/private/analytics/spend-cube', { dimensions: 'supplier,category' })
      .then((data) => {
        if (active) setCube(data);
      })
      .catch(() => {
        if (active) setError('Unable to load spend analysis.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleDimension = (key: Dimension) => {
    setDimensions((current) =>
      current.includes(key) ? current.filter((value) => value !== key) : [...current, key],
    );
  };

  const generate = async () => {
    if (busy) return;
    if (!dimensions.length || Boolean(start) !== Boolean(end) || (start && start > end)) {
      setError(
        'Select at least one dimension and enter both UTC dates in order, or leave both empty for the last 365 days.',
      );
      return;
    }
    const query: Query = { dimensions: dimensions.join(','), ...(start ? { start, end } : {}) };
    setBusy(true);
    setError('');
    try {
      const data = await apiGet<Cube>('/private/analytics/spend-cube', query);
      setCube(data);
      setApplied(query);
    } catch {
      setError('Unable to generate spend analysis.');
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      const response = await api.get('/private/analytics/spend-cube/export', {
        params: applied,
        responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'spend-analysis.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('Unable to export spend analysis.');
    } finally {
      setBusy(false);
    }
  };

  const clearDates = () => {
    setStart('');
    setEnd('');
  };

  const columns = cube
    ? [...cube.dimensions, 'currency', 'po_count', 'total_spend', 'avg_spend']
    : [];

  return (
    <Card className="overflow-hidden rounded-xl border-slate-200 bg-white p-0">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 border border-blue-100">
            <Layers className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Spend Analysis</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Slice purchase orders across dimensions. Amounts remain strictly separated by currency.
            </p>
          </div>
        </div>
        {cube && (
          <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600 sm:self-auto">
            <Calendar className="h-3 w-3 text-slate-400" />
            {cube.start.slice(0, 10)} – {cube.end.slice(0, 10)} UTC
          </span>
        )}
      </div>

      <form
        className="space-y-4 border-b border-slate-100 bg-slate-50/60 px-5 py-4"
        onSubmit={(event) => {
          event.preventDefault();
          void generate();
        }}
      >
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Group by dimensions
          </p>
          <div className="flex flex-wrap gap-2">
            {DIMENSIONS.map(({ key, label }) => {
              const selected = dimensions.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleDimension(key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5" />}
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block space-y-1 text-xs font-semibold text-slate-600">
              <span>From (UTC)</span>
              <input
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="block h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
              />
            </label>
            <label className="block space-y-1 text-xs font-semibold text-slate-600">
              <span>Through (UTC)</span>
              <input
                type="date"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="block h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-900/10"
              />
            </label>
            {(start || end) && (
              <button
                type="button"
                onClick={clearDates}
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
              >
                <X className="h-3.5 w-3.5" />
                Reset dates
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={busy}
              leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />}
              className="h-9 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
            >
              {busy ? 'Generating…' : 'Generate'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy || !cube}
              onClick={() => void download()}
              leftIcon={<Download className="h-3.5 w-3.5" />}
              className="h-9 rounded-lg border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Export CSV
            </Button>
          </div>
        </div>
      </form>

      <div className="p-5">
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
          >
            {error}
          </p>
        )}

        {loading ? (
          <div className="space-y-2 py-2">
            <div className="h-8 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-8 animate-pulse rounded-lg bg-slate-50" />
            <div className="h-8 animate-pulse rounded-lg bg-slate-50" />
          </div>
        ) : cube && cube.data.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-10 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-white text-slate-400 shadow-xs border border-slate-200">
              <Layers className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800">No purchase orders in this period</p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Adjust your UTC date range or switch dimensions once purchase orders are created in this workspace.
            </p>
          </div>
        ) : (
          cube && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    {columns.map((key) => (
                      <th
                        key={key}
                        className={`px-3.5 py-2.5 ${NUMERIC_COLS.has(key) ? 'text-right' : ''}`}
                      >
                        {key.replaceAll('_', ' ')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {cube.data.map((row, index) => (
                    <tr key={index} className="transition hover:bg-slate-50/80">
                      {columns.map((key) => {
                        const raw = row[key];
                        if (key === 'currency') {
                          return (
                            <td key={key} className="px-3.5 py-2.5">
                              <span className="inline-flex rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                                {String(raw ?? '—')}
                              </span>
                            </td>
                          );
                        }
                        if (key === 'total_spend' || key === 'avg_spend') {
                          return (
                            <td
                              key={key}
                              className="px-3.5 py-2.5 text-right font-semibold text-slate-900 tabular-nums"
                            >
                              {raw == null
                                ? '—'
                                : Number(raw).toLocaleString('en-IN', {
                                    maximumFractionDigits: 2,
                                  })}
                            </td>
                          );
                        }
                        if (key === 'po_count') {
                          return (
                            <td key={key} className="px-3.5 py-2.5 text-right text-slate-700 tabular-nums">
                              {raw == null ? '—' : Number(raw).toLocaleString('en-IN')}
                            </td>
                          );
                        }
                        return (
                          <td key={key} className="px-3.5 py-2.5 font-medium text-slate-800">
                            {String(raw ?? '—')}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>
    </Card>
  );
}
