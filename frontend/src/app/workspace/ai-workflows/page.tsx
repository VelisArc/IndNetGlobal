'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import {
  Wand2, RefreshCw, Plus, Search, Filter, ChevronDown, ChevronUp,
  MoreHorizontal, Settings, Play, Pause, RotateCcw, Trash2, Edit, Eye,
  Download, Upload, Cloud, Server, Zap, Shield, Link, Unlink, Wrench,
  Monitor, Activity, Loader2, CheckCircle, AlertCircle, XCircle, Clock,
  FileCheck, FileX, FileQuestion, Search as SearchIcon, Zap as ZapIcon,
  Brain, Cpu, Layers, Box, Check, X, AlertTriangle, Info, BarChart,
  ChevronRight, ChevronLeft, Expand, Minimize, Copy, Clipboard,
  TrendingUp, TrendingDown, Globe, Factory, Wind, Sun,
  Recycle, TreePine, Droplets, Leaf as Co2, Award, Target, Flag, Calendar,
  Users, Package, DollarSign, Shield as ShieldIcon, Zap as ZapIcon2,
  GitBranch, Repeat, Timer, MousePointer, Keyboard, Smartphone,
  Laptop, Database, Cloud as CloudIcon, Globe as GlobeIcon,
  Mail, MessageSquare, Bell, AlertTriangle as AlertIcon,
  CheckCircle2, XCircle as XCircle2, MinusCircle, PlusCircle, ArrowRight,
  ArrowLeft, ArrowUp, ArrowDown, GripVertical, Layers as LayersIcon
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface Workflow {
  id: string;
  name: string;
  description?: string;
  type: 'procurement' | 'inventory' | 'supplier_onboarding' | 'contract_management' | 'invoice_processing' | 'approval' | 'notification' | 'data_sync' | 'custom';
  status: 'draft' | 'active' | 'paused' | 'archived' | 'error';
  trigger: WorkflowTrigger;
  steps: WorkflowStep[];
  variables?: Record<string, any>;
  execution_count: number;
  success_count: number;
  failure_count: number;
  last_executed_at?: string;
  next_scheduled_at?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface WorkflowTrigger {
  type: 'manual' | 'schedule' | 'webhook' | 'event' | 'api';
  config: Record<string, any>;
}

interface WorkflowStep {
  id: string;
  name: string;
  type: 'action' | 'condition' | 'loop' | 'parallel' | 'delay' | 'approval' | 'notification' | 'data_transform' | 'api_call' | 'webhook' | 'script';
  config: Record<string, any>;
  next_steps: string[];
  error_handling?: 'stop' | 'continue' | 'retry' | 'fallback';
  retry_config?: { max_retries: number; delay_ms: number };
}

interface WorkflowExecution {
  id: string;
  workflow_id: string;
  workflow_name: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  triggered_by: 'manual' | 'schedule' | 'webhook' | 'event' | 'api';
  started_at: string;
  completed_at?: string;
  steps_completed: number;
  total_steps: number;
  current_step?: string;
  error_message?: string;
  input_data: Record<string, any>;
  output_data?: Record<string, any>;
}

interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  workflow: Partial<Workflow>;
  tags: string[];
  usage_count: number;
}

interface WorkflowAssistantOption {
  id: string;
  name: string;
}

const typeColors = {
  procurement: 'bg-blue-100 text-blue-700',
  inventory: 'bg-emerald-100 text-emerald-700',
  supplier_onboarding: 'bg-purple-100 text-purple-700',
  contract_management: 'bg-amber-100 text-amber-700',
  invoice_processing: 'bg-orange-100 text-orange-700',
  approval: 'bg-violet-100 text-violet-700',
  notification: 'bg-pink-100 text-pink-700',
  data_sync: 'bg-cyan-100 text-cyan-700',
  custom: 'bg-slate-100 text-slate-700',
};

const statusColors = {
  draft: 'bg-slate-100 text-slate-700',
  active: 'bg-emerald-100 text-emerald-700',
  paused: 'bg-amber-100 text-amber-700',
  archived: 'bg-slate-100 text-slate-500',
  error: 'bg-red-100 text-red-700',
};

const triggerIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  manual: MousePointer,
  schedule: Timer,
  webhook: GlobeIcon,
  event: Bell,
  api: Database,
};

const stepTypeIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  action: Zap,
  condition: GitBranch,
  loop: Repeat,
  parallel: LayersIcon,
  delay: Timer,
  approval: CheckCircle2,
  notification: Bell,
  data_transform: Wrench,
  api_call: CloudIcon,
  webhook: GlobeIcon,
  script: Terminal,
};

import { Terminal } from 'lucide-react';

const executionStatusColors = {
  pending: 'bg-slate-100 text-slate-700',
  running: 'bg-blue-100 text-blue-700',
  completed: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
  cancelled: 'bg-slate-100 text-slate-500',
};

function normalizeWorkflowCategory(category: string): Workflow['type'] {
  const mapping: Record<string, Workflow['type']> = {
    procurement: 'procurement',
    inventory: 'inventory',
    supplier_management: 'supplier_onboarding',
    quote_processing: 'procurement',
    order_management: 'procurement',
    shipment_tracking: 'data_sync',
    payment_processing: 'invoice_processing',
    compliance: 'contract_management',
    reporting: 'data_sync',
    notification: 'notification',
    data_sync: 'data_sync',
    approval: 'approval',
    custom: 'custom',
  };
  return mapping[category] || 'custom';
}

function normalizeTriggerType(trigger: string): string {
  const mapping: Record<string, string> = {
    schedule: 'scheduled',
    scheduled: 'scheduled',
    event: 'event_driven',
    event_driven: 'event_driven',
  };
  return mapping[trigger] || trigger || 'manual';
}

function normalizeWorkflow(raw: any): Workflow {
  const triggerType = raw.trigger_type || raw.trigger?.type || 'manual';
  const steps = Array.isArray(raw.steps) && raw.steps.length
    ? raw.steps
    : Array.isArray(raw.definition?.steps) ? raw.definition.steps : [];
  return {
    id: raw.id,
    name: raw.name || 'Untitled workflow',
    description: raw.description || '',
    type: normalizeWorkflowCategory(raw.category || raw.type || 'custom'),
    status: raw.status === 'failed' ? 'error' : raw.status === 'completed' ? 'archived' : raw.status || 'draft',
    trigger: {
      type: triggerType === 'scheduled' ? 'schedule' : triggerType === 'event_driven' ? 'event' : triggerType,
      config: raw.trigger_config || raw.trigger?.config || {},
    },
    steps: steps.map((step: any, index: number) => ({
      id: step.id || step.step_id || `step-${index + 1}`,
      name: step.name || `Step ${index + 1}`,
      type: step.type || step.step_type || 'action',
      config: step.config || {},
      next_steps: step.next_steps || step.depends_on || [],
      error_handling: step.error_handling || 'stop',
    })),
    execution_count: Number(raw.execution_count) || 0,
    success_count: Number(raw.success_count) || 0,
    failure_count: Number(raw.failure_count) || 0,
    last_executed_at: raw.last_executed_at || undefined,
    next_scheduled_at: raw.next_scheduled_at || undefined,
    created_by: raw.created_by || '',
    created_at: raw.created_at || new Date().toISOString(),
    updated_at: raw.updated_at || raw.created_at || new Date().toISOString(),
  };
}

function normalizeWorkflowTemplate(raw: any): WorkflowTemplate {
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description || '',
    category: normalizeWorkflowCategory(raw.category || 'custom'),
    workflow: {
      name: raw.name,
      description: raw.description,
      type: normalizeWorkflowCategory(raw.category || 'custom'),
      trigger: raw.triggers?.[0] || { type: 'manual', config: {} },
      steps: raw.steps || [],
    },
    tags: raw.tags || [],
    usage_count: Number(raw.usage_count) || 0,
  };
}

export default function AIWorkflowsPage() {
  const [activeTab, setActiveTab] = useState<'workflows' | 'templates' | 'executions' | 'builder'>('workflows');
  const [loading, setLoading] = useState(false);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [templates, setTemplates] = useState<WorkflowTemplate[]>([]);
  const [executions, setExecutions] = useState<WorkflowExecution[]>([]);
  const [assistants, setAssistants] = useState<WorkflowAssistantOption[]>([]);
  const [selectedWorkflow, setSelectedWorkflow] = useState<Workflow | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<WorkflowTemplate | null>(null);
  const [selectedExecution, setSelectedExecution] = useState<WorkflowExecution | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({ type: '', status: '' });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createType, setCreateType] = useState<'workflow' | 'template'>('workflow');
  const [builderWorkflow, setBuilderWorkflow] = useState<Partial<Workflow> | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [workflowsRes, templatesRes, executionsRes, assistantsRes] = await Promise.allSettled([
        apiGet('/private/ai-assistant/workflows?limit=100'),
        apiGet('/private/ai-ml/workflow/templates?organization_id=current'),
        apiGet('/private/ai-assistant/workflow-executions?limit=100'),
        apiGet('/private/ai-assistant/assistants'),
      ]);

      if (workflowsRes.status === 'fulfilled') setWorkflows((workflowsRes.value.items || []).map(normalizeWorkflow));
      if (templatesRes.status === 'fulfilled') setTemplates((Array.isArray(templatesRes.value) ? templatesRes.value : templatesRes.value.items || []).map(normalizeWorkflowTemplate));
      if (executionsRes.status === 'fulfilled') setExecutions(executionsRes.value.items || []);
      if (assistantsRes.status === 'fulfilled') setAssistants((Array.isArray(assistantsRes.value) ? assistantsRes.value : []).map((assistant: any) => ({ id: assistant.id, name: assistant.name })));
    } catch (error) {
      console.error('Failed to load workflow data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (data: any) => {
    try {
      if (!data.assistant_id) throw new Error('Select an AI assistant for this workflow');
      const { type, trigger_type, ...workflowData } = data;
      let triggerConfig: Record<string, any> = {};
      if (typeof workflowData.trigger_config === 'string' && workflowData.trigger_config.trim()) {
        triggerConfig = JSON.parse(workflowData.trigger_config);
      } else if (workflowData.trigger_config && typeof workflowData.trigger_config === 'object') {
        triggerConfig = workflowData.trigger_config;
      }
      await apiPost('/private/ai-assistant/workflows', {
        ...workflowData,
        category: type,
        trigger_type: normalizeTriggerType(trigger_type),
        trigger_config: triggerConfig,
        definition: { steps: [], ...(workflowData.definition || {}) },
      });
      setShowCreateModal(false);
      loadData();
    } catch (error) {
      console.error('Failed to create:', error);
      alert('Failed to create. Please try again.');
    }
  };

  const handleExecute = async (workflowId: string, inputData: Record<string, any> = {}) => {
    try {
      await apiPost(`/private/ai-assistant/workflows/${workflowId}/execute`, { input: inputData });
      loadData();
    } catch (error) {
      console.error('Failed to execute workflow:', error);
    }
  };

  const handleUpdateStatus = async (workflowId: string, status: Workflow['status']) => {
    try {
      await apiPut(`/private/ai-assistant/workflows/${workflowId}`, { status });
      loadData();
    } catch (error) {
      console.error('Failed to update status:', error);
    }
  };

  const handleUseTemplate = async (template: WorkflowTemplate) => {
    if (assistants.length === 0) {
      alert('Create an AI assistant before using workflow templates.');
      return;
    }
    try {
      const templateWorkflow = template.workflow || {};
      await apiPost('/private/ai-assistant/workflows', {
        assistant_id: assistants[0].id,
        name: `${template.name} copy`,
        description: template.description,
        category: normalizeWorkflowCategory(template.category),
        trigger_type: normalizeTriggerType(templateWorkflow.trigger?.type || 'manual'),
        trigger_config: templateWorkflow.trigger?.config || {},
        definition: { steps: templateWorkflow.steps || [], variables: templateWorkflow.variables || {} },
      });
      setSelectedTemplate(null);
      await loadData();
    } catch (error) {
      console.error('Failed to create workflow from template:', error);
      alert('Failed to create workflow from template. Please try again.');
    }
  };

  const handleSaveBuilder = async (workflow: Partial<Workflow>) => {
    if (assistants.length === 0) {
      alert('Create an AI assistant before saving a workflow.');
      return;
    }
    try {
      const categoryByType: Record<string, string> = {
        supplier_onboarding: 'supplier_management',
        contract_management: 'compliance',
        invoice_processing: 'payment_processing',
      };
      await apiPost('/private/ai-assistant/workflows', {
        assistant_id: assistants[0].id,
        name: workflow.name || 'Untitled workflow',
        description: workflow.description || '',
        category: categoryByType[workflow.type || ''] || workflow.type || 'custom',
        trigger_type: normalizeTriggerType(workflow.trigger?.type || 'manual'),
        trigger_config: workflow.trigger?.config || {},
        definition: { steps: workflow.steps || [] },
      });
      await loadData();
      setActiveTab('workflows');
      setBuilderWorkflow(null);
    } catch (error) {
      console.error('Failed to save workflow:', error);
      alert('Failed to save workflow. Please check the workflow details and try again.');
    }
  };

  const filteredWorkflows = workflows.filter(w =>
    w.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    w.description?.toLowerCase().includes(searchQuery.toLowerCase())
  ).filter(w => {
    if (filters.type && w.type !== filters.type) return false;
    if (filters.status && w.status !== filters.status) return false;
    return true;
  });

  const workflowTypes = [...new Set(workflows.map(w => w.type))];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Workflow Builder</h1>
          <p className="text-slate-500">Create, manage & automate business workflows with AI</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => loadData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => {
            setCreateType('workflow');
            setShowCreateModal(true);
          }}>
            <Plus className="h-4 w-4 mr-2" /> New Workflow
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-2 md:grid-cols-4">
          <TabsTrigger value="workflows"><Wand2 className="h-4 w-4 mr-2" />Workflows</TabsTrigger>
          <TabsTrigger value="templates"><Layers className="h-4 w-4 mr-2" />Templates</TabsTrigger>
          <TabsTrigger value="executions"><Activity className="h-4 w-4 mr-2" />Executions</TabsTrigger>
          <TabsTrigger value="builder"><Wrench className="h-4 w-4 mr-2" />Builder</TabsTrigger>
        </TabsList>

        {/* Workflows Tab */}
        <TabsContent value="workflows" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Workflows ({filteredWorkflows.length})</CardTitle>
              <div className="flex items-center gap-2">
                <Select value={filters.type} onValueChange={v => setFilters({...filters, type: v})}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="All Types" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Types</SelectItem>
                    {workflowTypes.map(t => <SelectItem key={t} value={t}>{t.replace('_', ' ').toUpperCase()}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filters.status} onValueChange={v => setFilters({...filters, status: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Status</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="paused">Paused</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                    <SelectItem value="error">Error</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Search workflows..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Workflow</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Trigger</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Steps</TableHead>
                      <TableHead>Executions</TableHead>
                      <TableHead>Success Rate</TableHead>
                      <TableHead>Last Run</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredWorkflows.map(workflow => {
                      const successRate = workflow.execution_count > 0
                        ? ((workflow.success_count / workflow.execution_count) * 100).toFixed(1)
                        : 'N/A';
                      const TriggerIcon = triggerIcons[workflow.trigger.type] || MousePointer;
                      return (
                        <TableRow key={workflow.id} onClick={() => setSelectedWorkflow(workflow)} className="cursor-pointer hover:bg-slate-50">
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100">
                                <Wand2 className="h-4 w-4 text-violet-600" />
                              </div>
                              <div>
                                <p>{workflow.name}</p>
                                <p className="text-xs text-slate-500">{workflow.description?.slice(0, 50) || 'No description'}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell><Badge className={cn(typeColors[workflow.type])}>{workflow.type.replace('_', ' ')}</Badge></TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <TriggerIcon className="h-3 w-3 text-slate-400" />
                              <span className="text-sm capitalize">{workflow.trigger.type}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge className={cn(statusColors[workflow.status])}>
                              {workflow.status === 'active' && <Play className="h-3 w-3 mr-1" />}
                              {workflow.status === 'paused' && <Pause className="h-3 w-3 mr-1" />}
                              {workflow.status === 'error' && <AlertCircle className="h-3 w-3 mr-1" />}
                              {workflow.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{workflow.steps.length}</TableCell>
                          <TableCell>{workflow.execution_count}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-emerald-500" style={{ width: `${successRate !== 'N/A' ? successRate : 0}%` }} />
                              </div>
                              <span className="text-sm font-mono">{successRate}%</span>
                            </div>
                          </TableCell>
                          <TableCell>{workflow.last_executed_at ? format(new Date(workflow.last_executed_at), 'MMM dd, HH:mm') : 'Never'}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedWorkflow(workflow); }}><Eye className="h-4 w-4" /></Button>
                              {workflow.status === 'active' && (
                                <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleUpdateStatus(workflow.id, 'paused'); }}><Pause className="h-4 w-4" /></Button>
                              )}
                              {workflow.status === 'paused' && (
                                <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleUpdateStatus(workflow.id, 'active'); }}><Play className="h-4 w-4" /></Button>
                              )}
                              {workflow.status === 'draft' && (
                                <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleUpdateStatus(workflow.id, 'active'); }}><CheckCircle className="h-4 w-4 text-emerald-600" /></Button>
                              )}
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleExecute(workflow.id); }}><Zap className="h-4 w-4" /></Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Templates Tab */}
        <TabsContent value="templates" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Workflow Templates ({templates.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {templates.map(template => (
                    <TemplateCard key={template.id} template={template} onClick={() => setSelectedTemplate(template)} onUse={() => { void handleUseTemplate(template); }} />
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Executions Tab */}
        <TabsContent value="executions" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Workflow Executions ({executions.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Execution</TableHead>
                      <TableHead>Workflow</TableHead>
                      <TableHead>Trigger</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Progress</TableHead>
                      <TableHead>Current Step</TableHead>
                      <TableHead>Started</TableHead>
                      <TableHead>Duration</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {executions.map(execution => {
                      const duration = execution.completed_at
                        ? Math.round((new Date(execution.completed_at).getTime() - new Date(execution.started_at).getTime()) / 1000)
                        : Math.round((Date.now() - new Date(execution.started_at).getTime()) / 1000);
                      const progress = execution.total_steps > 0
                        ? Math.round((execution.steps_completed / execution.total_steps) * 100)
                        : 0;
                      return (
                        <TableRow key={execution.id} onClick={() => setSelectedExecution(execution)} className="cursor-pointer hover:bg-slate-50">
                          <TableCell className="font-medium">{execution.id.slice(0, 8)}...</TableCell>
                          <TableCell>{execution.workflow_name}</TableCell>
                          <TableCell><Badge variant="outline">{execution.triggered_by}</Badge></TableCell>
                          <TableCell>
                            <Badge className={cn(executionStatusColors[execution.status])}>
                              {execution.status === 'running' && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                              {execution.status === 'completed' && <CheckCircle className="h-3 w-3 mr-1" />}
                              {execution.status === 'failed' && <XCircle className="h-3 w-3 mr-1" />}
                              {execution.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="w-32 h-2 bg-slate-200 rounded-full overflow-hidden">
                              <div className="h-full bg-violet-600" style={{ width: `${progress}%` }} />
                            </div>
                          </TableCell>
                          <TableCell>{execution.current_step || '-'}</TableCell>
                          <TableCell>{format(new Date(execution.started_at), 'MMM dd, HH:mm')}</TableCell>
                          <TableCell>{duration}s</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedExecution(execution); }}><Eye className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Builder Tab */}
        <TabsContent value="builder" className="space-y-4">
          <WorkflowBuilder
            workflow={builderWorkflow}
            onSave={handleSaveBuilder}
            onClose={() => setBuilderWorkflow(null)}
            templates={templates}
            onUseTemplate={handleUseTemplate}
          />
        </TabsContent>
      </Tabs>

      {/* Detail Modals */}
      {selectedWorkflow && (
        <WorkflowDetailModal workflow={selectedWorkflow} onClose={() => setSelectedWorkflow(null)} onExecute={handleExecute} onUpdateStatus={handleUpdateStatus} />
      )}
      {selectedTemplate && (
        <TemplateDetailModal template={selectedTemplate} onClose={() => setSelectedTemplate(null)} onUse={() => { void handleUseTemplate(selectedTemplate); }} />
      )}
      {selectedExecution && (
        <ExecutionDetailModal execution={selectedExecution} onClose={() => setSelectedExecution(null)} />
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <CreateModal type={createType} assistants={assistants} onClose={() => setShowCreateModal(false)} onSubmit={handleCreate} />
      )}

      {/* Builder Modal */}
      {builderWorkflow && (
        <WorkflowBuilderModal
          workflow={builderWorkflow}
          onSave={handleSaveBuilder}
          onClose={() => setBuilderWorkflow(null)}
          templates={templates}
          onUseTemplate={handleUseTemplate}
        />
      )}
    </div>
  );
}

// Template Card
function TemplateCard({ template, onClick, onUse }: { template: WorkflowTemplate; onClick: () => void; onUse: () => void }) {
  return (
    <Card className="hover:shadow-lg transition-shadow cursor-pointer h-full" onClick={onClick}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h4 className="font-medium text-slate-900">{template.name}</h4>
            <p className="text-xs text-slate-500">{template.category}</p>
          </div>
          <Badge variant="outline" className="text-xs">{template.usage_count} uses</Badge>
        </div>

        <p className="text-sm text-slate-600 mb-3 line-clamp-2">{template.description}</p>

        <div className="flex flex-wrap gap-1 mb-3">
          {template.tags.map(tag => <Badge key={tag} variant="outline" className="text-xs">{tag}</Badge>)}
        </div>

        <div className="flex items-center justify-between pt-3 border-t">
          <span className="text-xs text-slate-500">Steps: {template.workflow.steps?.length || 0}</span>
          <Button size="sm" onClick={(e) => { e.stopPropagation(); onUse(); }} variant="default">
            <Plus className="h-4 w-4 mr-1" /> Use Template
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// Workflow Builder Component
function WorkflowBuilder({
  workflow,
  onSave,
  onClose,
  templates,
  onUseTemplate
}: {
  workflow: Partial<Workflow> | null;
  onSave: (w: Partial<Workflow>) => void;
  onClose: () => void;
  templates: WorkflowTemplate[];
  onUseTemplate: (template: WorkflowTemplate) => void | Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<'design' | 'templates' | 'settings'>('design');
  const [steps, setSteps] = useState<WorkflowStep[]>(workflow?.steps || []);
  const [name, setName] = useState(workflow?.name || '');
  const [description, setDescription] = useState(workflow?.description || '');
  const [type, setType] = useState(workflow?.type || 'custom');
  const [trigger, setTrigger] = useState<WorkflowTrigger>(workflow?.trigger || { type: 'manual', config: {} });

  const addStep = (stepType: WorkflowStep['type']) => {
    const newStep: WorkflowStep = {
      id: `step_${Date.now()}`,
      name: stepType.charAt(0).toUpperCase() + stepType.slice(1),
      type: stepType,
      config: {},
      next_steps: [],
      error_handling: 'stop',
    };
    setSteps([...steps, newStep]);
  };

  const updateStep = (stepId: string, updates: Partial<WorkflowStep>) => {
    setSteps(steps.map(s => s.id === stepId ? { ...s, ...updates } : s));
  };

  const deleteStep = (stepId: string) => {
    setSteps(steps.filter(s => s.id !== stepId));
  };

  const moveStep = (stepId: string, direction: 'up' | 'down') => {
    const index = steps.findIndex(s => s.id === stepId);
    if (direction === 'up' && index > 0) {
      const newSteps = [...steps];
      [newSteps[index], newSteps[index - 1]] = [newSteps[index - 1], newSteps[index]];
      setSteps(newSteps);
    } else if (direction === 'down' && index < steps.length - 1) {
      const newSteps = [...steps];
      [newSteps[index], newSteps[index + 1]] = [newSteps[index + 1], newSteps[index]];
      setSteps(newSteps);
    }
  };

  const handleSave = () => {
    onSave({
      ...workflow,
      name,
      description,
      type,
      trigger,
      steps,
    });
  };

  return (
    <div className="space-y-4">
      {/* Builder Header */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <h2 className="text-xl font-bold">Visual Workflow Builder</h2>
            <p className="text-slate-500">Drag and drop steps to build your workflow</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose}>
              <X className="h-4 w-4 mr-2" /> Close Builder
            </Button>
            <Button onClick={handleSave} className="bg-emerald-600 hover:bg-emerald-700">
              <CheckCircle className="h-4 w-4 mr-2" /> Save Workflow
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
            <TabsList>
              <TabsTrigger value="design"><MousePointer className="h-4 w-4 mr-2" />Design</TabsTrigger>
              <TabsTrigger value="templates"><Layers className="h-4 w-4 mr-2" />Templates</TabsTrigger>
              <TabsTrigger value="settings"><Settings className="h-4 w-4 mr-2" />Settings</TabsTrigger>
            </TabsList>

            {/* Design Tab */}
            <TabsContent value="design" className="space-y-4">
              <div className="grid gap-4 lg:grid-cols-[280px_1fr_320px]">
                {/* Step Palette */}
                <Card>
                  <CardHeader><CardTitle>Step Palette</CardTitle></CardHeader>
                  <CardContent className="space-y-2">
                    {[
                      { type: 'action' as const, label: 'Action', icon: Zap, desc: 'Perform an action' },
                      { type: 'condition' as const, label: 'Condition', icon: GitBranch, desc: 'Branch based on condition' },
                      { type: 'loop' as const, label: 'Loop', icon: Repeat, desc: 'Repeat steps' },
                      { type: 'parallel' as const, label: 'Parallel', icon: LayersIcon, desc: 'Run steps in parallel' },
                      { type: 'delay' as const, label: 'Delay', icon: Timer, desc: 'Wait for duration' },
                      { type: 'approval' as const, label: 'Approval', icon: CheckCircle2, desc: 'Request approval' },
                      { type: 'notification' as const, label: 'Notification', icon: Bell, desc: 'Send notification' },
                      { type: 'data_transform' as const, label: 'Transform', icon: Wrench, desc: 'Transform data' },
                      { type: 'api_call' as const, label: 'API Call', icon: CloudIcon, desc: 'Call external API' },
                      { type: 'webhook' as const, label: 'Webhook', icon: GlobeIcon, desc: 'Trigger webhook' },
                      { type: 'script' as const, label: 'Script', icon: Terminal, desc: 'Run custom code' },
                    ].map(step => (
                      <div
                        key={step.type}
                        className="p-3 border rounded-lg hover:bg-slate-50 cursor-grab"
                        draggable
                        onDragStart={e => e.dataTransfer.setData('step-type', step.type)}
                      >
                        <div className="flex items-center gap-2">
                          <div className="p-2 bg-violet-100 rounded">
                            <step.icon className="h-4 w-4 text-violet-600" />
                          </div>
                          <div>
                            <p className="font-medium">{step.label}</p>
                            <p className="text-xs text-slate-500">{step.desc}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                {/* Canvas */}
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle>Workflow Canvas</CardTitle>
                    <div className="flex items-center gap-2 text-sm text-slate-500">
                      <span>{steps.length} steps</span>
                      <span>|</span>
                      <span>Trigger: {trigger.type}</span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div
                      className="min-h-[400px] border-2 border-dashed rounded-xl p-4"
                      onDragOver={e => e.preventDefault()}
                      onDrop={e => {
                        e.preventDefault();
                        const stepType = e.dataTransfer.getData('step-type');
                        if (stepType) addStep(stepType as WorkflowStep['type']);
                      }}
                    >
                      {steps.length === 0 ? (
                        <div className="text-center py-12 text-slate-400">
                          <MousePointer className="h-12 w-12 mx-auto mb-4 opacity-50" />
                          <p className="font-medium">Drop steps here to build your workflow</p>
                          <p className="text-sm">Drag from the palette on the left</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {steps.map((step, index) => (
                            <WorkflowStepCard
                              key={step.id}
                              step={step}
                              index={index}
                              onUpdate={updateStep}
                              onDelete={deleteStep}
                              onMove={moveStep}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Properties Panel */}
                <Card>
                  <CardHeader><CardTitle>Properties</CardTitle></CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-3">
                      <div>
                        <label className="block text-sm font-medium mb-1">Workflow Name</label>
                        <Input value={name} onChange={e => setName(e.target.value)} placeholder="Enter workflow name" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Description</label>
                        <Textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} placeholder="Enter description" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Type</label>
                        <Select value={type} onValueChange={value => setType(value as Workflow['type'])}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="procurement">Procurement</SelectItem>
                            <SelectItem value="inventory">Inventory</SelectItem>
                            <SelectItem value="supplier_onboarding">Supplier Onboarding</SelectItem>
                            <SelectItem value="contract_management">Contract Management</SelectItem>
                            <SelectItem value="invoice_processing">Invoice Processing</SelectItem>
                            <SelectItem value="approval">Approval</SelectItem>
                            <SelectItem value="notification">Notification</SelectItem>
                            <SelectItem value="data_sync">Data Sync</SelectItem>
                            <SelectItem value="custom">Custom</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Trigger</label>
                        <Select value={trigger.type} onValueChange={v => setTrigger({...trigger, type: v as any})}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="manual">Manual</SelectItem>
                            <SelectItem value="schedule">Schedule</SelectItem>
                            <SelectItem value="webhook">Webhook</SelectItem>
                            <SelectItem value="event">Event</SelectItem>
                            <SelectItem value="api">API</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {trigger.type === 'schedule' && (
                        <div>
                          <label className="block text-sm font-medium mb-1">Cron Expression</label>
                          <Input value={trigger.config.cron || ''} onChange={e => setTrigger({...trigger, config: {...trigger.config, cron: e.target.value}})} placeholder="0 9 * * 1-5" />
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* Templates Tab */}
            <TabsContent value="templates" className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {templates.map(template => (
                  <TemplateCard key={template.id} template={template} onClick={() => { void onUseTemplate(template); }} onUse={() => { void onUseTemplate(template); }} />
                ))}
              </div>
            </TabsContent>

            {/* Settings Tab */}
            <TabsContent value="settings" className="space-y-4">
              <Card>
                <CardHeader><CardTitle>Workflow Settings</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium mb-1">Error Handling</label>
                      <Select value={steps[0]?.error_handling || 'stop'} onValueChange={v => steps.forEach(s => updateStep(s.id, { error_handling: v as any }))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="stop">Stop on Error</SelectItem>
                          <SelectItem value="continue">Continue on Error</SelectItem>
                          <SelectItem value="retry">Retry on Error</SelectItem>
                          <SelectItem value="fallback">Fallback Step</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Timeout (minutes)</label>
                      <Input type="number" value={30} onChange={e => console.log(e.target.value)} />
                    </div>
                  </div>
                  <div className="pt-4 border-t">
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={handleSave} className="ml-2 bg-emerald-600 hover:bg-emerald-700">Save & Close</Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}

// Workflow Step Card
function WorkflowStepCard({ step, index, onUpdate, onDelete, onMove }: { step: WorkflowStep; index: number; onUpdate: (id: string, updates: Partial<WorkflowStep>) => void; onDelete: (id: string) => void; onMove: (id: string, direction: 'up' | 'down') => void }) {
  const StepIcon = stepTypeIcons[step.type] || Zap;
  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3 flex-1">
          <span className="text-slate-400 font-mono">{index + 1}.</span>
          <div className="p-2 bg-violet-100 rounded">
            <StepIcon className="h-5 w-5 text-violet-600" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={step.name}
                onChange={e => onUpdate(step.id, { name: e.target.value })}
                className="font-medium bg-transparent border-none outline-none text-slate-900"
              />
              <Badge variant="outline" className="text-xs">{step.type}</Badge>
            </div>
            <p className="text-xs text-slate-500">{step.next_steps.length} next step(s)</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={() => onMove(step.id, 'up')} disabled={index === 0}><ArrowUp className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" onClick={() => onMove(step.id, 'down')} disabled={index === 0}><ArrowDown className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" onClick={() => onDelete(step.id)} className="text-red-600 hover:text-red-700"><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t space-y-2">
        <div className="grid gap-2 md:grid-cols-2">
          <div>
            <label className="block text-xs text-slate-500">Error Handling</label>
            <Select value={step.error_handling || 'stop'} onValueChange={v => onUpdate(step.id, { error_handling: v as any })}>
              <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="stop">Stop</SelectItem>
                <SelectItem value="continue">Continue</SelectItem>
                <SelectItem value="retry">Retry</SelectItem>
                <SelectItem value="fallback">Fallback</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {step.retry_config && (
            <div>
              <label className="block text-xs text-slate-500">Max Retries</label>
              <Input type="number" value={step.retry_config.max_retries} onChange={e => onUpdate(step.id, { retry_config: { ...step.retry_config!, max_retries: parseInt(e.target.value) } })} className="text-xs" />
            </div>
          )}
        </div>

        <div className="text-xs text-slate-500">
          Config: {JSON.stringify(step.config).slice(0, 100)}...
        </div>
      </div>
    </div>
  );
}

// Detail Modals
function WorkflowDetailModal({ workflow, onClose, onExecute, onUpdateStatus }: { workflow: Workflow; onClose: () => void; onExecute: (id: string, input?: any) => void; onUpdateStatus: (id: string, status: Workflow['status']) => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{workflow.name}</h2>
            <p className="text-slate-500">{workflow.type} • {workflow.steps.length} steps</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="steps">Steps</TabsTrigger>
            <TabsTrigger value="executions">Executions</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Status" value={<Badge className={cn(statusColors[workflow.status])}>{workflow.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
              <StatCard label="Type" value={<Badge className={cn(typeColors[workflow.type])}>{workflow.type.replace('_', ' ')}</Badge>} icon={<Wand2 className="h-5 w-5" />} />
              <StatCard label="Executions" value={workflow.execution_count} icon={<Activity className="h-5 w-5" />} />
              <StatCard label="Success Rate" value={workflow.execution_count > 0 ? `${((workflow.success_count / workflow.execution_count) * 100).toFixed(1)}%` : 'N/A'} icon={<CheckCircle className="h-5 w-5" />} />
            </div>

            <Card>
              <CardHeader className="flex items-center justify-between">
                <CardTitle>Actions</CardTitle>
                <div className="flex gap-2">
                  {workflow.status === 'active' && (
                    <Button variant="outline" size="sm" onClick={() => onUpdateStatus(workflow.id, 'paused')}>
                      <Pause className="h-4 w-4 mr-1" /> Pause
                    </Button>
                  )}
                  {workflow.status === 'paused' && (
                    <Button size="sm" onClick={() => onUpdateStatus(workflow.id, 'active')}>
                      <Play className="h-4 w-4 mr-1" /> Resume
                    </Button>
                  )}
                  {workflow.status === 'draft' && (
                    <Button size="sm" onClick={() => onUpdateStatus(workflow.id, 'active')}>
                      <CheckCircle className="h-4 w-4 mr-1" /> Activate
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => onExecute(workflow.id)}>
                    <Zap className="h-4 w-4 mr-1" /> Execute
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="font-medium">Trigger</p>
                    <p className="text-sm text-slate-600 capitalize">{workflow.trigger.type}</p>
                    <pre className="text-xs bg-slate-100 p-2 rounded mt-1 max-h-32 overflow-auto">{JSON.stringify(workflow.trigger.config, null, 2)}</pre>
                  </div>
                  <div>
                    <p className="font-medium">Description</p>
                    <p className="text-slate-600">{workflow.description || 'No description'}</p>
                  </div>
                </div>
                <div>
                  <p className="font-medium">Schedule</p>
                  <p className="text-sm text-slate-600">Last run: {workflow.last_executed_at ? format(new Date(workflow.last_executed_at), 'MMM dd, HH:mm') : 'Never'}</p>
                  <p className="text-sm text-slate-600">Next run: {workflow.next_scheduled_at ? format(new Date(workflow.next_scheduled_at), 'MMM dd, HH:mm') : 'Not scheduled'}</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="steps" className="space-y-4">
            <div className="space-y-2">
              {workflow.steps.map((step, index) => (
                <Card key={step.id}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-slate-400 font-mono text-lg">{index + 1}.</span>
                        <div className="p-2 bg-violet-100 rounded">
                          {(() => {
                            const Icon = stepTypeIcons[step.type];
                            return Icon ? <Icon className="h-5 w-5 text-violet-600" /> : <Zap className="h-5 w-5 text-violet-600" />;
                          })()}
                        </div>
                        <div>
                          <h4 className="font-medium">{step.name}</h4>
                          <p className="text-sm text-slate-500">{step.type} • {step.next_steps.length} next steps</p>
                        </div>
                      </div>
                      <Badge variant="outline">{step.error_handling || 'stop'}</Badge>
                    </div>
                    <pre className="text-xs bg-slate-100 p-3 rounded mt-2 max-h-32 overflow-auto">{JSON.stringify(step.config, null, 2)}</pre>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="executions">
            <p className="text-slate-500 text-center py-8">Execution history would be displayed here</p>
          </TabsContent>

          <TabsContent value="settings">
            <p className="text-slate-500 text-center py-8">Workflow settings would be displayed here</p>
          </TabsContent>
        </Tabs>
      </div>
    </Modal>
  );
}

function TemplateDetailModal({ template, onClose, onUse }: { template: WorkflowTemplate; onClose: () => void; onUse: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{template.name}</h2>
            <p className="text-slate-500">{template.category} • {template.usage_count} uses</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Description</CardTitle></CardHeader>
            <CardContent><p className="text-slate-600">{template.description}</p></CardContent>
          </Card>

          <Card>
            <CardHeader className="flex items-center justify-between"><CardTitle>Workflow Structure</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-2">
                {template.workflow.steps?.map((step, index) => (
                  <div key={index} className="flex items-center gap-3 p-3 bg-slate-50 rounded">
                    <span className="text-slate-400 font-mono">{index + 1}.</span>
                    <div className="p-2 bg-violet-100 rounded">
                      {(() => {
                        const Icon = stepTypeIcons[step.type as string];
                        return Icon ? <Icon className="h-4 w-4 text-violet-600" /> : <Zap className="h-4 w-4 text-violet-600" />;
                      })()}
                    </div>
                    <div>
                      <p className="font-medium">{step.name}</p>
                      <p className="text-sm text-slate-500">{step.type} • {step.next_steps?.length || 0} next</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button onClick={onUse}>
              <Plus className="h-4 w-4 mr-2" /> Create Workflow from Template
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function ExecutionDetailModal({ execution, onClose }: { execution: WorkflowExecution; onClose: () => void }) {
  const duration = execution.completed_at
    ? Math.round((new Date(execution.completed_at).getTime() - new Date(execution.started_at).getTime()) / 1000)
    : Math.round((Date.now() - new Date(execution.started_at).getTime()) / 1000);
  const progress = execution.total_steps > 0
    ? Math.round((execution.steps_completed / execution.total_steps) * 100)
    : 0;

  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">Execution #{execution.id.slice(0, 8)}</h2>
            <p className="text-slate-500">{execution.workflow_name}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(executionStatusColors[execution.status])}>{execution.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Trigger" value={execution.triggered_by} icon={<Zap className="h-5 w-5" />} />
          <StatCard label="Progress" value={`${progress}% (${execution.steps_completed}/${execution.total_steps})`} icon={<BarChart className="h-5 w-5" />} />
          <StatCard label="Duration" value={`${duration}s`} icon={<Clock className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Progress</CardTitle></CardHeader>
          <CardContent>
            <div className="h-4 bg-slate-200 rounded-full overflow-hidden mb-2">
              <div className="h-full bg-violet-600" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-sm text-slate-600">Current step: {execution.current_step || 'N/A'}</p>
          </CardContent>
        </Card>

        {execution.error_message && (
          <Card className="border-red-200">
            <CardHeader><CardTitle className="text-red-700">Error</CardTitle></CardHeader>
            <CardContent><p className="text-red-600">{execution.error_message}</p></CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle>Input Data</CardTitle></CardHeader>
          <CardContent>
            <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-64">{JSON.stringify(execution.input_data, null, 2)}</pre>
          </CardContent>
        </Card>

        {execution.output_data && (
          <Card>
            <CardHeader><CardTitle>Output Data</CardTitle></CardHeader>
            <CardContent>
              <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-64">{JSON.stringify(execution.output_data, null, 2)}</pre>
            </CardContent>
          </Card>
        )}
      </div>
    </Modal>
  );
}

// Create Modal
function CreateModal({ type, assistants, onClose, onSubmit }: { type: string; assistants: WorkflowAssistantOption[]; onClose: () => void; onSubmit: (data: any) => void }) {
  const [formData, setFormData] = useState<any>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!formData.assistant_id && assistants.length > 0) {
      setFormData((current: any) => ({ ...current, assistant_id: assistants[0].id }));
    }
  }, [assistants, formData.assistant_id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await onSubmit(formData);
    setSubmitting(false);
  };

  const fields: Record<string, any[]> = {
    workflow: [
      { name: 'name', label: 'Workflow Name', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'assistant_id', label: 'AI Assistant', type: 'select', options: assistants.map((assistant) => ({ value: assistant.id, label: assistant.name })), required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['procurement', 'inventory', 'supplier_management', 'quote_processing', 'order_management', 'shipment_tracking', 'payment_processing', 'compliance', 'reporting', 'notification', 'data_sync', 'approval', 'custom'], required: true },
      { name: 'trigger_type', label: 'Trigger Type', type: 'select', options: ['manual', 'scheduled', 'event_driven', 'webhook', 'api', 'condition'], required: true },
      { name: 'trigger_config', label: 'Trigger Config (JSON)', type: 'textarea', placeholder: '{}' },
    ],
    template: [
      { name: 'name', label: 'Template Name', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea', required: true },
      { name: 'category', label: 'Category', type: 'select', options: ['procurement', 'inventory', 'supplier', 'finance', 'operations', 'compliance'], required: true },
      { name: 'tags', label: 'Tags (comma-separated)', type: 'text' },
      { name: 'workflow', label: 'Workflow JSON', type: 'textarea', required: true, placeholder: '{"steps": [], "trigger": {"type": "manual"}}' },
    ],
  };

  const typeFields = fields[type] || [];

  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[80vh] overflow-y-auto">
        <h2 className="text-xl font-bold">Create {type.charAt(0).toUpperCase() + type.slice(1)}</h2>
        {typeFields.map(field => (
          <div key={field.name} className="space-y-1">
            <label className="block text-sm font-medium">{field.label}{field.required && <span className="text-red-500 ml-1">*</span>}</label>
            {field.type === 'select' ? (
              <Select value={formData[field.name] || ''} onValueChange={v => setFormData({...formData, [field.name]: v})}>
                <SelectTrigger><SelectValue placeholder={field.placeholder || `Select ${field.label}`} /></SelectTrigger>
                <SelectContent>
                  {field.options?.map((opt: string | { value: string; label: string }) => {
                    const value = typeof opt === 'string' ? opt : opt.value;
                    const label = typeof opt === 'string' ? opt : opt.label;
                    return <SelectItem key={value} value={value}>{label}</SelectItem>;
                  })}
                </SelectContent>
              </Select>
            ) : field.type === 'textarea' ? (
              <Textarea value={formData[field.name] || ''} onChange={e => setFormData({...formData, [field.name]: e.target.value})} rows={4} placeholder={field.placeholder} />
            ) : (
              <Input type={field.type || 'text'} value={formData[field.name] || ''} onChange={e => setFormData({...formData, [field.name]: e.target.value})} placeholder={field.placeholder} />
            )}
          </div>
        ))}
        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button type="submit" disabled={submitting}>{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create'}</Button>
        </div>
      </form>
    </Modal>
  );
}

// Workflow Builder Modal
function WorkflowBuilderModal({ workflow, onSave, onClose, templates, onUseTemplate }: { workflow: Partial<Workflow>; onSave: (w: Partial<Workflow>) => void; onClose: () => void; templates: WorkflowTemplate[]; onUseTemplate: (template: WorkflowTemplate) => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="full">
      <WorkflowBuilder
        workflow={workflow}
        onSave={onSave}
        onClose={onClose}
        templates={templates}
        onUseTemplate={onUseTemplate}
      />
    </Modal>
  );
}

function StatCard({ label, value, icon }: { label: string; value: string | number | React.ReactNode; icon: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">{label}</p>
            <p className="text-2xl font-bold text-slate-900">{typeof value === 'string' || typeof value === 'number' ? value : ''}</p>
            {typeof value === 'object' && value}
          </div>
          <div className="p-2 bg-violet-100 rounded-lg">{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}
