'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface Refund { refund_id: string; amount: number; currency: string; status: string; reason: string; provider_refund_id?: string | null }

export function GatewayRefundHistory({ paymentId, canReconcile, onClose, onChanged }: {
  paymentId: string | null; canReconcile: boolean; onClose: () => void; onChanged: () => void;
}) {
  const [rows, setRows] = useState<Refund[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState<'processed' | 'failed'>('processed');
  const [evidence, setEvidence] = useState('');
  const [providerId, setProviderId] = useState('');
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    if (!paymentId) return;
    setLoading(true);
    try { setRows(await apiGet<Refund[]>(`/private/admin/payments/${paymentId}/gateway-refunds`)); }
    catch { toast.error('Could not load gateway refunds'); }
    finally { setLoading(false); }
  }, [paymentId]);
  useEffect(() => { setSelected(null); setRows([]); void load(); }, [load]);
  const reconcile = async () => {
    if (!paymentId || !selected || evidence.trim().length < 5) return;
    setSaving(true);
    try {
      await apiPost(`/private/admin/payments/${paymentId}/gateway-refunds/${selected}/reconcile`,
        { status, evidence: evidence.trim(), provider_refund_id: providerId.trim() || undefined });
      toast.success('Refund reconciled'); setSelected(null); onChanged(); await load();
    } catch { toast.error('Reconciliation failed. Check the refund status and evidence.'); }
    finally { setSaving(false); }
  };
  return <Modal isOpen={!!paymentId} onClose={onClose} title="Gateway refund history" size="md">
    <div className="space-y-3 text-sm">
      {loading ? <p>Loading refunds…</p> : rows.length === 0 ? <p>No gateway refunds found.</p> : rows.map(row =>
        <div key={row.refund_id} className="border border-slate-200 p-3">
          <p className="font-semibold">{row.amount} {row.currency} · {row.status}</p>
          <p>{row.reason}</p><p className="break-all text-xs">{row.provider_refund_id || row.refund_id}</p>
          {canReconcile && ['pending', 'review_required', 'processing'].includes(row.status) &&
            <Button size="sm" variant="outline" onClick={() => { setSelected(row.refund_id); setEvidence(''); setProviderId(''); setStatus('processed'); }}>Reconcile</Button>}
        </div>)}
      {selected && <div className="space-y-2 border border-slate-300 p-3">
        <p>Verify the provider’s records before recording a final outcome.</p>
        <label className="block">Outcome<select className="ml-2 border" value={status} onChange={e => setStatus(e.target.value as 'processed' | 'failed')}>
          <option value="processed">Processed</option><option value="failed">Failed</option></select></label>
        <label className="block">Provider reference<input className="block w-full border p-2" value={providerId} onChange={e => setProviderId(e.target.value)} /></label>
        <label className="block">Verification evidence<textarea className="block w-full border p-2" value={evidence} onChange={e => setEvidence(e.target.value)} /></label>
        <Button size="sm" isLoading={saving} disabled={evidence.trim().length < 5} onClick={() => void reconcile()}>Save outcome</Button>
      </div>}
    </div>
  </Modal>;
}
