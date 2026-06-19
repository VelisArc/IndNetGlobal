'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Mail, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthLayout } from '@/components/auth-layout';
import api from '@/lib/api';
import { Toaster, toast } from 'sonner';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const cooldownRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return;
    setSending(true);
    let succeeded = false;
    try {
      await api.post('/auth/forgot-password', { email: trimmed });
      localStorage.setItem(
        `indnet_pwreset_otp_meta_${trimmed}`,
        String(Date.now()),
      );
      toast.success('Reset code sent! Check your email.');
      succeeded = true;
      setCooldown(60);
      cooldownRef.current = setInterval(() => {
        setCooldown((prev) => {
          if (prev <= 1) { if (cooldownRef.current) clearInterval(cooldownRef.current); cooldownRef.current = null; return 0; }
          return prev - 1;
        });
      }, 1000);
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        'Failed to send reset code. Please try again.';
      toast.error(Array.isArray(msg) ? msg[0] : String(msg));
    } finally {
      setSending(false);
      if (succeeded) {
        router.push(`/verify-otp?email=${encodeURIComponent(trimmed)}`);
      }
    }
  };

  return (
    <AuthLayout title="Forgot password?" subtitle="Enter your email and we'll send you a 6-digit reset code">
      <Toaster position="top-right" />
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email"
          type="email"
          placeholder="you@company.com"
          leftIcon={<Mail className="w-4 h-4" />}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Button type="submit" className="w-full" isLoading={sending} disabled={cooldown > 0}>
          {cooldown > 0 ? `Resend in ${cooldown}s` : 'Send Reset Code'}
        </Button>
        <Link href="/login" className="flex items-center justify-center gap-1 text-sm text-text-muted hover:text-primary-600">
          <ArrowLeft className="w-3 h-3" /> Back to sign in
        </Link>
      </form>
    </AuthLayout>
  );
}
