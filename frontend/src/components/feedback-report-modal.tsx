'use client';

import React, { useState } from 'react';
import { apiUpload } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export function FeedbackReportModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('problem');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !description.trim()) return toast.error('Add a title and describe the problem');
    if (images.length > 3) return toast.error('Attach up to 3 images');
    const data = new FormData();
    data.append('title', title.trim());
    data.append('category', category);
    data.append('description', description.trim());
    data.append('page_url', window.location.href);
    images.forEach((image) => data.append('images', image));
    setSaving(true);
    try {
      await apiUpload('/private/feedback', data);
      toast.success('Problem report sent to the IndNet team');
      setTitle(''); setDescription(''); setImages([]); setCategory('problem'); onClose();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not send your report');
    } finally { setSaving(false); }
  };

  return <Modal isOpen={isOpen} onClose={onClose} title="Report a problem" size="md">
    <form onSubmit={submit} className="space-y-3">
      <p className="text-xs text-slate-500">Tell us what went wrong. Attach up to 3 screenshots (5 MB each).</p>
      <label className="block text-xs font-semibold text-slate-700">Category
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full border border-slate-200 bg-white p-2 text-sm">
          <option value="problem">Something is broken</option><option value="account">Account or company</option><option value="payment">Payment</option><option value="suggestion">Suggestion</option><option value="other">Other</option>
        </select>
      </label>
      <label className="block text-xs font-semibold text-slate-700">Title
        <input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full border border-slate-200 p-2 text-sm" placeholder="Short summary" />
      </label>
      <label className="block text-xs font-semibold text-slate-700">What happened?
        <textarea required rows={5} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full resize-y border border-slate-200 p-2 text-sm" placeholder="Steps, expected result, and what you saw" />
      </label>
      <label className="block text-xs font-semibold text-slate-700">Screenshots
        <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple onChange={(e) => setImages(Array.from(e.target.files || []).slice(0, 3))} className="mt-1 block w-full text-xs" />
      </label>
      {images.length > 0 && <p className="text-[11px] text-slate-500">{images.map((f) => f.name).join(', ')}</p>}
      <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" isLoading={saving}>Send report</Button></div>
    </form>
  </Modal>;
}
