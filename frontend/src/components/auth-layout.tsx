'use client';

import React from 'react';
import { CheckCircle } from '@/components/icons/lucide-fallback';

interface AuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

export function AuthLayout({ children, title, subtitle }: AuthLayoutProps) {
  return (
    <div className="min-h-screen flex bg-surface-muted">
      <div className="hero-panel relative hidden overflow-hidden p-12 lg:flex lg:w-1/2 lg:flex-col lg:justify-center">
        <div className="surface-grid absolute inset-0 opacity-20" />
        <div className="max-w-md relative">
          <div className="flex items-center gap-3 mb-6">
            <img src="/brand-logo-256.png" alt="IndNetGlobal Logo" className="h-14 w-14 object-contain" />
            <span className="text-2xl font-bold text-text-inverse">IndNetGlobal</span>
          </div>
          <div className="inline-flex items-center gap-2 bg-white/10 text-white/90 px-3 py-1.5  text-sm mb-4">
            <img src="/brand-logo-256.png" alt="" className="h-4 w-4 object-contain" /> India&apos;s Trusted B2B Platform
          </div>
          <h1 className="mb-4 text-4xl font-extrabold tracking-tight text-text-inverse">Global B2B Procurement Platform</h1>
          <p className="mb-8 text-base leading-7 text-white/70">
            Connect with verified suppliers, streamline procurement workflows, and grow your business globally.
          </p>
          <div className="space-y-3">
            {[
              '50,000+ Verified Suppliers',
              'Direct Buyer-Supplier Connection',
              'Free to Register - No Commission',
            ].map((item) => (
              <div key={item} className="flex items-center gap-2 text-white/90 text-sm">
                <CheckCircle className="w-4 h-4 text-green-300 shrink-0" />
                {item}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center p-4 sm:p-5 lg:p-10">
        <div className="w-full max-w-md rounded-lg border border-border-light bg-white p-5 sm:p-6 shadow-elevated lg:p-8">
          <div className="lg:hidden flex items-center gap-2 mb-5 sm:mb-6">
            <img src="/brand-logo-256.png" alt="IndNetGlobal Logo" className="w-8 h-8 object-contain rounded" />
            <span className="text-lg font-bold text-text">
              IndNet<b className="text-primary-600">Global</b>
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-bold text-text mb-2 leading-tight">{title}</h2>
          {subtitle ? <p className="text-sm sm:text-base text-text-muted mb-5">{subtitle}</p> : <div className="mb-5" />}

          {children}
        </div>
      </div>
    </div>
  );
}
