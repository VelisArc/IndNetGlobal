'use client';

import React from 'react';
import { Building2, UserRound } from 'lucide-react';
import type { EntityKind } from '@/lib/entity';

/**
 * Quiet company/personal marker used everywhere a partner is shown so the
 * account type is never ambiguous.
 */
export function EntityKindBadge({
  kind,
  className = '',
  showIcon = true,
}: {
  kind: EntityKind;
  className?: string;
  showIcon?: boolean;
}) {
  const personal = kind === 'personal';
  return (
    <span
      className={`inline-flex items-center gap-1 border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider leading-none ${
        personal
          ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
          : 'border-slate-200 bg-slate-50 text-slate-600'
      } ${className}`}
      title={personal ? 'Personal IndNet account' : 'Registered company'}
    >
      {showIcon &&
        (personal ? (
          <UserRound className="h-2.5 w-2.5 shrink-0" />
        ) : (
          <Building2 className="h-2.5 w-2.5 shrink-0" />
        ))}
      {personal ? 'Personal' : 'Company'}
    </span>
  );
}

export default EntityKindBadge;
