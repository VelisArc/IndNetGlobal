'use client';

import React, { useState, useEffect, Suspense, useRef, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Mail, ArrowLeft, RotateCw, AlertCircle } from '@/components/icons/lucide-fallback';
import { Button } from '@/components/ui/button';
import { AuthLayout } from '@/components/auth-layout';
import api from '@/lib/api';
import { Toaster, toast } from 'sonner';

const RESEND_COOLDOWN = 30;
const OTP_TTL_SECONDS = 600;

function storageKey(email: string) {
  return `indnet_pwreset_otp_meta_${email.toLowerCase()}`;
}

function VerifyOtpInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const email = searchParams.get('email') || '';

  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(OTP_TTL_SECONDS);
  const [expired, setExpired] = useState(false);
  const [sentAt, setSentAt] = useState<number>(() => {
    if (typeof window === 'undefined' || !email) return Date.now();
    const raw = localStorage.getItem(storageKey(email));
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) ? parsed : Date.now();
  });
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !email) return;
    const key = storageKey(email);
    if (!localStorage.getItem(key)) {
      localStorage.setItem(key, String(Date.now()));
    }
    setSentAt(Number(localStorage.getItem(key) || Date.now()));
  }, [email]);

  useEffect(() => {
    if (!sentAt) return;
    const tick = () => {
      const elapsed = Math.floor((Date.now() - sentAt) / 1000);
      const left = Math.max(0, OTP_TTL_SECONDS - elapsed);
      setSecondsLeft(left);
      setExpired(left === 0);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [sentAt]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const handleChange = (index: number, value: string) => {
    const v = value.replace(/\D/g, '').slice(0, 1);
    const next = [...otp];
    next[index] = v;
    setOtp(next);
    if (v && index < 5) inputRefs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      setOtp(pasted.split(''));
      inputRefs.current[5]?.focus();
    }
  };

  const handleVerify = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const code = otp.join('');
    if (code.length !== 6) {
      toast.error('Enter the 6-digit code.');
      return;
    }
    setVerifying(true);
    try {
      const res = await api.post('/auth/verify-otp', { email, otp: code });
      const resetToken = res.data?.reset_token;
      if (!resetToken) throw new Error('No reset token received');
      localStorage.removeItem(storageKey(email));
      router.push(
        `/reset-password?email=${encodeURIComponent(email)}&token=${encodeURIComponent(resetToken)}`,
      );
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        'Invalid or expired code. Please try again or request a new one.';
      toast.error(Array.isArray(msg) ? msg.join(', ') : msg);
      setOtp(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || resending) return;
    setResending(true);
    try {
      await api.post('/auth/forgot-password', { email });
      const now = Date.now();
      const key = storageKey(email);
      localStorage.setItem(key, String(now));
      setSentAt(now);
      setSecondsLeft(OTP_TTL_SECONDS);
      setExpired(false);
      setResendCooldown(RESEND_COOLDOWN);
      setOtp(['', '', '', '', '', '']);
      inputRefs.current[0]?.focus();
      toast.success('A new code has been sent to your email.');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Failed to resend. Please try again.';
      toast.error(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setResending(false);
    }
  };

  const maskEmail = useMemo(() => {
    if (!email) return '';
    const [local, domain] = email.split('@');
    if (!domain) return email;
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}${'•'.repeat(Math.max(local.length - 2, 1))}@${domain}`;
  }, [email]);

  const mm = Math.floor(secondsLeft / 60).toString();
  const ss = (secondsLeft % 60).toString().padStart(2, '0');
  const codeComplete = otp.every((d) => d.length === 1);

  if (!email) {
    return (
      <AuthLayout title="Verify code">
        <div className="text-center py-8">
          <p className="text-sm text-text-muted mb-4">
            Email missing. Please request a new code.
          </p>
          <Link href="/forgot-password">
            <Button>Request code</Button>
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Verify code">
      <Toaster position="top-right" />
      <Link
        href="/forgot-password"
        className="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-primary-600 mb-5 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Use a different email
      </Link>

      <div className="mb-5 rounded-lg border border-border bg-bg-muted/50 px-3 py-2.5 flex items-center gap-2.5">
        <Mail className="w-4 h-4 text-text-muted shrink-0" />
        <div className="text-sm">
          <div className="text-text-muted text-xs leading-tight">Code sent to</div>
          <div className="font-medium text-text leading-tight">{maskEmail}</div>
        </div>
      </div>

      <form onSubmit={handleVerify} className="space-y-5">
        <div>
          <label className="block text-sm font-medium text-text mb-2.5">
            Verification code
          </label>
          <div className="grid grid-cols-6 gap-1.5 sm:gap-2" onPaste={handlePaste}>
            {otp.map((digit, i) => (
              <input
                key={i}
                ref={(el) => {
                  inputRefs.current[i] = el;
                }}
                type="text"
                inputMode="numeric"
                pattern="\d{1}"
                maxLength={1}
                value={digit}
                onChange={(e) => handleChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                aria-label={`Digit ${i + 1}`}
                className="w-full h-12 sm:h-14 text-center text-xl sm:text-2xl font-mono font-semibold border border-border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                autoComplete="one-time-code"
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs">
          <div
            className={`flex items-center gap-1.5 ${
              expired ? 'text-danger-600' : 'text-text-muted'
            }`}
          >
            {expired ? (
              <>
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Code expired</span>
              </>
            ) : (
              <>
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-success-500 animate-pulse" />
                <span>
                  Expires in {mm}:{ss}
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={handleResend}
            disabled={resendCooldown > 0 || resending}
            className="inline-flex items-center gap-1.5 text-primary-600 hover:text-primary-700 font-medium disabled:text-text-muted disabled:cursor-not-allowed"
          >
            <RotateCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
            {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
          </button>
        </div>

        <Button
          type="submit"
          className="w-full"
          isLoading={verifying}
          disabled={!codeComplete}
        >
          Verify
        </Button>

        {expired && (
          <div className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2.5 text-center">
            <p className="text-xs text-danger-700 mb-2">
              This code has expired. Request a new one to continue.
            </p>
            <button
              type="button"
              onClick={handleResend}
              disabled={resendCooldown > 0 || resending}
              className="text-sm font-semibold text-primary-600 hover:text-primary-700 disabled:text-text-muted disabled:cursor-not-allowed"
            >
              {resendCooldown > 0
                ? `Request new code in ${resendCooldown}s`
                : '→ Request a new code'}
            </button>
          </div>
        )}
      </form>
    </AuthLayout>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense
      fallback={
        <AuthLayout title="Verify code">
          <div className="text-center py-8">
            <p className="text-sm text-text-muted">Loading...</p>
          </div>
        </AuthLayout>
      }
    >
      <VerifyOtpInner />
    </Suspense>
  );
}
