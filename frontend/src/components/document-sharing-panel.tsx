'use client';

import { useEffect, useState } from 'react';
import { Download, Eye, Share2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import api, { apiErrorMessage } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';

type Member = { id: string; first_name: string; last_name: string; email: string };
type Access = { id: string; user_id: string; permission: string; user: Member };
type SharedDocument = { id: string; name: string; type: string; version: number; permission: string };
type Selection = { id: string; name: string };

export function DocumentSharingManager({ selected, onClose }: { selected: Selection | null; onClose: () => void }) {
  const [access, setAccess] = useState<Access[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [recipient, setRecipient] = useState('');
  const [search, setSearch] = useState('');
  const [permission, setPermission] = useState('view');
  const [busy, setBusy] = useState(false);

  async function refresh(id: string) {
    const response = await api.get<Access[]>('/private/document-sharing/' + id + '/access');
    setAccess(response.data);
  }
  async function findMembers(q = '') {
    const response = await api.get<Member[]>('/private/document-sharing/members', { params: { q } });
    setMembers(response.data);
  }
  const selectedId = selected?.id;
  useEffect(() => {
    setAccess([]); setMembers([]); setRecipient(''); setSearch(''); setPermission('view');
    if (!selectedId) return;
    let active = true;
    Promise.all([
      api.get<Access[]>('/private/document-sharing/' + selectedId + '/access'),
      api.get<Member[]>('/private/document-sharing/members'),
    ]).then(([a, m]) => { if (active) { setAccess(a.data); setMembers(m.data); } })
      .catch(error => { if (active) toast.error(apiErrorMessage(error, 'Unable to load sharing')); });
    return () => { active = false; };
  }, [selectedId]);

  async function action(work: () => Promise<unknown>, message: string) {
    if (!selected || busy) return;
    setBusy(true);
    try { await work(); await refresh(selected.id); toast.success(message); }
    catch (error) { toast.error(apiErrorMessage(error, 'Sharing update failed')); }
    finally { setBusy(false); }
  }

  return <Modal isOpen={!!selected} onClose={onClose} title={'Document sharing · ' + (selected?.name || '')}>
    {selected && <div className="space-y-4">
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void findMembers(search).catch(error => toast.error(apiErrorMessage(error, 'Member search failed'))); }}>
        <input aria-label="Search workspace members" className="min-w-0 flex-1 rounded border p-2 text-sm" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name or email" />
        <Button type="submit" variant="outline">Search</Button>
      </form>
      <label className="block text-sm">Recipient
        <select className="mt-1 w-full rounded border p-2" value={recipient} onChange={e => setRecipient(e.target.value)}>
          <option value="">Select a member</option>
          {members.map(m => <option key={m.id} value={m.id}>{m.first_name} {m.last_name} · {m.email}</option>)}
        </select>
      </label>
      <label className="block text-sm">Permission
        <select className="mt-1 w-full rounded border p-2" value={permission} onChange={e => setPermission(e.target.value)}>
          <option value="view">View supported previews</option>
          <option value="download">Download</option>
          <option value="edit">Download and upload revisions</option>
        </select>
      </label>
      <Button disabled={!recipient || busy} onClick={() => void action(async () => {
        await api.post('/private/documents/share', { document_id: selected.id, user_ids: [recipient], permission });
        setRecipient('');
      }, 'Access saved')}>Save access</Button>
      <div className="space-y-2">
        <h3 className="font-semibold">Current access</h3>
        {!access.length && <p className="text-sm text-text-muted">No shared access.</p>}
        {access.map(a => <div key={a.id} className="flex items-center justify-between gap-2 text-sm">
          <span>{a.user.first_name} {a.user.last_name} · {a.permission}</span>
          <Button variant="outline" disabled={busy} onClick={() => void action(
            () => api.delete('/private/document-sharing/' + selected.id + '/access/' + a.user_id), 'Access revoked')}>Revoke</Button>
        </div>)}
      </div>
    </div>}
  </Modal>;
}

export function SharedDocumentsInbox() {
  const [items, setItems] = useState<SharedDocument[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    api.get<{ items: SharedDocument[]; total: number }>('/private/document-sharing/inbox', { params: { page } })
      .then(r => { if (active) { setItems(r.data.items); setTotal(r.data.total); setError(''); } })
      .catch(e => { if (active) setError(apiErrorMessage(e, 'Unable to load shared documents')); });
    return () => { active = false; };
  }, [page, refresh]);

  async function open(doc: SharedDocument, preview: boolean) {
    const tab = preview ? window.open('', '_blank') : null;
    if (preview && !tab) { toast.error('Allow pop-ups to preview this document'); return; }
    if (tab) tab.opener = null;
    try {
      const r = await api.get('/private/document-sharing/' + doc.id + '/file', { params: preview ? { preview: 1 } : {}, responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      if (tab) tab.location.href = url;
      else { const a = document.createElement('a'); a.href = url; a.download = doc.name; a.click(); }
      window.setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch { tab?.close(); toast.error('Unable to open document. Preview supports PDF, images and text.'); }
  }
  async function upload(doc: SharedDocument, file?: File) {
    if (!file) return;
    const form = new FormData();
    form.append('file', file); form.append('client_request_id', crypto.randomUUID());
    try {
      await api.post('/private/document-sharing/' + doc.id + '/versions', form);
      toast.success('Revision uploaded'); setRefresh(v => v + 1);
    } catch (error) { toast.error(apiErrorMessage(error, 'Revision upload failed')); }
  }
  return <Card variant="premium" className="space-y-3">
    <div className="flex items-center gap-2"><Share2 className="h-4 w-4" /><h3 className="font-semibold">Shared with me</h3></div>
    {error && <p role="alert" className="text-sm text-danger-600">{error}</p>}
    {!error && !items.length && <p className="text-sm text-text-muted">No documents shared with you.</p>}
    {items.map(doc => <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
      <span className="text-sm">{doc.name} · {doc.permission}</span>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={() => void open(doc, true)}><Eye className="h-4 w-4" /> Preview</Button>
        {doc.permission !== 'view' && <Button size="sm" variant="outline" onClick={() => void open(doc, false)}><Download className="h-4 w-4" /> Download</Button>}
        {doc.permission === 'edit' && <label className="flex cursor-pointer items-center gap-1 rounded border px-2 text-sm">
          <Upload className="h-4 w-4" /> Revision
          <input type="file" className="sr-only" onChange={e => { void upload(doc, e.target.files?.[0]); e.target.value = ''; }} />
        </label>}
      </div>
    </div>)}
    {total > 50 && <div className="flex items-center gap-2">
      <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
      <span className="text-sm">Page {page}</span>
      <Button size="sm" variant="outline" disabled={page * 50 >= total} onClick={() => setPage(page + 1)}>Next</Button>
    </div>}
  </Card>;
}
