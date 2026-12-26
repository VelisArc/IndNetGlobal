'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCheck, Ellipsis, Pencil, Pin, Trash2, X } from 'lucide-react';
import { apiDelete, apiErrorMessage, apiGet, apiPost, apiPut } from '@/lib/api';
import { toast } from 'sonner';

export function ChatMessageActions({ message, mine, conversationId, pinned, onUpdated, onPinChanged, getName }: {
  message: { id: string; content?: string };
  mine: boolean;
  conversationId: string;
  pinned: boolean;
  onUpdated: (message: unknown) => void;
  onPinChanged: () => void;
  getName: (id: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<'edit' | 'reads' | null>(null);
  const [content, setContent] = useState('');
  const [reads, setReads] = useState<{ user_id: string; read_at: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open && !dialog) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); setDialog(null); } };
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('keydown', key); window.addEventListener('mousedown', outside);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('mousedown', outside); };
  }, [open, dialog]);

  async function run(action: () => Promise<void>) {
    setOpen(false); setBusy(true);
    try { await action(); }
    catch (e) { toast.error(apiErrorMessage(e, 'Could not update message')); }
    finally { setBusy(false); }
  }
  function pin() {
    void run(async () => {
      const path = `/private/chat/conversations/${conversationId}/pinned-messages`;
      if (pinned) await apiDelete(path + '/' + message.id);
      else await apiPost(path, { message_id: message.id });
      onPinChanged(); toast.success(pinned ? 'Message unpinned' : 'Message pinned for the conversation');
    });
  }
  function save() {
    if (!content.trim()) return;
    void run(async () => {
      const updated = await apiPut(`/private/chat/messages/${message.id}`, { content: content.trim() });
      onUpdated(updated); setDialog(null); toast.success('Message updated');
    });
  }
  function remove() {
    setOpen(false);
    if (!window.confirm('Delete this message?')) return;
    void run(async () => {
      await apiDelete(`/private/chat/messages/${message.id}`);
      onUpdated({ id: message.id, is_deleted: true, content: '[Message deleted]', attachments: [], reactions: [] });
      onPinChanged(); toast.success('Message deleted');
    });
  }
  function showReads() {
    setReads([]);
    void run(async () => {
      const rows = await apiGet<{ user_id: string; read_at: string }[]>(`/private/chat/messages/${message.id}/read-receipts`);
      setReads(rows); setDialog('reads');
    });
  }
  return <div ref={root} className="relative">
    <button type="button" className="chat-message-menu-button" disabled={busy} aria-label="Message actions" aria-expanded={open} onClick={() => setOpen(v => !v)}>
      <Ellipsis className="h-4 w-4" />
    </button>
    {open && <div className="chat-message-menu">
      <button type="button" onClick={pin}><Pin className="h-4 w-4" />{pinned ? 'Unpin message' : 'Pin message'}</button>
      {mine && <>
        <button type="button" onClick={() => { setContent(message.content || ''); setOpen(false); setDialog('edit'); }}><Pencil className="h-4 w-4" />Edit message</button>
        <button type="button" onClick={showReads}><CheckCheck className="h-4 w-4" />Read receipts</button>
        <button type="button" onClick={remove} className="text-red-700"><Trash2 className="h-4 w-4" />Delete message</button>
      </>}
    </div>}
    {dialog && typeof document !== 'undefined' && createPortal(
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/35 p-4">
        <section role="dialog" aria-modal="true" aria-label={dialog === 'edit' ? 'Edit message' : 'Read receipts'} className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
          <header className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-slate-800">{dialog === 'edit' ? 'Edit message' : 'Read receipts'}</h2>
            <button type="button" onClick={() => setDialog(null)} aria-label="Close dialog" className="chat-icon-button"><X className="h-4 w-4" /></button>
          </header>
          {dialog === 'edit' ? <>
            <textarea autoFocus value={content} onChange={e => setContent(e.target.value)} rows={4} className="w-full rounded-lg border border-slate-300 p-2 text-sm text-slate-800" />
            <button type="button" disabled={busy || !content.trim()} onClick={save} className="chat-primary-button mt-3">Save changes</button>
          </> : reads.length ? <ul className="space-y-2 text-sm text-slate-600">{reads.map(row =>
            <li key={row.user_id} className="flex justify-between gap-2"><span>{getName(row.user_id)}</span><time className="text-xs">{new Date(row.read_at).toLocaleString()}</time></li>
          )}</ul> : <p className="text-sm text-slate-600">No read receipts yet.</p>}
        </section>
      </div>, document.body)}
  </div>;
}
