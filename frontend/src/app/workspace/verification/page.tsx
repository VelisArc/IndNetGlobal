'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPost, apiUpload, resolveAssetUrl } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';

interface VerificationCase {
  id: string;
  status: 'pending' | 'in_review' | 'approved' | 'rejected' | 'resubmitted';
  verification_type: string;
  evidence_docs?: Array<{ name?: string; url?: string }> | null;
  notes?: string | null;
  review_notes?: string | null;
  rejection_reason?: string | null;
  attempts?: number;
  submitted_at?: string | null;
  reviewed_at?: string | null;
  created_at?: string | null;
  submitted_by_user?: { name?: string; email?: string } | null;
  reviewed_by_user?: { name?: string; email?: string } | null;
}

interface CompanyProfile {
  company_name?: string;
  verification_status?: string;
  is_verified?: boolean;
  gst_number?: string | null;
  pan_number?: string | null;
  cin_number?: string | null;
  registration_number?: string | null;
  msme_number?: string | null;
  iec_code?: string | null;
}

const TYPES = [
  {
    id: 'full_profile',
    label: 'Full company verification',
    hint: 'Legal identity, tax registrations and business documents in one pack.',
  },
  {
    id: 'kyb',
    label: 'Legal identity (KYB)',
    hint: 'Certificate of incorporation or partnership deed and authorised signatory proof.',
  },
  { id: 'gst', label: 'GST registration', hint: 'GST certificate matching the registered company name.' },
  { id: 'pan', label: 'PAN', hint: 'Company or firm PAN card.' },
  { id: 'msme', label: 'MSME / Udyam', hint: 'Udyam or MSME registration certificate.' },
  { id: 'iso', label: 'ISO certification', hint: 'Valid ISO certificate with scope and expiry.' },
] as const;

const typeLabel = (value?: string | null) =>
  TYPES.find((item) => item.id === value)?.label ||
  String(value || 'Verification').replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const STATUS_META: Record<
  string,
  { label: string; tone: string; description: string }
> = {
  verified: {
    label: 'Verified',
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    description: 'Your company is verified. Buyers and suppliers can see the verification badge.',
  },
  approved: {
    label: 'Approved',
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    description: 'Your latest verification case was approved.',
  },
  pending: {
    label: 'Pending review',
    tone: 'border-amber-200 bg-amber-50 text-amber-800',
    description: 'Your documents are in the platform review queue.',
  },
  in_review: {
    label: 'In review',
    tone: 'border-blue-200 bg-blue-50 text-blue-800',
    description: 'A platform reviewer is checking your evidence right now.',
  },
  rejected: {
    label: 'Rejected',
    tone: 'border-rose-200 bg-rose-50 text-rose-800',
    description: 'The last submission was rejected. Read the reason and resubmit corrected documents.',
  },
  unverified: {
    label: 'Not verified',
    tone: 'border-slate-200 bg-slate-50 text-slate-700',
    description: 'Submit your registration documents to earn the verified company badge.',
  },
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function VerificationPage() {
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [cases, setCases] = useState<VerificationCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [type, setType] = useState<string>('full_profile');
  const [notes, setNotes] = useState('');
  const [files, setFiles] = useState<Array<{ name: string; url: string }>>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [profileResult, casesResult] = await Promise.allSettled([
        apiGet<CompanyProfile>('/me/profile'),
        apiGet<VerificationCase[]>('/me/profile/verification'),
      ]);
      if (profileResult.status === 'fulfilled') {
        setProfile(profileResult.value || null);
      }
      if (casesResult.status === 'fulfilled') {
        setCases(Array.isArray(casesResult.value) ? casesResult.value : []);
      }
      if (
        profileResult.status === 'rejected' ||
        casesResult.status === 'rejected'
      ) {
        // Never present a failed load as "not verified": that invites a
        // duplicate submission while the real case is still in the queue.
        setLoadError(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const latest = cases[0];
  const status = String(latest?.status || profile?.verification_status || 'unverified');
  const meta = STATUS_META[status] || STATUS_META.unverified;
  const locked = ['pending', 'in_review'].includes(status);

  const missingFields = useMemo(() => {
    if (!profile) return [];
    const required: Array<[keyof CompanyProfile, string]> = [
      ['pan_number', 'PAN'],
      ['gst_number', 'GST'],
      ['registration_number', 'registration / CIN'],
    ];
    return required
      .filter(([key]) => !profile[key])
      .map(([, label]) => label);
  }, [profile]);

  const uploadFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true);
    try {
      const uploaded: Array<{ name: string; url: string }> = [];
      for (const file of Array.from(list)) {
        const form = new FormData();
        form.append('file', file);
        form.append('name', file.name);
        form.append('type', 'verification');
        const doc = await apiUpload<{ name?: string; url?: string }>(
          '/private/documents/upload',
          form,
        );
        if (doc?.url) uploaded.push({ name: doc.name || file.name, url: doc.url });
      }
      setFiles((current) => [...current, ...uploaded]);
      toast.success(`${uploaded.length} document${uploaded.length === 1 ? '' : 's'} attached`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not upload the document'));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const submit = async () => {
    if (!files.length) {
      toast.error('Attach at least one registration document');
      return;
    }
    setSubmitting(true);
    try {
      await apiPost('/me/profile/verify', {
        verification_type: type,
        evidence_docs: files,
        notes: notes.trim() || undefined,
      });
      toast.success('Verification submitted for platform review');
      setFiles([]);
      setNotes('');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not submit the verification'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full space-y-3">
        <Skeleton variant="card" />
        <Skeleton variant="card" />
        <Skeleton variant="card" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="w-full space-y-3">
        <Toaster position="top-right" />
        <div className="border border-slate-200 bg-white p-6 text-center">
          <AlertTriangle className="mx-auto h-5 w-5 text-slate-400" />
          <p className="mt-2 text-xs font-semibold text-slate-800">
            Could not load your verification status
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-slate-500">
            The submission form stays hidden until the current case is known, so
            you cannot accidentally file a duplicate.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3 !rounded-none text-[11px]"
            onClick={() => void load()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-3">
      <Toaster position="top-right" />

      <div className="border-b border-slate-200/80 pb-3">
        <h1 className="text-base font-bold tracking-tight text-text">Company Verification</h1>
        <p className="mt-0.5 max-w-2xl text-[11px] leading-relaxed text-slate-500">
          Verified companies rank higher in discovery and unlock trust badges on
          every inquiry, quote and connection. Submit registration evidence once;
          the platform review team records every decision and reviewer.
        </p>
      </div>

      <div className={`border p-4 ${meta.tone}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {status === 'verified' || status === 'approved' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4" />
            ) : status === 'rejected' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4" />
            ) : (
              <ShieldCheck className="mt-0.5 h-4 w-4" />
            )}
            <div>
              <p className="text-xs font-bold">{meta.label}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed opacity-90">{meta.description}</p>
              {latest && (
                <p className="mt-1 text-[10px] opacity-80">
                  Attempt {latest.attempts || 1} · {typeLabel(latest.verification_type)} ·
                  submitted {formatDate(latest.submitted_at || latest.created_at)}
                </p>
              )}
            </div>
          </div>
          <span className="border border-current/30 px-2 py-1 text-[9px] font-bold uppercase tracking-wider">
            {profile?.company_name || 'Your company'}
          </span>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-3">
          <div className="border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-xs font-bold text-slate-900">
                {locked ? 'Submission under review' : 'Submit verification evidence'}
              </h2>
              <p className="mt-0.5 text-[10px] text-slate-500">
                Attach PDF or image copies. Documents are stored privately and
                shared only with the platform review team.
              </p>
            </div>
            <div className="space-y-3 p-4">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Verification type
                </label>
                <select
                  value={type}
                  disabled={locked}
                  onChange={(event) => setType(event.target.value)}
                  className="mt-1 h-9 w-full border border-slate-200 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-slate-400 disabled:bg-slate-50 disabled:text-slate-400"
                >
                  {TYPES.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[10px] text-slate-500">
                  {TYPES.find((item) => item.id === type)?.hint}
                </p>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Evidence documents
                </label>
                <div className="mt-1 border border-dashed border-slate-300 bg-slate-50/50 p-3">
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    disabled={locked || uploading}
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    onChange={(event) => uploadFiles(event.target.files)}
                    className="block w-full text-[11px] text-slate-600 file:mr-3 file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-[10px] file:font-semibold file:text-slate-700 hover:file:bg-slate-50"
                  />
                  {uploading && (
                    <p className="mt-2 inline-flex items-center gap-1 text-[10px] text-slate-500">
                      <Loader2 className="h-3 w-3 animate-spin" /> Uploading…
                    </p>
                  )}
                  {files.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {files.map((file, index) => (
                        <li
                          key={`${file.url}-${index}`}
                          className="flex items-center justify-between gap-2 border border-slate-200 bg-white px-2 py-1.5"
                        >
                          <a
                            href={resolveAssetUrl(file.url)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-w-0 items-center gap-1.5 text-[10px] text-slate-700 hover:underline"
                          >
                            <FileCheck2 className="h-3 w-3 shrink-0 text-emerald-600" />
                            <span className="truncate">{file.name}</span>
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              setFiles((current) => current.filter((_, idx) => idx !== index))
                            }
                            className="text-slate-400 hover:text-rose-600"
                            aria-label="Remove document"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Note for the reviewer
                </label>
                <textarea
                  value={notes}
                  disabled={locked}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={3}
                  placeholder="Authorised signatory, registration numbers, or anything that helps match the documents."
                  className="mt-1 w-full border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-800 outline-none focus:border-slate-400 disabled:bg-slate-50"
                />
              </div>

              {missingFields.length > 0 && (
                <p className="border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10px] leading-relaxed text-amber-800">
                  Company profile is missing: {missingFields.join(', ')}. Add these
                  in Account → Business Identity so reviewers can match your
                  documents faster.
                </p>
              )}

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <p className="text-[10px] text-slate-500">
                  {locked
                    ? 'You can submit again after the current case is decided.'
                    : 'Submitting creates an auditable case with your name and timestamp.'}
                </p>
                <Button
                  size="sm"
                  className="h-8 !rounded-none text-[11px]"
                  onClick={submit}
                  disabled={locked || submitting || uploading || files.length === 0}
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                >
                  {submitting ? 'Submitting…' : 'Submit for review'}
                </Button>
              </div>
            </div>
          </div>
        </div>

        <div className="border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3">
            <h2 className="text-xs font-bold text-slate-900">Verification history</h2>
            <p className="mt-0.5 text-[10px] text-slate-500">
              Every submission, reviewer and decision is kept.
            </p>
          </div>
          {cases.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <Clock className="mx-auto h-5 w-5 text-slate-300" />
              <p className="mt-2 text-[11px] font-semibold text-slate-600">No cases yet</p>
              <p className="mt-0.5 text-[10px] text-slate-500">
                Your first submission will appear here.
              </p>
            </div>
          ) : (
            <ol className="divide-y divide-slate-100">
              {cases.map((item) => {
                const itemMeta = STATUS_META[item.status] || STATUS_META.unverified;
                return (
                  <li key={item.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-slate-800">
                          {typeLabel(item.verification_type)}
                        </p>
                        <p className="mt-0.5 text-[9px] text-slate-500">
                          Attempt {item.attempts || 1} ·{' '}
                          {formatDate(item.submitted_at || item.created_at)}
                        </p>
                      </div>
                      <span className={`shrink-0 border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider ${itemMeta.tone}`}>
                        {itemMeta.label}
                      </span>
                    </div>
                    {(item.rejection_reason || item.review_notes || item.notes) && (
                      <p className={`mt-1.5 border px-2 py-1.5 text-[10px] leading-relaxed ${item.status === 'rejected' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                        {item.rejection_reason || item.review_notes || item.notes}
                      </p>
                    )}
                    {item.reviewed_at && (
                      <p className="mt-1 text-[9px] text-slate-400">
                        Reviewed {formatDate(item.reviewed_at)}
                        {item.reviewed_by_user?.name
                          ? ` by ${item.reviewed_by_user.name}`
                          : ''}
                      </p>
                    )}
                    {Array.isArray(item.evidence_docs) && item.evidence_docs.length > 0 && (
                      <p className="mt-1 text-[9px] text-slate-400">
                        {item.evidence_docs.length} document
                        {item.evidence_docs.length === 1 ? '' : 's'} attached
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
