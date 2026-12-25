'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import { Modal } from '@/components/ui/modal';

type Hold = {
  id: string; document_id: string; document_name?: string; reason: string;
  placed_by: string; created_at: string; released_at: string | null; release_reason: string | null;
};
export type HoldDocument = { id: string; name: string };

export function DocumentHoldManager({ selected, onSelect }: {
  selected: HoldDocument | null; onSelect: (doc: HoldDocument | null) => void;
}) {
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [active, setActive] = useState<Hold[]>([]);
  const [history, setHistory] = useState<Hold[]>([]);
  const [reason, setReason] = useState('');
  const [releaseId, setReleaseId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const requestId = useRef('');
  const selectedId = selected?.id;
  const loadActive = useCallback(async () => {
    const { data } = await api.get('/private/document-holds', { params: { page } });
    setActive(data.items); setTotal(data.total);
  }, [page]);
  const loadHistory = useCallback(async () => {
    if (!selectedId) return;
    const { data } = await api.get<Hold[]>(`/private/document-holds/documents/${selectedId}`);
    setHistory(data);
  }, [selectedId]);
  useEffect(() => {
    void loadActive().catch(e => setMessage(apiErrorMessage(e, 'Could not load legal holds')));
  }, [loadActive]);
  useEffect(() => {
    setHistory([]); setReason(''); setReleaseId(null); requestId.current = '';
    if (selectedId) void loadHistory().catch(e => setMessage(apiErrorMessage(e, 'Could not load hold history')));
  }, [selectedId, loadHistory]);

  async function submit() {
    if (!selectedId || reason.trim().length < 3) return;
    setBusy(true); setMessage('');
    try {
      if (releaseId) {
        await api.post(`/private/document-holds/${releaseId}/release`, { reason: reason.trim() });
      } else {
        requestId.current ||= crypto.randomUUID();
        await api.post(`/private/document-holds/documents/${selectedId}`, {
          client_request_id: requestId.current, reason: reason.trim(),
        });
      }
      requestId.current = ''; setReason(''); setReleaseId(null);
      await Promise.all([loadHistory(), loadActive()]);
      setMessage('Legal hold updated.');
    } catch (e) { setMessage(apiErrorMessage(e, 'Could not update legal hold')); }
    finally { setBusy(false); }
  }

  async function downloadEvidence() {
    if (!selectedId) return;
    setBusy(true); setMessage('');
    try {
      const { data } = await api.get(`/private/document-holds/documents/${selectedId}/evidence`);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url; link.download = `document-${selectedId}-hold-evidence.json`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Evidence manifest downloaded. Check file statuses in the manifest.');
    } catch (e) { setMessage(apiErrorMessage(e, 'Could not export evidence')); }
    finally { setBusy(false); }
  }
  return <section className="space-y-3 border border-slate-200 bg-white p-4">
    <h2 className="text-lg font-semibold">Active legal holds</h2>
    {!active.length && <p className="text-sm text-slate-600">No active holds on this page.</p>}
    {active.map(h => <button key={h.id} className="block text-left text-sm underline"
      onClick={() => { setMessage(''); onSelect({ id: h.document_id, name: h.document_name || h.document_id }); }}>
      {h.document_name || h.document_id} · {h.reason}
    </button>)}
    {total > 25 && <div className="flex gap-3 text-sm">
      <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button>
      <span>Page {page}</span>
      <button disabled={page * 25 >= total} onClick={() => setPage(p => p + 1)}>Next</button>
    </div>}
    {message && <p role="status" className="text-sm">{message}</p>}
    <Modal isOpen={!!selected} onClose={() => !busy && onSelect(null)} title={`Legal holds · ${selected?.name || ''}`}>
      <div className="space-y-3">
        {!!history.length && <button className="text-sm underline" disabled={busy}
          onClick={() => void downloadEvidence()}>Download evidence manifest</button>}
        {history.map(h => <div key={h.id} className="border border-slate-200 p-3 text-sm">
          <p className="font-semibold">{h.released_at ? 'Released' : 'Active'} · {new Date(h.created_at).toLocaleDateString()}</p>
          <p>{h.reason}</p>
          {h.released_at ? <p>Release reason · {h.release_reason}</p> :
            <button className="mt-2 underline" onClick={() => { setReleaseId(h.id); setReason(''); requestId.current = ''; }}>Release this hold</button>}
        </div>)}
        <label className="block text-sm font-semibold">{releaseId ? 'Release reason' : 'New hold reason'}
          <textarea className="mt-1 block w-full border border-slate-300 p-2" value={reason} maxLength={2000}
            onChange={e => { setReason(e.target.value); requestId.current = ''; }} />
        </label>
        <div className="flex gap-3">
          <button className="bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50"
            disabled={busy || reason.trim().length < 3} onClick={() => void submit()}>
            {releaseId ? 'Confirm release' : 'Place hold'}
          </button>
          {releaseId && <button onClick={() => { setReleaseId(null); setReason(''); }}>Cancel release</button>}
        </div>
        {message && <p role="status" className="text-sm">{message}</p>}
      </div>
    </Modal>
  </section>;
}
