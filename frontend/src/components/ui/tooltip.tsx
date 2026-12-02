'use client';

import React, { createContext, useContext, useState, useId } from 'react';

interface TooltipProps {
  content?: string;
  children?: React.ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

interface TooltipContextValue {
  content: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  position: 'top' | 'bottom' | 'left' | 'right';
  triggerId: string;
  tooltipId: string;
}

const TooltipContext = createContext<TooltipContextValue>({
  content: '',
  open: false,
  setOpen: () => undefined,
  position: 'top',
  triggerId: '',
  tooltipId: '',
});

const POSITIONS: Record<string, string> = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
};

export function Tooltip({ content = '', children, position = 'top', className = '' }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const triggerId = useId();
  const tooltipId = useId();

  return (
    <TooltipContext.Provider value={{ content, open, setOpen, position, triggerId, tooltipId }}>
      <div
        className={`relative inline-flex ${className}`}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        {children}
      </div>
    </TooltipContext.Provider>
  );
}

/**
 * Compound (Radix-style) helpers. The trigger owns the hover/focus state and
 * the content renders the bubble when the tooltip is open.
 */
export function TooltipTrigger({ children, asChild }: { children?: React.ReactNode; asChild?: boolean }) {
  const { triggerId, tooltipId, open } = useContext(TooltipContext);
  const props = {
    id: triggerId,
    'aria-describedby': open ? tooltipId : undefined,
  };

  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<any>;
    return React.cloneElement(child, props);
  }

  return <span {...props}>{children}</span>;
}

export function TooltipProvider({ children }: { children?: React.ReactNode; delayDuration?: number }) {
  return <>{children}</>;
}

export function TooltipContent({
  children,
  className = '',
  side,
}: {
  children?: React.ReactNode;
  className?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
}) {
  const { content, open, position, tooltipId } = useContext(TooltipContext);
  if (!open) return null;
  return (
    <div
      id={tooltipId}
      role="tooltip"
      className={`absolute z-50 ${POSITIONS[side ?? position]} px-2 py-1 text-xs font-medium text-white bg-text rounded-md shadow-sm whitespace-nowrap animate-fade-in pointer-events-none ${className}`}
    >
      {children ?? content}
    </div>
  );
}
