'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { apiClient } from '@/lib/api-client';
import { LoadingSkeleton } from '@/components/ui/skeleton';
import { CardDescription } from '@/components/ui/card';

export function IotEdgeComputingPage() {
  const [view, setView] = useState<'summary' | 'devices' | 'deployments' | 'telemetry' | 'commands' | 'alerts'>('summary');

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['iot-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/iot-edge-computing/devices/summary');
      return res.data;
    },
  });

  const { data: devicesData, isLoading: devicesLoading } = useQuery({
    queryKey: ['iot-devices'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/iot-edge-computing/devices');
      return res.data;
    },
  });

  const { data: alertsSummary, isLoading: alertsLoading } = useQuery({
    queryKey: ['iot-alerts-summary'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/private/iot-edge-computing/alerts/summary');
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
          <h1 className="text-2xl font-bold text-foreground">IoT Edge Computing</h1>
          <p className="text-muted-foreground">Manage edge devices, deployments, telemetry, commands, and alerts.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setView('summary')} className={view === 'summary' ? 'bg-primary text-primary-foreground' : ''}>Summary</Button>
          <Button onClick={() => setView('devices')} className={view === 'devices' ? 'bg-primary text-primary-foreground' : ''}>Devices</Button>
          <Button onClick={() => setView('deployments')} className={view === 'deployments' ? 'bg-primary text-primary-foreground' : ''}>Deployments</Button>
          <Button onClick={() => setView('telemetry')} className={view === 'telemetry' ? 'bg-primary text-primary-foreground' : ''}>Telemetry</Button>
          <Button onClick={() => setView('commands')} className={view === 'commands' ? 'bg-primary text-primary-foreground' : ''}>Commands</Button>
          <Button onClick={() => setView('alerts')} className={view === 'alerts' ? 'bg-primary text-primary-foreground' : ''}>Alerts</Button>
        </div>
      </div>

      {view === 'summary' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Total Devices</CardTitle>
              <CardDescription>{summary?.total_devices || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{summary?.online_devices || 0}</div>
              <p className="text-sm text-muted-foreground">Online Devices</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Offline Devices</CardTitle>
              <CardDescription>{summary?.offline_devices || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">{summary?.error_devices || 0}</div>
              <p className="text-sm text-muted-foreground">Error Devices</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Open Alerts</CardTitle>
              <CardDescription>{alertsSummary?.open_alerts || 0}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">{alertsSummary?.critical_alerts || 0}</div>
              <p className="text-sm text-muted-foreground">Critical Alerts</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Pending Deployments</CardTitle>
              <CardDescription>Ready to deploy</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">0</div>
              <p className="text-sm text-muted-foreground">Awaiting action</p>
            </CardContent>
          </Card>
        </div>
      )}

      {view === 'devices' && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Edge Devices</h2>
          {devicesLoading ? (
            <div className="h-96"><LoadingSkeleton className="h-full w-full" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b">
                    <th className="pb-3 font-medium text-muted-foreground">Device ID</th>
                    <th className="pb-3 font-medium text-muted-foreground">Name</th>
                    <th className="pb-3 font-medium text-muted-foreground">Type</th>
                    <th className="pb-3 font-medium text-muted-foreground">Status</th>
                    <th className="pb-3 font-medium text-muted-foreground">Connection</th>
                  </tr>
                </thead>
                <tbody>
                  {(devicesData?.devices || []).map((d: any) => (
                    <tr key={d.id} className="border-b hover:bg-muted/50">
                      <td className="py-4">{d.device_id}</td>
                      <td className="py-4">{d.name}</td>
                      <td className="py-4">{d.device_type}</td>
                      <td className="py-4"><Badge variant={d.status === 'active' ? 'default' : 'secondary'}>{d.status}</Badge></td>
                      <td className="py-4">{d.connection_type}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {view === 'alerts' && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Edge Alerts</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Alert Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div><span>Total Alerts:</span> <span className="float-right">{alertsSummary?.total_alerts || 0}</span></div>
                  <div><span>Open Alerts:</span> <span className="float-right">{alertsSummary?.open_alerts || 0}</span></div>
                  <div><span>Critical Alerts:</span> <span className="float-right">{alertsSummary?.critical_alerts || 0}</span></div>
                  <div><span>Acknowledged:</span> <span className="float-right">{alertsSummary?.acknowledged_alerts || 0}</span></div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
