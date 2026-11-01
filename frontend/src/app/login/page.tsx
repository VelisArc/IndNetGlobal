'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Lock, Eye, EyeOff, ArrowLeft, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useAuthStore } from '@/stores/auth-store';
import { apiErrorMessage, apiGet } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthLayout } from '@/components/auth-layout';
import { Toaster, toast } from 'sonner';

type OAuthProvider = 'google' | 'github' | 'microsoft';

function ProviderIcon({ provider }: { provider: OAuthProvider }) {
  if (provider === 'google') {
    return (
      <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden="true">
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
    );
  }
  if (provider === 'github') {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 .5C5.73.5.5 5.73.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.54-3.88-1.54-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.12 3.05.74.81 1.18 1.84 1.18 3.1 0 4.43-2.69 5.41-5.25 5.69.41.35.78 1.05.78 2.12v3.14c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 23 23" className="h-4 w-4" aria-hidden="true">
      <path fill="#f35325" d="M1 1h10v10H1z" />
      <path fill="#81bc06" d="M12 1h10v10H12z" />
      <path fill="#05a6f0" d="M1 12h10v10H1z" />
      <path fill="#ffba08" d="M12 12h10v10H12z" />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading, error, clearError } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [twoFactorPending, setTwoFactorPending] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [pendingCredentials, setPendingCredentials] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const { register, handleSubmit, formState: { errors } } = useForm<{ email: string; password: string }>();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    const oauthError = new URLSearchParams(hash).get('oauth_error');
    if (oauthError) {
      toast.error(oauthError);
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const startOAuth = async (provider: 'google' | 'github' | 'microsoft') => {
    try {
      clearError();
      const { url } = await apiGet<{ url: string }>(
        `/auth/oauth/${provider}/url`,
        typeof window !== 'undefined'
          ? { frontend_origin: window.location.origin }
          : undefined,
      );
      window.location.href = url;
    } catch (err: any) {
      toast.error(apiErrorMessage(err, `${provider} sign-in is unavailable`));
    }
  };

  const onSubmit = async (data: { email: string; password: string }) => {
    try {
      if (!emailRegex.test(data.email)) {
        toast.error('Please enter a valid email address');
        return;
      }
      clearError();
      if (twoFactorPending) {
        if (!pendingCredentials) {
          setTwoFactorPending(false);
          toast.error('Please sign in again.');
          return;
        }
        if (!/^\d{6}$/.test(mfaCode)) {
          toast.error('Enter the 6-digit authenticator code.');
          return;
        }
        const result = await login(
          pendingCredentials.email,
          pendingCredentials.password,
          mfaCode,
          rememberMe,
        );
        if (!result?.requires2FA) {
          setPendingCredentials(null);
          setMfaCode('');
          router.replace('/workspace');
        }
        return;
      }

      const result = await login(data.email, data.password, undefined, rememberMe);
      if (result?.requires2FA) {
        setPendingCredentials(data);
        setTwoFactorPending(true);
        setMfaCode('');
        toast.info('Enter your authenticator code to finish signing in.');
        return;
      }
      router.replace('/workspace');
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Login failed. Please try again.';
      toast.error(Array.isArray(msg) ? msg[0] : String(msg));
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your account to continue">
      <Toaster position="top-right" />
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-primary-600 mb-4 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to home
      </Link>
      {error && (
        <div className="mb-4 p-3 bg-danger-50 border border-danger-200 rounded-lg text-sm text-danger-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Email"
          type="email"
          placeholder="you@company.com"
          leftIcon={<Mail className="w-4 h-4" />}
          error={errors.email?.message}
          {...register('email', { required: 'Email is required' })}
        />
        <div className="relative">
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter your password"
            leftIcon={<Lock className="w-4 h-4" />}
            error={errors.password?.message}
            {...register('password', { required: 'Password is required', minLength: { value: 8, message: 'Minimum 8 characters' } })}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-2 top-[34px] sm:top-9 min-h-[44px] min-w-[44px] flex items-center justify-center text-text-light hover:text-text-muted"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="rounded border-border text-primary-600 focus:ring-primary-500" />
            <span className="text-sm text-text-muted">Remember me</span>
          </label>
          <Link href="/forgot-password" className="text-sm text-primary-600 hover:text-primary-700 font-medium">
            Forgot password?
          </Link>
        </div>
        {twoFactorPending && (
          <div className="space-y-2 rounded-lg border border-primary-200 bg-primary-50/60 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-primary-700">
              <ShieldCheck className="w-4 h-4" />
              Two-factor verification
            </div>
            <Input
              label="Authenticator code"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={mfaCode}
              onChange={(event) =>
                setMfaCode(event.target.value.replace(/\D/g, '').slice(0, 6))
              }
            />
            <button
              type="button"
              onClick={() => {
                setTwoFactorPending(false);
                setPendingCredentials(null);
                setMfaCode('');
              }}
              className="text-xs font-medium text-primary-700 hover:text-primary-900"
            >
              Use different credentials
            </button>
          </div>
        )}
        <Button type="submit" className="w-full" isLoading={isLoading}>
          {twoFactorPending ? 'Verify & Sign In' : 'Sign In'}
        </Button>
      </form>

      <div className="mt-5">
        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <span className="text-xs uppercase tracking-wide text-text-light">
            or continue with
          </span>
          <span className="h-px flex-1 bg-border" />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {(['google', 'github', 'microsoft'] as const).map((provider) => (
            <button
              key={provider}
              type="button"
              onClick={() => startOAuth(provider)}
              className="flex items-center justify-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-text-muted transition-colors hover:border-primary-300 hover:text-primary-700"
            >
              <ProviderIcon provider={provider} />
              <span>
                {provider === 'google'
                  ? 'Google'
                  : provider === 'github'
                    ? 'GitHub'
                    : 'Microsoft'}
              </span>
            </button>
          ))}
        </div>
      </div>

      <p className="mt-6 text-center text-sm text-text-muted">
        Don&apos;t have an account?{' '}
        <Link href="/register" className="text-primary-600 hover:text-primary-700 font-medium">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
