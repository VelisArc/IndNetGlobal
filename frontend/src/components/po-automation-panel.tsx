'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

type Job = {
  id: string;
  quote_id: string;
  purchase_order_id: string | null;
  status: 'pending' | 'running' | 'completed' | 'failed';
  attempts: number;
  error_code: string | null;
  created_at: string;
};
type Page = { items: Job[]; total: number; page: number; enabled: boolean };

export function PoAutomationPanel() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const result = await apiGet<Page>('/private/procurement/po-automation', { page });
      setData(result);
      setError(false);
    } catch {
      setError(true);
    }
  }, [page]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const retry = async (id: string) => {
    setBusy(id);
    try {
      await apiPost('/private/procurement/po-automation/' + id + '/retry');
      toast.success('Automation job queued for retry');
      await load();
    } catch {
      toast.error('Could not retry the automation job');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-text">Purchase order automation</h3>
          <Button variant="outline" onClick={() => void load()}>Refresh</Button>
        </div>
        <p className="text-sm text-text-muted">
          {data ? (data.enabled ? 'Enabled for newly accepted quotes.' : 'Paused by the platform feature setting.')
            : 'Loading automation status.'}
        </p>
        {error && <p role="alert" className="text-sm text-red-600">Could not load automation status.</p>}
        {data && data.items.length === 0 && <p className="text-sm text-text-muted">No automation jobs yet.</p>}
        {data?.items.map(job => (
          <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2">
            <div className="min-w-0 text-sm">
              <p className="font-medium">{job.status} · {job.attempts} attempt(s)</p>
              <p className="break-all text-text-muted">Quote {job.quote_id}</p>
              {job.purchase_order_id && <p className="break-all text-text-muted">PO {job.purchase_order_id}</p>}
              {job.error_code && <p className="text-text-muted">{job.error_code.replaceAll('_', ' ')}</p>}
            </div>
            {job.status === 'failed' && <Button variant="outline" disabled={!!busy || !data.enabled}
              onClick={() => void retry(job.id)}>Retry</Button>}
          </div>
        ))}
        {data && data.total > 50 && <div className="flex items-center gap-3">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
          <span className="text-sm">Page {page}</span>
          <Button variant="outline" disabled={page * 50 >= data.total} onClick={() => setPage(p => p + 1)}>Next</Button>
        </div>}
      </div>
    </Card>
  );
}
