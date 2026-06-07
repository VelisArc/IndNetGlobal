'use client';

import React from 'react';
import { Check } from 'lucide-react';

interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
}

export function Checkbox({ label, className = '', id, ...props }: CheckboxProps) {
  const generatedId = React.useId();
  const id_ = id || generatedId;

  return (
    <label htmlFor={id_} className={`flex items-center gap-2 cursor-pointer group ${className}`}>
      <div className="relative w-4 h-4">
        <input
          type="checkbox"
          id={id_}
          className="peer absolute inset-0 opacity-0 cursor-pointer"
          {...props}
        />
        <div className="w-4 h-4 border border-border rounded transition-colors peer-checked:bg-primary-600 peer-checked:border-primary-600 peer-focus-visible:outline-2 peer-focus-visible:outline-primary-500 group-hover:border-primary-400" />
        <Check className="absolute inset-0 w-3 h-3 m-auto text-white opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none" />
      </div>
      {label && <span className="text-sm text-text-muted select-none">{label}</span>}
    </label>
  );
}
