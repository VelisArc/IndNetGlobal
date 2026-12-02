'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Badge,
  badgeVariants,
} from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api-client';
import { LoadingSkeleton } from '@/components/ui/skeleton';

export function CustomerHealthScoringPage() {
  const [view, setView] = useState<'summary' | 'scores' | 'churn' | 'interventions'>('summary');

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['chs-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/customer-health-scoring/health-scores/summary');
      return res.data;
    },
  });

  const { data: scoresData, isLoading: scoresLoading } = useQuery({
    queryKey: ['chs-scores'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/customer-health-scoring/health-scores');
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
          <h1 className="text-2xl font-bold text-foreground">Customer Health Scoring</h1>
          <p className="text-muted-foreground">Monitor customer health, predict churn, and drive retention.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setView('summary')} className={view === 'summary' ? 'bg-primary text-primary-foreground' : ''}>Summary</Button>
          <Button onClick={() => setView('scores')} className={view === 'scores' ? 'bg-primary text-primary-foreground' : ''}>Health Scores</Button>
          <Button onClick={() => setView('churn')} className={view === 'churn' ? 'bg-primary text-primary-foreground' : ''}>Churn Predictions</Button>
          <Button onClick={() => setView('interventions')} className={view === 'interventions' ? 'bg-primary text-primary-foreground' : ''}>Interventions</Button>
        </div>
      </div>

      {view === 'summary' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Total Customers</CardTitle>
              <CardDescription>{summary?.total_customers || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary?.avg_overall_score || 0}</div>
              <p className="text-sm text-muted-foreground">Average Health Score</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>High Risk</CardTitle>
              <CardDescription>{summary?.high_risk_count || 0} customers</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">{summary?.avg_churn_probability || 0}</div>
              <p className="text-sm text-muted-foreground">Avg Churn Probability</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Advocates</CardTitle>
              <CardDescription>{summary?.advocate_count || 0} customers</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{summary?.advocate_count || 0}</div>
              <p className="text-sm text-muted-description">Advocate Score Band</p>
            </CardContent>
          </Card>
        </div>
      )}

      {view === 'scores' && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Customer Health Scores</h2>
          {scoresLoading ? (
            <div className="h-96"><LoadingSkeleton className="h-full w-full" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b">
                    <th className="pb-3 font-medium text-muted-foreground">Customer</th>
                    <th className="pb-3 font-medium text-muted-foreground">Score</th>
                    <th className="pb-3 font-medium text-muted-foreground">Band</th>
                    <th className="pb-3 font-medium text-muted-foreground">Trend</th>
                    <th className="pb-3 font-medium text-muted-foreground">Churn Risk</th>
                  </tr>
                </thead>
                <tbody>
                  {(scoresData?.scores || []).map((s: any) => (
                    <tr key={s.id} className="border-b hover:bg-muted/50">
                      <td className="py-4">{s.customer_name}</td>
                      <td className="py-4">{s.overall_score}</td>
                      <td className="py-4"><Badge variant={badgeVariants(s.score_band as any)?.variant}>{s.score_band}</Badge></td>
                      <td className="py-4">{s.trend}</td>
                      <td className="py-4">{Math.round((s.churn_probability || 0) * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {view === 'churn' && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Churn Predictions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Churn Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div><span>Total Predictions:</span> <span className="float-right">{summary?.total_predictions || 0}</span></div>
                  <div><span>Avg Churn Probability:</span> <span className="float-right">{summary?.avg_churn_probability || 0}</span></div>
                  <div><span>Total Arr at Risk:</span> <span className="float-right">${summary?.total_arr_at_risk || 0}</span></div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>High Risk Customers</CardTitle>
              </CardHeader>
              <CardContent>
                <ul>
                  {(summary?.high_risk_customers || []).map((c: any) => (
                    <li key={c.customer_id} className="py-2 border-b">
                      {c.customer_name} - {Math.round(c.churn_probability * 100)}%
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {view === 'interventions' && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Health Interventions</h2>
          <Button>Create Intervention</Button>
        </div>
      )}
    </div>
  );
}
