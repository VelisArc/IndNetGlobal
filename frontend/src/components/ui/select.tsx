'use client';

import React from 'react';
import { ChevronDown } from 'lucide-react';

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

type SelectOptionInput = SelectOption | string | number;

interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'> {
  label?: string;
  error?: string;
  /** Accepts readonly arrays so `as const` option lists can be passed inline. */
  options?: readonly SelectOptionInput[];
  placeholder?: string;
  children?: React.ReactNode;
  /** Controlled value (Radix-style API). */
  value?: string;
  /** Native change handler, kept for the existing workspace screens. */
  onChange?: React.ChangeEventHandler<HTMLSelectElement>;
  /** Radix-style change handler. Falls back to the native `onChange`. */
  onValueChange?: (value: any) => void;
}

/**
 * The native select accepts either an `options` array or raw `<option>`
 * children. It also understands the compound Radix-style API used by the
 * newer workspace screens (`SelectTrigger` / `SelectContent` /
 * `SelectItem`), which is translated into a plain `<select>` here so the
 * platform keeps a single, dependency-free implementation.
 */
const SelectRoot = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      label,
      error,
      options,
      placeholder,
      children,
      className = '',
      value,
      onValueChange,
      onChange,
      ...props
    },
    ref,
  ) => {
    const compound = collectCompoundOptions(children);
    const rawOptions = options && options.length ? options : compound.options;
    const resolvedOptions: SelectOption[] | undefined = rawOptions?.map((opt) =>
      typeof opt === 'string' || typeof opt === 'number'
        ? { value: String(opt), label: String(opt) }
        : opt,
    );
    const resolvedPlaceholder =
      placeholder ?? (compound.placeholderText ? compound.placeholderText : undefined);

    const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
      onChange?.(event);
      onValueChange?.(event.target.value);
    };

    const selectElement = (
      <div className="relative">
        <select
          ref={ref}
          value={value}
          onChange={handleChange}
          className={`w-full px-3 py-2 border rounded-lg text-sm appearance-none bg-white transition-colors focus-visible:outline-2 focus-visible:outline-primary-500 ${
            error ? 'border-danger-300 focus-visible:outline-danger-500' : 'border-border hover:border-border-dark'
          } ${className}`}
          {...props}
        >
          {resolvedPlaceholder != null && <option value="">{resolvedPlaceholder}</option>}
          {resolvedOptions && resolvedOptions.length
            ? resolvedOptions.map((opt) => (
                <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>
        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-light pointer-events-none" />
      </div>
    );

    if (!label && !error) return selectElement;

    return (
      <div className="w-full">
        {label && (
          <label className="block text-sm font-medium text-text mb-1.5">{label}</label>
        )}
        {selectElement}
        {error && <p className="mt-1.5 text-sm text-danger-600">{error}</p>}
      </div>
    );
  },
);

SelectRoot.displayName = 'Select';

/* -------------------------------------------------------------------------
 * Compound (Radix-style) helpers
 * ---------------------------------------------------------------------- */

export interface SelectTriggerProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
}

/**
 * The trigger is a visual affordance of the Radix API. The native select
 * already renders its own control, so the trigger is only used to carry the
 * placeholder text back to the parent select.
 */
export function SelectTrigger({ children, ...props }: SelectTriggerProps) {
  return (
    <div data-slot="select-trigger" {...props}>
      {children}
    </div>
  );
}

export interface SelectValueProps {
  placeholder?: string;
  children?: React.ReactNode;
}

export function SelectValue({ placeholder, children }: SelectValueProps) {
  return (
    <span data-slot="select-value" data-placeholder={placeholder}>
      {children ?? placeholder ?? null}
    </span>
  );
}

export interface SelectContentProps {
  children?: React.ReactNode;
  className?: string;
}

export function SelectContent({ children }: SelectContentProps) {
  return (
    <div data-slot="select-content" hidden>
      {children}
    </div>
  );
}

export interface SelectItemProps {
  value: string;
  children?: React.ReactNode;
  disabled?: boolean;
}

export function SelectItem({ value, children }: SelectItemProps) {
  return (
    <div data-slot="select-item" data-value={value}>
      {children}
    </div>
  );
}

interface CompoundOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/**
 * Walks the compound children and extracts the `SelectItem` values/labels so
 * the native `<select>` can render them as real options.
 */
function collectCompoundOptions(children: React.ReactNode): {
  options: CompoundOption[];
  placeholderText?: string;
} {
  const options: CompoundOption[] = [];
  let placeholderText: string | undefined;

  const visit = (node: React.ReactNode) => {
    React.Children.forEach(node, (child) => {
      if (!React.isValidElement(child)) return;
      const type = child.type as any;
      if (typeof type === 'function' && type.displayName === undefined && type.name === 'SelectItem') {
        const props = child.props as { value?: string; children?: React.ReactNode; disabled?: boolean };
        if (typeof props.value === 'string') {
          options.push({
            value: props.value,
            label: textOf(props.children) || props.value,
            disabled: props.disabled,
          });
        }
        return;
      }
      if (typeof type === 'function' && type.name === 'SelectValue') {
        const props = child.props as { placeholder?: string };
        if (props.placeholder) placeholderText = props.placeholder;
        return;
      }
      const props = child.props as { children?: React.ReactNode };
      if (props?.children) visit(props.children);
    });
  };

  visit(children);
  return { options, placeholderText };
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

export const Select = Object.assign(SelectRoot, {
  Trigger: SelectTrigger,
  Value: SelectValue,
  Content: SelectContent,
  Item: SelectItem,
});
