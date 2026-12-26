'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Download,
  HeadphonesIcon,
  KeyRound,
  MailWarning,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';

interface DeletionStatus {
  status: string;
  email_masked: string;
  email_verified: boolean;
  email_delivery_configured: boolean;
  requires_2fa: boolean;
  organization_type: string | null;
  organization_name: string | null;
  will_deactivate_organization: boolean;
  can_request_deletion: boolean;
  blocked_reason: string | null;
  policy: {
    grace_period_days: number;
    retention_days_after_deletion: number;
    otp_ttl_seconds: number;
  };
  pending_otp: {
    expires_at: string;
    expires_in_seconds: number;
    attempts_remaining: number;
  } | null;
  resend_after_seconds: number;
}

const DELETION_REASONS = [
  'No longer need IndNetGlobal',
  'Switching to another platform',
  'Duplicate or test account',
  'Privacy or data concerns',
  'Taking a temporary break',
  'Other',
];

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AccountPrivacyControls() {
  const logout = useAuthStore((state) => state.logout);
  const [status, setStatus] = useState<DeletionStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [exportBusy, setExportBusy] = useState(false);

  // Modal & multi-step OTP deletion flow
  const [modalOpen, setModalOpen] = useState(false);
  const [step, setStep] = useState<'review' | 'otp'>('review');
  const [reason, setReason] = useState(DELETION_REASONS[0]);
  const [feedback, setFeedback] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [otp, setOtp] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError('');
    try {
      const data = await apiGet<DeletionStatus>('/auth/account/deletion-status');
      setStatus(data);
      setMaskedEmail(data.email_masked || '');
      if (data.pending_otp?.expires_in_seconds) {
        setOtpSecondsLeft(data.pending_otp.expires_in_seconds);
      }
      if (data.resend_after_seconds > 0) {
        setResendCooldown(data.resend_after_seconds);
      }
    } catch (error) {
      setStatusError(apiErrorMessage(error, 'Could not load account deletion eligibility.'));
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const countdownActive = otpSecondsLeft > 0 || resendCooldown > 0;
  useEffect(() => {
    if (!countdownActive) return;
    const timer = window.setInterval(() => {
      setOtpSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdownActive]);

  async function exportData() {
    setExportBusy(true);
    try {
      const data = await apiGet('/auth/gdpr/export');
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = `indnet-account-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success('Account data archive downloaded');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not export account data'));
    } finally {
      setExportBusy(false);
    }
  }

  function openDeletionModal() {
    setModalError('');
    setOtp('');
    setMfaCode('');
    if (status?.pending_otp && otpSecondsLeft > 0) {
      setStep('otp');
    } else {
      setStep('review');
      setAcknowledged(false);
    }
    setModalOpen(true);
  }

  async function requestOtp() {
    setBusy(true);
    setModalError('');
    try {
      const res = await apiPost<{
        sent: boolean;
        email_masked: string;
        expires_in_seconds: number;
        resend_after_seconds: number;
      }>('/auth/account/delete/request', {
        reason: reason || undefined,
        feedback: feedback.trim() || undefined,
      });
      setMaskedEmail(res.email_masked || status?.email_masked || '');
      setOtpSecondsLeft(res.expires_in_seconds || 600);
      setResendCooldown(res.resend_after_seconds || 60);
      setOtp('');
      setStep('otp');
      toast.success(`6-digit OTP sent to ${res.email_masked}`);
    } catch (error) {
      setModalError(apiErrorMessage(error, 'Could not send deletion OTP.'));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeactivation(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setModalError('Enter the 6-digit OTP sent to your verified email.');
      return;
    }
    if (status?.requires_2fa && !/^\d{6}$/.test(mfaCode.trim())) {
      setModalError('Enter your 6-digit authenticator app code.');
      return;
    }

    setBusy(true);
    setModalError('');
    try {
      await apiPost('/auth/account/delete/confirm', {
        otp: otp.trim(),
        ...(mfaCode.trim() ? { mfa_code: mfaCode.trim() } : {}),
        reason: reason || undefined,
        feedback: feedback.trim() || undefined,
      });
      setModalOpen(false);
      setOtp('');
      setMfaCode('');
      await logout();
      window.location.assign('/login?deactivated=1');
    } catch (error) {
      setModalError(apiErrorMessage(error, 'Could not verify OTP or deactivate account.'));
    } finally {
      setBusy(false);
    }
  }

  const graceDays = status?.policy?.grace_period_days ?? 30;
  const retentionDays = status?.policy?.retention_days_after_deletion ?? 180;

  return (
    <div className="space-y-5">
      {/* GDPR Export Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-600">
              <Download className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Export Account Data</h3>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
                Download a portable JSON copy of your profile details, registered devices, security alerts, and backup-code count before making changes to your account.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            className="shrink-0 border-slate-200 text-slate-800 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            isLoading={exportBusy}
            leftIcon={<Download className="h-4 w-4" />}
            onClick={() => void exportData()}
          >
            Download JSON Archive
          </Button>
        </div>
      </section>

      {/* Account Deletion & Recovery Lifecycle Center */}
      <section className="rounded-xl border border-rose-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-rose-100 bg-gradient-to-r from-rose-50/80 via-white to-amber-50/40 px-5 py-4 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-100/70 text-rose-700">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">Delete Account &amp; Deactivation Lifecycle</h3>
                  <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700">
                    OTP Protected
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Every deletion request requires 6-digit email OTP verification (plus 2FA if enabled) to prevent unauthorized or fake requests.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadStatus()}
              disabled={statusLoading}
              className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 sm:self-auto"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
              Refresh status
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          {/* 4-Stage Visual Lifecycle */}
          <div>
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              How Account Deletion Works
            </p>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-blue-100 bg-blue-50/40 p-3.5">
                <div className="flex items-center gap-2 text-blue-700">
                  <KeyRound className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-bold">1. Verify OTP</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  Confirm ownership with a 6-digit code sent to your verified email address.
                </p>
              </div>
              <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 p-3.5">
                <div className="flex items-center gap-2 text-amber-800">
                  <UserX className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-bold">2. {graceDays}-Day Deactivation</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  Account locks immediately &amp; sessions revoke. Self-reactivate anytime within {graceDays} days.
                </p>
              </div>
              <div className="rounded-lg border border-rose-200/80 bg-rose-50/50 p-3.5">
                <div className="flex items-center gap-2 text-rose-700">
                  <Clock className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-bold">3. Deletion Applied</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  If unreactivated after {graceDays} days, deletion applies and self-login turns off permanently.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5">
                <div className="flex items-center gap-2 text-slate-700">
                  <Database className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-bold">4. {retentionDays}-Day Retention</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  Data is kept for {retentionDays} days for Support recovery, then permanently purged from our database.
                </p>
              </div>
            </div>
          </div>

          {/* Eligibility Checks */}
          {statusLoading ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
              Checking account deletion eligibility…
            </div>
          ) : statusError ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
              <span>{statusError}</span>
              <Button size="sm" variant="outline" onClick={() => void loadStatus()}>Retry</Button>
            </div>
          ) : status ? (
            <div className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-3">
                <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5">
                  {status.email_verified ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <MailWarning className="h-4 w-4 shrink-0 text-amber-600" />
                  )}
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-800">Email Verification</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {status.email_verified ? `Verified (${status.email_masked})` : 'Not verified'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5">
                  <ShieldCheck className={`h-4 w-4 shrink-0 ${status.requires_2fa ? 'text-blue-600' : 'text-slate-400'}`} />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-800">Two-Factor Check</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {status.requires_2fa ? 'OTP + Authenticator required' : 'Email OTP required'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5">
                  <ShieldAlert className={`h-4 w-4 shrink-0 ${status.can_request_deletion ? 'text-emerald-600' : 'text-amber-600'}`} />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-slate-800">Workspace Impact</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {status.will_deactivate_organization
                        ? 'Solo workspace pauses with you'
                        : status.blocked_reason
                          ? 'Ownership transfer needed'
                          : 'Only your member access pauses'}
                    </p>
                  </div>
                </div>
              </div>

              {!status.email_verified && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <span>Verify your email address first so we can send you the security OTP before deletion.</span>
                  <Link
                    href="/workspace/account?tab=profile"
                    className="font-bold text-amber-900 underline hover:text-amber-950"
                  >
                    Go to Profile to Verify
                  </Link>
                </div>
              )}

              {status.email_verified && !status.email_delivery_configured && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  Email OTP delivery is temporarily unavailable on this environment. Please contact Customer Support for account deletion assistance.
                </div>
              )}

              {status.email_verified && status.blocked_reason && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <span>{status.blocked_reason}</span>
                  <Link
                    href="/workspace/team"
                    className="font-bold text-amber-900 underline hover:text-amber-950"
                  >
                    Manage Team Ownership
                  </Link>
                </div>
              )}
            </div>
          ) : null}

          {/* Action Footer */}
          <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-xs text-slate-600">
              <HeadphonesIcon className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <p>
                Changed your mind after 30 days? Your account data stays retained for{' '}
                <strong className="text-slate-900">{retentionDays} days</strong> after deletion applies.{' '}
                <Link href="/contact" className="font-semibold text-blue-700 hover:underline">
                  Contact Customer Support
                </Link>{' '}
                to recover it before permanent purge.
              </p>
            </div>
            <Button
              variant="danger"
              className="shrink-0 !bg-rose-600 hover:!bg-rose-700"
              disabled={!status?.can_request_deletion}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={openDeletionModal}
            >
              {status?.pending_otp && otpSecondsLeft > 0 ? 'Enter Deletion OTP' : 'Delete Account'}
            </Button>
          </div>
        </div>
      </section>

      {/* Multi-step OTP Account Deletion Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => !busy && setModalOpen(false)}
        title={step === 'review' ? 'Request Account Deletion' : 'Verify OTP & Deactivate Account'}
        size="md"
      >
        {step === 'review' ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-bold">Immediate lockout after OTP confirmation</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    <li>All active sessions and API keys are revoked immediately.</li>
                    <li>You will have <strong>{graceDays} days</strong> to self-reactivate via OTP on the login page.</li>
                    <li>After {graceDays} days, deletion is applied; data stays retained for <strong>{retentionDays} days</strong> for Customer Support recovery.</li>
                    <li>After {retentionDays} days post-deletion, personal account data is permanently deleted from the database.</li>
                  </ul>
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Why are you leaving? (Optional)
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              >
                {DELETION_REASONS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                Additional feedback (Optional)
              </label>
              <textarea
                rows={3}
                maxLength={2000}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Tell us how we could improve your experience…"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span className="text-xs leading-relaxed text-slate-700">
                I understand my account will be deactivated immediately once I verify the OTP, blocking access until reactivated.
              </span>
            </label>

            {modalError && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {modalError}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" disabled={busy} onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                className="!bg-rose-600 hover:!bg-rose-700"
                disabled={!acknowledged || busy}
                isLoading={busy}
                leftIcon={<KeyRound className="h-4 w-4" />}
                onClick={() => void requestOtp()}
              >
                Send 6-Digit OTP
              </Button>
            </div>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={(e) => void confirmDeactivation(e)}>
            <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
              <p>
                A 6-digit verification code was sent to <strong>{maskedEmail || status?.email_masked}</strong>.
              </p>
              <p className="mt-1 font-semibold tabular-nums">
                {otpSecondsLeft > 0 ? `Code expires in ${formatCountdown(otpSecondsLeft)}` : 'OTP expired — please resend a new code.'}
              </p>
            </div>

            <div>
              <label htmlFor="delete-otp-input" className="mb-1.5 block text-xs font-bold text-slate-700">
                6-Digit Email OTP
              </label>
              <input
                id="delete-otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.45em] text-slate-900 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
              />
            </div>

            {status?.requires_2fa && (
              <div>
                <label htmlFor="delete-mfa-input" className="mb-1.5 block text-xs font-bold text-slate-700">
                  6-Digit Authenticator App Code (2FA)
                </label>
                <input
                  id="delete-mfa-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="123456"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-center font-mono text-lg font-bold tracking-[0.35em] text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            )}

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                disabled={busy}
                onClick={() => setStep('review')}
                className="font-semibold text-slate-600 hover:text-slate-900"
              >
                ← Change reason
              </button>
              <button
                type="button"
                disabled={busy || resendCooldown > 0}
                onClick={() => void requestOtp()}
                className="font-semibold text-blue-700 hover:underline disabled:text-slate-400 disabled:no-underline"
              >
                {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
              </button>
            </div>

            {modalError && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {modalError}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" disabled={busy} onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="danger"
                className="!bg-rose-600 hover:!bg-rose-700"
                disabled={busy || otp.length !== 6 || (status?.requires_2fa && mfaCode.length !== 6)}
                isLoading={busy}
              >
                Verify OTP &amp; Deactivate Account
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
