'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface Review {
  id: string; provider_order_id: string; provider_payment_id: string; provider_refund_id: string;
  amount_minor: string; currency: string; outcome: string; reason: string; status: string;
  reviewed_by?: string; review_evidence?: string;
}

export function GatewayRefundReviews({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [status, setStatus] = useState('open');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Review[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [evidence, setEvidence] = useState('');
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      const data = await apiGet<{ items: Review[]; total: number }>(
        `/private/payment/gateway/refund-reviews?status=${status}&page=${page}&limit=25`);
      setRows(data.items); setTotal(data.total);
    } catch { toast.error('Could not load refund reviews'); }
    finally { setLoading(false); }
  }, [open, status, page]);
  useEffect(() => { setSelected(null); setEvidence(''); void load(); }, [load]);
  const save = async () => {
    if (!selected || evidence.trim().length < 5) return;
    setSaving(true);
    try {
      await apiPost(`/private/payment/gateway/refund-reviews/${selected}/review`, { evidence: evidence.trim() });
      toast.success('Review recorded'); setSelected(null); setEvidence(''); await load();
    } catch { toast.error('Could not record the review. Refresh the queue and try again.'); }
    finally { setSaving(false); }
  };
  return <Modal isOpen={open} onClose={onClose} title="Refund event reviews" size="lg">
    <div className="space-y-3 text-sm">
      <p>Investigate signed provider events that could not be applied to the ledger. Recording a review does not change balances.</p>
      <label>Show <select className="ml-2 border p-1" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
        <option value="open">Open</option><option value="reviewed">Reviewed</option><option value="all">All</option>
      </select></label>
      {loading ? <p>Loading…</p> : rows.length === 0 ? <p>No matching events.</p> : rows.map(row =>
        <div key={row.id} className="space-y-1 border border-slate-200 p-3">
          <p className="font-semibold">{row.reason} · {row.outcome} · {row.status}</p>
          <p>{row.amount_minor} minor units ({row.currency})</p>
          <p className="break-all text-xs">Order {row.provider_order_id} · Payment {row.provider_payment_id} · Refund {row.provider_refund_id}</p>
          {row.status === 'reviewed' && <p className="text-xs">{row.reviewed_by} · {row.review_evidence}</p>}
          {row.status === 'open' && <Button size="sm" variant="outline" onClick={() => { setSelected(row.id); setEvidence(''); }}>Record review</Button>}
          {selected === row.id && <div className="space-y-2">
            <label>Investigation evidence<textarea className="block w-full border p-2" maxLength={2000} value={evidence} onChange={e => setEvidence(e.target.value)} /></label>
            <Button size="sm" isLoading={saving} disabled={evidence.trim().length < 5} onClick={() => void save()}>Save review</Button>
          </div>}
        </div>)}
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span>Page {page} of {Math.max(1, Math.ceil(total / 25))}</span>
        <Button size="sm" variant="outline" disabled={page * 25 >= total} onClick={() => setPage(page + 1)}>Next</Button>
      </div>
    </div>
  </Modal>;
}
