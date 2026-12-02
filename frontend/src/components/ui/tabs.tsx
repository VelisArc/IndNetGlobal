'use client';

import React from 'react';

interface Tab {
  id: string;
  label: string;
  count?: number;
}

interface TabsProps {
  /** Declarative tab list (native API). */
  tabs?: Tab[];
  /** Active tab id (native API). */
  activeTab?: string;
  /** Change handler (native API). */
  onChange?: (id: any) => void;
  /** Controlled value (Radix-style API). */
  value?: string;
  /** Default uncontrolled value (Radix-style API). */
  defaultValue?: string;
  /** Radix-style change handler. */
  onValueChange?: (id: any) => void;
  children?: React.ReactNode;
  className?: string;
}

/**
 * Supports both the platform's declarative tab API (`tabs` / `activeTab` /
 * `onChange`) and the compound Radix-style API used by the newer workspace
 * screens (`TabsList` / `TabsTrigger` / `TabsContent`).
 */
export function Tabs({
  tabs,
  activeTab,
  onChange,
  value,
  defaultValue,
  onValueChange,
  children,
  className = '',
}: TabsProps) {
  const compound = children ? collectCompound(children) : null;
  const [internalTab, setInternalTab] = React.useState<string | undefined>(
    defaultValue ?? compound?.defaultValue ?? compound?.triggers[0]?.value,
  );

  if (compound) {
    const current = value ?? activeTab ?? internalTab ?? compound.defaultValue ?? compound.triggers[0]?.value;
    const handleTabChange = (next: string) => {
      if (value === undefined && activeTab === undefined) setInternalTab(next);
      onValueChange?.(next);
      onChange?.(next);
    };
    return (
      <div className={className}>
        <div className="flex border-b border-border-light gap-0" role="tablist">
          {compound.triggers.map((trigger) => (
            <button
              key={trigger.value}
              role="tab"
              type="button"
              aria-selected={current === trigger.value}
              onClick={() => handleTabChange(trigger.value)}
              className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-all duration-200 ${
                current === trigger.value
                  ? 'border-primary-600 text-primary-700'
                  : 'border-transparent text-text-muted hover:text-text hover:border-border-dark'
              }`}
            >
              {trigger.label}
            </button>
          ))}
        </div>
        {compound.contents
          .filter((content) => content.value === current)
          .map((content) => (
            <div key={content.value} role="tabpanel" className="pt-4">
              {content.children}
            </div>
          ))}
      </div>
    );
  }

  const list = tabs ?? [];
  return (
    <div className={`flex border-b border-border-light gap-0 ${className}`} role="tablist">
      {list.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={activeTab === tab.id}
          onClick={() => onChange?.(tab.id)}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-all duration-200 ${
            activeTab === tab.id
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-text-muted hover:text-text hover:border-border-dark'
          }`}
        >
          {tab.label}
          {tab.count != null && (
            <span className="ml-1.5 inline-flex items-center justify-center rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------
 * Compound (Radix-style) helpers
 * ---------------------------------------------------------------------- */

export interface TabsListProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
}

export function TabsList({ children, className = '', ...props }: TabsListProps) {
  return (
    <div role="tablist" className={className} {...props}>
      {children}
    </div>
  );
}

export interface TabsTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
  children?: React.ReactNode;
}

export function TabsTrigger({ value, children, className = '', ...props }: TabsTriggerProps) {
  return (
    <button
      type="button"
      role="tab"
      data-value={value}
      className={className}
      {...props}
    >
      {children}
    </button>
  );
}

export interface TabsContentProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
  children?: React.ReactNode;
}

export function TabsContent({ value, children, className = '', ...props }: TabsContentProps) {
  return (
    <div role="tabpanel" data-value={value} className={className} {...props}>
      {children}
    </div>
  );
}

interface CompoundTabs {
  triggers: Array<{ value: string; label: string }>;
  contents: Array<{ value: string; children: React.ReactNode }>;
  defaultValue?: string;
}

function collectCompound(children: React.ReactNode): CompoundTabs | null {
  const triggers: CompoundTabs['triggers'] = [];
  const contents: CompoundTabs['contents'] = [];
  let defaultValue: string | undefined;
  let found = false;

  const visit = (node: React.ReactNode) => {
    React.Children.forEach(node, (child) => {
      if (!React.isValidElement(child)) return;
      const type = child.type as any;
      const name = typeof type === 'function' ? type.name : undefined;
      const props = child.props as any;
      if (name === 'TabsTrigger') {
        found = true;
        triggers.push({ value: String(props.value), label: textOf(props.children) });
        if (defaultValue == null && props.defaultValue) defaultValue = String(props.value);
        return;
      }
      if (name === 'TabsContent') {
        found = true;
        contents.push({ value: String(props.value), children: props.children });
        return;
      }
      if (props?.children) visit(props.children);
    });
  };

  visit(children);
  if (!found) return null;
  return { triggers, contents, defaultValue };
}

function textOf(node: React.ReactNode): string {
  if (node == null || node === false || node === true) return '';
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return textOf(props?.children);
  }
  return '';
}
