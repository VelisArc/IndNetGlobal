'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api-client';
import { LoadingSkeleton } from '@/components/ui/skeleton';
import { CardDescription } from '@/components/ui/card';

export function FederatedLearningPage() {
  const [view, setView] = useState<'summary' | 'models' | 'rounds' | 'updates' | 'nodes' | 'aggregation'>('summary');

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['fl-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/federated-learning/models/summary');
      return res.data;
    },
  });

  const { data: modelsData, isLoading: modelsLoading } = useQuery({
    queryKey: ['fl-models'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/federated-learning/models');
      return res.data;
    },
  });

  const { data: nodesSummary, isLoading: nodesLoading } = useQuery({
    queryKey: ['fl-nodes-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/federated-learning/nodes/summary');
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
          <h1 className="text-2xl font-bold text-foreground">Federated Learning</h1>
          <p className="text-muted-foreground">Train ML models across distributed nodes with privacy-preserving computation.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setView('summary')} className={view === 'summary' ? 'bg-primary text-primary-foreground' : ''}>Summary</Button>
          <Button onClick={() => setView('models')} className={view === 'models' ? 'bg-primary text-primary-foreground' : ''}>Models</Button>
          <Button onClick={() => setView('rounds')} className={view === 'rounds' ? 'bg-primary text-primary-foreground' : ''}>Training Rounds</Button>
          <Button onClick={() => setView('updates')} className={view === 'updates' ? 'bg-primary text-primary-foreground' : ''}>Model Updates</Button>
          <Button onClick={() => setView('nodes')} className={view === 'nodes' ? 'bg-primary text-primary-foreground' : ''}>Participant Nodes</Button>
          <Button onClick={() => setView('aggregation')} className={view === 'aggregation' ? 'bg-primary text-primary-foreground' : ''}>Aggregation</Button>
        </div>
      </div>

      {view === 'summary' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Total Models</CardTitle>
              <CardDescription>{summary?.total_models || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary?.deployed_models || 0}</div>
              <p className="text-sm text-muted-foreground">Deployed Models</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Active Models</CardTitle>
              <CardDescription>{summary?.active_models || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{summary?.active_models || 0}</div>
              <p className="text-sm text-muted-foreground">Ready or Deployed</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Active Nodes</CardTitle>
              <CardDescription>{nodesSummary?.active_nodes || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{nodesSummary?.active_nodes || 0}</div>
              <p className="text-sm text-muted-foreground">Participant Nodes</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Offline Nodes</CardTitle>
              <CardDescription>{nodesSummary?.offline_nodes || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">{nodesSummary?.offline_nodes || 0}</div>
              <p className="text-sm text-muted-foreground">Offline Nodes</p>
            </CardContent>
          </Card>
        </div>
      )}

      {view === 'models' && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Federated Models</h2>
          {modelsLoading ? (
            <div className="h-96"><LoadingSkeleton className="h-full w-full" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b">
                    <th className="pb-3 font-medium text-muted-foreground">Model Code</th>
                    <th className="pb-3 font-medium text-muted-foreground">Name</th>
                    <th className="pb-3 font-medium text-muted-foreground">Type</th>
                    <th className="pb-3 font-medium text-muted-foreground">Status</th>
                    <th className="pb-3 font-medium text-muted-foreground">Accuracy</th>
                  </tr>
                </thead>
                <tbody>
                  {(modelsData?.models || []).map((m: any) => (
                    <tr key={m.id} className="border-b hover:bg-muted/50">
                      <td className="py-4">{m.model_code}</td>
                      <td className="py-4">{m.name}</td>
                      <td className="py-4">{m.model_type}</td>
                      <td className="py-4"><Badge variant={m.status === 'deployed' ? 'default' : 'secondary'}>{m.status}</Badge></td>
                      <td className="py-4">{m.accuracy?.toFixed(2) || '0.00'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {view === 'nodes' && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Participant Nodes</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Node Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div><span>Total Nodes:</span> <span className="float-right">{nodesSummary?.total_nodes || 0}</span></div>
                  <div><span>Active Nodes:</span> <span className="float-right">{nodesSummary?.active_nodes || 0}</span></div>
                  <div><span>Offline Nodes:</span> <span className="float-right">{nodesSummary?.offline_nodes || 0}</span></div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
