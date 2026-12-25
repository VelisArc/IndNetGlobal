'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import api, { apiErrorMessage } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';

type Version = { id: string; version: number; created_at: string; notes?: string; file_size_mb?: number };

export function DocumentVersionManager({ selected, canManage, onClose, onChange }: {
  selected: { id: string; name: string } | null;
  canManage: boolean;
  onClose: () => void;
  onChange: () => void;
}) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState('');
  const [restore, setRestore] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const requestId = useRef('');
  const fileInput = useRef<HTMLInputElement>(null);
  const id = selected?.id;
  const load = useCallback(async () => {
    if (!id) return;
    const { data } = await api.get<Version[]>(`/private/documents/${id}/versions`);
    setVersions(data);
  }, [id]);

  useEffect(() => {
    let active = true;
    setVersions([]); setFile(null); setNotes(''); setRestore(null); setMessage(''); requestId.current = '';
    if (id) void api.get<Version[]>(`/private/documents/${id}/versions`)
      .then(({ data }) => { if (active) setVersions(data); })
      .catch(error => { if (active) setMessage(apiErrorMessage(error, 'Could not load versions')); });
    return () => { active = false; };
  }, [id]);

  async function save(version?: number) {
    if (!id || (version === undefined && !file)) return;
    setBusy(true); setMessage('');
    try {
      if (version !== undefined) {
        await api.post(`/private/documents/${id}/versions/${version}/restore`);
      } else {
        const form = new FormData();
        form.append('file', file!);
        requestId.current ||= crypto.randomUUID();
        form.append('client_request_id', requestId.current);
        if (notes.trim()) form.append('notes', notes.trim());
        await api.post(`/private/documents/${id}/versions`, form);
      }
      setFile(null); setNotes(''); setRestore(null); requestId.current = '';
      if (fileInput.current) fileInput.current.value = '';
      onChange();
      setMessage('Version saved.');
      await load();
    } catch (error) {
      setMessage(apiErrorMessage(error, 'Could not confirm the change. Refresh history before retrying.'));
    } finally { setBusy(false); }
  }

  async function download(version: number) {
    if (!id) return;
    setBusy(true); setMessage('');
    try {
      const response = await api.get(`/private/documents/${id}/versions/${version}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url; link.download = `${selected?.name || 'document'}-v${version}`;
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { setMessage(apiErrorMessage(error, 'Could not download version')); }
    finally { setBusy(false); }
  }

  return <Modal isOpen={!!selected} onClose={() => { if (!busy) onClose(); }} title={`Version history · ${selected?.name || ''}`}>
    <div className="space-y-4 text-sm">
      {message && <p role="status" className="text-slate-700">{message}</p>}
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void load().catch(error => setMessage(apiErrorMessage(error, 'Could not refresh history')))}>Refresh history</Button>
      {!versions.length && <p className="text-slate-500">No recorded revisions yet. The original is retained when the first revision is uploaded.</p>}
      {versions.map(item => <div key={item.id} className="border-b border-slate-200 pb-2">
        <p className="font-semibold">Version {item.version} · {new Date(item.created_at).toLocaleString()}</p>
        {item.notes && <p className="text-slate-600">{item.notes}</p>}
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void download(item.version)}>Download</Button>
          {canManage && <Button size="sm" variant="outline" disabled={busy} onClick={() => setRestore(item.version)}>Restore</Button>}
        </div>
      </div>)}
      {restore !== null && <div className="space-x-2">
        <span>Restore version {restore} as a new revision?</span>
        <Button size="sm" disabled={busy} onClick={() => void save(restore)}>Confirm</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setRestore(null)}>Cancel</Button>
      </div>}
      {canManage && <div className="space-y-2">
        <label className="block">New revision file<input ref={fileInput} type="file" disabled={busy} onChange={e => { setFile(e.target.files?.[0] || null); requestId.current = ''; }} className="block mt-1" /></label>
        <label className="block">Revision notes<input value={notes} maxLength={2000} disabled={busy} onChange={e => { setNotes(e.target.value); requestId.current = ''; }} className="block w-full border p-2" /></label>
        <p>Uploading or restoring a revision cancels pending signature requests.</p>
        <Button disabled={busy || !file} onClick={() => void save()}>Upload revision</Button>
      </div>}
    </div>
  </Modal>;
}
