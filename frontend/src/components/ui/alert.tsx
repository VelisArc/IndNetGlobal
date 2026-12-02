'use client';

import React from 'react';

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'destructive' | 'warning' | 'success' | 'info';
  children?: React.ReactNode;
}

export function Alert({ variant = 'default', className = '', children, ...props }: AlertProps) {
  const variants: Record<string, string> = {
    default: 'bg-slate-50 border-slate-200 text-slate-900',
    destructive: 'bg-red-50 border-red-200 text-red-900',
    warning: 'bg-amber-50 border-amber-200 text-amber-900',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    info: 'bg-blue-50 border-blue-200 text-blue-900',
  };
  return (
    <div role="alert" className={`relative w-full rounded-lg border p-4 text-sm ${variants[variant] || variants.default} ${className}`} {...props}>
      {children}
    </div>
  );
}

export function AlertTitle({ className = '', children, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h5 className={`mb-1 font-medium leading-none tracking-tight ${className}`} {...props}>{children}</h5>;
}

export function AlertDescription({ className = '', children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`text-sm opacity-90 ${className}`} {...props}>{children}</div>;
}
