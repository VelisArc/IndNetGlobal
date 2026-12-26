'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  ShieldCheck,
  KeyRound,
  RefreshCw,
  HeadphonesIcon,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useAuthStore } from '@/stores/auth-store';
import { apiPost, apiErrorMessage } from '@/lib/api';
import type { AuthResult } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthLayout } from '@/components/auth-layout';
import { OAuthButtons } from '@/components/oauth-buttons';
import { Toaster, toast } from 'sonner';

interface ReactivationState {
  email: string;
  password: string;
  scheduledDeletionAt?: string | null;
  permanentPurgeAt?: string | null;
  requires2FA?: boolean;
  otpSent: boolean;
  maskedEmail: string;
  otp: string;
  mfaToken: string;
  resendCooldown: number;
  busy: boolean;
  error: string;
}

interface BlockedAccountNotice {
  code: 'ACCOUNT_DELETED' | 'ACCOUNT_DEACTIVATED_BY_ADMIN';
  message: string;
  deletionAppliedAt?: string | null;
  permanentPurgeAt?: string | null;
}

function daysRemaining(iso?: string | null): number | null {
  if (!iso) return null;
  const diff = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(diff)) return null;
  return Math.max(0, Math.ceil(diff / 86_400_000));
}

export default function LoginPage() {
  const router = useRouter();
  const { login, loadUser, isLoading, error, clearError } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [twoFactorPending, setTwoFactorPending] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [pendingCredentials, setPendingCredentials] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const [deactivatedBanner, setDeactivatedBanner] = useState(false);
  const [reactivation, setReactivation] = useState<ReactivationState | null>(null);
  const [blockedNotice, setBlockedNotice] = useState<BlockedAccountNotice | null>(null);
  const { register, handleSubmit, formState: { errors } } = useForm<{ email: string; password: string }>();

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('deactivated') === '1') {
      setDeactivatedBanner(true);
    }
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    const oauthError = new URLSearchParams(hash).get('oauth_error');
    if (oauthError) {
      toast.error(oauthError);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  const hasReactivationCooldown = Boolean(reactivation && reactivation.resendCooldown > 0);
  useEffect(() => {
    if (!hasReactivationCooldown) return;
    const timer = window.setInterval(() => {
      setReactivation((prev) =>
        prev && prev.resendCooldown > 0
          ? { ...prev, resendCooldown: prev.resendCooldown - 1 }
          : prev,
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasReactivationCooldown]);

  const sendReactivationOtp = async () => {
    if (!reactivation) return;
    setReactivation((prev) => (prev ? { ...prev, busy: true, error: '' } : prev));
    try {
      const res = await apiPost<{
        sent: boolean;
        email_masked: string;
        resend_after_seconds: number;
        requires_2fa?: boolean;
      }>('/auth/account/reactivate/request', {
        email: reactivation.email,
        password: reactivation.password,
      });
      setReactivation((prev) =>
        prev
          ? {
              ...prev,
              otpSent: true,
              maskedEmail: res.email_masked || prev.email,
              requires2FA: Boolean(res.requires_2fa ?? prev.requires2FA),
              resendCooldown: res.resend_after_seconds || 60,
              busy: false,
            }
          : prev,
      );
      toast.success(`Reactivation OTP sent to ${res.email_masked}`);
    } catch (err) {
      const message = apiErrorMessage(err, 'Could not send reactivation OTP.');
      setReactivation((prev) => (prev ? { ...prev, busy: false, error: message } : prev));
    }
  };

  const confirmReactivation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reactivation) return;
    if (!/^\d{6}$/.test(reactivation.otp)) {
      setReactivation((prev) =>
        prev ? { ...prev, error: 'Enter the 6-digit OTP sent to your email.' } : prev,
      );
      return;
    }
    if (reactivation.requires2FA && !/^\d{6}$/.test(reactivation.mfaToken)) {
      setReactivation((prev) =>
        prev ? { ...prev, error: 'Enter your 6-digit authenticator code.' } : prev,
      );
      return;
    }

    setReactivation((prev) => (prev ? { ...prev, busy: true, error: '' } : prev));
    try {
      const result = await apiPost<AuthResult>('/auth/account/reactivate/confirm', {
        email: reactivation.email,
        password: reactivation.password,
        otp: reactivation.otp,
        ...(reactivation.mfaToken ? { mfa_token: reactivation.mfaToken } : {}),
      });
      localStorage.setItem('access_token', result.tokens.access_token);
      if (result.tokens.refresh_token) {
        localStorage.setItem('refresh_token', result.tokens.refresh_token);
      }
      if (result.sessionId) {
        localStorage.setItem('session_id', result.sessionId);
      }
      localStorage.setItem('user', JSON.stringify(result.user));
      if (result.user.organization_id) {
        localStorage.setItem('organization_id', result.user.organization_id);
      }
      window.dispatchEvent(new Event('indnet-auth-changed'));
      loadUser();
      toast.success('Account reactivated! Welcome back.');
      router.replace('/workspace');
    } catch (err) {
      const message = apiErrorMessage(err, 'Reactivation failed. Please check your OTP.');
      setReactivation((prev) => (prev ? { ...prev, busy: false, error: message } : prev));
    }
  };

  const onSubmit = async (data: { email: string; password: string }) => {
    try {
      if (!emailRegex.test(data.email)) {
        toast.error('Please enter a valid email address');
        return;
      }
      clearError();
      setBlockedNotice(null);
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
      const payload = err?.response?.data;
      if (payload?.code === 'ACCOUNT_DEACTIVATED') {
        const deadlineMs = payload?.scheduled_deletion_at
          ? new Date(payload.scheduled_deletion_at).getTime()
          : NaN;
        const withinGracePeriod =
          payload?.can_self_reactivate !== false &&
          !Number.isNaN(deadlineMs) &&
          deadlineMs > Date.now();
        clearError();
        setDeactivatedBanner(false);
        if (withinGracePeriod) {
          if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', '/login?mode=reactivate');
          }
          setReactivation({
            email: (payload.email || data.email).trim().toLowerCase(),
            password: data.password,
            scheduledDeletionAt: payload.scheduled_deletion_at,
            permanentPurgeAt: payload.permanent_purge_at,
            requires2FA: Boolean(payload.requires_2fa),
            otpSent: false,
            maskedEmail: (payload.email || data.email).trim().toLowerCase(),
            otp: '',
            mfaToken: '',
            resendCooldown: 0,
            busy: false,
            error: '',
          });
          return;
        }
        setBlockedNotice({
          code: 'ACCOUNT_DELETED',
          message:
            'Account deletion has been applied after the 30-day deactivation window. Contact Customer Support to restore your account within the 180-day retention period.',
          deletionAppliedAt: payload?.scheduled_deletion_at || null,
          permanentPurgeAt: payload?.permanent_purge_at || null,
        });
        return;
      }
      if (payload?.code === 'ACCOUNT_DELETED' || payload?.code === 'ACCOUNT_DEACTIVATED_BY_ADMIN') {
        clearError();
        setBlockedNotice({
          code: payload.code,
          message: String(payload.message || 'Account is unavailable.'),
          deletionAppliedAt: payload.deletion_applied_at,
          permanentPurgeAt: payload.permanent_purge_at,
        });
        return;
      }
      const msg = payload?.message || err?.message || 'Login failed. Please try again.';
      toast.error(Array.isArray(msg) ? msg[0] : String(msg));
    }
  };

  if (reactivation) {
    const daysLeft = daysRemaining(reactivation.scheduledDeletionAt);
    return (
      <AuthLayout
        title="Reactivate your account"
        subtitle="Your account is currently deactivated and access is locked."
      >
        <Toaster position="top-right" />
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-950">
            <div className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div className="space-y-1">
                <p className="font-bold">
                  {daysLeft !== null
                    ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} left to self-reactivate`
                    : 'Self-service reactivation available'}
                </p>
                {reactivation.scheduledDeletionAt && (
                  <p>
                    Deletion applies on{' '}
                    <strong>{new Date(reactivation.scheduledDeletionAt).toLocaleDateString()}</strong>.
                  </p>
                )}
                {reactivation.permanentPurgeAt && (
                  <p className="text-amber-900/80">
                    After deletion applies, data stays retained until{' '}
                    <strong>{new Date(reactivation.permanentPurgeAt).toLocaleDateString()}</strong>{' '}
                    for Customer Support recovery.
                  </p>
                )}
              </div>
            </div>
          </div>

          {!reactivation.otpSent ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                To regain access to <strong>{reactivation.email}</strong> and cancel your pending deletion request, verify a 6-digit OTP sent to your email.
              </p>
              {reactivation.error && (
                <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {reactivation.error}
                </div>
              )}
              <Button
                className="w-full !bg-blue-600 hover:!bg-blue-700 !text-white"
                isLoading={reactivation.busy}
                leftIcon={<KeyRound className="h-4 w-4" />}
                onClick={() => void sendReactivationOtp()}
              >
                Send Reactivation OTP
              </Button>
            </div>
          ) : (
            <form onSubmit={(e) => void confirmReactivation(e)} className="space-y-4">
              <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <span>
                  A 6-digit reactivation code was sent to <strong>{reactivation.maskedEmail}</strong>.
                </span>
              </div>
              <div>
                <label htmlFor="reactivate-otp" className="mb-1.5 block text-xs font-bold text-slate-700">
                  6-Digit Email OTP
                </label>
                <input
                  id="reactivate-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={reactivation.otp}
                  onChange={(e) =>
                    setReactivation((prev) =>
                      prev ? { ...prev, otp: e.target.value.replace(/\D/g, '').slice(0, 6) } : prev,
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.45em] text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              {reactivation.requires2FA && (
                <Input
                  label="6-Digit Authenticator Code (2FA)"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  value={reactivation.mfaToken}
                  onChange={(e) =>
                    setReactivation((prev) =>
                      prev ? { ...prev, mfaToken: e.target.value.replace(/\D/g, '').slice(0, 6) } : prev,
                    )
                  }
                />
              )}
              {reactivation.error && (
                <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {reactivation.error}
                </div>
              )}
              <Button
                type="submit"
                className="w-full !bg-blue-600 hover:!bg-blue-700 !text-white"
                isLoading={reactivation.busy}
                disabled={reactivation.otp.length !== 6}
              >
                Verify OTP &amp; Reactivate Account
              </Button>
              <button
                type="button"
                disabled={reactivation.busy || reactivation.resendCooldown > 0}
                onClick={() => void sendReactivationOtp()}
                className="flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline disabled:text-slate-400 disabled:no-underline"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {reactivation.resendCooldown > 0
                  ? `Resend OTP in ${reactivation.resendCooldown}s`
                  : 'Resend Reactivation OTP'}
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.history.replaceState(null, '', '/login');
              }
              setReactivation(null);
            }}
            className="flex w-full items-center justify-center gap-1.5 pt-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
          </button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your account to continue">
      <Toaster position="top-right" />
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-primary-600 mb-4 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to home
      </Link>

      {deactivatedBanner && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          <p className="font-bold">Account deactivated successfully</p>
          <p className="mt-0.5">
            Your workspace access is now locked. Sign in with your email and password within 30 days to reactivate via OTP.
          </p>
        </div>
      )}

      {blockedNotice && (
        <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs leading-relaxed text-rose-900 space-y-2">
          <p className="font-bold">
            {blockedNotice.code === 'ACCOUNT_DELETED'
              ? 'Account Deletion Applied'
              : 'Account Deactivated by Administrator'}
          </p>
          <p>{blockedNotice.message}</p>
          {blockedNotice.permanentPurgeAt && (
            <p>
              Data recovery available until{' '}
              <strong>{new Date(blockedNotice.permanentPurgeAt).toLocaleDateString()}</strong>.
            </p>
          )}
          <Link
            href="/contact"
            className="inline-flex items-center gap-1.5 font-bold text-blue-700 hover:underline"
          >
            <HeadphonesIcon className="h-3.5 w-3.5" /> Contact Customer Support
          </Link>
        </div>
      )}

      {error && !blockedNotice && (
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
        <OAuthButtons />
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
