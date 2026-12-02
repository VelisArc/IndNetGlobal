import fs from 'node:fs';

function edit(p, fn) {
  let t = fs.readFileSync(p, 'utf8');
  const next = fn(t);
  if (next === t) throw new Error(`no change: ${p}`);
  fs.writeFileSync(p, next, 'utf8');
}

edit('frontend/src/components/ui/modal.tsx', (t) =>
  t.replace(
    "export function ModalFooter({ children, className = '' }: { children?: React.ReactNode; className?: string }) {",
    "export function ModalBody({ children, className = '' }: { children?: React.ReactNode; className?: string }) {\n  return <div className={className}>{children}</div>;\n}\n\nexport function ModalFooter({ children, className = '' }: { children?: React.ReactNode; className?: string }) {",
  ),
);

edit('frontend/src/components/ui/skeleton.tsx', (t) =>
  `${t}\nexport const LoadingSkeleton = Skeleton;\nexport type { SkeletonProps };\n`,
);

edit('frontend/src/components/ui/index.ts', (t) =>
  t
    .replace(
      "export { Skeleton, SkeletonCard, SkeletonList, SkeletonTable } from './skeleton';",
      "export { LoadingSkeleton, Skeleton, SkeletonCard, SkeletonList, SkeletonTable } from './skeleton';",
    )
    .replace('  Modal,\n  ModalContent,', '  Modal,\n  ModalBody,\n  ModalContent,')
    .replace(
      "export { TreeView } from './tree-view';",
      "export { TreeView } from './tree-view';\nexport { cn } from '@/lib/utils';",
    ),
);

edit('frontend/src/lib/shims/antd.tsx', (t) =>
  `${t}\nexport const TabPane = ({ children }: { children?: React.ReactNode; tab?: React.ReactNode; key?: string }) => <>{children}</>;\n`,
);

console.log('done');
