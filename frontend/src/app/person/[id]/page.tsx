'use client';

import { useParams } from 'next/navigation';
import { PersonalProfileView } from '@/components/personal-profile-view';

export default function PersonProfilePage() {
  const params = useParams();
  return <PersonalProfileView orgId={String(params.id || '')} />;
}
