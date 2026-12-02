'use client';

import React from 'react';

interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Current value, in the 0..`max` range. */
  value?: number;
  max?: number;
  /** Accessible name for the progress bar. */
  label?: string;
  /** Renders the numeric percentage next to the bar. */
  showValue?: boolean;
  indicatorClassName?: string;
}

const VARIANTS: Record<string, string> = {
  default: 'bg-primary-600',
  success: 'bg-success-500',
  warning: 'bg-warning-500',
  danger: 'bg-danger-500',
};

export function Progress({
  value = 0,
  max = 100,
  label,
  showValue = false,
  className = '',
  indicatorClassName = '',
  ...props
}: ProgressProps) {
  const pct = max > 0 ? Math.min(Math.max((value / max) * 100, 0), 100) : 0;

  return (
    <div className={`w-full ${className}`}>
      {(label || showValue) && (
        <div className="mb-1 flex items-center justify-between">
          {label && <span className="text-sm text-text-muted">{label}</span>}
          {showValue && <span className="text-sm font-medium text-text">{Math.round(pct)}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label}
        className="h-2.5 w-full overflow-hidden rounded-full bg-surface-active"
        {...props}
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ease-out ${VARIANTS.default} ${indicatorClassName}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export { Progress as ProgressBar };
