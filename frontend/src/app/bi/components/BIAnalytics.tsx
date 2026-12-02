'use client';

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
