'use client';

import { RouteRecovery } from '@/components/ui/route-recovery';

export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteRecovery reset={reset} home="/admin" label="Admin overview" />;
}
