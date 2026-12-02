'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BarChart3, AlertTriangle, Users, DeviceMobile, Globe, MapPin } from '@/components/icons/lucide-fallback';
import { useQuery } from '@tanstack/react-query';
import { useOrgId } from '@/hooks/useOrgId';
import { apiGet } from '@/lib/api';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';

export function SessionAnalyticsTab() {
  const orgId = useOrgId();
  const [riskFilter, setRiskFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d'>('7d');

  const { data: analytics, isLoading } = useQuery({
    queryKey: ['session-analytics', orgId, riskFilter, dateRange],
    queryFn: async () => {
      const params = new URLSearchParams({
        risk_level: riskFilter === 'all' ? '' : riskFilter,
        date_from: new Date(Date.now() - (dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90) * 24 * 60 * 60 * 1000).toISOString(),
        date_to: new Date().toISOString(),
      });
      return apiGet(
        `/private/advanced-iam/session/analytics?orgId=${encodeURIComponent(orgId || '')}&${params.toString()}`,
      );
    },
    enabled: !!orgId,
    staleTime: 60000,
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold">Session Analytics</h2>
        <div className="flex gap-2">
          <Select value={dateRange} onValueChange={(v) => setDateRange(v as any)}>
            <SelectTrigger className="w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">Last 7 Days</SelectItem>
              <SelectItem value="30d">Last 30 Days</SelectItem>
              <SelectItem value="90d">Last 90 Days</SelectItem>
            </SelectContent>
          </Select>
          <Select value={riskFilter} onValueChange={setRiskFilter}>
            <SelectTrigger className="w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Risk Levels</SelectItem>
              <SelectItem value="low">Low Risk</SelectItem>
              <SelectItem value="medium">Medium Risk</SelectItem>
              <SelectItem value="high">High Risk</SelectItem>
              <SelectItem value="critical">Critical Risk</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4">
        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <MetricCard
            title="Total Sessions"
            value={isLoading ? 0 : analytics?.total_sessions ?? 0}
            icon={Users}
          />
          <MetricCard
            title="Unique Users"
            value={isLoading ? 0 : analytics?.unique_users ?? 0}
            icon={Users}
          />
          <MetricCard
            title="High Risk"
            value={isLoading ? 0 : analytics?.risk_distribution?.high + (analytics?.risk_distribution?.critical ?? 0)}
            icon={AlertTriangle}
            className="text-destructive"
          />
          <MetricCard
            title="Anomalies"
            value={isLoading ? 0 : analytics?.anomalies?.length ?? 0}
            icon={AlertTriangle}
          />
        </div>

        {/* Risk Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Risk Distribution</CardTitle>
            <CardDescription>
              Distribution of user sessions by risk level
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="grid gap-4">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="h-8 bg-gray-200 rounded animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {(['low', 'medium', 'high', 'critical'] as const).map((level) => (
                  <RiskBar
                    key={level}
                    level={level}
                    count={analytics?.risk_distribution?.[level] ?? 0}
                    total={analytics?.total_sessions ?? 1}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Top Devices */}
        <Card>
          <CardHeader>
            <CardTitle>Top Devices</CardTitle>
            <CardDescription>
              Most common devices used to access the system
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="grid gap-2">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex justify-between items-center">
                    <div className="h-4 bg-gray-200 rounded animate-pulse w-32" />
                    <div className="h-4 bg-gray-200 rounded animate-pulse w-16" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid gap-2">
                {analytics?.top_devices?.map((device: any) => (
                  <div key={device.device_type} className="flex justify-between items-center p-2 rounded-md border">
                    <div className="flex items-center gap-2">
                      <DeviceIcon device={device.device_type} />
                      <span className="text-sm">{device.device_type}</span>
                    </div>
                    <Badge variant="outline">{device.count} sessions</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Anomalies */}
        <Card>
          <CardHeader>
            <CardTitle>Detected Anomalies</CardTitle>
            <CardDescription>
              Sessions flagged for unusual activity patterns
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-8">
                <div className="h-4 bg-gray-200 rounded animate-pulse mb-2 w-64" />
                <div className="h-4 bg-gray-200 rounded animate-pulse mb-2 w-48" />
                <div className="h-4 bg-gray-200 rounded animate-pulse w-32" />
              </div>
            ) : analytics?.anomalies?.length ? (
              <div className="space-y-4">
                {analytics.anomalies.slice(0, 10).map((anomaly: any) => (
                  <AnomalyCard key={anomaly.id} anomaly={anomaly} />
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <AlertTriangle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">No anomalies detected</h3>
                <p className="text-muted-foreground">
                  All user sessions appear normal based on current risk models.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MetricCard({
  title,
  value,
  icon: Icon,
  className = '',
}: {
  title: string;
  value: number;
  icon: React.ElementType;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardContent className="p-4">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-muted-foreground" />
          <div>
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold">{value.toLocaleString()}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function RiskBar({
  level,
  count,
  total,
}: {
  level: string;
  count: number;
  total: number;
}) {
  const percentage = Math.round((count / total) * 100);
  const colors = {
    low: 'bg-green-500',
    medium: 'bg-yellow-500',
    high: 'bg-orange-500',
    critical: 'bg-red-500',
  };

  return (
    <div className="flex items-center gap-2">
      <div className="w-24 text-sm font-medium capitalize">{level}</div>
      <div className="flex-1 h-6 bg-gray-200 rounded overflow-hidden">
        <div
          className={`h-full ${colors[level as keyof typeof colors]}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <span className="text-sm font-medium w-12">{count}</span>
    </div>
  );
}

function DeviceIcon({ device }: { device: string }) {
  const iconMap: Record<string, React.ElementType> = {
    'mobile': DeviceMobile,
    'tablet': DeviceMobile,
    'desktop': Globe,
    'browser': Globe,
  };
  const Icon = iconMap[device] || Globe;
  return <Icon className="h-4 w-4" />;
}

function AnomalyCard({ anomaly }: { anomaly: any }) {
  const severityColors = {
    low: 'border-green-500',
    medium: 'border-yellow-500',
    high: 'border-orange-500',
    critical: 'border-red-500',
  };

  return (
    <Card className={`border-l-4 ${severityColors[anomaly.severity as keyof typeof severityColors]}`}>
      <CardHeader className="pb-2">
        <div className="flex justify-between items-start">
          <CardTitle className="text-base">{anomaly.anomaly_type}</CardTitle>
          <Badge
            variant={anomaly.severity === 'critical' ? 'destructive' :
                     anomaly.severity === 'high' ? 'default' :
                     anomaly.severity === 'medium' ? 'warning' : 'outline'}
          >
            {anomaly.severity}
          </Badge>
        </div>
        <CardDescription>
          Score: {anomaly.anomaly_score?.toFixed(2)} | {anomaly.anomaly_score > 0.8 ? 'High' : anomaly.anomaly_score > 0.5 ? 'Medium' : 'Low'} confidence
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="text-sm space-y-1">
          <p><span className="font-medium">User ID:</span> {anomaly.user_id?.slice(0, 8)}...</p>
          <p><span className="font-medium">Session ID:</span> {anomaly.session_id?.slice(0, 8)}...</p>
          {anomaly.ip_address && (
            <p><span className="font-medium">IP:</span> {anomaly.ip_address}</p>
          )}
          {anomaly.browser && (
            <p><span className="font-medium">Browser:</span> {anomaly.browser}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}