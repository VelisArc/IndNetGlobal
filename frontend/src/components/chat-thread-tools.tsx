'use client';

import { useEffect, useState } from 'react';
import { FileText, Pin, Search, X } from 'lucide-react';
import { apiGet, apiErrorMessage } from '@/lib/api';

type PinRow = { message_id: string; pinned_at: string };
type SearchRow = { id: string; content?: string; created_at: string; is_deleted?: boolean };
type FileRow = { messageId: string; index: number; name: string };
type ToolTab = 'search' | 'pins' | 'files';

export function ChatThreadTools({ conversationId, initialTab, messages, files, pinRevision, onClose, onJump, onDownload }: {
  conversationId: string;
  initialTab: ToolTab;
  messages: SearchRow[];
  files: FileRow[];
  pinRevision: number;
  onClose: () => void;
  onJump: (id: string) => void;
  onDownload: (messageId: string, index: number, name: string) => void;
}) {
  const [tab, setTab] = useState<ToolTab>(initialTab);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchRow[]>([]);
  const [pins, setPins] = useState<PinRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  useEffect(() => {
    let live = true;
    setError('');
    if (tab !== 'pins') return;
    setLoading(true);
    apiGet<PinRow[]>(`/private/chat/conversations/${conversationId}/pinned-messages`)
      .then(data => { if (live) setPins(data); })
      .catch(e => { if (live) setError(apiErrorMessage(e, 'Could not load pinned messages')); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [conversationId, tab, pinRevision]);
  useEffect(() => {
    let live = true;
    if (tab !== 'search') return;
    setResults([]); setError(''); setLoading(false);
    if (!query.trim()) return;
    const timer = window.setTimeout(() => {
      setLoading(true);
      apiGet<SearchRow[]>('/private/chat/search/messages', { q: query.trim(), conversationId })
        .then(data => { if (live) setResults(data); })
        .catch(e => { if (live) setError(apiErrorMessage(e, 'Search failed')); })
        .finally(() => { if (live) setLoading(false); });
    }, 300);
    return () => { live = false; window.clearTimeout(timer); };
  }, [conversationId, query, tab]);
  const jump = (id: string) => { onJump(id); onClose(); };
  return <aside aria-label="Conversation tools" className="chat-tools-panel">
    <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
      <h2 className="text-sm font-semibold text-slate-800">Conversation tools</h2>
      <button type="button" onClick={onClose} aria-label="Close conversation tools" className="chat-icon-button"><X className="h-4 w-4" /></button>
    </div>
    <div className="flex gap-1 border-b border-slate-200 px-3 py-2">
      {(['search', 'pins', 'files'] as const).map(value => <button type="button" key={value} aria-pressed={tab === value}
        onClick={() => setTab(value)} className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize ${tab === value ? 'bg-sky-100 text-sky-800' : 'text-slate-600 hover:bg-slate-100'}`}>
        {value === 'pins' ? 'Pinned' : value}
      </button>)}
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto p-3">
      {tab === 'search' && <>
        <label className="flex items-center gap-2 rounded-lg border border-slate-300 px-2.5 text-slate-500">
          <Search className="h-4 w-4 shrink-0" />
          <input value={query} onChange={e => setQuery(e.target.value)} autoFocus placeholder="Search this conversation" className="min-w-0 flex-1 py-2 text-sm text-slate-800 outline-none" />
        </label>
        {!query.trim() && <p className="mt-3 text-xs text-slate-500">Find messages across this conversation.</p>}
        {!loading && query.trim() && !results.length && !error && <p className="mt-3 text-xs text-slate-500">No matching messages.</p>}
        {results.map(row => <button key={row.id} onClick={() => jump(row.id)} className="mt-2 block w-full rounded-lg border border-slate-200 p-2.5 text-left hover:bg-slate-50">
          <span className="line-clamp-3 text-sm text-slate-700">{row.content || 'Attachment'}</span>
          <span className="mt-1 block text-[11px] text-slate-500">{new Date(row.created_at).toLocaleString()}</span>
        </button>)}
      </>}
      {tab === 'pins' && !loading && !pins.length && <p className="text-xs text-slate-500">Pin a message from its action menu to keep it here.</p>}
      {tab === 'pins' && pins.map(pin => {
        const message = messages.find(m => m.id === pin.message_id);
        return <button key={pin.message_id} onClick={() => jump(pin.message_id)} className="mb-2 flex w-full items-start gap-2 rounded-lg border border-slate-200 p-2.5 text-left text-sm text-slate-700 hover:bg-slate-50">
          <Pin className="h-4 w-4 shrink-0 text-sky-700" /><span className="line-clamp-3">{message?.content || 'Pinned message · open thread position'}</span>
        </button>;
      })}
      {tab === 'files' && <>
        <p className="mb-2 text-xs text-slate-500">Attachments in loaded messages</p>
        {!files.length && <p className="text-xs text-slate-500">No attachments in the loaded history.</p>}
        {files.map(file => <button key={file.messageId + ':' + file.index} onClick={() => onDownload(file.messageId, file.index, file.name)}
          className="mb-2 flex w-full items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-left text-sm text-slate-700 hover:bg-slate-50">
          <FileText className="h-4 w-4 shrink-0 text-sky-700" /><span className="truncate">{file.name}</span>
        </button>)}
      </>}
      {loading && <p role="status" className="mt-3 text-xs text-slate-500">Loading...</p>}
      {error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}
    </div>
  </aside>;
}
