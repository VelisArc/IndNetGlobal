'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Phone,
  MapPin,
  ArrowLeft,
  RotateCw,
  CheckCircle2,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthLayout } from '@/components/auth-layout';
import { Stepper } from '@/components/ui/stepper';
import { OAuthButtons } from '@/components/oauth-buttons';
import { apiPost } from '@/lib/api';
import {
  COUNTRY_NAME_OPTIONS,
  DIAL_CODE_OPTIONS,
} from '@/lib/country-codes';
import { Toaster, toast } from 'sonner';

const OTP_TTL_SECONDS = 600;

const STEPS = [
  { id: 'identity', label: 'Your details' },
  { id: 'verify', label: 'Verify email' },
  { id: 'contact', label: 'Contact' },
];

type IdentityForm = {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  password_confirmation: string;
};

type ContactForm = {
  phone: string;
  country: string;
  address_line_1: string;
  city: string;
};

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'•'.repeat(Math.max(local.length - 2, 1))}@${domain}`;
}

function errorMessage(err: any, fallback: string): string {
  const message = err?.response?.data?.message || err?.message;
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' && message ? message : fallback;
}

function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters.';
  if (!/[a-z]/.test(password)) return 'Add a lowercase letter.';
  if (!/[A-Z]/.test(password)) return 'Add an uppercase letter.';
  if (!/\d/.test(password)) return 'Add a number.';
  return null;
}

export default function RegisterPage() {
  const router = useRouter();
  const { completeRegistration, isLoading } = useAuthStore();

  const [step, setStep] = useState(0);
  const [invitationToken, setInvitationToken] = useState('');
  const [oauthSignup, setOauthSignup] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [identity, setIdentity] = useState<IdentityForm>({
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    password_confirmation: '',
  });
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [identityErrors, setIdentityErrors] = useState<
    Partial<Record<keyof IdentityForm, string>>
  >({});

  const [pendingEmail, setPendingEmail] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(OTP_TTL_SECONDS);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [starting, setStarting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [registrationToken, setRegistrationToken] = useState('');
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  const [countryCode, setCountryCode] = useState('+91');
  const [contact, setContact] = useState<ContactForm>({
    phone: '',
    country: 'India',
    address_line_1: '',
    city: '',
  });
  const [contactErrors, setContactErrors] = useState<
    Partial<Record<keyof ContactForm, string>>
  >({});

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setInvitationToken(
      params.get('invitation_token') || params.get('token') || '',
    );
    if (params.get('oauth') !== '1') return;
    // Provider sign-in has already proven the mailbox, so the OTP step is
    // skipped. The account still needs a phone and delivery address before
    // it reaches the workspace.
    if (!localStorage.getItem('access_token')) {
      router.replace('/login');
      return;
    }
    setOauthSignup(true);
    setStep(2);
    try {
      const stored = JSON.parse(localStorage.getItem('user') || 'null');
      if (stored) {
        setPendingEmail(stored.email || '');
        setCountryCode(stored.country_code || '+91');
        setContact((current) => ({
          ...current,
          country: stored.country || current.country,
          address_line_1: stored.address_line || '',
          city: stored.city || '',
          phone: stored.phone || '',
        }));
      }
    } catch {
      // A malformed cached profile only means the fields start empty.
    }
  }, [router]);

  // Code expiry countdown, anchored to the moment the mail was sent.
  useEffect(() => {
    if (!sentAt) return;
    const tick = () => {
      const left = Math.max(
        0,
        OTP_TTL_SECONDS - Math.floor((Date.now() - sentAt) / 1000),
      );
      setSecondsLeft(left);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [sentAt]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (step === 1) otpRefs.current[0]?.focus();
  }, [step]);

  const updateIdentity = (field: keyof IdentityForm, value: string) => {
    setIdentity((current) => ({ ...current, [field]: value }));
    if (identityErrors[field]) {
      setIdentityErrors((current) => ({ ...current, [field]: undefined }));
    }
  };

  const updateContact = (field: keyof ContactForm, value: string) => {
    setContact((current) => ({ ...current, [field]: value }));
    if (contactErrors[field]) {
      setContactErrors((current) => ({ ...current, [field]: undefined }));
    }
  };

  const validateIdentity = (): boolean => {
    const next: Partial<Record<keyof IdentityForm, string>> = {};
    if (identity.first_name.trim().length < 2) {
      next.first_name = 'Enter your first name.';
    }
    if (identity.last_name.trim().length < 2) {
      next.last_name = 'Enter your last name.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    const problem = passwordProblem(identity.password);
    if (problem) next.password = problem;
    if (identity.password_confirmation !== identity.password) {
      next.password_confirmation = 'Passwords do not match.';
    }
    setIdentityErrors(next);
    return Object.keys(next).length === 0;
  };

  const validateContact = (): boolean => {
    const next: Partial<Record<keyof ContactForm, string>> = {};
    if (contact.phone.replace(/\D/g, '').length < 5) {
      next.phone = 'Enter a valid phone number.';
    }
    if (!contact.country) next.country = 'Select your country.';
    if (contact.address_line_1.trim().length < 3) {
      next.address_line_1 = 'Enter your street address.';
    }
    if (contact.city.trim().length < 2) next.city = 'Enter your city.';
    setContactErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSendCode = async () => {
    if (starting) return;
    if (!validateIdentity()) return;
    if (!agreeTerms) {
      toast.error('Please accept the Terms of Service and Privacy Policy.');
      return;
    }
    const email = identity.email.trim().toLowerCase();
    setStarting(true);
    try {
      const result = await apiPost<{
        email: string;
        expires_in: number;
        resend_after: number;
      }>('/auth/register/start', {
        email,
        password: identity.password,
        first_name: identity.first_name.trim(),
        last_name: identity.last_name.trim(),
        ...(invitationToken ? { invitation_token: invitationToken } : {}),
      });
      setPendingEmail(result.email || email);
      setSentAt(Date.now());
      setSecondsLeft(OTP_TTL_SECONDS);
      setResendCooldown(result.resend_after ?? 60);
      setOtp(['', '', '', '', '', '']);
      setStep(1);
      toast.success('Verification code sent to your email.');
    } catch (err: any) {
      const message = errorMessage(err, 'Could not send the code. Try again.');
      if (err?.response?.status === 409) {
        setIdentityErrors((current) => ({ ...current, email: message }));
      }
      toast.error(message);
    } finally {
      setStarting(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(0, 1);
    const next = [...otp];
    next[index] = digit;
    setOtp(next);
    if (digit && index < 5) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (
    index: number,
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowLeft' && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pasted = event.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 6);
    if (pasted.length === 6) {
      setOtp(pasted.split(''));
      otpRefs.current[5]?.focus();
    }
  };

  const handleVerify = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (verifying) return;
    const code = otp.join('');
    if (code.length !== 6) {
      toast.error('Enter the 6-digit code from your email.');
      return;
    }
    setVerifying(true);
    try {
      const result = await apiPost<{
        verified: boolean;
        registration_token: string;
      }>('/auth/register/verify-otp', {
        email: pendingEmail,
        otp: code,
      });
      if (!result?.registration_token) {
        throw new Error('Verification succeeded but no session was issued.');
      }
      setRegistrationToken(result.registration_token);
      setStep(2);
      toast.success('Email verified. Last step.');
    } catch (err: any) {
      const message = errorMessage(err, 'Incorrect or expired code.');
      toast.error(message);
      const wait = message.match(/(\d+)s/);
      if (err?.response?.status === 429 && wait) {
        setResendCooldown(Number(wait[1]));
      }
      setOtp(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || resending) return;
    setResending(true);
    try {
      const result = await apiPost<{ resend_after?: number }>(
        '/auth/register/resend-otp',
        { email: pendingEmail },
      );
      setSentAt(Date.now());
      setSecondsLeft(OTP_TTL_SECONDS);
      setResendCooldown(result?.resend_after ?? 60);
      setOtp(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
      toast.success('A new code has been sent to the same email.');
    } catch (err: any) {
      const message = errorMessage(err, 'Could not resend the code.');
      toast.error(message);
      const wait = message.match(/(\d+)s/);
      if (wait) setResendCooldown(Number(wait[1]));
    } finally {
      setResending(false);
    }
  };

  const handleComplete = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!validateContact()) return;
    if (oauthSignup) {
      setSavingProfile(true);
      const details = {
        phone: contact.phone.trim(),
        country_code: countryCode,
        address_line: contact.address_line_1.trim(),
        city: contact.city.trim(),
        country: contact.country,
      };
      try {
        await apiPost('/auth/update-profile', details);
        try {
          const stored = JSON.parse(localStorage.getItem('user') || 'null');
          if (stored) {
            localStorage.setItem(
              'user',
              JSON.stringify({ ...stored, ...details }),
            );
          }
        } catch {
          // The server remains the source of truth; the next load refetches.
        }
        window.dispatchEvent(new Event('indnet-auth-changed'));
        toast.success('Profile completed. Welcome to IndNetGlobal!');
        router.push('/workspace');
      } catch (err: any) {
        toast.error(
          errorMessage(err, 'Could not save your contact details.'),
        );
      } finally {
        setSavingProfile(false);
      }
      return;
    }
    try {
      await completeRegistration({
        email: pendingEmail,
        registration_token: registrationToken,
        country_code: countryCode,
        phone: contact.phone.trim(),
        country: contact.country,
        address_line_1: contact.address_line_1.trim(),
        city: contact.city.trim(),
      });
      toast.success(
        invitationToken
          ? 'Invitation accepted. Welcome to the team!'
          : 'Account created. Welcome to IndNetGlobal!',
      );
      router.push('/workspace');
    } catch (err: any) {
      const message = errorMessage(err, 'Could not create the account.');
      if (err?.response?.status === 409) {
        // The address was claimed while this flow was open: restart cleanly.
        setIdentityErrors((current) => ({ ...current, email: message }));
        setRegistrationToken('');
        setStep(0);
      } else if (err?.response?.status === 400) {
        setRegistrationToken('');
        setStep(1);
      }
      toast.error(message);
    }
  };

  const timeLeft = `${Math.floor(secondsLeft / 60)}:${String(
    secondsLeft % 60,
  ).padStart(2, '0')}`;
  const codeComplete = otp.every((digit) => digit.length === 1);

  const titles = [
    invitationToken ? 'Join your team' : 'Create your account',
    'Verify your email',
    'Your contact details',
  ];
  const subtitles = [
    invitationToken
      ? 'Step 1 of 3 · Your name, email and password.'
      : 'Step 1 of 3 · Name, email and password. Your company comes later.',
    `Step 2 of 3 · Enter the code sent to ${maskEmail(pendingEmail)}.`,
    'Step 3 of 3 · Phone and delivery address for buyers and suppliers.',
  ];
  const pageTitle = oauthSignup ? 'Complete your profile' : titles[step];
  const pageSubtitle = oauthSignup
    ? 'Your email is already verified by your sign-in provider. Add a phone number and delivery address to finish.'
    : subtitles[step];

  return (
    <AuthLayout title={pageTitle} subtitle={pageSubtitle}>
      <Toaster position="top-right" />

      {!oauthSignup && (
        <div className="mb-5">
          <Stepper steps={STEPS} currentStep={step} />
        </div>
      )}

      {step === 0 && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSendCode();
          }}
          noValidate
        >
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="First name"
              placeholder="First name"
              className="!py-2"
              value={identity.first_name}
              error={identityErrors.first_name}
              onChange={(event) =>
                updateIdentity('first_name', event.target.value)
              }
              autoComplete="given-name"
            />
            <Input
              label="Last name"
              placeholder="Last name"
              className="!py-2"
              value={identity.last_name}
              error={identityErrors.last_name}
              onChange={(event) =>
                updateIdentity('last_name', event.target.value)
              }
              autoComplete="family-name"
            />
          </div>

          <Input
            label="Email"
            type="email"
            placeholder="name@company.com"
            className="!py-2"
            leftIcon={<Mail className="w-4 h-4" />}
            value={identity.email}
            error={identityErrors.email}
            onChange={(event) => updateIdentity('email', event.target.value)}
            autoComplete="email"
            inputMode="email"
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="relative">
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Min 8 characters"
                className="!py-2 !pr-10"
                leftIcon={<Lock className="w-4 h-4" />}
                value={identity.password}
                error={identityErrors.password}
                onChange={(event) =>
                  updateIdentity('password', event.target.value)
                }
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-1.5 top-[26px] flex h-8 w-8 items-center justify-center text-text-light hover:text-text-muted"
                aria-label={
                  showPassword ? 'Hide password' : 'Show password'
                }
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            <Input
              label="Confirm password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Re-enter password"
              className="!py-2"
              leftIcon={<Lock className="w-4 h-4" />}
              value={identity.password_confirmation}
              error={identityErrors.password_confirmation}
              onChange={(event) =>
                updateIdentity('password_confirmation', event.target.value)
              }
              autoComplete="new-password"
            />
          </div>
          <p className="text-[11px] leading-tight text-text-light">
            At least 8 characters with an uppercase letter, a lowercase letter
            and a number.
          </p>

          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={agreeTerms}
              onChange={(event) => setAgreeTerms(event.target.checked)}
              className="mt-0.5 rounded border-border text-primary-600 focus:ring-primary-500"
            />
            <span className="text-xs text-text-muted">
              I agree to the{' '}
              <Link
                href="/terms"
                className="text-primary-600 hover:text-primary-700 font-medium"
              >
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link
                href="/privacy"
                className="text-primary-600 hover:text-primary-700 font-medium"
              >
                Privacy Policy
              </Link>
            </span>
          </label>

          <Button
            type="submit"
            className="w-full"
            isLoading={starting}
            disabled={!agreeTerms}
          >
            Send verification code
          </Button>

          <div className="pt-2">
            <OAuthButtons caption="or sign up with" />
            <p className="mt-3 text-center text-[11px] leading-tight text-text-light">
              Social sign-up skips the email code because the provider has
              already verified your address. We still ask for contact and
              delivery details in the next step. By continuing you agree to the{' '}
              <Link href="/terms" className="font-medium text-primary-600 hover:text-primary-700">
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link href="/privacy" className="font-medium text-primary-600 hover:text-primary-700">
                Privacy Policy
              </Link>
              .
            </p>
          </div>

          <p className="text-center text-sm text-text-muted">
            Already have an account?{' '}
            <Link
              href="/login"
              className="text-primary-600 hover:text-primary-700 font-medium"
            >
              Sign in
            </Link>
          </p>
        </form>
      )}

      {step === 1 && (
        <form className="space-y-4" onSubmit={handleVerify} noValidate>
          <button
            type="button"
            onClick={() => {
              setStep(0);
              setOtp(['', '', '', '', '', '']);
              setRegistrationToken('');
            }}
            className="inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-primary-600"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Change email
          </button>

          <div className="flex items-center gap-2.5 rounded-lg border border-border bg-bg-muted/50 px-3 py-2.5">
            <Mail className="w-4 h-4 shrink-0 text-text-muted" />
            <div className="min-w-0 text-sm">
              <div className="text-xs leading-tight text-text-muted">
                Code sent only to
              </div>
              <div className="truncate font-medium leading-tight text-text">
                {maskEmail(pendingEmail)}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-text">
              Verification code
            </label>
            <div
              className="grid grid-cols-6 gap-1.5 sm:gap-2"
              onPaste={handleOtpPaste}
            >
              {otp.map((digit, index) => (
                <input
                  key={index}
                  ref={(element) => {
                    otpRefs.current[index] = element;
                  }}
                  type="text"
                  inputMode="numeric"
                  pattern="\d{1}"
                  maxLength={1}
                  value={digit}
                  onChange={(event) =>
                    handleOtpChange(index, event.target.value)
                  }
                  onKeyDown={(event) => handleOtpKeyDown(index, event)}
                  aria-label={`Digit ${index + 1}`}
                  autoComplete="one-time-code"
                  className="h-12 w-full rounded-lg border border-border text-center font-mono text-xl font-semibold focus:border-primary-500 focus:ring-2 focus:ring-primary-500 sm:h-14 sm:text-2xl"
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span
              className={
                secondsLeft === 0
                  ? 'flex items-center gap-1.5 text-danger-600'
                  : 'flex items-center gap-1.5 text-text-muted'
              }
            >
              {secondsLeft === 0 ? (
                <>
                  <AlertCircle className="w-3.5 h-3.5" /> Code expired
                </>
              ) : (
                <>
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-success-500" />
                  Expires in {timeLeft}
                </>
              )}
            </span>
            <button
              type="button"
              onClick={handleResend}
              disabled={resendCooldown > 0 || resending}
              className="inline-flex items-center gap-1.5 font-medium text-primary-600 hover:text-primary-700 disabled:cursor-not-allowed disabled:text-text-muted"
            >
              <RotateCw
                className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`}
              />
              {resendCooldown > 0
                ? `Resend in ${resendCooldown}s`
                : 'Resend code'}
            </button>
          </div>

          <Button
            type="submit"
            className="w-full"
            isLoading={verifying}
            disabled={!codeComplete}
          >
            Verify code
          </Button>

          <p className="flex items-start gap-1.5 text-[11px] leading-tight text-text-light">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            This code works only for {maskEmail(pendingEmail)}. No account is
            created until this step is verified.
          </p>
        </form>
      )}

      {step === 2 && (
        <form className="space-y-3" onSubmit={handleComplete} noValidate>
          <div className="flex items-center gap-2 rounded-lg border border-success-200 bg-success-50 px-3 py-2 text-xs text-success-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {pendingEmail} verified
            </span>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-text">
              Contact number
            </label>
            <div className="flex">
              <select
                value={countryCode}
                onChange={(event) => setCountryCode(event.target.value)}
                className="w-[150px] shrink-0 rounded-l-lg border border-r-0 border-border bg-surface-muted px-2 py-2 text-sm text-text outline-none focus:border-primary-500"
                aria-label="Country dialling code"
              >
                {DIAL_CODE_OPTIONS.map((option) => (
                  <option key={option.label} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <div className="min-w-0 flex-1">
                <Input
                  type="tel"
                  placeholder="9876543210"
                  className="!py-2 !rounded-l-none"
                  leftIcon={<Phone className="w-4 h-4" />}
                  value={contact.phone}
                  error={contactErrors.phone}
                  onChange={(event) =>
                    updateContact('phone', event.target.value)
                  }
                  autoComplete="tel-national"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-text">
              Country
            </label>
            <select
              value={contact.country}
              onChange={(event) =>
                updateContact('country', event.target.value)
              }
              className={`w-full rounded-lg border bg-white px-3 py-2 text-base outline-none focus:border-primary-400 focus-visible:outline-2 focus-visible:outline-primary-500 ${
                contactErrors.country
                  ? 'border-danger-300'
                  : 'border-border'
              }`}
              autoComplete="country-name"
            >
              <option value="">Select country</option>
              {COUNTRY_NAME_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {contactErrors.country && (
              <p className="mt-1.5 text-sm text-danger-600">
                {contactErrors.country}
              </p>
            )}
          </div>

          <Input
            label="Address"
            placeholder="Street, building, area"
            className="!py-2"
            leftIcon={<MapPin className="w-4 h-4" />}
            value={contact.address_line_1}
            error={contactErrors.address_line_1}
            onChange={(event) =>
              updateContact('address_line_1', event.target.value)
            }
            autoComplete="street-address"
          />

          <Input
            label="City"
            placeholder="City"
            className="!py-2"
            value={contact.city}
            error={contactErrors.city}
            onChange={(event) => updateContact('city', event.target.value)}
            autoComplete="address-level2"
          />

          <Button
            type="submit"
            className="w-full"
            isLoading={oauthSignup ? savingProfile : isLoading}
          >
            {oauthSignup ? 'Finish sign-up' : 'Create account'}
          </Button>

          <p className="text-center text-[11px] text-text-light">
            You can add your company identity after registration.
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
