'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { X, CheckCircle, AlertCircle, Info, AlertTriangle } from '@/components/icons/lucide-fallback';

export type ToastVariant = 'default' | 'success' | 'error' | 'warning' | 'info';

export interface ToastRecord {
  id: string;
  title?: string;
  description?: string;
  variant: ToastVariant;
  duration?: number;
}

interface ToastOptions {
  title?: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}

interface ToastContextValue {
  toasts: ToastRecord[];
  toast: (options: ToastOptions | string) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toasts: [],
  toast: () => '',
  dismiss: () => undefined,
});

let counter = 0;

export function ToastProvider({ children }: { children?: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (options: ToastOptions | string) => {
      counter += 1;
      const id = `toast-${counter}`;
      const record: ToastRecord =
        typeof options === 'string'
          ? { id, description: options, variant: 'default' }
          : { id, variant: 'default', ...options };
      setToasts((current) => [...current, record]);
      const duration = record.duration ?? 5000;
      if (duration > 0 && typeof window !== 'undefined') {
        window.setTimeout(() => dismiss(id), duration);
      }
      return id;
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toasts, toast, dismiss }), [toasts, toast, dismiss]);

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

interface ToastProps {
  children?: React.ReactNode;
  variant?: ToastVariant;
  className?: string;
  onClose?: () => void;
}

export function Toast({ children, variant = 'default', className = '', onClose }: ToastProps) {
  const accent: Record<ToastVariant, string> = {
    default: 'border-l-border-dark',
    success: 'border-l-success-500',
    error: 'border-l-danger-500',
    warning: 'border-l-warning-500',
    info: 'border-l-primary-500',
  };

  return (
    <div
      role="status"
      className={`pointer-events-auto flex w-full items-center justify-between gap-3 rounded-md border border-border border-l-4 bg-white p-4 shadow-lg animate-fade-in ${accent[variant]} ${className}`}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss"
          className="rounded p-1 text-text-light hover:bg-surface-hover hover:text-text"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function ToastTitle({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <p className={`text-sm font-semibold text-text ${className}`}>{children}</p>;
}

export function ToastDescription({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <p className={`mt-0.5 text-sm text-text-muted ${className}`}>{children}</p>;
}

export function ToastAction({ children, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`inline-flex h-8 shrink-0 items-center justify-center rounded-md border border-border bg-white px-3 text-sm font-medium text-text transition-colors hover:bg-surface-hover ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

const VARIANT_ICON: Record<ToastVariant, React.ComponentType<{ className?: string }>> = {
  default: Info,
  success: CheckCircle,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

/**
 * Renders the queued toasts. Screens that manage their own toast state can
 * keep using `<Toast />` directly; `<Toaster />` renders the provider queue.
 */
export function Toaster({ className = '' }: { className?: string }) {
  const { toasts, dismiss } = useToast();
  if (!toasts.length) return null;

  return (
    <div className={`pointer-events-none fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2 ${className}`}>
      {toasts.map((record) => {
        const Icon = VARIANT_ICON[record.variant];
        return (
          <Toast key={record.id} variant={record.variant} onClose={() => dismiss(record.id)}>
            <div className="flex items-start gap-2">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-text-muted" />
              <div className="min-w-0">
                {record.title && <ToastTitle>{record.title}</ToastTitle>}
                {record.description && <ToastDescription>{record.description}</ToastDescription>}
              </div>
            </div>
          </Toast>
        );
      })}
    </div>
  );
}
