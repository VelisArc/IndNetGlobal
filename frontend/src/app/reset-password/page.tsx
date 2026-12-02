'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Lock, Eye, EyeOff, CheckCircle, ArrowLeft, Mail } from '@/components/icons/lucide-fallback';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthLayout } from '@/components/auth-layout';
import api from '@/lib/api';
import { Toaster, toast } from 'sonner';

function ResetPasswordInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const email = searchParams.get('email') || '';
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !token) { toast.error('Reset session expired. Please start over.'); return; }
    if (password.length < 8) { toast.error('Password must be at least 8 characters'); return; }
    if (password !== confirmPassword) { toast.error('Passwords do not match'); return; }
    setSending(true);
    try {
      await api.post('/auth/reset-password', {
        email,
        reset_token: token,
        password,
        confirm_password: confirmPassword,
      });
      localStorage.removeItem(`indnet_pwreset_otp_meta_${email.toLowerCase()}`);
      setDone(true);
      toast.success('Password reset successfully!');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to reset. The session may have expired.';
      toast.error(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <AuthLayout title="Password reset" subtitle="Your password has been updated">
        <div className="text-center py-8">
          <div className="w-14 h-14 bg-success-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-6 h-6 text-success-600" />
          </div>
          <p className="text-sm text-text-muted mb-6">You can now sign in with your new password.</p>
          <Link href="/login">
            <Button>Sign In</Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Set new password" subtitle="Choose a strong password for your account">
      <Toaster position="top-right" />
      <Link
        href="/forgot-password"
        className="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-primary-600 mb-4 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Start over
      </Link>

      {!email || !token ? (
        <div className="text-center py-8">
          <p className="text-sm text-text-muted mb-4">Reset session expired or missing. Please request a new code.</p>
          <Link href="/forgot-password">
            <Button>Request New Code</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-text mb-1.5">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-light pointer-events-none" />
              <input
                type="email"
                value={email}
                readOnly
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-border rounded-lg bg-bg-muted text-text-muted cursor-not-allowed"
              />
            </div>
          </div>

          <div className="relative">
            <Input
              label="New Password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Minimum 8 characters"
              leftIcon={<Lock className="w-4 h-4" />}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="new-password"
              data-1p-ignore
              data-bwignore
              spellCheck={false}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2 top-[34px] sm:top-9 min-h-[44px] min-w-[44px] flex items-center justify-center text-text-light hover:text-text-muted"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <Input
            label="Confirm Password"
            type="password"
            placeholder="Re-enter your password"
            leftIcon={<Lock className="w-4 h-4" />}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            autoComplete="new-password"
            data-1p-ignore
            data-bwignore
            spellCheck={false}
          />

          <Button type="submit" className="w-full" isLoading={sending}>
            Reset Password
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={
      <AuthLayout title="Set new password" subtitle="Choose a strong password for your account">
        <div className="text-center py-8">
          <p className="text-sm text-text-muted">Loading...</p>
        </div>
      </AuthLayout>
    }>
      <ResetPasswordInner />
    </Suspense>
  );
}
