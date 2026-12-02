'use client';

import React, { createContext, useContext, useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface DialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
  title?: string;
  onClose?: () => void;
  onSubmit?: () => void | Promise<void>;
  busy?: boolean;
}

interface DialogContentProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  /** Hides the built-in close affordance. */
  hideClose?: boolean;
}

interface DialogContextValue {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  contentRef: React.RefObject<HTMLDivElement | null>;
}

const DialogContext = createContext<DialogContextValue>({
  open: false,
  onOpenChange: undefined,
  contentRef: { current: null },
});

/**
 * Accessible dialog built on the platform primitives (no external UI
 * dependency). The overlay closes the dialog, Escape closes it and focus is
 * trapped inside the panel while it is open.
 */
export function Dialog({ open = false, onOpenChange, children }: DialogProps) {
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onOpenChange?.(false);
        return;
      }
      if (event.key !== 'Tab' || !contentRef.current) return;
      const focusable = contentRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    contentRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus?.();
    };
  }, [open, onOpenChange]);

  return (
    <DialogContext.Provider value={{ open, onOpenChange, contentRef }}>
      {children}
    </DialogContext.Provider>
  );
}

export function DialogContent({ children, className = '', hideClose, ...props }: DialogContentProps) {
  const { open, onOpenChange, contentRef } = useContext(DialogContext);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm"
        onClick={() => onOpenChange?.(false)}
        aria-hidden="true"
      />
      <div
        ref={contentRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={`relative z-10 w-full max-w-lg rounded-lg bg-white shadow-modal p-6 animate-fade-in ${className}`}
        {...props}
      >
        {!hideClose && (
          <button
            type="button"
            className="absolute right-4 top-4 rounded-md p-1.5 text-text-light hover:bg-surface-hover hover:text-text"
            aria-label="Close"
            onClick={() => onOpenChange?.(false)}
          >
            <X className="h-5 w-5" />
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

export function DialogHeader({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div className={`mb-4 flex flex-col gap-1 ${className}`}>{children}</div>;
}

export function DialogFooter({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div className={`mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end ${className}`}>{children}</div>;
}

export function DialogTitle({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <h2 className={`text-lg font-semibold text-text ${className}`}>{children}</h2>;
}

export function DialogDescription({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <p className={`text-sm text-text-muted ${className}`}>{children}</p>;
}

export function DialogTrigger({
  children,
  onClick,
  asChild = false,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children?: React.ReactNode; asChild?: boolean }) {
  const { onOpenChange } = useContext(DialogContext);
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (!event.defaultPrevented) onOpenChange?.(true);
  };
  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<any>;
    return React.cloneElement(child, {
      ...props,
      onClick: (event: any) => {
        child.props?.onClick?.(event);
        handleClick(event);
      },
    });
  }
  return (
    <button type="button" onClick={handleClick} {...props}>
      {children}
    </button>
  );
}

export function DialogClose({
  children,
  onClick,
  asChild = false,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { children?: React.ReactNode; asChild?: boolean }) {
  const { onOpenChange } = useContext(DialogContext);
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (!event.defaultPrevented) onOpenChange?.(false);
  };
  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<any>;
    return React.cloneElement(child, {
      ...props,
      onClick: (event: any) => {
        child.props?.onClick?.(event);
        handleClick(event);
      },
    });
  }
  return (
    <button type="button" onClick={handleClick} {...props}>
      {children}
    </button>
  );
}
