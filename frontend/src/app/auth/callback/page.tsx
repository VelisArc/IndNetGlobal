'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiGet } from '@/lib/api';

interface OAuthUser {
  id: string;
  email: string;
  organization_id?: string;
  role?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  country_code?: string;
  address_line?: string;
  city?: string;
  country?: string;
}

export default function OAuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const completeSignIn = async () => {
      const hash = window.location.hash.replace(/^#/, '');
      const params = new URLSearchParams(hash);
      const oauthError = params.get('oauth_error');
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      const sessionId = params.get('session_id');
      const isNew = params.get('is_new') === 'true';

      if (oauthError) {
        setError(oauthError);
        return;
      }
      if (!accessToken || !refreshToken) {
        setError('Sign-in response was incomplete. Please try again.');
        return;
      }

      try {
        localStorage.setItem('access_token', accessToken);
        localStorage.setItem('refresh_token', refreshToken);
        if (sessionId) localStorage.setItem('session_id', sessionId);

        const user = await apiGet<OAuthUser>('/auth/me');
        if (cancelled) return;

        localStorage.setItem('user', JSON.stringify(user));
        if (user?.organization_id) {
          localStorage.setItem('organization_id', user.organization_id);
        }
        window.dispatchEvent(new Event('indnet-auth-changed'));
        window.history.replaceState(null, '', window.location.pathname);
        // Provider sign-in has already proven the mailbox. New accounts (and
        // older ones that never supplied contact details) still need a phone
        // and delivery address before the workspace opens.
        const needsContact =
          isNew ||
          !user?.phone ||
          !user?.address_line ||
          !user?.city ||
          !user?.country;
        router.replace(needsContact ? '/register?oauth=1' : '/workspace');
      } catch {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('session_id');
        localStorage.removeItem('user');
        localStorage.removeItem('organization_id');
        setError(
          'Signed in with the provider, but the session could not be created. Please try again.',
        );
      }
    };

    completeSignIn();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-white p-8 text-center shadow-sm">
        {error ? (
          <>
            <h1 className="text-lg font-semibold text-text-primary">
              Sign-in failed
            </h1>
            <p className="mt-2 text-sm text-text-muted">{error}</p>
            <Link
              href="/login"
              className="mt-6 inline-flex rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
            >
              Back to sign in
            </Link>
          </>
        ) : (
          <>
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary-200 border-t-primary-600" />
            <p className="mt-4 text-sm text-text-muted">
              Completing sign-in…
            </p>
          </>
        )}
      </div>
    </div>
  );
}
