'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, FileSignature, KeyRound, ShieldCheck } from '@/components/icons/lucide-fallback';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PublicHeader } from '@/components/public-header';
import { PublicFooter } from '@/components/public-footer';

export default function SignPortalPage() {
  const [token, setToken] = useState('');
  const router = useRouter();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = token.trim();
    if (clean) {
      router.push(`/sign/${encodeURIComponent(clean)}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <PublicHeader />
      <main className="flex-1 flex items-center justify-center p-4 py-16">
        <div className="w-full max-w-md border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mb-6 flex h-12 w-12 items-center justify-center bg-slate-900 text-white">
            <FileSignature className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Digital Signature Portal
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Enter the unique signature token from your email invitation to review and securely sign your document.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="token" className="block text-xs font-semibold uppercase text-slate-700 mb-1.5">
                Signature Token
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="token"
                  type="text"
                  placeholder="e.g. 4f98e2a1-..."
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="pl-9"
                  required
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={!token.trim()}
              className="w-full justify-center bg-slate-900 text-white hover:bg-slate-800"
            >
              Access Document
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </form>

          <div className="mt-8 border-t border-slate-100 pt-5">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Protected by cryptographic audit trails and digital non-repudiation.</span>
            </div>
            <div className="mt-4 text-center">
              <Link href="/workspace/documents" className="text-xs font-semibold text-blue-700 hover:underline">
                Return to Workspace Documents
              </Link>
            </div>
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
