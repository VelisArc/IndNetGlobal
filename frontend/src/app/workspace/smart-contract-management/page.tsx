'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api-client';
import { LoadingSkeleton } from '@/components/ui/skeleton';
import { CardDescription } from '@/components/ui/card';

export function SmartContractManagementPage() {
  const [view, setView] = useState<'summary' | 'contracts' | 'deployments' | 'executions' | 'audits'>('summary');

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['scm-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/smart-contract-management/contracts/summary');
      return res.data;
    },
  });

  const { data: contractsData, isLoading: contractsLoading } = useQuery({
    queryKey: ['scm-contracts'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/smart-contract-management/contracts');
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
          <h1 className="text-2xl font-bold text-foreground">Smart Contract Management</h1>
          <p className="text-muted-foreground">Create, deploy, execute, and audit blockchain smart contracts.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setView('summary')} className={view === 'summary' ? 'bg-primary text-primary-foreground' : ''}>Summary</Button>
          <Button onClick={() => setView('contracts')} className={view === 'contracts' ? 'bg-primary text-primary-foreground' : ''}>Contracts</Button>
          <Button onClick={() => setView('deployments')} className={view === 'deployments' ? 'bg-primary text-primary-foreground' : ''}>Deployments</Button>
          <Button onClick={() => setView('executions')} className={view === 'executions' ? 'bg-primary text-primary-foreground' : ''}>Executions</Button>
          <Button onClick={() => setView('audits')} className={view === 'audits' ? 'bg-primary text-primary-foreground' : ''}>Audits</Button>
        </div>
      </div>

      {view === 'summary' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Total Contracts</CardTitle>
              <CardDescription>{summary?.total_contracts || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary?.deployed_contracts || 0}</div>
              <p className="text-sm text-muted-foreground">Deployed Contracts</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Active Contracts</CardTitle>
              <CardDescription>{summary?.active_contracts || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{summary?.active_contracts || 0}</div>
              <p className="text-sm text-muted-foreground">Currently Active</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Failed Contracts</CardTitle>
              <CardDescription>{summary?.failed_contracts || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">{summary?.failed_contracts || 0}</div>
              <p className="text-sm text-muted-foreground">Deployment Failures</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Contract Types</CardTitle>
              <CardDescription>Supply, Escrow, Payment, SLA</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary?.total_contracts || 0}</div>
              <p className="text-sm text-muted-foreground">Managed Contracts</p>
            </CardContent>
          </Card>
        </div>
      )}

      {view === 'contracts' && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Smart Contracts</h2>
          {contractsLoading ? (
            <div className="h-96"><LoadingSkeleton className="h-full w-full" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b">
                    <th className="pb-3 font-medium text-muted-foreground">Contract Code</th>
                    <th className="pb-3 font-medium text-muted-foreground">Name</th>
                    <th className="pb-3 font-medium text-muted-foreground">Type</th>
                    <th className="pb-3 font-medium text-muted-foreground">Language</th>
                    <th className="pb-3 font-medium text-muted-foreground">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(contractsData?.contracts || []).map((c: any) => (
                    <tr key={c.id} className="border-b hover:bg-muted/50">
                      <td className="py-4">{c.contract_code}</td>
                      <td className="py-4">{c.name}</td>
                      <td className="py-4">{c.contract_type}</td>
                      <td className="py-4">{c.language}</td>
                      <td className="py-4"><Badge variant={c.status === 'active' ? 'default' : 'secondary'}>{c.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
