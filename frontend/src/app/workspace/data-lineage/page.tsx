'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api-client';
import { LoadingSkeleton } from '@/components/ui/skeleton';
import { CardDescription } from '@/components/ui/card';

export function DataLineagePage() {
  const [view, setView] = useState<'summary' | 'assets' | 'lineage' | 'impacts' | 'catalog'>('summary');

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['dl-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/data-lineage/assets/summary');
      return res.data;
    },
  });

  const { data: assetsData, isLoading: assetsLoading } = useQuery({
    queryKey: ['dl-assets'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/data-lineage/assets');
      return res.data;
    },
  });

  const { data: impactsSummary, isLoading: impactsLoading } = useQuery({
    queryKey: ['dl-impacts-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/data-lineage/impacts/summary');
      return res.data;
    },
  });

  if (summaryLoading) {
    return <div className="p-6"><LoadingSkeleton className="h-96 w-full" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Data Lineage & Impact Analysis</h1>
          <p className="text-muted-foreground">Track data lineage, analyze impact, and manage data catalog.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setView('summary')} className={view === 'summary' ? 'bg-primary text-primary-foreground' : ''}>Summary</Button>
          <Button onClick={() => setView('assets')} className={view === 'assets' ? 'bg-primary text-primary-foreground' : ''}>Data Assets</Button>
          <Button onClick={() => setView('lineage')} className={view === 'lineage' ? 'bg-primary text-primary-foreground' : ''}>Lineage</Button>
          <Button onClick={() => setView('impacts')} className={view === 'impacts' ? 'bg-primary text-primary-foreground' : ''}>Impacts</Button>
          <Button onClick={() => setView('catalog')} className={view === 'catalog' ? 'bg-primary text-primary-foreground' : ''}>Data Catalog</Button>
        </div>
      </div>

      {view === 'summary' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Total Assets</CardTitle>
              <CardDescription>{summary?.total_assets || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary?.active_assets || 0}</div>
              <p className="text-sm text-muted-foreground">Active Assets</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Open Impacts</CardTitle>
              <CardDescription>{impactsSummary?.open_impacts || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">{impactsSummary?.critical_impacts || 0}</div>
              <p className="text-sm text-muted-foreground">Critical Impacts</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Total Tables</CardTitle>
              <CardDescription>{summary?.by_type?.table || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary?.by_type?.table || 0}</div>
              <p className="text-sm text-muted-foreground">Table Assets</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Total Pipelines</CardTitle>
              <CardDescription>{summary?.by_type?.pipeline || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary?.by_type?.pipeline || 0}</div>
              <p className="text-sm text-muted-foreground">Pipeline Assets</p>
            </CardContent>
          </Card>
        </div>
      )}

      {view === 'assets' && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Data Assets</h2>
          {assetsLoading ? (
            <div className="h-96"><LoadingSkeleton className="h-full w-full" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b">
                    <th className="pb-3 font-medium text-muted-foreground">Name</th>
                    <th className="pb-3 font-medium text-muted-foreground">Qualified Name</th>
                    <th className="pb-3 font-medium text-muted-foreground">Type</th>
                    <th className="pb-3 font-medium text-muted-foreground">Status</th>
                    <th className="pb-3 font-medium text-muted-foreground">Sensitivity</th>
                  </tr>
                </thead>
                <tbody>
                  {(assetsData?.assets || []).map((a: any) => (
                    <tr key={a.id} className="border-b hover:bg-muted/50">
                      <td className="py-4">{a.name}</td>
                      <td className="py-4 text-xs text-muted-foreground">{a.qualified_name}</td>
                      <td className="py-4">{a.asset_type}</td>
                      <td className="py-4"><Badge variant={a.status === 'active' ? 'default' : 'secondary'}>{a.status}</Badge></td>
                      <td className="py-4">{a.sensitivity_level}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {view === 'impacts' && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Data Impacts</h2>
          {impactsLoading ? (
            <div className="h-96"><LoadingSkeleton className="h-full w-full" /></div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Impact Summary</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div><span>Total Impacts:</span> <span className="float-right">{impactsSummary?.total_impacts || 0}</span></div>
                    <div><span>Open Impacts:</span> <span className="float-right">{impactsSummary?.open_impacts || 0}</span></div>
                    <div><span>Critical Impacts:</span> <span className="float-right">{impactsSummary?.critical_impacts || 0}</span></div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
