'use client';

import React, { useEffect, useState } from 'react';
import { MailCheck, MailWarning } from 'lucide-react';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { toast } from 'sonner';

/**
 * Shown inside the workspace until the signed-in address is verified. The
 * verification mail is sent once at registration; this banner is the recovery
 * path when it was missed, with the same 60s cooldown the API enforces.
 */
export function EmailVerificationBanner() {
  const [state, setState] = useState<'loading' | 'verified' | 'unverified'>(
    'loading',
  );
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiGet<{ email?: string; email_verified?: boolean }>('/auth/me')
      .then((me) => {
        if (cancelled) return;
        setEmail(String(me?.email || ''));
        setState(me?.email_verified ? 'verified' : 'unverified');
      })
      .catch(() => {
        if (!cancelled) setState('verified');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state !== 'unverified') return null;

  const resend = async () => {
    if (!email) return;
    setSending(true);
    try {
      const result = await apiPost<{ message?: string; verified?: boolean }>(
        '/auth/resend-verification',
      );
      if (result?.verified) {
        setState('verified');
        return;
      }
      setSent(true);
      toast.success(result?.message || 'Verification link sent. Check your inbox.');
    } catch (error) {
      toast.error(
        apiErrorMessage(error, 'Could not request a verification email'),
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border border-amber-200 bg-amber-50/70 px-4 py-3">
      <div className="flex items-start gap-2.5">
        <MailWarning className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div>
          <p className="text-xs font-semibold text-amber-900">
            Verify your email address
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-amber-800">
            {sent
              ? `A verification link was sent to ${email}. It may take a minute to arrive.`
              : `Confirm ${email || 'your email'} so buyers, sellers and partners can trust this account.`}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => void resend()}
        disabled={sending || sent || !email}
        className="inline-flex shrink-0 items-center gap-1.5 border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <MailCheck className="h-3.5 w-3.5" />
        {sending ? 'Sending…' : sent ? 'Email requested' : 'Resend link'}
      </button>
    </div>
  );
}
