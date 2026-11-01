'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Lock, Eye, EyeOff } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthLayout } from '@/components/auth-layout';
import { OAuthButtons } from '@/components/oauth-buttons';
import { Toaster, toast } from 'sonner';

type IdentityForm = {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  password_confirmation: string;
};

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
  const { register: registerAccount, isLoading } = useAuthStore();

  const [invitationToken, setInvitationToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [identity, setIdentity] = useState<IdentityForm>({
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    password_confirmation: '',
  });
  const [identityErrors, setIdentityErrors] = useState<
    Partial<Record<keyof IdentityForm, string>>
  >({});

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setInvitationToken(
      params.get('invitation_token') || params.get('token') || '',
    );
  }, []);

  const updateIdentity = (field: keyof IdentityForm, value: string) => {
    setIdentity((current) => ({ ...current, [field]: value }));
    if (identityErrors[field]) {
      setIdentityErrors((current) => ({ ...current, [field]: undefined }));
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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validateIdentity()) return;
    if (!agreeTerms) {
      toast.error('Please accept the Terms of Service and Privacy Policy.');
      return;
    }
    try {
      await registerAccount({
        first_name: identity.first_name.trim(),
        last_name: identity.last_name.trim(),
        email: identity.email.trim().toLowerCase(),
        password: identity.password,
        ...(invitationToken ? { invitation_token: invitationToken } : {}),
      });
      toast.success(
        invitationToken
          ? 'Invitation accepted. Welcome to the team!'
          : 'Account created. Welcome to IndNetGlobal!',
      );
      router.replace('/workspace');
    } catch (err: any) {
      const message = errorMessage(err, 'Could not create the account.');
      if (err?.response?.status === 409) {
        setIdentityErrors((current) => ({ ...current, email: message }));
      }
      toast.error(message);
    }
  };

  return (
    <AuthLayout
      title={invitationToken ? 'Join your team' : 'Create your account'}
      subtitle="Name, email and password. Contact details are only needed when you buy or send a request."
    >
      <Toaster position="top-right" />

      <form className="space-y-3" onSubmit={handleSubmit} noValidate>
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
              aria-label={showPassword ? 'Hide password' : 'Show password'}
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
          isLoading={isLoading}
          disabled={!agreeTerms}
        >
          Create account
        </Button>

        <p className="text-center text-[11px] leading-tight text-text-light">
          You can sign in immediately. A verification link is emailed so you
          can verify your address from the workspace whenever you are ready.
        </p>

        <div className="pt-2">
          <OAuthButtons caption="or sign up with" />
          <p className="mt-3 text-center text-[11px] leading-tight text-text-light">
            Social sign-up needs no email code because the provider has already
            verified your address. By continuing you agree to the{' '}
            <Link
              href="/terms"
              className="font-medium text-primary-600 hover:text-primary-700"
            >
              Terms of Service
            </Link>{' '}
            and{' '}
            <Link
              href="/privacy"
              className="font-medium text-primary-600 hover:text-primary-700"
            >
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
    </AuthLayout>
  );
}
