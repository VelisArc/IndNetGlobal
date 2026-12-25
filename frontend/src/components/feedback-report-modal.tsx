'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Upload, X } from 'lucide-react';
import { apiUpload } from '@/lib/api';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';
import { FEEDBACK_CATEGORIES } from '@/lib/feedback-categories';
import { FeedbackHistory } from './feedback-history';

const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_IMAGES = 'image/png,image/jpeg,image/gif,image/webp';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FeedbackReportModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('problem');
  const [reporterEmail, setReporterEmail] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { user } = useAuthStore();

  const previews = useMemo(
    () => images.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [images],
  );

  // Object URLs live only as long as the current selection.
  useEffect(() => {
    return () => previews.forEach((preview) => URL.revokeObjectURL(preview.url));
  }, [previews]);

  const addFiles = (incoming: FileList | File[] | null) => {
    if (!incoming) return;
    const next = [...images];
    for (const file of Array.from(incoming)) {
      if (next.length >= MAX_IMAGES) {
        toast.error(`Attach up to ${MAX_IMAGES} images`);
        break;
      }
      if (!file.type.startsWith('image/')) {
        toast.error(`${file.name} is not an image`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error(`${file.name} is larger than 5 MB`);
        continue;
      }
      if (next.some((existing) => existing.name === file.name && existing.size === file.size)) {
        continue;
      }
      next.push(file);
    }
    setImages(next);
  };

  const removeImage = (index: number) => {
    setImages((current) => current.filter((_, position) => position !== index));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !description.trim()) return toast.error('Add a title and describe the problem');
    if (!user?.email && !reporterEmail.trim()) return toast.error('Add an email address so support can respond');
    if (images.length > MAX_IMAGES) return toast.error(`Attach up to ${MAX_IMAGES} images`);
    const data = new FormData();
    data.append('title', title.trim());
    data.append('category', category);
    data.append('reporter_email', user?.email || reporterEmail.trim());
    data.append('description', description.trim());
    data.append('page_url', window.location.pathname);
    images.forEach((image) => data.append('images', image));
    setSaving(true);
    try {
      await apiUpload('/private/feedback', data);
      toast.success('Problem report sent to the IndNet team');
      setTitle(''); setDescription(''); setImages([]); setCategory('problem'); setReporterEmail('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      onClose();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not send your report');
    } finally { setSaving(false); }
  };

  return <Modal isOpen={isOpen} onClose={() => { setHistoryOpen(false); onClose(); }} title="Report a problem" size="md">
    {user && <div className="mb-3 flex gap-2">
      <Button size="sm" variant={historyOpen ? 'outline' : 'primary'} onClick={() => setHistoryOpen(false)}>New report</Button>
      <Button size="sm" variant={historyOpen ? 'primary' : 'outline'} onClick={() => setHistoryOpen(true)}>My reports</Button>
    </div>}
    {historyOpen ? <FeedbackHistory /> :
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

      <div className="block text-xs font-semibold text-slate-700">
        Screenshots <span className="font-normal text-slate-400">(optional)</span>
        <input
          ref={fileInputRef}
          id="feedback-screenshots"
          type="file"
          accept={ACCEPTED_IMAGES}
          multiple
          className="sr-only"
          onChange={(event) => {
            addFiles(event.target.files);
            event.currentTarget.value = '';
          }}
        />
        <label
          htmlFor="feedback-screenshots"
          onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={(event) => { event.preventDefault(); setDragging(false); }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            addFiles(event.dataTransfer.files);
          }}
          className={`mt-1 flex cursor-pointer flex-col items-center justify-center gap-1.5 border-2 border-dashed px-4 py-5 text-center transition-colors ${
            dragging
              ? 'border-slate-900 bg-slate-100'
              : 'border-slate-300 bg-slate-50 hover:border-slate-500 hover:bg-slate-100'
          }`}
        >
          <span className="flex h-9 w-9 items-center justify-center border border-slate-300 bg-white text-slate-700">
            {dragging ? <Upload className="h-4 w-4" /> : <ImagePlus className="h-4 w-4" />}
          </span>
          <span className="text-xs font-bold text-slate-900 underline decoration-slate-400 decoration-1 underline-offset-2">
            {dragging ? 'Drop screenshots here' : 'Choose screenshots'}
          </span>
          <span className="text-[11px] font-normal text-slate-500">
            or drag and drop · PNG, JPG, GIF, WebP · up to 5 MB each · max {MAX_IMAGES}
          </span>
        </label>
        {images.length > 0 && (
          <ul className="mt-2 space-y-1.5">
            {previews.map((preview, index) => (
              <li key={`${preview.file.name}-${preview.file.size}`} className="flex items-center gap-2 border border-slate-200 bg-white p-1.5">
                {/* Local object URL; next/image is unnecessary for a temporary thumbnail. */}
                <img src={preview.url} alt="" className="h-9 w-9 shrink-0 border border-slate-200 object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-slate-800">{preview.file.name}</span>
                  <span className="block text-[10px] text-slate-500">{formatBytes(preview.file.size)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => removeImage(index)}
                  className="p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900"
                  aria-label={`Remove ${preview.file.name}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" isLoading={saving}>Send report</Button></div>
    </form>
    }
  </Modal>;
}
