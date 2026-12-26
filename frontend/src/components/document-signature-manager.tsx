'use client';

import { useCallback, useEffect, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';

type RequestRow = { id: string; signer_name: string; signer_email: string; status: string; expires_at?: string; signed_at?: string };
type Page = { items: RequestRow[]; total_pages: number };

export function DocumentSignatureManager({ selected, onClose }: {
  selected: { id: string; name: string } | null; onClose: () => void;
}) {
  const id = selected?.id;
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!id) return;
    const { data } = await api.get<Page>('/private/documents/' + id + '/signature/requests', { params: { page } });
    setRows(data.items); setPages(data.total_pages);
  }, [id, page]);

  useEffect(() => {
    setPage(1); setName(''); setEmail(''); setLink(''); setMessage(''); setRows([]);
  }, [id]);
  useEffect(() => {
    let active = true;
    if (id) void api.get<Page>('/private/documents/' + id + '/signature/requests', { params: { page } })
      .then(({ data }) => { if (active) { setRows(data.items); setPages(data.total_pages); } })
      .catch(error => { if (active) setMessage(apiErrorMessage(error, 'Could not load signing requests')); });
    return () => { active = false; };
  }, [id, page]);

  async function act(path: string, body?: object) {
    if (!id) return;
    setBusy(true); setMessage(''); setLink('');
    try {
      const { data } = await api.post('/private/documents/' + id + '/signature/' + path, body);
      if (data.signing_url) { setLink(data.signing_url); setName(''); setEmail(''); }
      setMessage(data.signing_url ? 'Signing link created. Share it securely with the signer.' : 'Signing request cancelled.');
      if (page === 1) await load(); else setPage(1);
    } catch (error) { setMessage(apiErrorMessage(error, 'Could not confirm the change. Refresh before retrying.')); }
    finally { setBusy(false); }
  }

  return <Modal isOpen={!!selected} onClose={() => { if (!busy) onClose(); }} title={'Signing requests · ' + (selected?.name || '')}>
    <div className="space-y-4 text-sm">
      {message && <p role="status">{message}</p>}
      {link && <div className="space-y-2">
        <label className="block">Private signing link
          <input readOnly value={link} onFocus={event => event.currentTarget.select()} className="mt-1 w-full rounded border p-2" />
        </label>
        <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(link)
          .then(() => setMessage('Link copied.')).catch(() => setMessage('Select and copy the link above.'))}>Copy link</Button>
      </div>}
      <form className="space-y-2" onSubmit={event => { event.preventDefault(); void act('request', { signer_name: name.trim(), signer_email: email.trim() }); }}>
        <label className="block">Signer name
          <input required minLength={2} maxLength={200} value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded border p-2" />
        </label>
        <label className="block">Signer email
          <input required type="email" maxLength={255} value={email} onChange={e => setEmail(e.target.value)} className="mt-1 w-full rounded border p-2" />
        </label>
        <Button type="submit" disabled={busy}>Create signing link</Button>
      </form>
      <div className="space-y-2">
        <h3 className="font-semibold">Request history</h3>
        {!rows.length && <p className="text-slate-500">No signing requests on this page.</p>}
        {rows.map(row => <div key={row.id} className="border-b pb-2">
          <p>{row.signer_name} · {row.status}</p><p className="text-slate-600">{row.signer_email}</p>
          {row.expires_at && <p className="text-xs">Expires {new Date(row.expires_at).toLocaleString()}</p>}
          {['pending', 'expired'].includes(row.status) && <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void act('requests/' + row.id + '/reissue')}>Reissue link</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void act('requests/' + row.id + '/cancel')}>Cancel</Button>
          </div>}
        </div>)}
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={busy || page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>{page} / {pages}</span>
          <Button size="sm" variant="outline" disabled={busy || page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      </div>
    </div>
  </Modal>;
}
