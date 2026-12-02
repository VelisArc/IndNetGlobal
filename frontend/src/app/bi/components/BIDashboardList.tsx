'use client';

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
