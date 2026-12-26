'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle, FileSignature, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import api, { apiGet, apiPost } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Toaster, toast } from 'sonner';

interface SignatureRequest {
  id: string;
  document_id: string;
  document_name: string | null;
  document_type: string | null;
  signer_name: string;
  signer_email: string;
  status: 'pending' | 'signed' | 'expired' | 'cancelled' | string;
  expires_at: string | null;
  signed_at: string | null;
}

export default function PublicSignaturePage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const [request, setRequest] = useState<SignatureRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [signature, setSignature] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await apiGet<SignatureRequest>(`/public/signatures/${token}`);
      setRequest(data);
      setSignature(data.signer_name || '');
      setError('');
    } catch (err: any) {
      setError(
        err?.response?.status === 404
          ? 'This signing link is invalid or has been removed.'
          : err?.response?.data?.message || 'Unable to load this signing request.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const download = async () => {
    if (!token) return;
    try {
      const { data } = await api.get('/public/signatures/' + token + '/document', { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url; link.download = request?.document_name || 'document'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { toast.error('The document is unavailable. Ask the sender for a new link.'); }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token) return;
    if (signature.trim().length < 2) {
      toast.error('Type your full name to sign.');
      return;
    }
    if (!consent) {
      toast.error('Confirm that you agree to sign this document electronically.');
      return;
    }
    setSubmitting(true);
    try {
      await apiPost(`/public/signatures/${token}`, {
        signature_data: signature.trim(),
      });
      toast.success('Document signed successfully');
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to sign the document');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <Toaster position="top-right" />
      <div className="w-full max-w-lg bg-white border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3 border-b border-slate-200 px-6 py-4">
          <div className="flex h-10 w-10 items-center justify-center bg-slate-900 text-white">
            <FileSignature className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">Document e-signature</h1>
            <p className="text-xs text-slate-500">Secure signing portal</p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading signing request…
            </div>
          )}

          {!loading && error && (
            <div className="text-center py-8">
              <XCircle className="mx-auto mb-3 h-10 w-10 text-red-500" />
              <p className="text-sm font-semibold text-slate-800">{error}</p>
              <p className="mt-1 text-xs text-slate-500">
                Ask the sender to issue a new signing link.
              </p>
            </div>
          )}

          {!loading && request && (
            <>
              <div className="border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Document</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {request.document_name || 'Untitled document'}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Signer</span>
                  <span className="font-medium text-slate-800 text-right">
                    {request.signer_name} ({request.signer_email})
                  </span>
                </div>
                {request.expires_at && request.status === 'pending' && (
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500">Expires</span>
                    <span className="text-slate-800 text-right">
                      {new Date(request.expires_at).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              {request.status === 'signed' ? (
                <div className="text-center py-6">
                  <CheckCircle className="mx-auto mb-3 h-10 w-10 text-emerald-600" />
                  <p className="text-sm font-semibold text-slate-900">Already signed</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Signed{request.signed_at ? ` on ${new Date(request.signed_at).toLocaleString()}` : ''}.
                  </p>
                </div>
              ) : request.status === 'expired' ? (
                <div className="text-center py-6">
                  <XCircle className="mx-auto mb-3 h-10 w-10 text-amber-500" />
                  <p className="text-sm font-semibold text-slate-900">This signing link has expired</p>
                  <p className="mt-1 text-xs text-slate-500">Request a new link from the sender.</p>
                </div>
              ) : request.status === 'cancelled' ? (
                <div className="text-center py-6">
                  <XCircle className="mx-auto mb-3 h-10 w-10 text-red-500" />
                  <p className="text-sm font-semibold text-slate-900">This signing request was cancelled</p>
                </div>
              ) : (
                <form onSubmit={submit} className="space-y-4">
                  <Button type="button" variant="outline" onClick={() => void download()}>Download document for review</Button>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                      Type your full legal name
                    </label>
                    <input
                      value={signature}
                      onChange={(event) => setSignature(event.target.value)}
                      maxLength={200}
                      className="w-full border border-slate-300 px-3 py-3 text-lg font-serif text-slate-900 outline-none focus:border-slate-900"
                      placeholder="e.g. Priya Sharma"
                      autoComplete="name"
                    />
                  </div>

                  <label className="flex items-start gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(event) => setConsent(event.target.checked)}
                      className="mt-0.5 h-4 w-4"
                    />
                    <span>
                      I have reviewed this document and agree to sign it electronically by typing my name.
                    </span>
                  </label>

                  <Button type="submit" className="w-full" isLoading={submitting}>
                    Sign document
                  </Button>

                  <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Signed securely · {new Date().toLocaleDateString()}
                  </p>
                </form>
              )}
            </>
          )}

          <p className="text-center text-[11px] text-slate-400">
            <Link href="/" className="hover:text-slate-700">
              IndNetGlobal
            </Link>{' '}
            · Secure B2B document exchange
          </p>
        </div>
      </div>
    </main>
  );
}
