'use client';

import React, { useEffect, useState } from 'react';
import { FileText, Plus, Eye, Clock, Building2, Send, Trash2 } from 'lucide-react';
import { apiGet, apiPost, apiDelete } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { useRouter } from 'next/navigation';
import { Toaster, toast } from 'sonner';

interface Rfq {
  id: string;
  title: string;
  description?: string;
  status: string;
  target_date?: string;
  created_at: string;
  supplier_count?: number;
}

export default function RfqsPage() {
  const router = useRouter();
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', target_date: '' });

  const fetchRfqs = async () => {
    setLoading(true);
    try {
      const data = await apiGet<Rfq[]>('/private/procurement/rfqs');
      setRfqs(data || []);
    } catch {
      toast.error('Failed to load RFQs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRfqs();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Title is required');
      return;
    }
    setSubmitting(true);
    try {
      await apiPost('/private/procurement/rfqs', {
        title: form.title,
        description: form.description || undefined,
        target_date: form.target_date || undefined,
      });
      toast.success('RFQ created successfully');
      setShowCreate(false);
      setForm({ title: '', description: '', target_date: '' });
      fetchRfqs();
    } catch {
      toast.error('Failed to create RFQ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/private/procurement/rfqs/${deleteTarget}`);
      toast.success('RFQ deleted');
      setDeleteTarget(null);
      fetchRfqs();
    } catch {
      toast.error('Failed to delete RFQ');
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-text">Request for Quotes</h2>
          <p className="text-sm text-text-muted mt-1">Manage and track all your RFQs sent to suppliers.</p>
        </div>
        <Button onClick={() => setShowCreate(true)} leftIcon={<Plus className="w-4 h-4" />}>New RFQ</Button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => <Skeleton key={i} variant="card" />)}
        </div>
      ) : rfqs.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-12 h-12 text-slate-300" />}
          title="No RFQs yet"
          description="Create a request for quote to start sourcing from suppliers."
          action={{ label: 'Create RFQ', onClick: () => setShowCreate(true) }}
        />
      ) : (
        <div className="space-y-3">
          {rfqs.map(rfq => (
            <Card key={rfq.id} hover>
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-text truncate">{rfq.title}</h3>
                    {getStatusBadge(rfq.status)}
                  </div>
                  {rfq.description && (
                    <p className="text-sm text-text-muted line-clamp-1">{rfq.description}</p>
                  )}
                  <div className="flex items-center gap-4 mt-2 text-xs text-text-muted">
                    <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {new Date(rfq.created_at).toLocaleDateString()}</span>
                    {rfq.target_date && <span>Target: {new Date(rfq.target_date).toLocaleDateString()}</span>}
                    {rfq.supplier_count !== undefined && <span className="flex items-center gap-1"><Building2 className="w-3 h-3" /> {rfq.supplier_count} suppliers</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="w-3 h-3" />} onClick={() => router.push(`/workspace/rfqs/${rfq.id}`)}>View</Button>
                  <Button variant="ghost" size="sm" leftIcon={<Send className="w-3 h-3" />} onClick={async () => { try { await apiPost(`/private/procurement/rfqs/${rfq.id}/send`); toast.success('RFQ sent to suppliers'); fetchRfqs(); } catch { toast.error('Failed to send RFQ'); } }}>Send</Button>
                  <button
                    onClick={() => setDeleteTarget(rfq.id)}
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title="Create New RFQ">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Title" required value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} placeholder="e.g. Steel Rebar for Q3" />
          <Textarea label="Description" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} placeholder="Describe the items, quantities, and specifications..." />
          <Input label="Target Date" type="date" value={form.target_date} onChange={e => setForm(p => ({ ...p, target_date: e.target.value }))} />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>{submitting ? 'Creating...' : 'Create RFQ'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete RFQ"
        message="This action cannot be undone. All related quotes will also be removed."
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
