'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LoadingIndicator } from '@/components/ui/loading-indicator';

export default function LegacySourcingRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/workspace/inquiries');
  }, [router]);

  return (
    <div className="flex min-h-[320px] items-center justify-center">
      <LoadingIndicator label="Opening product inquiries workflow..." />
    </div>
  );
}
