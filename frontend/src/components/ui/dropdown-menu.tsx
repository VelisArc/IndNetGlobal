'use client';

import React, { useEffect, useRef, useState } from 'react';

interface DropdownMenuProps {
  children?: React.ReactNode;
}

interface DropdownMenuTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children?: React.ReactNode;
  /** Radix prop: the trigger renders the single child element instead of a button. */
  asChild?: boolean;
}

interface DropdownMenuContentProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  align?: 'start' | 'center' | 'end';
  sideOffset?: number;
}

interface DropdownMenuItemProps extends React.HTMLAttributes<HTMLButtonElement> {
  children?: React.ReactNode;
  disabled?: boolean;
  inset?: boolean;
  destructive?: boolean;
  asChild?: boolean;
}

/**
 * Lightweight, dependency-free dropdown menu. Clicking the trigger opens the
 * menu; selecting an item fires its handler and closes the menu; clicking
 * outside or pressing Escape closes it.
 */
export function DropdownMenu({ children }: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative inline-block text-left" data-open={open ? 'true' : 'false'}>
      <DropdownMenuContext.Provider value={{ open, setOpen }}>
        {children}
      </DropdownMenuContext.Provider>
    </div>
  );
}

const DropdownMenuContext = React.createContext<{
  open: boolean;
  setOpen: (open: boolean) => void;
}>({ open: false, setOpen: () => undefined });

export function DropdownMenuTrigger({
  children,
  asChild,
  className = '',
  onClick,
  ...props
}: DropdownMenuTriggerProps) {
  const { open, setOpen } = React.useContext(DropdownMenuContext);
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    onClick?.(event);
    if (!event.defaultPrevented) setOpen(!open);
  };

  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<any>;
    return React.cloneElement(child, {
      onClick: (event: React.MouseEvent) => {
        child.props.onClick?.(event);
        if (!event.defaultPrevented) setOpen(!open);
      },
      'aria-haspopup': 'menu',
      'aria-expanded': open,
    });
  }

  return (
    <button
      type="button"
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={handleClick}
      className={className}
      {...props}
    >
      {children}
    </button>
  );
}

export function DropdownMenuContent({
  children,
  align = 'start',
  className = '',
  ...props
}: DropdownMenuContentProps) {
  const { open } = React.useContext(DropdownMenuContext);
  if (!open) return null;

  const alignment =
    align === 'end'
      ? 'right-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'left-0';

  return (
    <div
      role="menu"
      className={`absolute z-50 mt-2 min-w-[12rem] overflow-hidden rounded-md border border-border bg-white p-1 shadow-lg ${alignment} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function DropdownMenuItem({
  children,
  className = '',
  disabled,
  destructive,
  inset,
  asChild,
  onClick,
  ...props
}: DropdownMenuItemProps) {
  const { setOpen } = React.useContext(DropdownMenuContext);
  const itemClasses = `flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
    destructive ? 'text-danger-600 hover:bg-danger-50' : 'text-text hover:bg-surface-hover'
  } ${inset ? 'pl-8' : ''} ${className}`;

  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<any>;
    return React.cloneElement(child, {
      role: 'menuitem',
      className: `${itemClasses} ${child.props?.className ?? ''}`.trim(),
      onClick: (event: React.MouseEvent<any>) => {
        child.props?.onClick?.(event);
        (onClick as any)?.(event);
        if (!disabled && !event.defaultPrevented) setOpen(false);
      },
    });
  }

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={(event) => {
        onClick?.(event);
        if (!disabled && !event.defaultPrevented) setOpen(false);
      }}
      className={itemClasses}
      {...props}
    >
      {children}
    </button>
  );
}

export function DropdownMenuLabel({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div className={`px-2.5 py-1.5 text-xs font-semibold uppercase text-text-light ${className}`}>{children}</div>;
}

export function DropdownMenuSeparator({ className = '' }: { className?: string }) {
  return <div role="separator" className={`my-1 h-px bg-border ${className}`} />;
}

export function DropdownMenuGroup({ children, className = '' }: { children?: React.ReactNode; className?: string }) {
  return <div role="group" className={className}>{children}</div>;
}
