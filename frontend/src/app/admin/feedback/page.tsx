'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, MessageSquareWarning, RefreshCw, Search } from 'lucide-react';
import api, { apiGet, apiPatch, apiPost } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { AdminPageHeader, AdminTableHead, AdminTableShell, errorMessage, formatDate, StatusPill } from '@/components/admin/admin-ui';
import { FEEDBACK_CATEGORIES } from '@/lib/feedback-categories';

type Report = { id: string; user_id?: string | null; reporter_email?: string | null; user?: { first_name?: string; last_name?: string; email?: string; avatar_url?: string } | null; organization_id?: string; title: string; category: string; description: string; image_urls: string[]; page_url?: string; status: string; priority: string; admin_notes?: string; created_at: string };
type FeedbackEvent = { id: string; kind: string; status: string; priority?: string; public_message?: string; created_at: string };

export default function AdminFeedbackPage() {
  const [items, setItems] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState<Report | null>(null);
  const [notes, setNotes] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [history, setHistory] = useState<FeedbackEvent[]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [reply, setReply] = useState('');
  const [replying, setReplying] = useState(false);
  const replyId = useRef('');

  const load = useCallback(async () => {
    setLoading(true);
    try { const result = await apiGet<{ items: Report[]; totalPages: number }>('/private/admin/feedback', { q: query || undefined, status: status || undefined, category: category || undefined, page }); setItems(result.items || []); setPages(result.totalPages || 1); }
    catch (error) { toast.error(errorMessage(error, 'Could not load feedback reports')); }
    finally { setLoading(false); }
  }, [query, status, category, page]);
  useEffect(() => { void load(); }, [load]);
  const selectedId = selected?.id;
  useEffect(() => {
    let active = true;
    setHistory([]);
    if (selectedId) apiGet<FeedbackEvent[]>(`/private/admin/feedback/${selectedId}/history`)
      .then(events => { if (active) setHistory(events); })
      .catch(error => { if (active) toast.error(errorMessage(error, 'Could not load report history')); });
    return () => { active = false; };
  }, [selectedId, historyVersion]);
  useEffect(() => { setReply(''); replyId.current = ''; }, [selectedId]);

  const sendReply = async () => {
    if (!selectedId || reply.trim().length < 3) return;
    if (!replyId.current) replyId.current = crypto.randomUUID();
    setReplying(true);
    try {
      await apiPost(`/private/admin/feedback/${selectedId}/replies`, { client_request_id: replyId.current, message: reply.trim() });
      setReply(''); replyId.current = ''; setHistoryVersion(v => v + 1);
      toast.success('Reply added to the reporter’s history');
    } catch (error) { toast.error(errorMessage(error, 'Could not add reply')); }
    finally { setReplying(false); }
  };

  const update = async (patch: Partial<Report>) => {
    if (!selected) return;
    try {
      const updated = await apiPatch<Report>(`/private/admin/feedback/${selected.id}`, patch);
      setItems((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item));
      setSelected((current) => current ? { ...current, ...updated } : current);
      setHistoryVersion(v => v + 1);
      if (patch.admin_notes !== undefined) toast.success('Internal note saved');
      else toast.success('Report status updated');
    } catch (error) { toast.error(errorMessage(error, 'Could not update report')); }
  };

  const downloadAttachment = async (report: Report, index: number) => {
    setDownloading(true);
    try {
      const { data } = await api.get<Blob>(
        '/private/admin/feedback/' + report.id + '/attachments/' + index,
        { responseType: 'blob', silentStatuses: [404] } as Parameters<typeof api.get>[1],
      );
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      const extension = /\.(png|jpe?g|gif|webp)$/i.exec(report.image_urls[index])?.[1];
      link.download = 'feedback-' + (index + 1) + (extension ? '.' + extension : '');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not download screenshot'));
    } finally {
      setDownloading(false);
    }
  };

  return <div className="space-y-4">
    <AdminPageHeader title="Feedback & Issues" description="Review user reports, inspect screenshots, and track fixes." action={<Button size="sm" variant="outline" onClick={() => void load()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>Refresh</Button>} />
    <div className="grid gap-2 border border-slate-200 bg-white p-3 md:grid-cols-[1fr_190px_180px_auto]">
      <Input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Search feedback" leftIcon={<Search className="h-4 w-4" />} className="!py-2 !text-xs" />
      <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="border border-slate-200 bg-white px-3 py-2 text-xs"><option value="">All categories</option>{FEEDBACK_CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}<option value="account">Legacy: Account</option><option value="payment">Legacy: Payment</option><option value="suggestion">Legacy: Suggestion</option></select>
      <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="border border-slate-200 bg-white px-3 py-2 text-xs"><option value="">All statuses</option><option value="new">New</option><option value="in_review">In review</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select>
      <Button size="sm" onClick={() => void load()}>Apply</Button>
    </div>
    <AdminTableShell><table className="w-full text-left text-xs"><AdminTableHead><th className="p-3">Report</th><th className="p-3">User</th><th className="p-3">Priority</th><th className="p-3">Status</th><th className="p-3">Submitted</th><th className="p-3 text-right">Action</th></AdminTableHead><tbody className="divide-y divide-slate-100">
      {loading ? <tr><td colSpan={6} className="p-8 text-center text-slate-500">Loading reports…</td></tr> : items.length === 0 ? <tr><td colSpan={6} className="p-8 text-center text-slate-500"><MessageSquareWarning className="mx-auto mb-2 h-6 w-6" />No feedback reports</td></tr> : items.map((item) => <tr key={item.id} className="hover:bg-slate-50"><td className="max-w-sm p-3"><p className="truncate font-bold text-slate-900">{item.title}</p><p className="mt-1 truncate text-[10px] text-slate-500">{item.category} · {item.description}</p></td><td className="p-3">{item.user?.email || item.reporter_email || item.user_id || 'Anonymous'}</td><td className="p-3 capitalize">{item.priority}</td><td className="p-3"><StatusPill status={item.status} /></td><td className="p-3 text-slate-500">{formatDate(item.created_at)}</td><td className="p-3 text-right"><Button size="sm" variant="outline" onClick={() => { setSelected(item); setNotes(item.admin_notes || ''); }}>Review</Button></td></tr>)}
    </tbody></table></AdminTableShell>
    {pages > 1 && <div className="flex items-center justify-end gap-3 text-sm">
      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
      <span>{page} / {pages}</span>
      <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
    </div>}

    <Modal isOpen={!!selected} onClose={() => setSelected(null)} title={selected?.title || 'Review report'} size="lg">
      {selected && <div className="space-y-4">
        <div className="grid gap-2 text-xs sm:grid-cols-2"><p><b>Category:</b> {FEEDBACK_CATEGORIES.find((item) => item.value === selected.category)?.label || selected.category}</p><p><b>Priority:</b> {selected.priority}</p><p><b>Submitted by:</b> {selected.user?.email || selected.reporter_email || selected.user_id || 'Anonymous'}</p><p><b>Page:</b> {selected.page_url || 'Not provided'}</p></div>
        <p className="whitespace-pre-wrap border border-slate-200 bg-slate-50 p-3 text-sm">{selected.description}</p>
        {!!selected.image_urls?.length && (
          <div className="flex flex-wrap gap-2">
            {selected.image_urls.map((src, index) => (
              <Button key={src} size="sm" variant="outline" disabled={downloading}
                leftIcon={<Download className="h-4 w-4" />}
                onClick={() => void downloadAttachment(selected, index)}>
                Download screenshot {index + 1}
              </Button>
            ))}
          </div>
        )}
        <label className="block text-xs font-semibold">Internal resolution notes<textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1 w-full border border-slate-200 p-2 text-sm" /></label>
        <div className="flex flex-wrap items-center gap-2"><select value={selected.status} onChange={(e) => void update({ status: e.target.value })} className="border border-slate-200 bg-white p-2 text-xs"><option value="new">New</option><option value="in_review">In review</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select><select value={selected.priority} onChange={(e) => void update({ priority: e.target.value })} className="border border-slate-200 bg-white p-2 text-xs"><option value="normal">Normal priority</option><option value="high">High priority</option><option value="urgent">Urgent</option></select><Button size="sm" onClick={() => void update({ admin_notes: notes })}>Save notes</Button></div>
        <section className="space-y-2 border-t border-slate-200 pt-3">
          <h4 className="font-semibold">Report history</h4>
          {history.length === 0 && <p className="text-xs text-slate-500">No recorded changes.</p>}
          {history.map(event => <div key={event.id} className="rounded bg-slate-50 p-2 text-xs">
            <p>{formatDate(event.created_at)} · {event.kind.replace(/_/g, ' ')} {event.status && `· ${event.status}`}</p>
            {event.public_message && <p className="mt-1 whitespace-pre-wrap">{event.public_message}</p>}
          </div>)}
          {selected.user_id && <>
            <label className="block text-xs font-semibold">Reply visible to the reporter
              <textarea rows={3} maxLength={4000} value={reply} onChange={e => {
                setReply(e.target.value); replyId.current = '';
              }} className="mt-1 w-full border border-slate-200 p-2 text-sm" />
            </label>
            <Button size="sm" disabled={replying || reply.trim().length < 3} onClick={() => void sendReply()}>Add reply</Button>
          </>}
        </section>
      </div>}
    </Modal>
  </div>;
}
