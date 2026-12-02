'use client';

import { CPMAdvancedPlanningClient } from '@/lib/cpm-advanced-planning';
import { DashboardLayout } from '@/components/dashboard-layout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { useState, useEffect } from 'react';
import { Calendar } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { format, addDays } from 'date-fns';

interface MRPPlan {
  id: string;
  plan_type: string;
  status: string;
  created_at: string;
  total_material_cost: number;
  total_capacity_hours: number;
}

interface ProductionSchedule {
  id: string;
  item_name: string;
  sku: string;
  status: string;
  scheduled_start: string;
  scheduled_end: string;
  planned_quantity: number;
  progress: number;
  priority: string;
}

interface CapacityPlan {
  resource_name: string;
  utilization_rate: number;
  status: string;
  total_cost: number;
}

export default function CPMAdvancedPlanningPage() {
  const [planType, setPlanType] = useState<'material_requirements' | 'capacity_requirements' | 'sales_forecast'>('material_requirements');
  const [horizonMonths, setHorizonMonths] = useState(6);
  const [showCreatePlan, setShowCreatePlan] = useState(false);

  const { data: mrpPlans, isLoading: isLoadingPlans } = useQuery<MRPPlan[]>({
    queryKey: ['cpm-mrp-plans'],
    queryFn: () => CPMAdvancedPlanningClient.listMRPPlans(),
  });

  const { data: schedules, isLoading: isLoadingSchedules } = useQuery<ProductionSchedule[]>({
    queryKey: ['cpm-schedules'],
    queryFn: () => CPMAdvancedPlanningClient.listSchedules(),
  });

  const { data: capacities, isLoading: isLoadingCapacities } = useQuery<CapacityPlan[]>({
    queryKey: ['cpm-capacities'],
    queryFn: () => CPMAdvancedPlanningClient.listCapacities(),
  });

  const handleCreatePlan = async () => {
    try {
      await CPMAdvancedPlanningClient.createMRPPlan({
        plan_type: planType,
        horizon_months: horizonMonths,
      });
      setShowCreatePlan(false);
      // Refresh data
    } catch (error) {
      console.error('Error creating MRP plan:', error);
    }
  };

  const handleRunPlan = async (planId: string) => {
    try {
      await CPMAdvancedPlanningClient.runMRPPlan(planId);
    } catch (error) {
      console.error('Error running MRP plan:', error);
    }
  };

  return (
    <DashboardLayout>
      <div className="container mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-3xl font-bold">CPM Advanced Planning</h1>
          <p className="text-muted-foreground">
            MRP Planning, Production Scheduling, Capacity Planning & Demand Planning
          </p>
        </div>

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Create and manage your planning processes</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-4">
              <Button onClick={() => setShowCreatePlan(true)}>
                Create MRP Plan
              </Button>
              <Button variant="outline">
                Generate Demand Plans from Forecasts
              </Button>
              <Button variant="outline">
                Run Capacity Analysis
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Create MRP Plan Modal */}
        {showCreatePlan && (
          <Card className="fixed inset-4 z-50 overflow-auto">
            <CardHeader>
              <CardTitle>Create MRP Plan</CardTitle>
              <CardDescription>Initiate a new materials requirements planning run</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="planType">Plan Type</Label>
                <Select value={planType} onValueChange={(v) => setPlanType(v as any)}>
                  <SelectTrigger id="planType">
                    <SelectValue placeholder="Select plan type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="material_requirements">Material Requirements</SelectItem>
                    <SelectItem value="capacity_requirements">Capacity Requirements</SelectItem>
                    <SelectItem value="sales_forecast">Sales Forecast</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="horizon">Horizon (Months)</Label>
                <Input
                  id="horizon"
                  type="number"
                  min={1}
                  max={24}
                  value={horizonMonths}
                  onChange={(e) => setHorizonMonths(parseInt(e.target.value) || 6)}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setShowCreatePlan(false)}>
                  Cancel
                </Button>
                <Button onClick={handleCreatePlan}>
                  Create Plan
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* MRP Plans Section */}
        <Card>
          <CardHeader>
            <CardTitle>MRP Plans</CardTitle>
            <CardDescription>Active material requirements planning runs</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingPlans ? (
              <div>Loading plans...</div>
            ) : (
              <DataTable
                columns={[
                  { key: 'plan_type', label: 'Plan Type' },
                  { key: 'status', label: 'Status' },
                  { key: 'total_material_cost', label: 'Material Cost', render: (v) => `$${v.toFixed(2)}` },
                  { key: 'total_capacity_hours', label: 'Capacity Hours' },
                  { key: 'created_at', label: 'Created', render: (v) => format(new Date(v), 'MMM dd, yyyy') },
                  { key: 'actions', label: 'Actions', render: (row: MRPPlan) => (
                    <Button 
                      size="sm" 
                      onClick={() => row.status === 'pending' && handleRunPlan(row.id)}
                      disabled={row.status !== 'pending'}
                    >
                      {row.status === 'completed' ? 'Completed' : 'Run'}
                    </Button>
                  )}
                ]}
                data={mrpPlans || []}
                rowKey="id"
              />
            )}
          </CardContent>
        </Card>

        {/* Production Schedules Section */}
        <Card>
          <CardHeader>
            <CardTitle>Production Schedules</CardTitle>
            <CardDescription>Upcoming and pending production orders</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingSchedules ? (
              <div>Loading schedules...</div>
            ) : (
              <DataTable
                columns={[
                  { key: 'sku', label: 'SKU' },
                  { key: 'item_name', label: 'Item Name' },
                  { key: 'scheduled_start', label: 'Scheduled Start' },
                  { key: 'scheduled_end', label: 'Scheduled End' },
                  { key: 'planned_quantity', label: 'Quantity' },
                  { key: 'priority', label: 'Priority', render: (v) => <Badge>{v}</Badge> },
                  { key: 'progress', label: 'Progress', render: (v) => `${v}%` },
                ]}
                data={schedules || []}
                rowKey="id"
              />
            )}
          </CardContent>
        </Card>

        {/* Capacity Utilization Section */}
        <Card>
          <CardHeader>
            <CardTitle>Capacity Utilization</CardTitle>
            <CardDescription>Resource capacity and bottlenecks</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingCapacities ? (
              <div>Loading capacity data...</div>
            ) : (
              <DataTable
                columns={[
                  { key: 'resource_name', label: 'Resource' },
                  { key: 'utilization_rate', label: 'Utilization %' },
                  { key: 'status', label: 'Status' },
                  { key: 'total_cost', label: 'Cost', render: (v) => `$${v.toFixed(2)}` },
                ]}
                data={(capacities ?? [])
                  .filter((c) => c.utilization_rate > 75)
                  .sort((a, b) => b.utilization_rate - a.utilization_rate)}
                rowKey="resource_name"
              />
            )}
          </CardContent>
        </Card>

        {/* Planning Analytics */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Planning Metrics</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <p className="text-sm text-muted-foreground">Total Scheduled Items</p>
                  <p className="text-2xl font-bold">{(schedules || []).length}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Bottlenecks Identified</p>
                  <p className="text-2xl font-bold">{(capacities || []).filter(c => c.utilization_rate > 85).length}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Pending MRP Plans</p>
                  <p className="text-2xl font-bold">{(mrpPlans || []).filter(p => p.status === 'pending').length}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
}