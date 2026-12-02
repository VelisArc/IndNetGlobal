"use client";

import React from "react";

interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  leftComponent?: React.ReactNode;
  rightIcon?: React.ReactNode;
  rightComponent?: React.ReactNode;
  multiline?: boolean;
  rows?: number;
  size?: 'sm' | 'md' | 'lg' | number;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, helperText, leftIcon, leftComponent, rightIcon, rightComponent, multiline, rows, size, className = "", ...props }, ref) => {
    const sizeClasses = size === 'sm' ? 'px-2.5 py-1.5 text-sm' : size === 'lg' ? 'px-4 py-3.5 text-base' : 'px-3.5 py-3 text-base';
    const htmlSize = typeof size === 'number' ? size : undefined;
    const resolvedLeft = leftIcon ?? leftComponent;
    const resolvedRight = rightIcon ?? rightComponent;
    const generatedId = React.useId();
    const inputId = props.id || generatedId;
    const describedBy =
      [
        props["aria-describedby"],
        error ? `${inputId}-error` : helperText ? `${inputId}-help` : null,
      ]
        .filter(Boolean)
        .join(" ") || undefined;
    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold text-text mb-1.5"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {resolvedLeft && (
            <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-text-light">
              {resolvedLeft}
            </div>
          )}
          {multiline ? (
            <textarea
              rows={rows ?? 3}
              className={`w-full rounded-lg border bg-white ${sizeClasses} transition-all duration-200 focus-visible:outline-2 focus-visible:outline-primary-500 disabled:bg-surface-muted disabled:text-text-muted ${
                error
                  ? "border-danger-300 focus-visible:outline-danger-500"
                  : "border-border hover:border-border-dark focus:border-primary-400 focus:shadow-button"
              } ${resolvedLeft ? "pl-9" : ""} ${resolvedRight ? "pr-9" : ""} ${className}`}
              {...(props as any)}
              id={inputId}
              aria-invalid={error ? true : props["aria-invalid"]}
              aria-describedby={describedBy}
            />
          ) : (
            <input
              ref={ref}
              size={htmlSize}
              className={`w-full rounded-lg border bg-white ${sizeClasses} transition-all duration-200 focus-visible:outline-2 focus-visible:outline-primary-500 disabled:bg-surface-muted disabled:text-text-muted ${
                error
                  ? "border-danger-300 focus-visible:outline-danger-500"
                  : "border-border hover:border-border-dark focus:border-primary-400 focus:shadow-button"
              } ${resolvedLeft ? "pl-9" : ""} ${resolvedRight ? "pr-9" : ""} ${className}`}
              {...props}
              id={inputId}
              aria-invalid={error ? true : props["aria-invalid"]}
              aria-describedby={describedBy}
            />
          )}
          {resolvedRight && (
            <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-text-light">
              {resolvedRight}
            </div>
          )}
        </div>
        {error && (
          <p
            id={`${inputId}-error`}
            role="alert"
            className="mt-1.5 text-sm text-danger-600"
          >
            {error}
          </p>
        )}
        {helperText && !error && (
          <p id={`${inputId}-help`} className="mt-1.5 text-sm text-text-muted">
            {helperText}
          </p>
        )}
      </div>
    );
  },
);

Input.displayName = "Input";
