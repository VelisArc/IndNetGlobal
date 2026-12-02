'use client';

import React, { useEffect, useRef, useId } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  /** Native open flag. */
  isOpen?: boolean;
  /** Radix-style open flag. */
  open?: boolean;
  /** Native close handler. */
  onClose?: () => void;
  /** Radix-style change handler. */
  onOpenChange?: (open: boolean) => void;
  title?: string;
  description?: string;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  /** Padding for the title/close row (used by full-bleed dialogs). */
  headerClassName?: string;
}

function ModalRoot({
  isOpen,
  open,
  onClose,
  onOpenChange,
  title,
  description,
  footer,
  children,
  size = 'md',
  className = '',
  headerClassName = '',
}: ModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const visible = isOpen ?? open ?? false;

  const close = () => {
    onClose?.();
    onOpenChange?.(false);
  };

  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!visible) return;
    const prev = document.activeElement as HTMLElement;
    contentRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab' && contentRef.current) {
        const focusable = contentRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      prev?.focus();
    };
  }, [visible]);

  if (!visible) return null;

  const sizes: Record<string, string> = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  const compound = extractModalParts(children);
  const heading = title ?? compound.title;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby={heading ? titleId : undefined}>
      <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
        <div
          ref={overlayRef}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
          onClick={close}
        />
        <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
        <div
          ref={contentRef}
          tabIndex={-1}
          className={`inline-block w-full ${sizes[size]} p-6 my-8 text-left align-middle transition-all transform bg-white shadow-modal rounded-lg animate-fade-in relative ${className}`}
        >
          <div className={`flex items-start justify-between mb-3 ${headerClassName}`}>
            <div className="min-w-0">
              {heading && <h3 id={titleId} className="text-lg font-semibold text-text">{heading}</h3>}
              {(description ?? compound.description) && (
                <p className="mt-1 text-sm text-text-muted">{description ?? compound.description}</p>
              )}
            </div>
            <button
              onClick={close}
              className="p-1.5 text-text-light hover:text-text hover:bg-surface-hover rounded-md transition-colors duration-200"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          {compound.body}
          {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------
 * Compound (Radix-style) helpers
 * ---------------------------------------------------------------------- */

export function ModalHeader({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div className={`mb-4 ${className}`}>{children}</div>;
}

export function ModalTitle({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <h2 className={`text-lg font-semibold text-text ${className}`}>{children}</h2>;
}

export function ModalDescription({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <p className={`text-sm text-text-muted ${className}`}>{children}</p>;
}

export function ModalContent({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

export function ModalTrigger({ children }: { children?: React.ReactNode; asChild?: boolean }) {
  return <>{children}</>;
}

export function ModalBody({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

export function ModalFooter({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div className={`mt-6 flex justify-end gap-2 ${className}`}>{children}</div>;
}

interface ModalParts {
  title?: string;
  description?: string;
  body: React.ReactNode;
}

function extractModalParts(children: React.ReactNode): ModalParts {
  let title: string | undefined;
  let description: string | undefined;
  const body: React.ReactNode[] = [];

  const visit = (node: React.ReactNode) => {
    React.Children.forEach(node, (child) => {
      if (!React.isValidElement(child)) {
        body.push(child);
        return;
      }
      const type = child.type as any;
      const name = typeof type === 'function' ? type.name : undefined;
      const props = child.props as any;
      if (name === 'ModalTitle') {
        title = textOf(props.children);
        return;
      }
      if (name === 'ModalDescription') {
        description = textOf(props.children);
        return;
      }
      if (name === 'ModalHeader') {
        visit(props.children);
        return;
      }
      if (name === 'ModalFooter') {
        body.push(child);
        return;
      }
      body.push(child);
    });
  };

  visit(children);
  return { title, description, body };
}

function textOf(node: React.ReactNode): string {
  if (node == null || node === false || node === true) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return textOf(props?.children);
  }
  return '';
}

export const Modal = Object.assign(ModalRoot, {
  Header: ModalHeader,
  Title: ModalTitle,
  Description: ModalDescription,
  Content: ModalContent,
  Footer: ModalFooter,
});
