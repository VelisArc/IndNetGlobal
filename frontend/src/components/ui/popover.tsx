'use client';

import React, { createContext, useContext, useState } from 'react';

interface PopoverCtx {
  open: boolean;
  setOpen: (v: boolean) => void;
}
const PopoverContext = createContext<PopoverCtx>({ open: false, setOpen: () => {} });

export function Popover({ open: controlledOpen, onOpenChange, children }: { open?: boolean; onOpenChange?: (v: boolean) => void; children?: React.ReactNode }) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (v: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(v);
    onOpenChange?.(v);
  };
  return (
    <PopoverContext.Provider value={{ open, setOpen }}>
      <div className="relative inline-block">{children}</div>
    </PopoverContext.Provider>
  );
}

export function PopoverTrigger({ asChild, children, className = '', ...props }: React.HTMLAttributes<HTMLButtonElement> & { asChild?: boolean }) {
  const { open, setOpen } = useContext(PopoverContext);
  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<any>;
    return React.cloneElement(child, {
      onClick: (e: any) => {
        child.props?.onClick?.(e);
        setOpen(!open);
      },
    });
  }
  return (
    <button type="button" onClick={() => setOpen(!open)} className={className} {...props}>
      {children}
    </button>
  );
}

export function PopoverContent({ children, className = '', align = 'center', ...props }: React.HTMLAttributes<HTMLDivElement> & { align?: 'start' | 'center' | 'end' }) {
  const { open } = useContext(PopoverContext);
  if (!open) return null;
  const alignCls = align === 'end' ? 'right-0' : align === 'start' ? 'left-0' : 'left-1/2 -translate-x-1/2';
  return (
    <div className={`absolute z-50 mt-2 w-72 rounded-md border border-slate-200 bg-white p-4 shadow-md ${alignCls} ${className}`} {...props}>
      {children}
    </div>
  );
}
