'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle, XCircle, Mail } from '@/components/icons/lucide-fallback';
import { AuthLayout } from '@/components/auth-layout';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';

type Status = 'loading' | 'success' | 'error' | 'no-token';

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token');
  const [status, setStatus] = useState<Status>(token ? 'loading' : 'no-token');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await api.post('/auth/verify-email', { token });
        if (cancelled) return;
        setMessage(res.data?.message || 'Email verified successfully');
        setStatus('success');
      } catch (err: any) {
        if (cancelled) return;
        setMessage(err?.response?.data?.message || 'Invalid or expired verification link');
        setStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  return (
    <AuthLayout title="Verify your email" subtitle="Confirming your email address">
      {status === 'loading' && (
        <div className="text-center py-8">
          <div className="w-14 h-14 bg-primary-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Mail className="w-6 h-6 text-primary-600 animate-pulse" />
          </div>
          <p className="text-sm text-text-muted">Verifying your email...</p>
        </div>
      )}

      {status === 'success' && (
        <div className="text-center py-8">
          <div className="w-14 h-14 bg-success-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-6 h-6 text-success-600" />
          </div>
          <h3 className="text-lg font-semibold text-text mb-2">Email verified!</h3>
          <p className="text-sm text-text-muted mb-6">{message}</p>
          <Link href="/login">
            <Button>Sign in to your account</Button>
          </Link>
        </div>
      )}

      {status === 'error' && (
        <div className="text-center py-8">
          <div className="w-14 h-14 bg-danger-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <XCircle className="w-6 h-6 text-danger-600" />
          </div>
          <h3 className="text-lg font-semibold text-text mb-2">Verification failed</h3>
          <p className="text-sm text-text-muted mb-6">{message}</p>
          <div className="space-y-2">
            <Link href="/login">
              <Button className="w-full">Back to sign in</Button>
            </Link>
          </div>
        </div>
      )}

      {status === 'no-token' && (
        <div className="text-center py-8">
          <div className="w-14 h-14 bg-danger-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <XCircle className="w-6 h-6 text-danger-600" />
          </div>
          <h3 className="text-lg font-semibold text-text mb-2">Invalid link</h3>
          <p className="text-sm text-text-muted mb-6">No verification token found in the URL.</p>
          <Link href="/login">
            <Button>Back to sign in</Button>
          </Link>
        </div>
      )}
    </AuthLayout>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={
      <AuthLayout title="Verify your email" subtitle="Confirming your email address">
        <div className="text-center py-8">
          <p className="text-sm text-text-muted">Loading...</p>
        </div>
      </AuthLayout>
    }>
      <VerifyEmailInner />
    </Suspense>
  );
}
