'use client';

import React from 'react';

interface ScrollAreaProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  /** Maximum height before the area scrolls. */
  maxHeight?: number | string;
  orientation?: 'vertical' | 'horizontal' | 'both';
}

export function ScrollArea({
  children,
  className = '',
  maxHeight,
  orientation = 'vertical',
  style,
  ...props
}: ScrollAreaProps) {
  const overflow =
    orientation === 'both'
      ? 'overflow-auto'
      : orientation === 'horizontal'
        ? 'overflow-x-auto'
        : 'overflow-y-auto';

  return (
    <div
      className={`${overflow} ${className}`}
      style={maxHeight != null ? { maxHeight, ...style } : style}
      {...props}
    >
      {children}
    </div>
  );
}

export function ScrollBar({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`w-2 rounded-full bg-border ${className}`} />;
}
