'use client';

import React, { useEffect, useRef, useId } from 'react';
import { X } from 'lucide-react';

interface ModalCommonProps {
  title?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  className?: string;
  /** Padding for the title/close row (used by full-bleed dialogs). */
  headerClassName?: string;
  disabled?: boolean;
}

type ModalProps = ModalCommonProps & (
  | { isOpen: boolean; onClose: () => void; open?: never; onOpenChange?: never }
  | { open: boolean; onOpenChange: (open: boolean) => void; isOpen?: never; onClose?: never }
);

export function Modal(props: ModalProps) {
  const { title, children, size = 'md', className = '', headerClassName = '', disabled = false } = props;
  const isOpen = 'open' in props ? props.open : props.isOpen;
  const onClose = 'onOpenChange' in props && props.onOpenChange
    ? () => props.onOpenChange(false)
    : props.onClose!;
  const overlayRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.activeElement as HTMLElement;
    contentRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disabled) onCloseRef.current();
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
  }, [isOpen]);

  if (!isOpen) return null;

  const sizes: Record<string, string> = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    full: 'max-w-7xl',
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined}>
      <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
        <div
          ref={overlayRef}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
          onClick={() => { if (!disabled) onClose(); }}
        />
        <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
        <div
          ref={contentRef}
          tabIndex={-1}
          className={`inline-block w-full ${sizes[size]} p-6 my-8 text-left align-middle transition-all transform bg-white shadow-modal rounded-lg animate-fade-in relative ${className}`}
        >
          <div className={`flex items-center justify-between mb-3 ${headerClassName}`}>
            {title && <h3 id={titleId} className="text-lg font-semibold text-text">{title}</h3>}
            <button
              onClick={onClose}
              disabled={disabled}
              className="p-1.5 text-text-light hover:text-text hover:bg-surface-hover rounded-md transition-colors duration-200"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
