'use client';

import React from 'react';
import { Loader2 } from '@/components/icons/lucide-fallback';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success' | 'default' | 'destructive' | 'link';
  size?: 'sm' | 'md' | 'lg' | 'icon' | 'xs';
  asChild?: boolean;
  destructive?: boolean;
  isLoading?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  icon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  asChild = false,
  destructive = false,
  isLoading,
  loading,
  leftIcon,
  icon,
  rightIcon,
  className = '',
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  const busy = isLoading || loading || false;
  const resolvedLeftIcon = leftIcon || icon;
  const effectiveVariant = destructive && variant === 'ghost' ? 'danger' : variant;
  const resolvedVariant =
    effectiveVariant === 'default'
      ? 'primary'
      : effectiveVariant === 'destructive' || destructive
        ? 'danger'
        : effectiveVariant;
  const baseStyles = 'inline-flex items-center justify-center font-bold rounded-md transition-all duration-150 focus-visible:outline-2 focus-visible:outline-slate-900 disabled:opacity-50 disabled:cursor-not-allowed';

  const variants: Record<string, string> = {
    primary: 'bg-slate-900 text-white hover:bg-slate-800 active:bg-slate-950',
    secondary: 'bg-slate-100 text-slate-900 hover:bg-slate-200 active:bg-slate-300',
    outline: 'border border-slate-200 bg-white text-slate-900 hover:bg-slate-50 active:bg-slate-100',
    ghost: 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:bg-slate-200',
    danger: 'bg-red-600 text-white hover:bg-red-700 active:bg-red-800',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800',
    link: 'text-slate-900 underline-offset-4 hover:underline bg-transparent p-0',
  };

  const sizes: Record<string, string> = {
    xs: 'px-2 py-1 text-xs gap-1',
    sm: 'px-3 py-1.5 text-xs gap-1.5',
    md: 'px-4 py-2 text-sm gap-2',
    lg: 'px-6 py-3 text-sm gap-2',
    icon: 'h-9 w-9 p-0',
  };

  const classes = `${baseStyles} ${variants[resolvedVariant] || variants.primary} ${sizes[size] || sizes.md} ${className}`;

  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<any>;
    return React.cloneElement(child, {
      ...props,
      className: `${classes} ${child.props?.className || ''}`.trim(),
    });
  }

  return (
    <button
      className={classes}
      type={type}
      disabled={disabled || busy}
      {...props}
    >
      {busy ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : resolvedLeftIcon ? (
        <span className="shrink-0">{resolvedLeftIcon}</span>
      ) : null}
      {children}
      {rightIcon && <span className="shrink-0">{rightIcon}</span>}
    </button>
  );
}
