'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Download,
  KeyRound,
  MailWarning,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiPost, apiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Card, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
      type ExportPage = { section: string; items: unknown[]; next_cursor: string | null };
      const data = await apiGet<Record<string, unknown> & { records: ExportPage[] }>('/auth/gdpr/export');
      for (const page of data.records) {
        const seen = new Set<string>();
        while (page.next_cursor) {
          const cursor = page.next_cursor;
          if (seen.has(cursor)) throw new Error('Account export cursor did not advance');
          seen.add(cursor);
          const next = await apiGet<ExportPage>(
            `/auth/gdpr/export/records/${page.section}`, { cursor },
          );
          page.items.push(...next.items);
          page.next_cursor = next.next_cursor;
        }
      }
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
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Export Account Data</CardTitle>
            <p className="mt-1 text-sm text-text-muted">
              Download your account profile, security alerts, registered devices, and backup-code count as JSON.
            </p>
          </div>
          <Button
            variant="outline"
            className="shrink-0"
            isLoading={exportBusy}
            leftIcon={<Download className="h-4 w-4" />}
            onClick={() => void exportData()}
          >
            Download account data
          </Button>
        </div>
      </Card>

      <Card className="border-danger-200 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-border pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>Account Deletion &amp; Deactivation</CardTitle>
              <Badge variant="danger">OTP Verified</Badge>
            </div>
            <p className="mt-1 text-sm text-text-muted">
              Deleting your account requires 6-digit email OTP verification (plus 2FA if enabled) to protect against unauthorized requests.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadStatus()}
            disabled={statusLoading}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-md border border-border bg-surface-muted p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
              <KeyRound className="h-3.5 w-3.5 text-primary-600" />
              1. Verify OTP
            </div>
            <p className="mt-1 text-xs text-text-muted">
              Confirm with a 6-digit code sent to your verified email.
            </p>
          </div>
          <div className="rounded-md border border-border bg-surface-muted p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
              <UserX className="h-3.5 w-3.5 text-warning-600" />
              2. {graceDays}-Day Deactivation
            </div>
            <p className="mt-1 text-xs text-text-muted">
              Access locks immediately. Self-reactivate anytime within {graceDays} days.
            </p>
          </div>
          <div className="rounded-md border border-border bg-surface-muted p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
              <Clock className="h-3.5 w-3.5 text-danger-600" />
              3. Deletion Applied
            </div>
            <p className="mt-1 text-xs text-text-muted">
              After {graceDays} days without reactivation, self-login disables.
            </p>
          </div>
          <div className="rounded-md border border-border bg-surface-muted p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-text">
              <Database className="h-3.5 w-3.5 text-slate-600" />
              4. {retentionDays}-Day Retention
            </div>
            <p className="mt-1 text-xs text-text-muted">
              Support can restore data up to {retentionDays} days; purged after.
            </p>
          </div>
        </div>

        {statusLoading ? (
          <p className="text-xs text-text-muted">Checking account deletion eligibility…</p>
        ) : statusError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger-200 bg-danger-50/50 p-3 text-xs text-danger-700">
            <span>{statusError}</span>
            <Button size="sm" variant="outline" onClick={() => void loadStatus()}>Retry</Button>
          </div>
        ) : status ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2.5">
                {status.email_verified ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success-600" />
                ) : (
                  <MailWarning className="h-4 w-4 shrink-0 text-warning-600" />
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-text">Email verification</p>
                  <p className="truncate text-text-muted">
                    {status.email_verified ? status.email_masked : 'Not verified'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-primary-600" />
                <div className="min-w-0">
                  <p className="font-semibold text-text">Verification factor</p>
                  <p className="truncate text-text-muted">
                    {status.requires_2fa ? 'Email OTP + 2FA' : 'Email OTP'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2.5">
                <AlertTriangle className={`h-4 w-4 shrink-0 ${status.can_request_deletion ? 'text-success-600' : 'text-warning-600'}`} />
                <div className="min-w-0">
                  <p className="font-semibold text-text">Workspace impact</p>
                  <p className="truncate text-text-muted">
                    {status.will_deactivate_organization
                      ? 'Solo workspace pauses'
                      : status.blocked_reason
                        ? 'Transfer ownership first'
                        : 'Only your account pauses'}
                  </p>
                </div>
              </div>
            </div>

            {!status.email_verified && (
              <p className="rounded-md border border-warning-200 bg-warning-50/60 px-3 py-2 text-xs text-warning-700">
                Verify your email address first so we can send the deletion OTP.{' '}
                <Link href="/workspace/account?tab=profile" className="font-semibold underline">
                  Go to Profile
                </Link>
              </p>
            )}

            {status.email_verified && !status.email_delivery_configured && (
              <p className="rounded-md border border-warning-200 bg-warning-50/60 px-3 py-2 text-xs text-warning-700">
                Email OTP delivery is temporarily unavailable. Please contact Customer Support for assistance.
              </p>
            )}

            {status.email_verified && status.blocked_reason && (
              <p className="rounded-md border border-warning-200 bg-warning-50/60 px-3 py-2 text-xs text-warning-700">
                {status.blocked_reason}{' '}
                <Link href="/workspace/team" className="font-semibold underline">
                  Manage team
                </Link>
              </p>
            )}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-xs text-text-muted">
            Changed your mind after {graceDays} days? Data stays retained for {retentionDays} days.{' '}
            <Link href="/contact" className="font-semibold text-primary-700 hover:underline">
              Contact Customer Support
            </Link>{' '}
            for recovery before permanent purge.
          </p>
          <Button
            variant="danger"
            disabled={!status?.can_request_deletion}
            leftIcon={<Trash2 className="h-4 w-4" />}
            onClick={openDeletionModal}
          >
            {status?.pending_otp && otpSecondsLeft > 0 ? 'Enter Deletion OTP' : 'Delete Account'}
          </Button>
        </div>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => !busy && setModalOpen(false)}
        title={step === 'review' ? 'Request Account Deletion' : 'Verify OTP & Deactivate Account'}
        size="md"
      >
        {step === 'review' ? (
          <div className="space-y-4">
            <div className="rounded-md border border-warning-200 bg-warning-50/60 p-3 text-xs leading-relaxed text-text">
              <p className="font-semibold">Immediate deactivation after OTP verification</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-text-muted">
                <li>Active sessions and API keys are revoked immediately and access is blocked.</li>
                <li>You can self-reactivate anytime within {graceDays} days by signing in with OTP.</li>
                <li>After {graceDays} days, deletion applies; data is retained for {retentionDays} days for Support recovery before permanent DB removal.</li>
              </ul>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-text">
                Reason (optional)
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-text outline-none focus:border-primary-500"
              >
                {DELETION_REASONS.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-text">
                Additional feedback (optional)
              </label>
              <textarea
                rows={3}
                maxLength={2000}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Tell us why you're closing your account…"
                className="w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-text outline-none focus:border-primary-500"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border bg-surface-muted p-3">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border accent-blue-600"
              />
              <span className="text-xs text-text-muted">
                I understand my account will be deactivated immediately once I verify the OTP and I will lose access until reactivated.
              </span>
            </label>

            {modalError && (
              <p role="alert" className="rounded-md border border-danger-200 bg-danger-50/60 px-3 py-2 text-xs text-danger-700">
                {modalError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={busy} onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={!acknowledged || busy}
                isLoading={busy}
                onClick={() => void requestOtp()}
              >
                Send 6-Digit OTP
              </Button>
            </div>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={(e) => void confirmDeactivation(e)}>
            <div className="rounded-md border border-primary-200 bg-primary-50/60 p-3 text-xs text-text">
              <p>
                A 6-digit verification code was sent to <strong>{maskedEmail || status?.email_masked}</strong>.
              </p>
              <p className="mt-1 font-semibold tabular-nums">
                {otpSecondsLeft > 0 ? `Code expires in ${formatCountdown(otpSecondsLeft)}` : 'OTP expired — please resend a new code.'}
              </p>
            </div>

            <div>
              <label htmlFor="delete-otp-input" className="mb-1.5 block text-xs font-semibold text-text">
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
                className="w-full rounded-md border border-border bg-white px-4 py-2.5 text-center font-mono text-xl font-bold tracking-[0.4em] text-text outline-none focus:border-primary-500"
              />
            </div>

            {status?.requires_2fa && (
              <div>
                <label htmlFor="delete-mfa-input" className="mb-1.5 block text-xs font-semibold text-text">
                  6-Digit Authenticator Code (2FA)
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
                  className="w-full rounded-md border border-border bg-white px-4 py-2 text-center font-mono text-lg font-bold tracking-[0.3em] text-text outline-none focus:border-primary-500"
                />
              </div>
            )}

            <div className="flex items-center justify-between text-xs">
              <button type="button" disabled={busy} onClick={() => setStep('review')} className="font-semibold text-text-muted hover:text-text">
                ← Change reason
              </button>
              <button
                type="button"
                disabled={busy || resendCooldown > 0}
                onClick={() => void requestOtp()}
                className="font-semibold text-primary-700 hover:underline disabled:text-text-light disabled:no-underline"
              >
                {resendCooldown > 0 ? `Resend OTP in ${resendCooldown}s` : 'Resend OTP'}
              </button>
            </div>

            {modalError && (
              <p role="alert" className="rounded-md border border-danger-200 bg-danger-50/60 px-3 py-2 text-xs text-danger-700">
                {modalError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={busy} onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="danger"
                disabled={busy || otp.length !== 6 || (status?.requires_2fa && mfaCode.length !== 6)}
                isLoading={busy}
              >
                Verify OTP &amp; Deactivate
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
