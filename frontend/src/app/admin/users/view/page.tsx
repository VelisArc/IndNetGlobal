'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { AdminUserDossierPage } from '../[id]/dossier';

function UserView() {
  const searchParams = useSearchParams();
  return <AdminUserDossierPage dossierId={searchParams.get('id') || undefined} />;
}

export default function AdminUserViewRoute() {
  return <Suspense fallback={<Skeleton variant="card" className="h-32" />}><UserView /></Suspense>;
}
