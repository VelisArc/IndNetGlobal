'use client';

import React from 'react';

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
  showCount?: boolean;
  maxLength?: number;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, helperText, showCount, maxLength, className = '', onChange, ...props }, ref) => {
    const [localCount, setLocalCount] = React.useState(
      typeof props.value === 'string' ? props.value.length : 0
    );
    const charCount = typeof props.value === 'string' ? props.value.length : localCount;

    return (
      <div className="w-full">
        {label && (
          <label className="block text-xs font-semibold text-text mb-1.5">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          className={`w-full px-3 py-2 border rounded-md text-base transition-colors focus-visible:outline-2 focus-visible:outline-primary-500 resize-y min-h-[80px] ${
            error ? 'border-danger-300 focus-visible:outline-danger-500' : 'border-border hover:border-border-dark'
          } ${className}`}
          maxLength={maxLength}
          onChange={(event) => {
            setLocalCount(event.target.value.length);
            onChange?.(event);
          }}
          {...props}
        />
        <div className="flex items-center justify-between mt-1.5">
          <div>
            {error && <p className="text-sm text-danger-600">{error}</p>}
            {helperText && !error && <p className="text-sm text-text-muted">{helperText}</p>}
          </div>
          {showCount && maxLength && (
            <p className="text-xs text-text-light">
              {charCount}/{maxLength}
            </p>
          )}
        </div>
      </div>
    );
  }
);

Textarea.displayName = 'Textarea';
