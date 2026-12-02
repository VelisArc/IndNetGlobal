'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { WorkflowBuilder } from '@/components/automation/WorkflowBuilder';
import { WORKFLOW_TEMPLATES, getAllCategories } from '@/lib/automation/engine';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Plus,
  Search,
  Filter,
  Play,
  Pause,
  Settings,
  Zap,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  HelpCircle,
  Download,
  Upload,
  GitBranch,
  ArrowRight,
  GripVertical,
  PanelsTopLeft,
  Layers,
  Link2,
  Code,
  Database,
  Mail,
  Bell,
  UserCheck,
  Timer,
  Split,
  Merge,
  Diamond,
  Circle,
  Square,
  Zap as ZapIcon,
  BarChart3,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  Activity,
  TrendingUp,
  TrendingDown,
  Star,
  Eye,
} from '@/components/icons/lucide-fallback';
import { format } from 'date-fns';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell } from 'recharts';
import { Toaster, toast } from 'sonner';
import { automationApi, workflowEngineApi } from '@/lib/automation';
import { apiErrorMessage } from '@/lib/api';

export default function AutomationPage() {
  const [activeTab, setActiveTab] = useState<'builder' | 'templates' | 'executions' | 'analytics'>('builder');
  const [searchQuery, setSearchQuery] = useState('');

  const [executions, setExecutions] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ruleSummary, runPage, definitions] = await Promise.all([
        automationApi.summary(),
        workflowEngineApi.listExecutions({ limit: '20' }),
        workflowEngineApi.listDefinitions({ limit: '50' }),
      ]);
      setExecutions(runPage?.items ?? []);
      setAnalytics({
        totalWorkflows: Array.isArray(definitions?.items) ? definitions.items.length : 0,
        activeWorkflows: Array.isArray(definitions?.items)
          ? definitions.items.filter((d: any) => d.status === 'active' || d.is_active).length
          : 0,
        totalExecutions: ruleSummary?.totalExecutions ?? 0,
        successfulExecutions: ruleSummary?.successfulExecutions ?? 0,
        failedExecutions: ruleSummary?.failedExecutions ?? 0,
        avgExecutionTime: ruleSummary?.avgExecutionTime ?? 0,
        executionsTrend: ruleSummary?.executionsTrend ?? [],
        topWorkflows: ruleSummary?.topWorkflows ?? [],
        categoryDistribution: ruleSummary?.categoryDistribution ?? [],
      });
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load automation data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSave = async (workflow: any) => {
    try {
      if (workflow?.id) {
        await workflowEngineApi.updateDefinition(workflow.id, workflow);
      } else {
        await workflowEngineApi.createDefinition(workflow);
      }
      toast.success(`Workflow "${workflow.name}" saved`);
      await load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to save workflow'));
    }
  };

  const handleDeploy = async (workflow: any) => {
    try {
      const id = workflow?.id ?? workflow?.workflowId;
      if (id) await workflowEngineApi.setDefinitionStatus(id, { status: 'active' });
      toast.success(`Workflow "${workflow.name}" deployed`);
      await load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to deploy workflow'));
    }
  };

  const handleTest = async (workflow: any) => {
    try {
      const id = workflow?.id ?? workflow?.workflowId;
      if (id) await workflowEngineApi.executeDefinition(id, { triggered_by: 'test' });
      toast.success('Test execution started');
      await load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to start test execution'));
    }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Workflow Automation</h2>
          <p className="mt-1 text-sm text-slate-500">Design, deploy, and monitor automated workflows across procurement, operations, and supply chain.</p>
        </div>
        <div className="flex items-center gap-2">
          <Input placeholder="Search workflows..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-64 text-sm" leftIcon={<Search className="h-4 w-4" />} />
          <Button variant="outline" size="sm" leftIcon={<Plus className="h-4 w-4" />}>New Workflow</Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="builder">Builder</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="executions">Executions</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="builder" className="h-[70vh]">
          <WorkflowBuilder
            onSave={handleSave}
            onDeploy={handleDeploy}
            onTest={handleTest}
          />
        </TabsContent>

        <TabsContent value="templates" className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Workflow Templates</h3>
            <div className="flex items-center gap-2">
              <Input placeholder="Search templates..." className="w-64 text-sm" leftIcon={<Search className="h-4 w-4" />} />
              <Select className="w-40">
                <SelectTrigger className="text-sm"><SelectValue placeholder="All categories" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  {getAllCategories().map(cat => <SelectItem key={cat} value={cat}>{cat}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {WORKFLOW_TEMPLATES.map((template) => (
              <Card key={template.id} className="p-5 hover:border-slate-400 transition-colors">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-lg bg-purple-100 flex items-center justify-center">
                      <ZapIcon className="h-6 w-6 text-purple-600" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-900">{template.name}</h4>
                      <p className="text-sm text-slate-500">{template.description}</p>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-xs">{template.category}</Badge>
                </div>
                <div className="flex flex-wrap gap-1 mb-3">
                  {template.tags.map((tag) => <Badge key={tag} variant="outline" className="text-[9px]">{tag}</Badge>)}
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-3">
                  <span>{template.usageCount.toLocaleString()} uses</span>
                  <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-yellow-400 text-yellow-400" /> {template.rating}</span>
                  {template.isOfficial && <Badge variant="default" className="text-[9px]">Official</Badge>}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1" leftIcon={<Plus className="h-3.5 w-3.5" />}>Use Template</Button>
                  <Button variant="ghost" size="sm" leftIcon={<Eye className="h-3.5 w-3.5" />}>Preview</Button>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="executions" className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Workflow Executions</h3>
            <Select className="w-48">
              <SelectTrigger className="text-sm"><SelectValue placeholder="All statuses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="running">Running</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="waiting_approval">Waiting Approval</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="pb-2 font-semibold">Workflow</th>
                  <th className="pb-2 font-semibold">Status</th>
                  <th className="pb-2 font-semibold">Started</th>
                  <th className="pb-2 font-semibold">Duration</th>
                  <th className="pb-2 font-semibold">Trigger</th>
                  <th className="pb-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {executions.map((exec) => (
                  <tr key={exec.id} className="border-b border-slate-100">
                    <td className="py-3 font-medium">{exec.workflowName}</td>
                    <td className="py-3">
                      <Badge variant={
                        exec.status === 'completed' ? 'success' :
                        exec.status === 'running' ? 'default' :
                        exec.status === 'waiting_approval' ? 'warning' : 'destructive'
                      } className="text-xs capitalize">{exec.status.replace('_', ' ')}</Badge>
                    </td>
                    <td className="py-3 text-slate-500">{format(exec.startedAt, 'MMM d, HH:mm')}</td>
                    <td className="py-3 text-slate-500">{exec.duration ? `${(exec.duration / 1000).toFixed(1)}s` : '-'}</td>
                    <td className="py-3 text-slate-500">{exec.triggerData.poNumber || exec.triggerData.supplierId || exec.triggerData.contractsChecked ? `${exec.triggerData.itemsChecked || exec.triggerData.contractsChecked} items` : 'Manual'}</td>
                    <td className="py-3">
                      <Button variant="ghost" size="icon" className="h-7 w-7"><Eye className="h-3.5 w-3.5" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Workflows</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{analytics.totalWorkflows}</p>
                </div>
                <ZapIcon className="h-10 w-10 text-purple-500" />
              </div>
            </Card>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Active Workflows</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{analytics.activeWorkflows}</p>
                </div>
                <Activity className="h-10 w-10 text-emerald-500" />
              </div>
            </Card>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Executions</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{analytics.totalExecutions.toLocaleString()}</p>
                </div>
                <Play className="h-10 w-10 text-blue-500" />
              </div>
            </Card>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Success Rate</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{(analytics.totalExecutions > 0
                  ? ((analytics.successfulExecutions / analytics.totalExecutions) * 100).toFixed(1)
                  : '0.0')}%</p>
                </div>
                <CheckCircle className="h-10 w-10 text-emerald-500" />
              </div>
            </Card>
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Avg Duration</p>
                  <p className="text-3xl font-black text-slate-900 mt-1">{analytics.avgExecutionTime}s</p>
                </div>
                <Timer className="h-10 w-10 text-amber-500" />
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><LineChartIcon className="h-4 w-4" /> Execution Trend</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analytics.executionsTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} tickLine={false} />
                      <YAxis tick={{ fontSize: 11 }} tickLine={false} />
                      <Tooltip />
                      <Line type="monotone" dataKey="executions" stroke="#0f172a" strokeWidth={2} name="Total" />
                      <Line type="monotone" dataKey="success" stroke="#059669" strokeWidth={2} name="Success" />
                      <Line type="monotone" dataKey="failed" stroke="#dc2626" strokeWidth={2} name="Failed" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><PieChartIcon className="h-4 w-4" /> Category Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={analytics.categoryDistribution} cx="50%" cy="50%" innerRadius={60} outerRadius={100} dataKey="count" label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}>
                        {analytics.categoryDistribution.map((_: any, index: number) => <Cell key={index} fill={['#0f172a', '#2563eb', '#059669', '#d97706', '#dc2626'][index % 5]} />)}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Top Workflows by Execution</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {analytics.topWorkflows.map((wf: any, i: number) => (
                  <div key={wf.name} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
                    <div className="flex items-center gap-3">
                      <span className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-900">{i + 1}</span>
                      <div>
                        <p className="font-medium text-slate-900">{wf.name}</p>
                        <p className="text-sm text-slate-500">{wf.executions.toLocaleString()} executions</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-emerald-600">{wf.successRate}%</p>
                      <p className="text-xs text-slate-500">Success Rate</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}