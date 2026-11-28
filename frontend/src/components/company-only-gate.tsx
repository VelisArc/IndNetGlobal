'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Building2 } from 'lucide-react';
import { useAccountKind } from './account-kind-provider';
import { companyModuleLabel, matchedCompanyOnlyPrefix } from '@/lib/account-access';
import { LoadingIndicator } from './ui/loading-indicator';

/**
 * Direct visits to a company-only module from a personal account land on a
 * calm explanation instead of an empty or failing page. The full navigation
 * stays hidden until the account registers a company.
 */
export function CompanyOnlyGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { kind, isPersonal, isLoading } = useAccountKind();
  const prefix = matchedCompanyOnlyPrefix(pathname);
  const registrationHref = pathname.startsWith('/workspace/products')
    ? '/workspace/account?tab=business&next=listing'
    : '/workspace/account?tab=business';

  if (!prefix) return <>{children}</>;

  if (isLoading && kind === null) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingIndicator label="Checking module access" />
      </div>
    );
  }

  if (!isPersonal) return <>{children}</>;

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-xl items-center">
      <div className="w-full border border-slate-200 bg-white p-8">
        <div className="flex h-11 w-11 items-center justify-center border border-slate-200 bg-slate-50 text-slate-700">
          <Building2 className="h-5 w-5" />
        </div>
        <h1 className="mt-5 text-lg font-black tracking-tight text-slate-900">
          {companyModuleLabel(prefix)} is a company module
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Your account is personal, so procurement, inventory and company
          insight modules stay locked. Register your company to unlock this
          module and the rest of the business workspace.
        </p>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Meanwhile your personal account can still discover products, buy
          listed items directly, send inquiries and message partners.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href={registrationHref}
            prefetch={false}
            className="inline-flex items-center gap-2 border border-slate-900 bg-slate-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800"
          >
            {pathname.startsWith('/workspace/products')
              ? 'Register business and list a product'
              : 'Complete company registration'}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/workspace"
            prefetch={false}
            className="inline-flex items-center gap-2 border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900"
          >
            Back to overview
          </Link>
        </div>
      </div>
    </div>
  );
}
