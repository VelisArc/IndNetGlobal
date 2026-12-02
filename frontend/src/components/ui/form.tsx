'use client';

import * as React from 'react';
import { Controller, FormProvider, useFormContext } from 'react-hook-form';
import { cn } from '@/lib/utils';

export interface FormProps extends React.FormHTMLAttributes<HTMLFormElement> {
  children?: React.ReactNode;
  [key: string]: any;
}

export function Form({ className, children, control, handleSubmit, register, formState, setValue, getValues, watch, reset, trigger, clearErrors, setError, setFocus, resetField, unregister, getFieldState, ...props }: FormProps) {
  if (control) {
    const methods = { control, handleSubmit, register, formState, setValue, getValues, watch, reset, trigger, clearErrors, setError, setFocus, resetField, unregister, getFieldState, ...props } as any;
    return <FormProvider {...methods}>{children}</FormProvider>;
  }
  return <form className={className} {...props}>{children}</form>;
}

export interface FormFieldProps {
  name: string;
  control?: any;
  render: (props: { field: any; formState: any }) => React.ReactNode;
}

export function FormField({ name, control: explicitControl, render }: FormFieldProps) {
  const ctx = useFormContext();
  const control = explicitControl ?? ctx?.control;
  const formState = ctx?.formState ?? {};
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <>{render({ field, formState: { ...formState, ...fieldState } })}</>
      )}
    />
  );
}

export interface FormItemProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
}

export function FormItem({ className, ...props }: FormItemProps) {
  return <div className={cn('space-y-2', className)} {...props} />;
}

export interface FormLabelProps extends React.HTMLAttributes<HTMLLabelElement> {
  children?: React.ReactNode;
}

export function FormLabel({ className, ...props }: FormLabelProps) {
  return (
    <label className={cn('text-sm font-medium text-foreground', className)} {...props} />
  );
}

export interface FormControlProps extends React.InputHTMLAttributes<HTMLInputElement> {
  children?: React.ReactNode;
}

export function FormControl({ className, children, ...props }: FormControlProps) {
  if (children !== undefined) {
    return <div className={cn('w-full', className)}>{children}</div>;
  }
  return (
    <input
      className={cn(
        'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export interface FormMessageProps extends React.HTMLAttributes<HTMLParagraphElement> {
  children?: React.ReactNode;
}

export function FormMessage({ className, ...props }: FormMessageProps) {
  return (
    <p className={cn('text-xs font-medium text-destructive', className)} {...props} />
  );
}

/**
 * Standalone form label. `FormLabel` is the react-hook-form aware variant;
 * `Label` is the plain label used by pages that drive their own form state.
 */
export function Label({ children, className = '', ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label className={cn('text-sm font-medium text-foreground', className)} {...props}>
      {children}
    </label>
  );
}
