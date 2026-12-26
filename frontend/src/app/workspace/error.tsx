'use client';

import { RouteRecovery } from '@/components/ui/route-recovery';

export default function WorkspaceError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteRecovery reset={reset} home="/workspace" label="Workspace overview" />;
}
