import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const f = (p) => path.join(root, p);
const write = (p, content) => {
  fs.mkdirSync(path.dirname(f(p)), { recursive: true });
  fs.writeFileSync(f(p), content, 'utf8');
};

// ---------------------------------------------------------------- collapsible
write(
  'frontend/src/components/ui/collapsible.tsx',
  `'use client';

import React, { createContext, useContext, useState } from 'react';
import { cn } from '@/lib/utils';

interface CollapsibleContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
}

const CollapsibleContext = createContext<CollapsibleContextValue>({
  open: false,
  setOpen: () => undefined,
});

export function Collapsible({
  open: controlledOpen,
  onOpenChange,
  defaultOpen = false,
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  return (
    <CollapsibleContext.Provider value={{ open, setOpen }}>
      <div className={cn(className)} {...props}>
        {children}
      </div>
    </CollapsibleContext.Provider>
  );
}

export function CollapsibleTrigger({
  asChild,
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { asChild?: boolean }) {
  const { open, setOpen } = useContext(CollapsibleContext);
  if (asChild && React.isValidElement(children)) {
    const child = children as React.ReactElement<any>;
    return React.cloneElement(child, {
      onClick: (event: any) => {
        child.props?.onClick?.(event);
        setOpen(!open);
      },
      'data-state': open ? 'open' : 'closed',
    });
  }
  return (
    <button
      type="button"
      className={cn('flex w-full items-center justify-between text-left', className)}
      onClick={() => setOpen(!open)}
      data-state={open ? 'open' : 'closed'}
      {...props}
    >
      {children}
    </button>
  );
}

export function CollapsibleContent({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { open } = useContext(CollapsibleContext);
  if (!open) return null;
  return (
    <div className={cn(className)} data-state="open" {...props}>
      {children}
    </div>
  );
}
`,
);

// -------------------------------------------------------------------- command
write(
  'frontend/src/components/ui/command.tsx',
  `'use client';

import React from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Command({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex h-full w-full flex-col overflow-hidden rounded-md bg-white text-slate-900', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function CommandInput({
  className,
  value,
  onValueChange,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-slate-200 px-3">
      <Search className="h-4 w-4 shrink-0 text-slate-400" />
      <input
        className={cn('h-10 w-full bg-transparent text-sm outline-none placeholder:text-slate-400', className)}
        value={value}
        onChange={(event) => onValueChange?.(event.target.value)}
        {...props}
      />
    </div>
  );
}

export function CommandList({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('max-h-72 overflow-y-auto p-1', className)} {...props}>
      {children}
    </div>
  );
}

export function CommandEmpty({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('py-6 text-center text-sm text-slate-500', className)} {...props}>
      {children ?? 'No results found.'}
    </div>
  );
}

export function CommandGroup({
  heading,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { heading?: React.ReactNode }) {
  return (
    <div className={cn('overflow-hidden p-1', className)} {...props}>
      {heading ? (
        <div className="px-2 py-1.5 text-xs font-medium text-slate-500">{heading}</div>
      ) : null}
      {children}
    </div>
  );
}

export function CommandItem({
  className,
  onSelect,
  value,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { onSelect?: (value: string) => void; value?: string }) {
  return (
    <div
      role="option"
      tabIndex={0}
      className={cn(
        'relative flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-slate-100 focus:bg-slate-100',
        className,
      )}
      onClick={() => onSelect?.(value ?? '')}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onSelect?.(value ?? '');
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CommandSeparator({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('-mx-1 my-1 h-px bg-slate-200', className)} {...props} />;
}

export function CommandShortcut({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('ml-auto text-xs tracking-widest text-slate-400', className)} {...props} />;
}
`,
);

// --------------------------------------------------------------------- slider
write(
  'frontend/src/components/ui/slider.tsx',
  `'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface SliderProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange'> {
  value?: number[];
  defaultValue?: number[];
  onValueChange?: (value: number[]) => void;
  min?: number;
  max?: number;
  step?: number;
}

export function Slider({
  className,
  value,
  defaultValue,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  disabled,
  ...props
}: SliderProps) {
  const current = value?.[0] ?? defaultValue?.[0] ?? min;
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={current}
      disabled={disabled}
      onChange={(event) => onValueChange?.([Number(event.target.value)])}
      className={cn(
        'h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-blue-600 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export default Slider;
`,
);

// ---------------------------------------------------------------------- chart
write(
  'frontend/src/components/ui/chart.tsx',
  `'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface ChartConfig {
  [key: string]: {
    label?: React.ReactNode;
    color?: string;
    icon?: React.ComponentType<{ className?: string }>;
  };
}

export function ChartContainer({
  config,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { config?: ChartConfig }) {
  return (
    <div className={cn('w-full', className)} data-chart-config={config ? Object.keys(config).join(',') : undefined} {...props}>
      {children}
    </div>
  );
}

export function ChartTooltip({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function ChartTooltipContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('space-y-1', className)} {...props}>
      {children}
    </div>
  );
}

export function ChartLegend({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex flex-wrap items-center gap-3 text-xs text-slate-600', className)} {...props}>
      {children}
    </div>
  );
}

export function ChartLegendContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)} {...props}>
      {children}
    </div>
  );
}
`,
);

// -------------------------------------------------------------- main layout
write(
  'frontend/src/components/layout/main-layout.tsx',
  `'use client';

import React from 'react';

export function MainLayout({
  children,
  className = '',
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return <div className={\`min-h-screen bg-slate-50 \${className}\`}>{children}</div>;
}

export default MainLayout;
`,
);

// ---------------------------------------------------------- dashboard layout
write(
  'frontend/src/components/dashboard-layout.tsx',
  `'use client';

import React from 'react';

export function DashboardLayout({
  children,
  className = '',
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return <div className={\`min-h-screen bg-slate-50 \${className}\`}>{children}</div>;
}

export default DashboardLayout;
`,
);

// -------------------------------------------------------------------- sonner
write(
  'frontend/src/components/sonner.tsx',
  `'use client';

import { toast } from 'sonner';

type SonnerArgs = Parameters<typeof toast>[0];

export const sonner = {
  success: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast.success(message, data),
  error: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast.error(message, data),
  warning: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast.warning(message, data),
  info: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast.info(message, data),
  message: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast(message, data),
  loading: (message: SonnerArgs, data?: Parameters<typeof toast>[1]) => toast.loading(message, data),
  dismiss: (id?: string | number) => toast.dismiss(id),
  promise: toast.promise,
  custom: toast.custom,
};

export default sonner;
`,
);

// ---------------------------------------------------------------- use-toaster
write(
  'frontend/src/components/ui/use-toaster.ts',
  `'use client';

export { useToast } from './toast';
export type { ToastRecord, ToastVariant } from './toast';
`,
);

// ------------------------------------------------------------ useOrganization
write(
  'frontend/src/hooks/useOrganization.ts',
  `'use client';

export { useOrganization, useActiveOrganization } from './use-org-id';
`,
);

// --------------------------------------------------------------- auth-context
write(
  'frontend/src/lib/auth-context.tsx',
  `'use client';

import { useAuthStore } from '@/stores/auth-store';
import type { User } from '@/lib/types';

export interface AuthOrganization {
  id: string;
  name?: string;
}

export interface AuthContextValue {
  user: User | null;
  organization: AuthOrganization | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export function useAuth(): AuthContextValue {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);
  const organization = user?.organization_id
    ? { id: user.organization_id, name: user.organization_name }
    : null;
  return { user, organization, isAuthenticated, isLoading };
}

export function useOrganization(): AuthOrganization | null {
  return useAuth().organization;
}
`,
);

// ---------------------------------------------------------------- ai types
write(
  'frontend/src/lib/ai/types.ts',
  `export type BatchJobStatus =
  | 'pending'
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type BatchJobPriority = 'high' | 'medium' | 'low';

export interface BatchJob {
  id: string;
  organization_id: string;
  job_type: string;
  status: BatchJobStatus;
  priority: BatchJobPriority;
  input_ids: string[];
  total_items: number;
  processed_items: number;
  progress: number;
  created_at: string;
  completed_at?: string;
  error?: string;
}
`,
);

// --------------------------------------------------------- BI dashboard list
write(
  'frontend/src/app/bi/components/BIDashboardList.tsx',
  `'use client';

import React, { useEffect, useState } from 'react';
import { apiGet, apiErrorMessage } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

interface BIDashboard {
  id: string;
  name: string;
  description?: string;
  status?: string;
  widgets?: unknown[];
  view_count?: number;
  updated_at?: string;
}

export function BIDashboardList() {
  const [dashboards, setDashboards] = useState<BIDashboard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiGet<{ data?: BIDashboard[]; items?: BIDashboard[] } | BIDashboard[]>(
      '/api/v1/private/bi/dashboards?limit=10',
    )
      .then((result) => {
        if (cancelled) return;
        const list = Array.isArray(result) ? result : result?.data ?? result?.items ?? [];
        setDashboards(list);
      })
      .catch((err) => {
        if (!cancelled) setError(apiErrorMessage(err, 'Unable to load dashboards'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dashboards</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        ) : error ? (
          <p className="text-sm text-rose-600">{error}</p>
        ) : dashboards.length === 0 ? (
          <p className="text-sm text-slate-500">No dashboards yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {dashboards.map((dashboard) => (
              <li key={dashboard.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{dashboard.name}</p>
                  {dashboard.description ? (
                    <p className="truncate text-xs text-slate-500">{dashboard.description}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs text-slate-400">{dashboard.widgets?.length ?? 0} widgets</span>
                  <Badge variant={dashboard.status === 'inactive' ? 'secondary' : 'success'}>
                    {dashboard.status ?? 'active'}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default BIDashboardList;
`,
);

// ------------------------------------------------------------ BI widget builder
write(
  'frontend/src/app/bi/components/BIWidgetBuilder.tsx',
  `'use client';

import React, { useState } from 'react';
import { apiPost, apiErrorMessage } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Label } from '@/components/ui/label';

const WIDGET_TYPES = ['chart', 'table', 'kpi', 'text', 'gauge', 'heatmap'];

export function BIWidgetBuilder() {
  const [dashboardName, setDashboardName] = useState('');
  const [widgetType, setWidgetType] = useState('chart');
  const [widgetTitle, setWidgetTitle] = useState('');
  const [widgets, setWidgets] = useState<Array<{ id: string; type: string; title: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const addWidget = () => {
    if (!widgetTitle.trim()) return;
    setWidgets((current) => [
      ...current,
      { id: \`widget-\${Date.now()}\`, type: widgetType, title: widgetTitle.trim() },
    ]);
    setWidgetTitle('');
  };

  const saveDashboard = async () => {
    if (!dashboardName.trim() || widgets.length === 0) {
      setMessage('Add a dashboard name and at least one widget.');
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await apiPost('/api/v1/private/bi/dashboards', {
        name: dashboardName.trim(),
        widgets: widgets.map((widget, index) => ({
          id: widget.id,
          type: widget.type,
          title: widget.title,
          position: { x: 0, y: index, w: 6, h: 4 },
        })),
      });
      setMessage('Dashboard saved successfully.');
      setDashboardName('');
      setWidgets([]);
    } catch (err) {
      setMessage(apiErrorMessage(err, 'Unable to save dashboard'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Widget Builder</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="bi-dashboard-name">Dashboard name</Label>
          <Input
            id="bi-dashboard-name"
            value={dashboardName}
            onChange={(event) => setDashboardName(event.target.value)}
            placeholder="Sales overview"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="bi-widget-type">Widget type</Label>
            <Select id="bi-widget-type" value={widgetType} onValueChange={(value) => setWidgetType(String(value))}>
              {WIDGET_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="bi-widget-title">Widget title</Label>
            <Input
              id="bi-widget-title"
              value={widgetTitle}
              onChange={(event) => setWidgetTitle(event.target.value)}
              placeholder="Revenue by region"
              onKeyDown={(event) => {
                if (event.key === 'Enter') addWidget();
              }}
            />
          </div>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addWidget}>
          Add widget
        </Button>
        {widgets.length > 0 ? (
          <ul className="space-y-1 text-sm text-slate-600">
            {widgets.map((widget) => (
              <li key={widget.id} className="flex items-center justify-between rounded border border-slate-100 px-2 py-1">
                <span>{widget.title}</span>
                <span className="text-xs uppercase text-slate-400">{widget.type}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <Button type="button" size="sm" onClick={saveDashboard} disabled={saving}>
          {saving ? 'Saving...' : 'Save dashboard'}
        </Button>
        {message ? <p className="text-xs text-slate-500">{message}</p> : null}
      </CardContent>
    </Card>
  );
}

export default BIWidgetBuilder;
`,
);

// ----------------------------------------------------------------- BI analytics
write(
  'frontend/src/app/bi/components/BIAnalytics.tsx',
  `'use client';

import React, { useEffect, useState } from 'react';
import { apiGet, apiErrorMessage } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

interface AnalyticsCounts {
  dashboards: number;
  reports: number;
  datasets: number;
}

export function BIAnalytics() {
  const [counts, setCounts] = useState<AnalyticsCounts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const listLength = (value: any): number => {
      if (Array.isArray(value)) return value.length;
      if (Array.isArray(value?.data)) return value.data.length;
      if (Array.isArray(value?.items)) return value.items.length;
      if (typeof value?.total === 'number') return value.total;
      return 0;
    };
    Promise.all([
      apiGet('/api/v1/private/bi/dashboards?limit=1').catch(() => null),
      apiGet('/api/v1/private/bi/reports?limit=1').catch(() => null),
      apiGet('/api/v1/private/bi/datasets?limit=1').catch(() => null),
    ])
      .then(([dashboards, reports, datasets]) => {
        if (cancelled) return;
        setCounts({
          dashboards: listLength(dashboards),
          reports: listLength(reports),
          datasets: listLength(datasets),
        });
      })
      .catch((err) => {
        if (!cancelled) setError(apiErrorMessage(err, 'Unable to load analytics'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Analytics</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-5 w-1/2" />
          </div>
        ) : error ? (
          <p className="text-sm text-rose-600">{error}</p>
        ) : (
          <dl className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg bg-slate-50 p-3">
              <dt className="text-xs text-slate-500">Dashboards</dt>
              <dd className="text-xl font-semibold text-slate-900">{counts?.dashboards ?? 0}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <dt className="text-xs text-slate-500">Reports</dt>
              <dd className="text-xl font-semibold text-slate-900">{counts?.reports ?? 0}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <dt className="text-xs text-slate-500">Datasets</dt>
              <dd className="text-xl font-semibold text-slate-900">{counts?.datasets ?? 0}</dd>
            </div>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

export default BIAnalytics;
`,
);

console.log('created missing components');
