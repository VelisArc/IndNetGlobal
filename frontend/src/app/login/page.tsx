'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Lock, Eye, EyeOff, ArrowLeft, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthLayout } from '@/components/auth-layout';
import { OAuthButtons } from '@/components/oauth-buttons';
import { Toaster, toast } from 'sonner';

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
