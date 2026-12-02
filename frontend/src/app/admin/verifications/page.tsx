'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from '@/components/icons/lucide-fallback';
import { apiErrorMessage, apiGet, apiPost, resolveAssetUrl } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import {
  AdminPageHeader,
  AdminTableHead,
  AdminTableShell,
  StatusPill,
  errorMessage,
  formatDateTime,
} from '@/components/admin/admin-ui';
import { Toaster, toast } from 'sonner';
import { useAuthStore } from '@/stores/auth-store';

interface VerificationOrganization {
  id: string;
  name?: string;
  type?: string;
  verification_status?: string;
  city?: string;
  country?: string;
}

interface VerificationCase {
  id: string;
  org_id: string;
  status: string;
  verification_type: string;
  evidence_docs?: Array<{ name?: string; url?: string }> | null;
  notes?: string | null;
  review_notes?: string | null;
  rejection_reason?: string | null;
  attempts?: number;
  submitted_at?: string | null;
  reviewed_at?: string | null;
  created_at?: string | null;
  submitted_by_user?: { name?: string; email?: string; role?: string } | null;
  reviewed_by_user?: { name?: string; email?: string; role?: string } | null;
  organization?: VerificationOrganization | null;
}

const STATUS_TABS = [
  { id: 'pending', label: 'Queue' },
  { id: 'in_review', label: 'In review' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
] as const;

const typeLabel = (value?: string | null) =>
  String(value || 'Verification')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function AdminVerificationsPage() {
  const role = useAuthStore((state) => state.user?.role || '');
  const canReview = [
    'owner',
    'super_admin',
    'platform_admin',
    'platform_support',
  ].includes(role);
  const [status, setStatus] = useState<(typeof STATUS_TABS)[number]['id']>('pending');
  const [cases, setCases] = useState<VerificationCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selected, setSelected] = useState<VerificationCase | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiGet<VerificationCase[]>('/verifications', { status });
      setCases(Array.isArray(data) ? data : []);
    } catch (error) {
      const message = errorMessage(
        error,
        'Could not load the verification queue',
      );
      toast.error(message);
      setLoadError(message);
      setCases([]);
    } finally {
      setLoading(false);
    }
  }, [status, refreshKey]);

  useEffect(() => {
    load();
  }, [load]);

  const queueCount = useMemo(
    () => cases.filter((item) => ['pending', 'in_review'].includes(item.status)).length,
    [cases],
  );

  const openCase = (item: VerificationCase) => {
    setSelected(item);
    setDecisionNotes(item.review_notes || '');
  };

  const decide = async (decision: 'approved' | 'rejected' | 'in_review') => {
    if (!selected) return;
    if (decision === 'rejected' && !decisionNotes.trim()) {
      toast.error('Add a rejection reason so the company can correct the submission');
      return;
    }
    setBusy(decision);
    try {
      await apiPost(`/verifications/${selected.id}/review`, {
        status: decision,
        notes: decisionNotes.trim() || undefined,
      });
      toast.success(
        decision === 'approved'
          ? 'Company verified'
          : decision === 'rejected'
            ? 'Verification rejected'
            : 'Moved to in-review',
      );
      setSelected(null);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not record the decision'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <Toaster position="top-right" />
      <AdminPageHeader
        title="Company verification"
        description="Review registration evidence, record the decision and give every company an auditable verification trail."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRefreshKey((key) => key + 1)}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            className="!rounded-none"
          >
            Refresh
          </Button>
        }
      />

      <div className="grid gap-2 sm:grid-cols-3">
        <div className="border border-slate-200 bg-white p-3">
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">In this view</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{cases.length}</p>
          <p className="text-[10px] text-slate-500">{status.replace('_', ' ')} cases</p>
        </div>
        <div className="border border-slate-200 bg-white p-3">
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Needs action</p>
          <p className="mt-1 text-xl font-bold text-amber-700">{queueCount}</p>
          <p className="text-[10px] text-slate-500">pending or in review</p>
        </div>
        <div className="border border-slate-200 bg-white p-3">
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Policy</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
            Approve only when the legal name, registration numbers and uploaded
            evidence agree. Every decision stores your identity.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-slate-200">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatus(tab.id)}
            className={`border-b-2 px-3 py-2 text-[10px] font-bold uppercase tracking-wider transition-colors ${
              status === tab.id
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((key) => (
            <Skeleton key={key} variant="card" />
          ))}
        </div>
      ) : loadError ? (
        <div className="border border-slate-200 bg-white p-8 text-center">
          <ShieldCheck className="mx-auto h-5 w-5 text-slate-400" />
          <p className="mt-2 text-xs font-semibold text-slate-800">
            Verification queue unavailable
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-slate-500">
            {loadError}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3 !rounded-none text-[11px]"
            onClick={() => setRefreshKey((key) => key + 1)}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Retry
          </Button>
        </div>
      ) : cases.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" />}
          title={
            status === 'pending'
              ? 'Verification queue is clear'
              : `No ${status.replace('_', ' ')} cases`
          }
          description="New company submissions appear here with their evidence and submitter."
        />
      ) : (
        <AdminTableShell>
          <AdminTableHead>
            <span>Company</span>
            <span>Verification</span>
            <span>Submitted</span>
            <span>Evidence</span>
            <span>Status</span>
            <span className="text-right">Action</span>
          </AdminTableHead>
          <ul className="divide-y divide-slate-100">
            {cases.map((item) => (
              <li
                key={item.id}
                className="grid gap-2 px-3 py-3 text-[11px] md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.2fr)_80px_110px_100px] md:items-center md:gap-3"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">
                    {item.organization?.name || item.org_id}
                  </p>
                  <p className="truncate text-[9px] text-slate-500">
                    {item.organization?.type || 'Company'}
                    {item.organization?.city ? ` · ${item.organization.city}` : ''}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-slate-800">{typeLabel(item.verification_type)}</p>
                  <p className="text-[9px] text-slate-500">Attempt {item.attempts || 1}</p>
                </div>
                <div>
                  <p className="text-slate-700">
                    {item.submitted_by_user?.name || item.submitted_by_user?.email || '—'}
                  </p>
                  <p className="text-[9px] text-slate-500">
                    {formatDateTime(item.submitted_at || item.created_at)}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 text-slate-600">
                  <FileCheck2 className="h-3 w-3" />
                  {item.evidence_docs?.length || 0}
                </div>
                <div>
                  <StatusPill status={item.status} />
                </div>
                <div className="md:text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 !rounded-none text-[10px]"
                    onClick={() => openCase(item)}
                  >
                    Review
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </AdminTableShell>
      )}

      <Modal
        isOpen={!!selected}
        onClose={() => setSelected(null)}
        title="Verification review"
        size="lg"
      >
        {selected && (
          <div className="space-y-4">
            <div className="grid gap-2 border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-2">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Company</p>
                <p className="text-xs font-semibold text-slate-900">
                  {selected.organization?.name || selected.org_id}
                </p>
                <p className="text-[10px] text-slate-500">
                  {selected.organization?.type || 'Company'}
                  {selected.organization?.city ? ` · ${selected.organization.city}` : ''}
                </p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Current status</p>
                <div className="mt-1">
                  <StatusPill status={selected.status} />
                </div>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Submitted by</p>
                <p className="text-[11px] text-slate-800">
                  {selected.submitted_by_user?.name || selected.submitted_by_user?.email || '—'}
                </p>
                <p className="text-[9px] text-slate-500">
                  {formatDateTime(selected.submitted_at || selected.created_at)}
                </p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Attempt</p>
                <p className="text-[11px] text-slate-800">
                  {selected.attempts || 1} · {typeLabel(selected.verification_type)}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Evidence ({selected.evidence_docs?.length || 0})
              </p>
              {selected.evidence_docs?.length ? (
                <ul className="space-y-1">
                  {selected.evidence_docs.map((doc, index) => (
                    <li key={`${doc.url}-${index}`}>
                      <a
                        href={resolveAssetUrl(doc.url)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-2 border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-700 transition-colors hover:border-slate-400"
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span className="truncate">{doc.name || 'Document'}</span>
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="border border-dashed border-slate-200 bg-white px-3 py-4 text-center text-[10px] text-slate-500">
                  No documents attached to this case.
                </p>
              )}
            </div>

            {selected.notes && (
              <div>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Submitter note
                </p>
                <p className="border border-slate-200 bg-white px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                  {selected.notes}
                </p>
              </div>
            )}

            {selected.review_notes && selected.status !== 'pending' && (
              <div>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Last reviewer feedback
                </p>
                <p className="border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
                  {selected.review_notes}
                </p>
              </div>
            )}

            {canReview && (
              <div>
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Reviewer notes
                </p>
                <textarea
                  value={decisionNotes}
                  onChange={(event) => setDecisionNotes(event.target.value)}
                  rows={3}
                  placeholder="Record what you checked, any mismatch, and what the company must correct."
                  className="w-full border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-800 outline-none focus:border-slate-400"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              <Link
                href={`/admin/organizations/${selected.org_id}`}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-slate-900 hover:underline"
              >
                Open organisation dossier <ExternalLink className="h-3 w-3" />
              </Link>
              {canReview ? (
                <div className="flex flex-wrap gap-2">
                  {selected.status === 'pending' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="!rounded-none text-[10px]"
                      onClick={() => decide('in_review')}
                      disabled={!!busy}
                      leftIcon={<Clock className="h-3 w-3" />}
                    >
                      Mark in review
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="!rounded-none text-[10px] border-rose-200 text-rose-700 hover:bg-rose-50"
                    onClick={() => decide('rejected')}
                    disabled={!!busy}
                    leftIcon={<XCircle className="h-3 w-3" />}
                  >
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    className="!rounded-none bg-emerald-600 text-[10px] hover:bg-emerald-700"
                    onClick={() => decide('approved')}
                    disabled={!!busy}
                    leftIcon={<CheckCircle2 className="h-3 w-3" />}
                  >
                    Approve &amp; verify
                  </Button>
                </div>
              ) : (
                <span className="text-[10px] text-slate-500">
                  Read-only access: your role can view cases but cannot record
                  decisions.
                </span>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
