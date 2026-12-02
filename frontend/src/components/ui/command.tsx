'use client';

import React from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Command({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex h-full w-full flex-col overflow-hidden rounded-md bg-white text-slate-900', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function CommandInput({
  className,
  value,
  onValueChange,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-slate-200 px-3">
      <Search className="h-4 w-4 shrink-0 text-slate-400" />
      <input
        className={cn('h-10 w-full bg-transparent text-sm outline-none placeholder:text-slate-400', className)}
        value={value}
        onChange={(event) => onValueChange?.(event.target.value)}
        {...props}
      />
    </div>
  );
}

export function CommandList({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('max-h-72 overflow-y-auto p-1', className)} {...props}>
      {children}
    </div>
  );
}

export function CommandEmpty({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('py-6 text-center text-sm text-slate-500', className)} {...props}>
      {children ?? 'No results found.'}
    </div>
  );
}

export function CommandGroup({
  heading,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { heading?: React.ReactNode }) {
  return (
    <div className={cn('overflow-hidden p-1', className)} {...props}>
      {heading ? (
        <div className="px-2 py-1.5 text-xs font-medium text-slate-500">{heading}</div>
      ) : null}
      {children}
    </div>
  );
}

export function CommandItem({
  className,
  onSelect,
  value,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { onSelect?: (value: string) => void; value?: string }) {
  return (
    <div
      role="option"
      tabIndex={0}
      className={cn(
        'relative flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-slate-100 focus:bg-slate-100',
        className,
      )}
      onClick={() => onSelect?.(value ?? '')}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onSelect?.(value ?? '');
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CommandSeparator({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('-mx-1 my-1 h-px bg-slate-200', className)} {...props} />;
}

export function CommandShortcut({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('ml-auto text-xs tracking-widest text-slate-400', className)} {...props} />;
}
