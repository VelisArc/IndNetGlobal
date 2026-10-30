'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mail, Lock, User, Eye, EyeOff, Phone, MapPin } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthLayout } from '@/components/auth-layout';
import { COUNTRY_CODES } from '@/lib/country-codes';
import { Toaster, toast } from 'sonner';

export default function RegisterPage() {
  const router = useRouter();
  const { register: registerUser, isLoading, error } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [invitationToken, setInvitationToken] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  // Reading window.location avoids a Suspense boundary that Next.js requires
  // for useSearchParams on statically rendered pages.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setInvitationToken(params.get('invitation_token') || params.get('token') || '');
  }, []);
  const { register, handleSubmit, watch, formState: { errors } } = useForm<{
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    address_line_1: string;
    city: string;
    country: string;
    password: string;
    password_confirmation: string;
  }>();
  const watchedPassword = watch('password');

  const onSubmit = async (data: any) => {
    try {
      if (!agreeTerms) {
        return;
      }
      await registerUser({
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email,
        phone: data.phone,
        country_code: countryCode,
        address_line_1: data.address_line_1 || undefined,
        city: data.city || undefined,
        country: data.country || undefined,
        password: data.password,
        ...(invitationToken ? { invitation_token: invitationToken } : {}),
      });
      toast.success(
        invitationToken
          ? 'Invitation accepted. Welcome to the team!'
          : 'Account created. Check your email to verify the address.',
      );
      router.push('/workspace');
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Registration failed. Please try again.';
      toast.error(msg);
    }
  };

  return (
    <AuthLayout
      title={invitationToken ? 'Join your team' : 'Create your account'}
      subtitle={invitationToken ? 'You were invited to collaborate on IndNetGlobal. Create your account to join.' : 'Start with your personal profile. Add your company identity later.'}
    >
      <Toaster position="top-right" />
      {error && (
        <div className="mb-4 p-3 bg-danger-50 border border-danger-200 rounded-lg text-sm text-danger-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="First Name"
            placeholder="First name"
            leftIcon={<User className="w-4 h-4" />}
            error={errors.first_name?.message}
            {...register('first_name', { required: 'Required' })}
          />
          <Input
            label="Last Name"
            placeholder="Last name"
            error={errors.last_name?.message}
            {...register('last_name', { required: 'Required' })}
          />
        </div>
        <Input
          label="Email"
          type="email"
          placeholder="name@company.com"
          leftIcon={<Mail className="w-4 h-4" />}
          error={errors.email?.message}
          {...register('email', { required: 'Email is required' })}
        />
        <div>
          <label className="mb-1 block text-sm font-medium text-text">
            Contact number
          </label>
          <div className="flex">
            <select
              value={countryCode}
              onChange={(event) => setCountryCode(event.target.value)}
              className="w-[132px] shrink-0 border border-r-0 border-border bg-surface-muted px-2 py-2 text-sm text-text outline-none focus:border-primary-500"
              aria-label="Country dialling code"
            >
              {COUNTRY_CODES.map((item, index) => (
                <option key={`${item.iso}-${index}`} value={item.code}>
                  {item.flag} {item.code}
                </option>
              ))}
            </select>
            <div className="min-w-0 flex-1">
              <Input
                type="tel"
                placeholder="9876543210"
                leftIcon={<Phone className="w-4 h-4" />}
                error={errors.phone?.message}
                {...register('phone', { required: 'Phone is required' })}
              />
            </div>
          </div>
          <p className="mt-1 text-[11px] text-text-light">
            Buyers and sellers use this to reach you about orders.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Address"
            placeholder="Street, building, area"
            leftIcon={<MapPin className="w-4 h-4" />}
            {...register('address_line_1')}
          />
          <Input label="City" placeholder="City" {...register('city')} />
        </div>
        <Input
          label="Country"
          placeholder="Country"
          {...register('country')}
        />
        <div className="relative">
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            placeholder="Minimum 8 characters"
            leftIcon={<Lock className="w-4 h-4" />}
            error={errors.password?.message}
            {...register('password', {
              required: 'Password is required',
              minLength: { value: 8, message: 'Minimum 8 characters' },
            })}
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
        <Input
          label="Confirm Password"
          type="password"
          placeholder="Re-enter your password"
          leftIcon={<Lock className="w-4 h-4" />}
          error={errors.password_confirmation?.message}
          {...register('password_confirmation', {
            required: 'Please confirm your password',
            validate: (val: string) => val === watchedPassword || 'Passwords do not match',
          })}
        />

        <label className="flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={agreeTerms}
            onChange={(e) => setAgreeTerms(e.target.checked)}
            className="mt-0.5 rounded border-border text-primary-600 focus:ring-primary-500"
          />
          <span className="text-sm text-text-muted">
            I agree to the{' '}
            <Link href="/terms" className="text-primary-600 hover:text-primary-700 font-medium">Terms of Service</Link>
            {' '}and{' '}
            <Link href="/privacy" className="text-primary-600 hover:text-primary-700 font-medium">Privacy Policy</Link>
          </span>
        </label>

        <Button type="submit" className="w-full" isLoading={isLoading} disabled={!agreeTerms}>
          Create Account
        </Button>
      </form>

      <p className="mt-4 text-center text-xs text-text-light">
        You can add your company identity after registration via Ecosystem Profile.
      </p>

      <p className="mt-4 text-center text-sm text-text-muted">
        Already have an account?{' '}
        <Link href="/login" className="text-primary-600 hover:text-primary-700 font-medium">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
