'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Calendar, Factory, BarChart3, AlertTriangle } from '@/components/icons/lucide-fallback';
import { useOrganization } from '@/hooks/use-org-id';
import { advancedPlanningAPI } from '@/lib/api-client/advanced-planning-api';
import { cn } from '@/lib/utils';

interface PlanningMetric {
  title: string;
  value: string | number;
  change?: string;
  icon: React.ElementType;
  description: string;
}

export function CPMPlanningDashboard() {
  const { orgId } = useOrganization();
  const [metrics, setMetrics] = useState<PlanningMetric[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) return;
    
    const loadMetrics = async () => {
      setLoading(true);
      try {
        const analytics = await advancedPlanningAPI.getPlanningAnalytics(orgId, 3);
        
        const newMetrics: PlanningMetric[] = [
          {
            title: 'Active Schedules',
            value: analytics.schedules.reduce((sum, s) => sum + s.count, 0),
            icon: Factory,
            description: 'Production schedules in the next 90 days'
          },
          {
            title: 'Overall Utilization',
            value: `${analytics.utilization.reduce((sum, u) => sum + u.avg_utilization, 0) / analytics.utilization.length | 0}%`,
            icon: BarChart3,
            description: 'Average machine utilization'
          },
          {
            title: 'Bottlenecks Identified',
            value: analytics.bottlenecks.length,
            icon: AlertTriangle,
            description: 'Resources at 75%+ capacity'
          },
          {
            title: 'Forecast Accuracy',
            value: analytics.forecastAccuracy 
              ? `${(100 - analytics.forecastAccuracy.mape).toFixed(1)}%`
              : 'N/A',
            icon: Calendar,
            description: 'Mean Absolute Percentage Error'
          }
        ];
        
        setMetrics(newMetrics);
      } catch (error) {
        console.error('Failed to load planning metrics:', error);
      } finally {
        setLoading(false);
      }
    };
    
    loadMetrics();
  }, [orgId]);

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Loading...</CardTitle>
              <div className="h-4 w-4 animate-pulse bg-muted rounded-full" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">—</div>
              <p className="text-xs text-muted-foreground">Loading...</p>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric) => (
          <Card key={metric.title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{metric.title}</CardTitle>
              <metric.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{metric.value}</div>
              <p className="text-xs text-muted-foreground">{metric.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-7">
        <Card className="md:col-span-4">
          <CardHeader>
            <CardTitle>Capacity Utilization</CardTitle>
            <CardDescription>Resource utilization rates over last 3 months</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[200px] w-full flex items-center justify-center">
              <div className="text-center text-muted-foreground">
                Utilization chart would render here
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-3">
          <CardHeader>
            <CardTitle>Bottleneck Resources</CardTitle>
            <CardDescription>Resources requiring attention</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {metrics.find(m => m.title === 'Bottlenecks Identified')?.value === 0 ? (
                <p className="text-center text-muted-foreground py-4">
                  No bottlenecks detected
                </p>
              ) : (
                <div className="space-y-3">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="flex items-center">
                      <div className="space-y-1 flex-1">
                        <p className="text-sm font-medium">Machine {100 + i}</p>
                        <p className="text-xs text-muted-foreground">
                          Resource #{100 + i} • Critical utilization
                        </p>
                      </div>
                      <Badge variant="destructive">Critical</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Badge({ variant = 'default', children }: { variant?: 'default' | 'destructive' | 'outline'; children: React.ReactNode }) {
  const variants = {
    default: 'bg-primary text-primary-foreground',
    destructive: 'bg-destructive text-destructive-foreground',
    outline: 'border border-input bg-background text-foreground',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors',
        variants[variant]
      )}
    >
      {children}
    </span>
  );
}