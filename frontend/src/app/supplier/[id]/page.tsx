'use client';

import { useParams } from 'next/navigation';
import { SupplierProfileView } from '@/components/supplier-profile-view';

export default function SupplierProfilePage() {
  const params = useParams();
  return <SupplierProfileView organizationId={String(params.id || '')} />;
}
