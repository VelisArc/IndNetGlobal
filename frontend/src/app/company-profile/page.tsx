'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { SupplierProfileView } from '@/components/supplier-profile-view';
import { PublicHeader } from '@/components/public-header';
import { PublicFooter } from '@/components/public-footer';

export default function CompanyProfileRoute() {
  const [organizationId, setOrganizationId] = useState('');

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    setOrganizationId(query.get('id') || query.get('orgId') || '');
  }, []);

  if (organizationId) {
    return <SupplierProfileView organizationId={organizationId} />;
  }

  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader />
      <main className="page-shell flex flex-1 items-center justify-center py-16">
        <div className="max-w-lg text-center">
          <h1 className="text-2xl font-bold text-slate-900">Company profile unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">
            The company link is missing its profile ID. Return to the directory and open the company again.
          </p>
          <Link href="/search" className="mt-5 inline-flex bg-slate-900 px-5 py-3 text-sm font-semibold text-white">
            Back to marketplace
          </Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
