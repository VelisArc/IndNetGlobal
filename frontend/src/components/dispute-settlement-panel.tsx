'use client';

import { useState } from 'react';
import { apiPost, apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export interface SettlementEvent {
  revision: number; action: string; reference?: string | null; notes: string; created_at: string;
}

export function DisputeSettlementPanel({ id, viewer, canReview = false, status, revision = 0, history = [], onUpdated }: {
  id: string; viewer: 'buyer' | 'seller' | 'platform'; canReview?: boolean; status?: string;
  revision?: number; history?: SettlementEvent[]; onUpdated: (value: any) => void;
}) {
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [decision, setDecision] = useState('confirm');
  const [busy, setBusy] = useState(false);
  if (!status || status === 'not_required') return null;
  const submit = async () => {
    if (notes.trim().length < 5 || (viewer === 'seller' && reference.trim().length < 3)) return;
    const base = viewer === 'platform' ? `/private/admin/disputes/${id}` : `/private/disputes/${id}`;
    const path = viewer === 'seller' ? 'submit' : 'review';
    const body = viewer === 'seller' ? { revision, reference: reference.trim(), notes: notes.trim() }
      : { revision, decision, notes: notes.trim() };
    setBusy(true);
    try {
      const updated = await apiPost<any>(`${base}/settlement/${path}`, body);
      setNotes(''); setReference(''); setDecision('confirm'); onUpdated(updated); toast.success('Settlement updated');
    } catch (error) { toast.error(apiErrorMessage(error, 'Could not update settlement. Refresh the case and try again.')); }
    finally { setBusy(false); }
  };
  const canSubmit = viewer === 'seller' && status === 'pending';
  const canBuyerReview = viewer === 'buyer' && status === 'submitted';
  const canPlatformReview = viewer === 'platform' && canReview && status === 'challenged';
  return <section className="space-y-3 border border-slate-200 bg-white p-3 text-xs text-slate-700">
    <h3 className="font-semibold">Resolution fulfillment · {status.replace(/_/g, ' ')}</h3>
    <p>Record fulfillment evidence and review the outcome. Financial transfers require separate processing.</p>
    {history.map(event => <div key={event.revision} className="border-l-2 border-slate-200 pl-2">
      <p className="font-medium">{event.action.replace(/_/g, ' ')} · {new Date(event.created_at).toLocaleString()}</p>
      {event.reference && <p className="break-all">Reference: {event.reference}</p>}
      <p className="whitespace-pre-wrap">{event.notes}</p>
    </div>)}
    {(canSubmit || canBuyerReview || canPlatformReview) && <div className="space-y-2">
      {canSubmit ? <label className="block">Fulfillment reference<input maxLength={200} className="block w-full border p-2" value={reference} onChange={e => setReference(e.target.value)} placeholder="Receipt, credit or shipment reference" /></label> :
        <label className="block">Decision<select className="ml-2 border p-1" value={decision} onChange={e => setDecision(e.target.value)}>
          <option value="confirm">Confirm fulfillment</option><option value={canPlatformReview ? 'request_changes' : 'challenge'}>{canPlatformReview ? 'Request changes' : 'Challenge fulfillment'}</option>
        </select></label>}
      <label className="block">Evidence and notes<textarea maxLength={2000} className="block w-full border p-2" value={notes} onChange={e => setNotes(e.target.value)} /></label>
      <Button size="sm" isLoading={busy} disabled={notes.trim().length < 5 || (canSubmit && reference.trim().length < 3)} onClick={() => void submit()}>
        {canSubmit ? 'Submit fulfillment' : 'Save review'}
      </Button>
    </div>}
  </section>;
}
