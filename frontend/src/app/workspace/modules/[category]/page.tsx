import { notFound } from 'next/navigation';
import { WorkspaceModuleDirectory } from '@/components/workspace-module-directory';
import { workspaceCategory, workspaceNavGroups } from '@/lib/module-navigation';

function categories() {
  return workspaceNavGroups
    .filter(({ label }) => label !== 'Workspace')
    .map(({ label }) => ({ category: workspaceCategory(label) }));
}

export function generateStaticParams() {
  return categories();
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  if (!categories().some((entry) => entry.category === category)) notFound();
  return <WorkspaceModuleDirectory category={category} />;
}
