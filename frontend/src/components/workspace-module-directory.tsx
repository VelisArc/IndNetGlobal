'use client';

import { useAccountKind } from '@/components/account-kind-provider';
import { ModuleDirectory } from '@/components/module-directory';
import { getWorkspaceNavigation, workspaceCategory } from '@/lib/module-navigation';

export function WorkspaceModuleDirectory({ category }: { category?: string }) {
  const { isPersonal } = useAccountKind();
  const groups = getWorkspaceNavigation(isPersonal).filter(({ label }) =>
    label !== 'Workspace' && (!category || workspaceCategory(label) === category),
  );

  return (
    <ModuleDirectory
      key={category ?? 'all'}
      title={category ? groups[0]?.label ?? 'Workspace modules' : 'Workspace modules'}
      description="Find the tools available to your workspace account."
      groups={groups}
      backHref={category ? '/workspace/modules' : undefined}
    />
  );
}
