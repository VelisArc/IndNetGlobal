'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { AdminOrganizationDossierPage } from '../[id]/dossier';

function CompanyView() {
  const searchParams = useSearchParams();
  return <AdminOrganizationDossierPage dossierId={searchParams.get('id') || undefined} />;
}

export default function AdminOrganizationViewRoute() {
  return <Suspense fallback={<Skeleton variant="card" className="h-32" />}><CompanyView /></Suspense>;
}
