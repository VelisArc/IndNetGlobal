'use client';

import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  subtitle?: string;
  /** Right-aligned actions (buttons, filters, export controls). */
  actions?: React.ReactNode;
  extra?: React.ReactNode;
  /** Breadcrumb / back navigation rendered above the title. */
  breadcrumb?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  subtitle,
  actions,
  extra,
  breadcrumb,
  children,
  className = '',
}: PageHeaderProps) {
  const resolvedDesc = description ?? subtitle;
  const resolvedActions = actions ?? extra;
  return (
    <header className={`mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between ${className}`}>
      <div className="min-w-0">
        {breadcrumb && <div className="mb-1 text-sm text-text-muted">{breadcrumb}</div>}
        <h1 className="text-2xl font-bold tracking-tight text-text">{title}</h1>
        {resolvedDesc && <p className="mt-1 max-w-3xl text-sm text-text-muted">{resolvedDesc}</p>}
        {children}
      </div>
      {resolvedActions && <div className="flex shrink-0 flex-wrap items-center gap-2">{resolvedActions}</div>}
    </header>
  );
}

export function PageHeaderTitle({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <h1 className={`text-2xl font-bold tracking-tight text-text ${className}`}>{children}</h1>;
}

export function PageHeaderDescription({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <p className={`mt-1 text-sm text-text-muted ${className}`}>{children}</p>;
}

export function PageHeaderActions({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div className={`flex flex-wrap items-center gap-2 ${className}`}>{children}</div>;
}
