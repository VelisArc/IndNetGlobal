'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/admin-ui';
import { Button } from '@/components/ui/button';
import { apiGet } from '@/lib/api';

export function AdminReadPanel<T>({
  title,
  description,
  endpoint,
  children,
}: {
  title: string;
  description: string;
  endpoint: string;
  children: (data: T) => ReactNode;
}) {
  const [data, setData] = useState<T>();
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    apiGet<T>(endpoint)
      .then((response) => { if (current) setData(response); })
      .catch(() => { if (current) setFailed(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [endpoint, attempt]);

  const refresh = () => {
    setFailed(false);
    setLoading(true);
    setAttempt((value) => value + 1);
  };

  return (
    <div className="space-y-4" aria-busy={loading}>
      <AdminPageHeader
        title={title}
        description={description}
        action={
          <Button variant="outline" size="sm" isLoading={loading} onClick={refresh}
            leftIcon={<RefreshCw className="h-4 w-4" />}>
            {failed ? 'Retry' : 'Refresh'}
          </Button>
        }
      />
      {failed && (
        <p role="alert" className="border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          {data === undefined ? 'Could not load this report.' : 'Refresh failed. Showing the last loaded report.'}
        </p>
      )}
      {data === undefined && loading && (
        <p role="status" className="border border-slate-200 bg-white p-4 text-sm text-slate-600">Loading report…</p>
      )}
      {data !== undefined && children(data)}
    </div>
  );
}
