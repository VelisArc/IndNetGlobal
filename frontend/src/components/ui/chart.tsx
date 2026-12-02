'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface ChartConfig {
  [key: string]: {
    label?: React.ReactNode;
    color?: string;
    icon?: React.ComponentType<{ className?: string }>;
  };
}

export function ChartContainer({
  config,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { config?: ChartConfig }) {
  return (
    <div className={cn('w-full', className)} data-chart-config={config ? Object.keys(config).join(',') : undefined} {...props}>
      {children}
    </div>
  );
}

export function ChartTooltip({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function ChartTooltipContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('space-y-1', className)} {...props}>
      {children}
    </div>
  );
}

export function ChartLegend({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex flex-wrap items-center gap-3 text-xs text-slate-600', className)} {...props}>
      {children}
    </div>
  );
}

export function ChartLegendContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)} {...props}>
      {children}
    </div>
  );
}
