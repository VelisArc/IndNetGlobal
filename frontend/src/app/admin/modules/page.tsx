'use client';

import { ModuleDirectory } from '@/components/module-directory';
import { getAdminNavigation } from '@/lib/module-navigation';
import { useAuthStore } from '@/stores/auth-store';

export default function AdminModulesPage() {
  const role = useAuthStore((state) => state.user?.role);
  const groups = getAdminNavigation(role).map((group) => ({
    ...group,
    items: group.items.filter(({ href }) => href !== '/admin/modules'),
  }));

  return (
    <ModuleDirectory
      title="Admin modules"
      description="Find the platform administration tools available to your role."
      groups={groups}
    />
  );
}
