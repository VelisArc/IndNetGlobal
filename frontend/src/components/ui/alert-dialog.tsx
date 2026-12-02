'use client';

import React, { createContext, useContext } from 'react';

interface AlertDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
}

interface AlertDialogContentProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
}

interface AlertDialogContextValue {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
}

const AlertDialogContext = createContext<AlertDialogContextValue>({
  open: false,
  onOpenChange: undefined,
});

export function AlertDialog({ open = false, onOpenChange, children }: AlertDialogProps) {
  return (
    <AlertDialogContext.Provider value={{ open, onOpenChange }}>
      {children}
    </AlertDialogContext.Provider>
  );
}

export function AlertDialogTrigger({
  children,
  onClick,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children?: React.ReactNode }) {
  const { onOpenChange } = useContext(AlertDialogContext);
  return (
    <button
      type="button"
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onOpenChange?.(true);
      }}
      {...props}
    >
      {children}
    </button>
  );
}

export function AlertDialogContent({ children, className = '', ...props }: AlertDialogContentProps) {
  const { open, onOpenChange } = useContext(AlertDialogContext);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        onClick={() => onOpenChange?.(false)}
        aria-hidden="true"
      />
      <div
        role="alertdialog"
        aria-modal="true"
        className={`relative z-10 w-full max-w-lg rounded-lg bg-white p-6 shadow-modal animate-fade-in ${className}`}
        {...props}
      >
        {children}
      </div>
    </div>
  );
}

export function AlertDialogHeader({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div className={`mb-4 flex flex-col gap-1 ${className}`}>{children}</div>;
}

export function AlertDialogFooter({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div className={`mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end ${className}`}>{children}</div>;
}

export function AlertDialogTitle({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <h2 className={`text-lg font-semibold text-text ${className}`}>{children}</h2>;
}

export function AlertDialogDescription({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <p className={`text-sm text-text-muted ${className}`}>{children}</p>;
}

export function AlertDialogAction({
  children,
  className = '',
  onClick,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children?: React.ReactNode }) {
  const { onOpenChange } = useContext(AlertDialogContext);
  return (
    <button
      type="button"
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onOpenChange?.(false);
      }}
      className={`inline-flex h-9 items-center justify-center rounded-md bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-50 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function AlertDialogCancel({
  children,
  className = '',
  onClick,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children?: React.ReactNode }) {
  const { onOpenChange } = useContext(AlertDialogContext);
  return (
    <button
      type="button"
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onOpenChange?.(false);
      }}
      className={`inline-flex h-9 items-center justify-center rounded-md border border-border bg-white px-4 text-sm font-semibold text-text transition-colors hover:bg-surface-hover disabled:opacity-50 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
