'use client';

import React, { useState } from 'react';
import { apiUpload } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { FEEDBACK_CATEGORIES } from '@/lib/feedback-categories';

export function FeedbackReportModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('problem');
  const [reporterEmail, setReporterEmail] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const { user } = useAuthStore();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !description.trim()) return toast.error('Add a title and describe the problem');
    if (!user?.email && !reporterEmail.trim()) return toast.error('Add an email address so support can respond');
    if (images.length > 3) return toast.error('Attach up to 3 images');
    const data = new FormData();
    data.append('title', title.trim());
    data.append('category', category);
    data.append('reporter_email', user?.email || reporterEmail.trim());
    data.append('description', description.trim());
    data.append('page_url', window.location.href);
    images.forEach((image) => data.append('images', image));
    setSaving(true);
    try {
      await apiUpload('/private/feedback', data);
      toast.success('Problem report sent to the IndNet team');
      setTitle(''); setDescription(''); setImages([]); setCategory('problem'); setReporterEmail(''); onClose();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not send your report');
    } finally { setSaving(false); }
  };

  return <Modal isOpen={isOpen} onClose={onClose} title="Report a problem" size="md">
    <form onSubmit={submit} className="space-y-3">
      <p className="text-xs text-slate-500">Tell us what went wrong. Attach up to 3 screenshots (5 MB each). Never include your password or one-time code.</p>
      <label className="block text-xs font-semibold text-slate-700">Category
        <select value={category} onChange={(e) => {
          setCategory(e.target.value);
          if (e.target.value === 'account_access') {
            setTitle((value) => value || "I can't access my account");
            setDescription((value) => value || 'Tell us which email you use, what happens when you try to sign in, and the exact error message. Do not send your password or OTP.');
          }
        }} className="mt-1 w-full border border-slate-200 bg-white p-2 text-sm">
          {FEEDBACK_CATEGORIES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      {!user?.email && <label className="block text-xs font-semibold text-slate-700">Email for support reply
        <input type="email" required maxLength={320} value={reporterEmail} onChange={(e) => setReporterEmail(e.target.value)} className="mt-1 w-full border border-slate-200 p-2 text-sm" placeholder="you@company.com" />
      </label>}
      {category === 'account_access' && <p className="border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">Account access requests are sent to the support queue. Include your sign-in email and the error you see; passwords and OTPs are never needed.</p>}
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
