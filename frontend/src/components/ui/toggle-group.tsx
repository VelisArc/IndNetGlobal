'use client';

import React, { createContext, useContext, useState } from 'react';

interface ToggleGroupCtx {
  value?: string | string[];
  onValueChange?: (val: any) => void;
  type?: 'single' | 'multiple';
}

const ToggleGroupContext = createContext<ToggleGroupCtx>({});

export function Toggle({ pressed, onPressedChange, children, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { pressed?: boolean; onPressedChange?: (v: boolean) => void }) {
  const [internal, setInternal] = useState(false);
  const active = pressed ?? internal;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => {
        if (pressed === undefined) setInternal(!active);
        onPressedChange?.(!active);
      }}
      className={`inline-flex items-center justify-center rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${active ? 'bg-slate-900 text-white' : 'bg-transparent hover:bg-slate-100 text-slate-700'} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function ToggleGroup({ type = 'single', value, defaultValue, onValueChange, size, children, className = '', ...props }: React.HTMLAttributes<HTMLDivElement> & { type?: 'single' | 'multiple'; value?: string | string[]; defaultValue?: string | string[]; size?: string; onValueChange?: (v: any) => void }) {
  const [internal, setInternal] = useState<string | string[] | undefined>(defaultValue);
  const current = value ?? internal;
  const handleChange = (v: any) => {
    if (value === undefined) setInternal(v);
    onValueChange?.(v);
  };
  return (
    <ToggleGroupContext.Provider value={{ value: current, onValueChange: handleChange, type }}>
      <div role="group" className={`inline-flex items-center gap-1 ${className}`} {...props}>
        {children}
      </div>
    </ToggleGroupContext.Provider>
  );
}

export function ToggleGroupItem({ value, children, className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { value: string }) {
  const ctx = useContext(ToggleGroupContext);
  const active = Array.isArray(ctx.value) ? ctx.value.includes(value) : ctx.value === value;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => {
        if (ctx.type === 'multiple') {
          const arr = Array.isArray(ctx.value) ? ctx.value : [];
          const next = arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value];
          ctx.onValueChange?.(next);
        } else {
          ctx.onValueChange?.(value);
        }
      }}
      className={`inline-flex items-center justify-center rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${active ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export const ToggleItem = ToggleGroupItem;

export function Box({ children, className = '', ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={className} {...props}>{children}</div>;
}
