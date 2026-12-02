import React from 'react';

interface SkeletonProps {
  variant?: 'text' | 'card' | 'table-row' | 'circle' | 'chart';
  className?: string;
}

export function Skeleton({ variant = 'text', className = '' }: SkeletonProps) {
  const base = 'skeleton-shimmer rounded-md';

  const variants: Record<string, string> = {
    text: 'h-4 w-full',
    card: 'h-48 w-full rounded-lg',
    'table-row': 'h-12 w-full',
    circle: 'h-10 w-10 ',
    chart: 'h-64 w-full rounded-lg',
  };

  return <div className={`${base} ${variants[variant]} ${className}`} />;
}

export function SkeletonCard() {
  return (
    <div className="rounded-lg border border-border bg-white p-6">
      <Skeleton variant="circle" className="mb-4" />
      <Skeleton variant="text" className="mb-2" />
      <Skeleton variant="text" className="w-3/4 mb-4" />
      <Skeleton variant="text" className="w-1/2" />
    </div>
  );
}

export function SkeletonTable({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      <Skeleton variant="table-row" className="bg-surface-muted" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} variant="table-row" />
      ))}
    </div>
  );
}

export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-lg border border-border bg-white p-4">
          <Skeleton variant="circle" />
          <div className="flex-1 space-y-2">
            <Skeleton variant="text" className="w-1/3" />
            <Skeleton variant="text" className="w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export const LoadingSkeleton = Skeleton;
export type { SkeletonProps };
