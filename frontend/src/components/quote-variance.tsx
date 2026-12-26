'use client';

import { useEffect, useState } from 'react';
import api, { apiGet } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

type Filters = { start?: string; end?: string; currency?: string };
type Amount = number | string;
type Summary = { currency: string; order_count: number; comparable_count: number; total_spend: Amount;
  comparable_spend: Amount; quoted_total: Amount; gross_savings: Amount; overruns: Amount; savings_rate: number | null };
type Detail = { id: string; po_number: string; supplier_name: string | null; currency: string;
  total_amount: Amount; quoted_amount: Amount | null; savings: Amount | null; created_at: string };
type Report = { by_currency: Summary[]; details: Detail[]; total_pages: number; total: number };

const amount = (value: Amount | null) => value == null ? 'Unavailable' : Number(value).toLocaleString('en-IN', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});

export function QuoteVariance() {
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [currency, setCurrency] = useState('');
  const [filters, setFilters] = useState<Filters>({});
  const [page, setPage] = useState(1);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiGet<Report>('/private/analytics/savings', { ...filters, page, limit: 25 })
      .then(data => { if (active) setReport(data); })
      .catch(() => { if (active) { setReport(null); setError('Unable to load quote variance.'); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, page]);

  const apply = () => {
    if (Boolean(start) !== Boolean(end) || (start && start > end) || (currency && !/^[A-Z]{3}$/.test(currency))) {
      setError('Enter both UTC dates in order and a three-letter currency, or leave them empty.');
      return;
    }
    setPage(1);
    setFilters({ ...(start ? { start, end } : {}), ...(currency ? { currency } : {}) });
  };

  const download = async () => {
    setExporting(true);
    setError('');
    try {
      const response = await api.get('/private/analytics/savings/export', { params: filters, responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'quote-variance.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError('Export failed. Narrow the date range if it exceeds 10,000 orders.'); }
    finally { setExporting(false); }
  };

  return <Card className="space-y-4 p-5">
    <div>
      <h2 className="text-base font-bold">Quote variance</h2>
      <p className="text-xs text-slate-500">Compare purchase orders with their linked quotes. Only matching currencies and authorized quotes are included in variance.</p>
    </div>
    <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); apply(); }}>
      <label className="text-xs">From (UTC)<input className="block rounded border p-2" type="date" value={start} onChange={e => setStart(e.target.value)} /></label>
      <label className="text-xs">Through (UTC)<input className="block rounded border p-2" type="date" value={end} onChange={e => setEnd(e.target.value)} /></label>
      <label className="text-xs">Currency<input className="block w-24 rounded border p-2" placeholder="All" maxLength={3} value={currency}
        onChange={e => setCurrency(e.target.value.toUpperCase())} /></label>
      <Button type="submit" disabled={loading}>Apply</Button>
      <Button type="button" variant="outline" disabled={loading || exporting || !report} onClick={() => void download()}>Export CSV</Button>
    </form>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {loading ? <p className="text-sm">Loading quote variance…</p> : report && <>
      {!report.total && <p className="text-sm">No eligible orders in this period.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {report.by_currency.map(row => <div key={row.currency} className="rounded border p-3 text-sm">
          <strong>{row.currency}</strong>
          <p>Comparable orders {row.comparable_count} / {row.order_count}</p>
          <p>Quoted total {amount(row.quoted_total)}</p>
          <p>Comparable spend {amount(row.comparable_spend)}</p>
          <p>Gross savings {amount(row.gross_savings)}</p>
          <p>Overruns {amount(row.overruns)}</p>
          <p>Net rate {row.savings_rate == null ? 'Unavailable' : `${row.savings_rate}%`}</p>
        </div>)}
      </div>
      {!!report.total && <div className="overflow-x-auto"><table className="w-full text-left text-xs">
        <thead><tr>{['Order', 'Supplier', 'Currency', 'Order amount', 'Quote amount', 'Variance'].map(key => <th key={key} className="p-2">{key}</th>)}</tr></thead>
        <tbody>{report.details.map(row => <tr key={row.id} className="border-t">
          <td className="p-2">{row.po_number}</td><td className="p-2">{row.supplier_name || 'Unassigned'}</td>
          <td className="p-2">{row.currency}</td><td className="p-2">{amount(row.total_amount)}</td>
          <td className="p-2">{amount(row.quoted_amount)}</td><td className="p-2">{amount(row.savings)}</td>
        </tr>)}</tbody>
      </table></div>}
      {report.total_pages > 1 && <div className="flex items-center gap-3 text-xs">
        <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
        Page {page} of {report.total_pages}
        <Button type="button" variant="outline" disabled={page >= report.total_pages} onClick={() => setPage(page + 1)}>Next</Button>
      </div>}
    </>}
  </Card>;
}
