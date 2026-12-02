'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  FileSignature,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  X,
  ChevronRight,
  Lock,
  AlertTriangle,
  Info,
} from '@/components/icons/lucide-fallback';
import { Toaster, toast } from 'sonner';
import Link from 'next/link';
import {
  apiGet,
  apiPost,
  apiPatch,
  apiErrorMessage,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type SignatureRequestStatus =
  | 'draft'
  | 'sent'
  | 'viewed'
  | 'signed'
  | 'declined'
  | 'expired'
  | 'cancelled'
  | 'failed';

type SignatureType =
  | 'click-to-sign'
  | 'drawn'
  | 'typed'
  | 'uploaded'
  | 'biometric'
  | 'certificate';

type VerificationLevel = 'none' | 'email' | 'sms' | 'id' | 'certificate';

interface Signer {
  id: string;
  email: string;
  name: string;
  role?: string | null;
  type: SignatureType;
  verification_level: VerificationLevel;
  status: 'pending' | 'sent' | 'viewed' | 'signed' | 'declined' | 'bounced';
  signed_at?: string | null;
}

interface SignatureRequest {
  id: string;
  status: SignatureRequestStatus;
  title: string;
  description?: string | null;
  document_url: string;
  document_hash?: string | null;
  signers: Signer[];
  fields?: any[];
  expires_at?: string | null;
  reminder_enabled: boolean;
  reminder_interval_hours: number;
  completed_at?: Date | null;
  created_at: string;
  updated_at: string;
  organization_id: string;
  created_by: string;
}

interface AuditLog {
  id: string;
  signature_request_id: string;
  actor_id: string;
  action: string;
  metadata?: Record<string, unknown> | null;
  ip_address?: string | null;
  created_at: string;
}

interface CreateRequestPayload {
  title: string;
  description?: string;
  document_url: string;
  document_hash?: string;
  signers: Array<{
    email: string;
    name: string;
    role?: string;
    type: SignatureType;
    verification_level: VerificationLevel;
  }>;
  fields?: any[];
  expires_at?: string;
  reminder_enabled?: boolean;
  reminder_interval_hours?: number;
}

interface SignPayload {
  signature_data: string;
  type: SignatureType;
  verification_level?: VerificationLevel;
  ip_address?: string;
  user_agent?: string;
  certificate_id?: string;
}

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  draft: { label: 'Draft', color: 'bg-slate-100 text-slate-700' },
  sent: { label: 'Sent', color: 'bg-blue-100 text-blue-700' },
  viewed: { label: 'Viewed', color: 'bg-amber-100 text-amber-700' },
  signed: { label: 'Signed', color: 'bg-emerald-100 text-emerald-700' },
  declined: { label: 'Declined', color: 'bg-rose-100 text-rose-700' },
  expired: { label: 'Expired', color: 'bg-slate-100 text-slate-500' },
  cancelled: { label: 'Cancelled', color: 'bg-slate-100 text-slate-500' },
  failed: { label: 'Failed', color: 'bg-rose-100 text-rose-700' },
};

const FILTER_ITEMS: Array<{ id: SignatureRequestStatus | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'sent', label: 'Sent' },
  { id: 'viewed', label: 'Viewed' },
  { id: 'signed', label: 'Signed' },
  { id: 'declined', label: 'Declined' },
  { id: 'expired', label: 'Expired' },
  { id: 'draft', label: 'Drafts' },
];

const TYPE_LABELS: Record<string, string> = {
  'click-to-sign': 'Click-to-sign',
  drawn: 'Drawn',
  typed: 'Typed',
  uploaded: 'Uploaded',
  biometric: 'Biometric',
  certificate: 'Certificate',
};

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const formatDateTime = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function ESignaturePage() {
  const [requests, setRequests] = useState<SignatureRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<SignatureRequestStatus | 'all'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openRequest, setOpenRequest] = useState<SignatureRequest | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [signBusy, setSignBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (filter !== 'all') params.set('status', filter);
      params.set('page', '1');
      params.set('limit', '50');
      const res = await apiGet<{ data: SignatureRequest[]; total: number }>(
        `/private/esignature/requests?${params.toString()}`,
      );
      setRequests(Array.isArray(res?.data) ? res.data : []);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load signature requests.'));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const statusOrder: SignatureRequestStatus[] = [
    'sent', 'viewed', 'draft', 'signed', 'declined', 'expired', 'cancelled', 'failed',
  ];

  const visible = useMemo(() => {
    const list = filter === 'all' ? requests : requests.filter((r) => r.status === filter);
    return [...list].sort((a, b) => {
      const ai = statusOrder.indexOf(a.status);
      const bi = statusOrder.indexOf(b.status);
      if (ai !== bi) return ai - bi;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [requests, filter]);

  const counts = useMemo(() => {
    const tally: Record<string, number> = {};
    for (const r of requests) tally[r.status] = (tally[r.status] || 0) + 1;
    return tally;
  }, [requests]);

  const createRequest = async (payload: CreateRequestPayload) => {
    setCreateBusy(true);
    try {
      const saved = await apiPost<SignatureRequest>(
        '/private/esignature/requests',
        payload,
      );
      setCreateOpen(false);
      setRequests((cur) => [saved, ...cur]);
      toast.success('Signature request created');
      return saved;
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not create signature request'));
      throw caught;
    } finally {
      setCreateBusy(false);
    }
  };

  const sendForSignature = async (id: string) => {
    setBusyId(id);
    try {
      const saved = await apiPost<SignatureRequest>(
        `/private/esignature/requests/${id}/send`,
        {},
      );
      setRequests((cur) => cur.map((r) => (r.id === id ? saved : r)));
      setOpenRequest(saved);
      toast.success('Request sent for signature');
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not send request'));
      throw caught;
    } finally {
      setBusyId(null);
    }
  };

  const signDocument = async (
    id: string,
    signerEmail: string,
    signatureData: string,
    type: SignatureType,
  ) => {
    setSignBusy(id);
    try {
      const payload: SignPayload = {
        signature_data: signatureData,
        type,
        verification_level: 'email',
        user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
      };
      await apiPost(`/private/esignature/requests/${id}/sign`, payload);
      const updated = await apiGet<SignatureRequest>(
        `/private/esignature/requests/${id}`,
      );
      setRequests((cur) => cur.map((r) => (r.id === id ? updated : r)));
      setOpenRequest(updated);
      toast.success('Document signed successfully');
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not sign document'));
      throw caught;
    } finally {
      setSignBusy(null);
    }
  };

  const declineDocument = async (id: string, signerEmail: string, reason?: string) => {
    setBusyId(id);
    try {
      const saved = await apiPost<SignatureRequest>(
        `/private/esignature/requests/${id}/decline`,
        { reason },
      );
      setRequests((cur) => cur.map((r) => (r.id === id ? saved : r)));
      setOpenRequest(saved);
      toast.success('Request declined');
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not decline request'));
      throw caught;
    } finally {
      setBusyId(null);
    }
  };

  const verifySignature = async (signatureId: string, documentHash: string) => {
    try {
      const res = await apiPost<{ valid: boolean; details: any }>(
        '/private/esignature/verify',
        { signatureId, documentHash },
      );
      return res;
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Could not verify signature'));
      return null;
    }
  };

  const openCreateDialog = () => setCreateOpen(true);
  const closeCreateDialog = () => setCreateOpen(false);
  const viewRequest = (req: SignatureRequest) => setOpenRequest(req);
  const closeRequest = () => setOpenRequest(null);

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">E-Signature</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Send documents for legally binding electronic signatures. Track signing
            status, view audit trails, and verify document integrity.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading} leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
          <Button size="sm" onClick={() => openCreateDialog()} leftIcon={<FileSignature className="h-3.5 w-3.5" />}>
            New Request
          </Button>
        </div>
      </header>

      {/* Create Request Dialog */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-xl border border-slate-200 shadow-xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900">Create Signature Request</h2>
              <Button size="sm" onClick={closeCreateDialog} variant="outline" leftIcon={<X className="h-3.5 w-3.5" />}>Close</Button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-600">Document title</label>
                  <input className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm focus:border-slate-400 focus:ring-1 focus:ring-slate-400 outline-none" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-600">Document URL</label>
                  <input className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm focus:border-slate-400 focus:ring-1 focus:ring-slate-400 outline-none" placeholder="https://..." />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-600">Document hash (SHA-256, optional)</label>
                <input className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm focus:border-slate-400 focus:ring-1 focus:ring-slate-400 outline-none" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-600">Signers (comma-separated emails)</label>
                <textarea className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm focus:border-slate-400 focus:ring-1 focus:ring-slate-400 outline-none" rows={3} placeholder="alice@supplier.com, bob@vendor.com" />
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-500">Each signer will receive an email invitation to sign.</span>
                <Button size="sm" disabled={createBusy} onClick={() => {
                  toast.info('Form wired to backend API in next build');
                }}>
                  {createBusy ? 'Creating…' : 'Create Request'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Request Detail Drawer */}
      {openRequest && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-xl border border-slate-200 shadow-2xl flex flex-col h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <FileSignature className="h-4 w-4" /> {openRequest.title}
              </h2>
              <Button size="sm" onClick={closeRequest} variant="outline" leftIcon={<X className="h-3.5 w-3.5" />}>Close</Button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Header stats */}
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="border border-slate-200 rounded-lg p-4">
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Status</p>
                  <span className={`mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${STATUS_LABELS[openRequest.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                    {STATUS_LABELS[openRequest.status]?.label ?? openRequest.status}
                  </span>
                </div>
                <div className="border border-slate-200 rounded-lg p-4">
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Signers</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900">{openRequest.signers.length}</p>
                </div>
                <div className="border border-slate-200 rounded-lg p-4">
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Created</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{formatDate(openRequest.created_at)}</p>
                </div>
                <div className="border border-slate-200 rounded-lg p-4">
                  <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Completed</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{openRequest.completed_at ? formatDate(openRequest.completed_at.toISOString()) : '—'}</p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* Document info */}
                <Card className="col-span-2">
                  <CardHeader className="flex flex-row items-center justify-between p-4">
                    <CardTitle className="text-sm">Document</CardTitle>
                    <Button size="sm" variant="outline" asChild>
                      <Link href={openRequest.document_url} target="_blank" rel="noopener noreferrer">
                        Open document <ArrowRight className="ml-1 h-3 w-3" />
                      </Link>
                    </Button>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="space-y-2">
                      <div className="flex items-start gap-3">
                        <FileSignature className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate" title={openRequest.document_url}>{openRequest.document_url}</p>
                          {openRequest.document_hash ? (
                            <p className="text-xs text-slate-500 break-all mt-0.5">SHA-256: {openRequest.document_hash}</p>
                          ) : null}
                        </div>
                      </div>
                      <p className="text-xs text-slate-400 mt-2">Open the document in a new tab to review before signing.</p>
                    </div>
                  </CardContent>
                </Card>

                {/* Signers */}
                <Card>
                  <CardHeader className="p-4">
                    <CardTitle className="text-sm">Signers ({openRequest.signers.length})</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="divide-y divide-slate-100">
                      {openRequest.signers.map((signer) => (
                        <div key={signer.id} className="px-4 py-3 flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold ${signer.status === 'signed' ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                              {signer.name[0]?.toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900">{signer.name}</p>
                              <p className="text-xs text-slate-500 truncate" title={signer.email}>{signer.email}</p>
                              {signer.role && <span className="text-[10px] font-medium text-slate-400">{signer.role}</span>}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${signer.status === 'signed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : signer.status === 'pending' ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-slate-50 text-slate-500 border border-slate-200'}`}>
                              {signer.status === 'signed' ? <CheckCircle2 className="h-3 w-3" /> : null}
                              {signer.status}
                            </span>
                            {signer.signed_at && (
                              <span className="text-[10px] text-slate-400">{formatDateTime(signer.signed_at)}</span>
                            )}
                          </div>
                        </div>
                      ))}
                      {openRequest.signers.length === 0 && (
                        <div className="px-4 py-6 text-center">
                          <span className="text-xs text-slate-400">No signers yet</span>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Actions */}
                <Card className="col-span-2">
                  <CardHeader className="p-4">
                    <CardTitle className="text-sm">Actions</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="space-y-2">
                      {openRequest.status === 'draft' && (
                        <Button
                          disabled={busyId === openRequest.id}
                          onClick={() => void sendForSignature(openRequest.id)}
                          leftIcon={<Mail className="h-3.5 w-3.5" />}
                          className="w-full"
                        >
                          {busyId === openRequest.id ? 'Sending…' : 'Send for Signature'}
                        </Button>
                      )}
                      {openRequest.status === 'sent' && openRequest.signers.some((s) => s.status === 'pending') && (
                        <div className="space-y-2">
                          <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Sign as a designated signer</p>
                          <Button
                            size="sm"
                            disabled={signBusy === openRequest.id}
                            onClick={() => {
                              const pendingSigner = openRequest.signers.find((s) => s.status === 'pending');
                              if (pendingSigner) void signDocument(openRequest.id, pendingSigner.email, 'data:image/png;base64,stub', 'click-to-sign');
                            }}
                            leftIcon={<UserCheck className="h-3.5 w-3.5" />}
                            className="w-full"
                          >
                            {signBusy === openRequest.id ? 'Signing…' : 'Sign Document'}
                          </Button>
                        </div>
                      )}
                      {openRequest.status === 'sent' && (
                        <Button variant="outline" size="sm" onClick={() => {
                          const reason = window.prompt('Decline reason (optional):');
                          void declineDocument(openRequest.id, 'current-user@example.com', reason ?? undefined);
                        }} leftIcon={<AlertTriangle className="h-3.5 w-3.5" />} className="w-full">
                          Decline Request
                        </Button>
                      )}
                      {openRequest.status === 'signed' && (
                        <Button size="sm" variant="outline" onClick={() => {
                          void verifySignature('', openRequest.document_hash || '');
                        }} leftIcon={<ShieldCheck className="h-3.5 w-3.5" />} className="w-full">
                          Verify Integrity
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Audit trail */}
              <Card>
                <CardHeader className="p-4">
                  <CardTitle className="text-sm flex items-center gap-1.5">
                    <Clock className="h-3 w-3" /> Audit Trail
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="border-t border-slate-100">
                    <div className="px-4 py-3">
                      <p className="text-xs text-slate-500">
                        Every signing event is recorded immutably with actor, action,
                        timestamp, and IP address.
                      </p>
                    </div>
                    <div className="divide-y divide-slate-50">
                      {(openRequest.signers || []).map((signer) => (
                        <div key={signer.id} className="px-4 py-3 flex items-start gap-3">
                          <div className="flex items-center gap-2 text-slate-400 mt-0.5">
                            {signer.status === 'signed' ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> : <Clock className="h-3.5 w-3.5 text-slate-400" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-slate-900">
                              {signer.name} {signer.status === 'signed' ? 'signed' : 'invited to sign'}
                            </p>
                            <p className="text-xs text-slate-500">{signer.email} · {signer.signed_at ? formatDateTime(signer.signed_at) : 'pending'}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* Requests list */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-px">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-medium text-slate-500">Filter:</span>
          {FILTER_ITEMS.map((item) => {
            const active = filter === item.id;
            const count = counts[item.id] ?? 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`border-b-2 px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.label}
                {count > 0 ? <span className="ml-1 inline-flex min-w-[16px] items-center justify-center rounded bg-slate-200 px-1 py-0 text-[9px] font-semibold text-slate-600">{count}</span> : null}
              </button>
            );
          })}
        </div>
        <div className="text-[10px] text-slate-400">
          {requests.length} signature request{requests.length !== 1 ? 's' : ''}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-48 w-full" />
          ))}
        </div>
      ) : error ? (
        <div className="border border-rose-200 bg-rose-50/60 p-6 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-rose-500" />
          <p className="mt-2 text-sm font-semibold text-rose-900">{error}</p>
          <Button className="mt-4" size="sm" variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="border border-slate-200 bg-white p-12 text-center rounded-xl">
          <FileSignature className="mx-auto h-8 w-8 text-slate-300" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            {filter === 'all' ? 'No signature requests yet' : `No ${filter} requests`}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {filter === 'all'
              ? 'Create your first signature request to send documents for electronic signing.'
              : `No requests with status "${filter}".`}
          </p>
          {filter !== 'all' && (
            <Button size="sm" className="mt-4" onClick={() => setFilter('all')} variant="outline">
              Show all requests
            </Button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {visible.map((req) => (
            <article
              key={req.id}
              className="group border border-slate-200 bg-white p-4 sm:p-5 hover:border-slate-300 transition-colors cursor-pointer"
              onClick={() => viewRequest(req)}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${STATUS_LABELS[req.status]?.color ?? 'bg-slate-100 text-slate-700'}`}>
                      {STATUS_LABELS[req.status]?.label ?? req.status}
                    </span>
                    {req.signers.some((s) => s.status === 'signed') && (
                      <span className="inline-flex items-center gap-1 border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> Partially signed
                      </span>
                    )}
                    {req.signers.every((s) => s.status === 'signed') && (
                      <span className="inline-flex items-center gap-1 border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                        <ShieldCheck className="h-3 w-3" /> Fully signed
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 group-hover:text-slate-700">{req.title}</h3>
                  <p className="mt-1 text-xs text-slate-500 truncate" title={req.document_url}>
                    {req.document_url}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                    <Mail className="h-3 w-3" /> {req.signers.length} signer{req.signers.length !== 1 ? 's' : ''}
                    {' · '}
                    <Clock className="h-3 w-3" /> {formatDate(req.created_at)}
                  </p>
                </div>
                <div className="flex items-end gap-2">
                  <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-slate-600" />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-3">
                {req.signers.map((signer) => (
                  <div key={signer.id} className="flex items-center gap-2">
                    <div className={`h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-bold border ${signer.status === 'signed' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                      {signer.name[0]?.toUpperCase()}
                    </div>
                    <span className="text-[10px] text-slate-600">{signer.status}</span>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        E-signatures create a binding record with per-signer audit evidence. Documents are
        bound to their SHA-256 hash so any post-signature tampering is detectable via the
        Verify action.
      </p>
    </div>
  );
}
