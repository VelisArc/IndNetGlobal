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
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import {
  Bot, RefreshCw, Plus, Search, Filter, ChevronDown, ChevronUp,
  MoreHorizontal, Settings, Play, Pause, RotateCcw, Trash2, Edit, Eye,
  Download, Upload, Cloud, Server, Zap, Shield, Link, Unlink, Wrench,
  Monitor, Activity, Loader2, CheckCircle, AlertCircle, XCircle, Clock,
  FileCheck, FileX, FileQuestion, Search as SearchIcon, Zap as ZapIcon,
  Brain, Cpu, Layers, Box, Check, X, AlertTriangle, Info, BarChart,
  ChevronRight, ChevronLeft, Expand, Minimize, Copy, Clipboard,
  TrendingUp, TrendingDown, Globe, Factory, Wind, Sun,
  Recycle, TreePine, Droplets, Leaf as Co2, Award, Target, Flag, Calendar,
  Users, Package, DollarSign, Shield as ShieldIcon, Zap as ZapIcon2,
  MessageSquare, Terminal, Database, Laptop, Smartphone,
  Mic, Headphones, Video, Image, FileText, Code, Zap as ZapIcon3,
  Sparkles, WandSparkles as MagicWand, Network, Hash, Share2, ExternalLink, List
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface AIAgent {
  id: string;
  name: string;
  description?: string;
  type: 'chat' | 'assistant' | 'analyst' | 'automation' | 'researcher' | 'coder' | 'translator' | 'summarizer' | 'custom';
  status: 'draft' | 'active' | 'inactive' | 'deprecated';
  system_prompt?: string;
  tools: AgentTool[];
  tool_config: Record<string, any>;
  provider: string;
  model: string;
  temperature: number;
  max_tokens: number;
  max_iterations: number;
  max_tool_calls: number;
  enable_memory: boolean;
  memory_window: number;
  memory_config: Record<string, any>;
  guardrails: Record<string, any>;
  examples: any[];
  is_template: boolean;
  is_public: boolean;
  execution_count: number;
  success_count: number;
  failure_count: number;
  avg_execution_time_ms: number;
  last_executed_at?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface AgentTool {
  name: string;
  type: 'function' | 'api' | 'webhook' | 'database' | 'search' | 'calculation' | 'custom';
  description: string;
  parameters: Record<string, any>;
  config: Record<string, any>;
}

interface AgentExecution {
  id: string;
  agent_id: string;
  agent_name: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  input: string;
  output?: string;
  steps: AgentExecutionStep[];
  tokens_used: { prompt: number; completion: number; total: number };
  execution_time_ms: number;
  error_message?: string;
  created_at: string;
}

interface AgentExecutionStep {
  step: number;
  type: 'thought' | 'action' | 'observation' | 'final';
  content: string;
  tool_name?: string;
  tool_input?: any;
  tool_output?: any;
  timestamp: string;
}

interface AgentTemplate {
  type: string;
  name: string;
  description: string;
  system_prompt: string;
  tools: AgentTool[];
  recommended_model: string;
  recommended_temperature: number;
  tags: string[];
}

const typeColors = {
  chat: 'bg-blue-100 text-blue-700',
  assistant: 'bg-purple-100 text-purple-700',
  analyst: 'bg-emerald-100 text-emerald-700',
  automation: 'bg-orange-100 text-orange-700',
  researcher: 'bg-amber-100 text-amber-700',
  coder: 'bg-violet-100 text-violet-700',
  translator: 'bg-pink-100 text-pink-700',
  summarizer: 'bg-cyan-100 text-cyan-700',
  custom: 'bg-slate-100 text-slate-700',
};

const statusColors = {
  draft: 'bg-slate-100 text-slate-700',
  active: 'bg-emerald-100 text-emerald-700',
  inactive: 'bg-amber-100 text-amber-700',
  deprecated: 'bg-slate-100 text-slate-500',
};

const typeIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  chat: MessageSquare,
  assistant: Bot,
  analyst: BarChart,
  automation: Zap,
  researcher: SearchIcon,
  coder: Code,
  translator: Globe,
  summarizer: FileText,
  custom: Cpu,
};

const executionStatusColors = {
  pending: 'bg-slate-100 text-slate-700',
  running: 'bg-blue-100 text-blue-700',
  completed: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
  cancelled: 'bg-slate-100 text-slate-500',
};

export default function AIAgentsPage() {
  const [activeTab, setActiveTab] = useState<'agents' | 'templates' | 'executions' | 'create'>('agents');
  const [loading, setLoading] = useState(false);
  const [agents, setAgents] = useState<AIAgent[]>([]);
  const [templates, setTemplates] = useState<AgentTemplate[]>([]);
  const [executions, setExecutions] = useState<AgentExecution[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<AIAgent | null>(null);
  const [selectedExecution, setSelectedExecution] = useState<AgentExecution | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({ type: '', status: '' });
  const [showCreateModal, setShowCreateModal] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [agentsRes, templatesRes, executionsRes] = await Promise.allSettled([
        apiGet('/private/ai-ml/agents?organization_id=current&limit=100'),
        apiGet('/private/ai-ml/agents/templates'),
        apiGet('/private/ai-ml/agent-executions?organization_id=current&limit=100'),
      ]);

      if (agentsRes.status === 'fulfilled') setAgents((agentsRes.value.items || []).map((agent: any) => {
        const typeMap: Record<string, AIAgent['type']> = {
          chat: 'chat', research: 'researcher', analysis: 'analyst', coding: 'coder', procurement: 'automation',
          supplier_matching: 'assistant', risk_assessment: 'analyst', demand_forecasting: 'analyst',
          contract_review: 'analyst', invoice_processing: 'automation', compliance_check: 'analyst',
          esg_analysis: 'analyst', custom: 'custom',
        };
        return {
          ...agent,
          type: typeMap[agent.type] || 'custom',
          system_prompt: typeof agent.system_prompt === 'string' ? agent.system_prompt : agent.system_prompt?.template || '',
          tools: Array.isArray(agent.tools) ? agent.tools : [],
          execution_count: Number(agent.execution_count) || 0,
          success_count: Number(agent.success_count) || 0,
          failure_count: Number(agent.failure_count) || 0,
        };
      }));
      if (templatesRes.status === 'fulfilled') setTemplates(templatesRes.value || []);
      if (executionsRes.status === 'fulfilled') setExecutions(executionsRes.value.items || []);
    } catch (error) {
      console.error('Failed to load agent data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (data: any) => {
    try {
      const typeMap: Record<string, string> = {
        assistant: 'chat',
        analyst: 'analysis',
        automation: 'custom',
        researcher: 'research',
        coder: 'coding',
        translator: 'custom',
        summarizer: 'custom',
      };
      await apiPost('/private/ai-ml/agents', {
        ...data,
        type: typeMap[data.type] || data.type,
        system_prompt: { template: data.system_prompt || '', variables: {} },
        organization_id: 'current',
        created_by: 'current_user',
      });
      setShowCreateModal(false);
      loadData();
    } catch (error) {
      console.error('Failed to create agent:', error);
      alert('Failed to create agent. Please try again.');
    }
  };

  const handleExecute = async (agentId: string, input: string) => {
    try {
      await apiPost(`/private/ai-ml/agents/${agentId}/execute`, {
        organization_id: 'current',
        user_id: 'current',
        input,
      });
      loadData();
    } catch (error) {
      console.error('Failed to execute agent:', error);
    }
  };

  const handleUpdateStatus = async (agentId: string, status: AIAgent['status']) => {
    try {
      await apiPut(`/private/ai-ml/agents/${agentId}?organization_id=current&updated_by=current_user`, { status });
      loadData();
    } catch (error) {
      console.error('Failed to update status:', error);
    }
  };

  const handleDuplicate = async (agentId: string, newName: string) => {
    try {
      await apiPost(`/private/ai-ml/agents/${agentId}/duplicate?organization_id=current&new_name=${encodeURIComponent(newName)}&created_by=current_user`, {});
      loadData();
    } catch (error) {
      console.error('Failed to duplicate agent:', error);
    }
  };

  const handleDelete = async (agentId: string) => {
    try {
      await apiDelete(`/private/ai-ml/agents/${agentId}?organization_id=current`);
      loadData();
    } catch (error) {
      console.error('Failed to delete agent:', error);
    }
  };

  const filteredAgents = agents.filter(a =>
    a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    a.description?.toLowerCase().includes(searchQuery.toLowerCase())
  ).filter(a => {
    if (filters.type && a.type !== filters.type) return false;
    if (filters.status && a.status !== filters.status) return false;
    return true;
  });

  const agentTypes = [...new Set(agents.map(a => a.type))];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">AI Agents</h1>
          <p className="text-slate-500">Create, manage & deploy intelligent AI agents</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => loadData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => setShowCreateModal(true)}>
            <Plus className="h-4 w-4 mr-2" /> Create Agent
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-2 md:grid-cols-4">
          <TabsTrigger value="agents"><Bot className="h-4 w-4 mr-2" />Agents</TabsTrigger>
          <TabsTrigger value="templates"><Layers className="h-4 w-4 mr-2" />Templates</TabsTrigger>
          <TabsTrigger value="executions"><Activity className="h-4 w-4 mr-2" />Executions</TabsTrigger>
          <TabsTrigger value="create"><Sparkles className="h-4 w-4 mr-2" />Create Agent</TabsTrigger>
        </TabsList>

        {/* Agents Tab */}
        <TabsContent value="agents" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>AI Agents ({filteredAgents.length})</CardTitle>
              <div className="flex items-center gap-2">
                <Select value={filters.type} onValueChange={v => setFilters({...filters, type: v})}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="All Types" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Types</SelectItem>
                    {agentTypes.map(t => <SelectItem key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filters.status || 'all'} onValueChange={v => setFilters({...filters, status: v === 'all' ? '' : v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="deprecated">Deprecated</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Search agents..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Agent</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Model</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Tools</TableHead>
                      <TableHead>Executions</TableHead>
                      <TableHead>Success Rate</TableHead>
                      <TableHead>Avg Time</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAgents.map(agent => {
                      const successRate = agent.execution_count > 0
                        ? ((agent.success_count / agent.execution_count) * 100).toFixed(1)
                        : 'N/A';
                      const TypeIcon = typeIcons[agent.type] || Bot;
                      return (
                        <TableRow key={agent.id} onClick={() => setSelectedAgent(agent)} className="cursor-pointer hover:bg-slate-50">
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100">
                                <TypeIcon className="h-4 w-4 text-violet-600" />
                              </div>
                              <div>
                                <p>{agent.name}</p>
                                <p className="text-xs text-slate-500">{agent.description?.slice(0, 50) || 'No description'}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell><Badge className={cn(typeColors[agent.type])}>{agent.type}</Badge></TableCell>
                          <TableCell className="font-mono text-sm">{agent.model}</TableCell>
                          <TableCell>
                            <Badge className={cn(statusColors[agent.status])}>
                              {agent.status === 'active' && <CheckCircle className="h-3 w-3 mr-1" />}
                              {agent.status === 'inactive' && <Pause className="h-3 w-3 mr-1" />}
                              {agent.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{agent.tools.length} tools</TableCell>
                          <TableCell>{agent.execution_count}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-emerald-500" style={{ width: `${successRate !== 'N/A' ? successRate : 0}%` }} />
                              </div>
                              <span className="text-sm font-mono">{successRate}%</span>
                            </div>
                          </TableCell>
                          <TableCell>{agent.avg_execution_time_ms}ms</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedAgent(agent); }}><Eye className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); executeAgent(agent.id); }}><Play className="h-4 w-4" /></Button>
                              {agent.status === 'active' && (
                                <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleUpdateStatus(agent.id, 'inactive'); }}><Pause className="h-4 w-4" /></Button>
                              )}
                              {agent.status === 'inactive' && (
                                <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleUpdateStatus(agent.id, 'active'); }}><Play className="h-4 w-4" /></Button>
                              )}
                              {agent.status === 'draft' && (
                                <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleUpdateStatus(agent.id, 'active'); }}><CheckCircle className="h-4 w-4 text-emerald-600" /></Button>
                              )}
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); duplicateAgent(agent.id); }}><Copy className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleDelete(agent.id); }} className="text-red-600 hover:text-red-700"><Trash2 className="h-4 w-4" /></Button>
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
            <CardHeader><CardTitle>Built-in Agent Templates ({templates.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {templates.map(template => (
                    <TemplateCard key={template.type} template={template} onClick={() => {}} onUse={() => createFromTemplate(template)} />
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Executions Tab */}
        <TabsContent value="executions" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Agent Executions ({executions.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Execution</TableHead>
                      <TableHead>Agent</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Input</TableHead>
                      <TableHead>Steps</TableHead>
                      <TableHead>Tokens</TableHead>
                      <TableHead>Time</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {executions.map(execution => (
                      <TableRow key={execution.id} onClick={() => setSelectedExecution(execution)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{execution.id.slice(0, 8)}...</TableCell>
                        <TableCell>{execution.agent_name}</TableCell>
                        <TableCell>
                          <Badge className={cn(executionStatusColors[execution.status])}>
                            {execution.status === 'running' && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                            {execution.status === 'completed' && <CheckCircle className="h-3 w-3 mr-1" />}
                            {execution.status === 'failed' && <XCircle className="h-3 w-3 mr-1" />}
                            {execution.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-xs truncate">{execution.input.slice(0, 50)}...</TableCell>
                        <TableCell>{execution.steps.length}</TableCell>
                        <TableCell className="font-mono">{execution.tokens_used.total}</TableCell>
                        <TableCell>{execution.execution_time_ms}ms</TableCell>
                        <TableCell>{format(new Date(execution.created_at), 'MMM dd, HH:mm')}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedExecution(execution); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Create Tab */}
        <TabsContent value="create" className="space-y-4">
          <AgentCreator onCreate={handleCreate} onClose={() => setShowCreateModal(false)} />
        </TabsContent>
      </Tabs>

      {/* Detail Modals */}
      {selectedAgent && (
        <AgentDetailModal agent={selectedAgent} onClose={() => setSelectedAgent(null)} onExecute={handleExecute} onUpdateStatus={handleUpdateStatus} onDuplicate={handleDuplicate} onDelete={handleDelete} />
      )}
      {selectedExecution && (
        <ExecutionDetailModal execution={selectedExecution} onClose={() => setSelectedExecution(null)} />
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <AgentCreator onCreate={handleCreate} onClose={() => setShowCreateModal(false)} />
      )}
    </div>
  );
}

// Template Card
function TemplateCard({ template, onClick, onUse }: { template: AgentTemplate; onClick: () => void; onUse: () => void }) {
  const TypeIcon = typeIcons[template.type] || Bot;
  return (
    <Card className="hover:shadow-lg transition-shadow cursor-pointer h-full" onClick={onClick}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100">
              <TypeIcon className="h-6 w-6 text-violet-600" />
            </div>
            <div>
              <h4 className="font-medium text-slate-900">{template.name}</h4>
              <p className="text-xs text-slate-500">{template.type}</p>
            </div>
          </div>
          <Badge variant="outline" className="text-xs">{template.tags.join(', ')}</Badge>
        </div>

        <p className="text-sm text-slate-600 mb-3 line-clamp-2">{template.description}</p>

        <div className="flex items-center gap-2 mb-3">
          <Badge variant="outline">Model: {template.recommended_model}</Badge>
          <Badge variant="outline">Temp: {template.recommended_temperature}</Badge>
        </div>

        <div className="flex flex-wrap gap-1 mb-3">
          {template.tools.slice(0, 3).map(t => <Badge key={t.name} variant="outline" className="text-xs">{t.name}</Badge>)}
          {template.tools.length > 3 && <Badge variant="outline" className="text-xs">+{template.tools.length - 3}</Badge>}
        </div>

        <div className="flex items-center justify-between pt-3 border-t">
          <span className="text-xs text-slate-500">{template.tools.length} tools</span>
          <Button size="sm" onClick={(e) => { e.stopPropagation(); onUse(); }} variant="default">
            <Plus className="h-4 w-4 mr-1" /> Create Agent
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// Agent Creator Component
function AgentCreator({ onCreate, onClose }: { onCreate: (data: any) => void; onClose: () => void }) {
  const [activeStep, setActiveStep] = useState(1);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    type: 'assistant',
    system_prompt: '',
    provider: 'openai',
    model: 'gpt-4o',
    temperature: 0.7,
    max_tokens: 4096,
    max_iterations: 10,
    max_tool_calls: 5,
    enable_memory: true,
    memory_window: 10,
    tools: [] as AgentTool[],
    guardrails: {},
    examples: [],
    is_template: false,
    is_public: false,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreate(formData);
  };

  const steps = [
    { num: 1, title: 'Basic Info', icon: Bot },
    { num: 2, title: 'Configuration', icon: Settings },
    { num: 3, title: 'Tools', icon: Wrench },
    { num: 4, title: 'Advanced', icon: Shield },
  ];

  return (
    <div className="max-w-3xl mx-auto">
      {/* Progress Steps */}
      <div className="flex items-center justify-between mb-6">
        {steps.map((step, index) => (
          <React.Fragment key={step.num}>
            <div className="flex items-center">
              <div className={cn(
                'flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium',
                activeStep >= step.num ? 'bg-violet-600 text-white' : 'bg-slate-200 text-slate-500'
              )}>
                {activeStep > step.num ? <Check className="h-5 w-5" /> : step.num}
              </div>
              {index < steps.length - 1 && (
                <div className={cn(
                  'w-16 h-1 mx-2',
                  activeStep > step.num ? 'bg-violet-600' : 'bg-slate-200'
                )} />
              )}
            </div>
          </React.Fragment>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Basic Info */}
        {activeStep === 1 && (
          <Card>
            <CardHeader>
              <CardTitle>Basic Information</CardTitle>
              <p className="text-slate-500">Define your agent's identity and purpose</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Agent Name *</label>
                <Input value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="e.g., Procurement Assistant" required />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Description</label>
                <Textarea value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} rows={3} placeholder="Describe what this agent does..." />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Agent Type *</label>
                <Select value={formData.type} onValueChange={v => setFormData({...formData, type: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="chat">Chat Bot</SelectItem>
                    <SelectItem value="assistant">Assistant</SelectItem>
                    <SelectItem value="analyst">Analyst</SelectItem>
                    <SelectItem value="automation">Automation</SelectItem>
                    <SelectItem value="researcher">Researcher</SelectItem>
                    <SelectItem value="coder">Coder</SelectItem>
                    <SelectItem value="translator">Translator</SelectItem>
                    <SelectItem value="summarizer">Summarizer</SelectItem>
                    <SelectItem value="custom">Custom</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">System Prompt</label>
                <Textarea value={formData.system_prompt} onChange={e => setFormData({...formData, system_prompt: e.target.value})} rows={6} placeholder="You are a helpful AI assistant for IndNetGlobal..." />
              </div>
            </CardContent>
            <CardFooter className="flex justify-end">
              <Button type="button" onClick={() => setActiveStep(2)}>Next</Button>
            </CardFooter>
          </Card>
        )}

        {/* Step 2: Configuration */}
        {activeStep === 2 && (
          <Card>
            <CardHeader>
              <CardTitle>Model Configuration</CardTitle>
              <p className="text-slate-500">Configure the LLM model and parameters</p>
            </CardHeader>
            <CardContent className="space-y-4 grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium mb-1">Provider</label>
                <Select value={formData.provider} onValueChange={v => setFormData({...formData, provider: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="openai">OpenAI</SelectItem>
                    <SelectItem value="anthropic">Anthropic</SelectItem>
                    <SelectItem value="google">Google</SelectItem>
                    <SelectItem value="azure">Azure OpenAI</SelectItem>
                    <SelectItem value="custom">Custom</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Model</label>
                <Select value={formData.model} onValueChange={v => setFormData({...formData, model: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gpt-4o">GPT-4o</SelectItem>
                    <SelectItem value="gpt-4o-mini">GPT-4o Mini</SelectItem>
                    <SelectItem value="gpt-4-turbo">GPT-4 Turbo</SelectItem>
                    <SelectItem value="claude-3-opus">Claude 3 Opus</SelectItem>
                    <SelectItem value="claude-3-sonnet">Claude 3 Sonnet</SelectItem>
                    <SelectItem value="gemini-pro">Gemini Pro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Temperature: {formData.temperature}</label>
                <Input type="range" min="0" max="1" step="0.1" value={formData.temperature} onChange={e => setFormData({...formData, temperature: parseFloat(e.target.value)})} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Max Tokens</label>
                <Input type="number" value={formData.max_tokens} onChange={e => setFormData({...formData, max_tokens: parseInt(e.target.value)})} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Max Iterations</label>
                <Input type="number" value={formData.max_iterations} onChange={e => setFormData({...formData, max_iterations: parseInt(e.target.value)})} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Max Tool Calls</label>
                <Input type="number" value={formData.max_tool_calls} onChange={e => setFormData({...formData, max_tool_calls: parseInt(e.target.value)})} />
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="enable_memory" checked={formData.enable_memory} onChange={e => setFormData({...formData, enable_memory: e.target.checked})} className="rounded border-slate-300 text-violet-600 focus:ring-violet-500" />
                <label htmlFor="enable_memory" className="text-sm font-medium">Enable Memory</label>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Memory Window</label>
                <Input type="number" value={formData.memory_window} onChange={e => setFormData({...formData, memory_window: parseInt(e.target.value)})} />
              </div>
            </CardContent>
            <CardFooter className="flex justify-between">
              <Button type="button" variant="outline" onClick={() => setActiveStep(1)}>Back</Button>
              <Button type="button" onClick={() => setActiveStep(3)}>Next</Button>
            </CardFooter>
          </Card>
        )}

        {/* Step 3: Tools */}
        {activeStep === 3 && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Tools</CardTitle>
                <p className="text-slate-500">Add tools your agent can use ({formData.tools.length} tools)</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setFormData({...formData, tools: [...formData.tools, { name: '', type: 'function', description: '', parameters: {}, config: {} }] })}>
                <Plus className="h-4 w-4 mr-1" /> Add Tool
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {formData.tools.map((tool, index) => (
                <Card key={index} className="border-amber-200">
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle>Tool #{index + 1}</CardTitle>
                    <Button variant="ghost" size="icon" onClick={() => setFormData({...formData, tools: formData.tools.filter((_, i) => i !== index)})} className="text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <label className="block text-sm font-medium mb-1">Tool Name *</label>
                        <Input value={tool.name} onChange={e => { const t = [...formData.tools]; t[index] = {...t[index], name: e.target.value}; setFormData({...formData, tools: t}); }} placeholder="e.g., search_products" required />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Type</label>
                        <Select value={tool.type} onValueChange={v => { const t = [...formData.tools]; t[index] = {...t[index], type: v as AgentTool['type']}; setFormData({...formData, tools: t}); }}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="function">Function</SelectItem>
                            <SelectItem value="api">API Call</SelectItem>
                            <SelectItem value="webhook">Webhook</SelectItem>
                            <SelectItem value="database">Database Query</SelectItem>
                            <SelectItem value="search">Search</SelectItem>
                            <SelectItem value="calculation">Calculation</SelectItem>
                            <SelectItem value="custom">Custom</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Description</label>
                      <Textarea value={tool.description} onChange={e => { const t = [...formData.tools]; t[index] = {...t[index], description: e.target.value}; setFormData({...formData, tools: t}); }} rows={2} placeholder="What does this tool do?" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Parameters (JSON Schema)</label>
                      <Textarea value={JSON.stringify(tool.parameters, null, 2)} onChange={e => { try { const t = [...formData.tools]; t[index] = {...t[index], parameters: JSON.parse(e.target.value)}; setFormData({...formData, tools: t}); } catch {} }} rows={4} placeholder='{"type": "object", "properties": {}}' className="font-mono text-sm" />
                    </div>
                  </CardContent>
                </Card>
              ))}
              {formData.tools.length === 0 && (
                <div className="text-center py-8 text-slate-500">
                  <Wrench className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No tools added yet. Click "Add Tool" to give your agent capabilities.</p>
                </div>
              )}
            </CardContent>
            <CardFooter className="flex justify-between">
              <Button type="button" variant="outline" onClick={() => setActiveStep(2)}>Back</Button>
              <Button type="button" onClick={() => setActiveStep(4)}>Next</Button>
            </CardFooter>
          </Card>
        )}

        {/* Step 4: Advanced */}
        {activeStep === 4 && (
          <Card>
            <CardHeader>
              <CardTitle>Advanced Settings</CardTitle>
              <p className="text-slate-500">Configure guardrails, examples, and sharing options</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Guardrails (JSON)</label>
                <Textarea value={JSON.stringify(formData.guardrails, null, 2)} onChange={e => { try { setFormData({...formData, guardrails: JSON.parse(e.target.value)}); } catch {} }} rows={4} placeholder='{"blocked_topics": [], "require_citations": true}' className="font-mono text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Examples (JSON Array)</label>
                <Textarea value={JSON.stringify(formData.examples, null, 2)} onChange={e => { try { setFormData({...formData, examples: JSON.parse(e.target.value)}); } catch {} }} rows={4} placeholder='[{"input": "Hello", "output": "Hi there!"}]' className="font-mono text-sm" />
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={formData.is_template} onChange={e => setFormData({...formData, is_template: e.target.checked})} className="rounded border-slate-300 text-violet-600 focus:ring-violet-500" />
                  <span className="text-sm">Save as Template</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={formData.is_public} onChange={e => setFormData({...formData, is_public: e.target.checked})} className="rounded border-slate-300 text-violet-600 focus:ring-violet-500" />
                  <span className="text-sm">Make Public</span>
                </label>
              </div>
            </CardContent>
            <CardFooter className="flex justify-between">
              <Button type="button" variant="outline" onClick={() => setActiveStep(3)}>Back</Button>
              <Button type="submit">Create Agent</Button>
            </CardFooter>
          </Card>
        )}
      </form>
    </div>
  );
}

// Agent Detail Modal
function AgentDetailModal({ agent, onClose, onExecute, onUpdateStatus, onDuplicate, onDelete }: { agent: AIAgent; onClose: () => void; onExecute: (id: string, input: string) => void; onUpdateStatus: (id: string, status: AIAgent['status']) => void; onDuplicate: (id: string, name: string) => void; onDelete: (id: string) => void }) {
  const [executeInput, setExecuteInput] = useState('');
  const [duplicateName, setDuplicateName] = useState('');

  const TypeIcon = typeIcons[agent.type] || Bot;

  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100">
              <TypeIcon className="h-6 w-6 text-violet-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{agent.name}</h2>
              <p className="text-slate-500">{agent.type} • {agent.model}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="config">Configuration</TabsTrigger>
            <TabsTrigger value="tools">Tools</TabsTrigger>
            <TabsTrigger value="executions">Executions</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Status" value={<Badge className={cn(statusColors[agent.status])}>{agent.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
              <StatCard label="Type" value={<Badge className={cn(typeColors[agent.type])}>{agent.type}</Badge>} icon={<Bot className="h-5 w-5" />} />
              <StatCard label="Executions" value={agent.execution_count} icon={<Activity className="h-5 w-5" />} />
              <StatCard label="Success Rate" value={agent.execution_count > 0 ? `${((agent.success_count / agent.execution_count) * 100).toFixed(1)}%` : 'N/A'} icon={<CheckCircle className="h-5 w-5" />} />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader className="flex items-center justify-between">
                  <CardTitle>Execute Agent</CardTitle>
                  <Badge variant="outline">{agent.provider}</Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Textarea value={executeInput} onChange={e => setExecuteInput(e.target.value)} rows={3} placeholder="Enter input for the agent..." />
                  <div className="flex gap-2">
                    <Button onClick={() => onExecute(agent.id, executeInput)} disabled={!executeInput.trim()}>
                      <Play className="h-4 w-4 mr-2" /> Run Agent
                    </Button>
                    <Button variant="outline" onClick={() => setExecuteInput('')}>Clear</Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>Agent Info</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  <p><strong>Description:</strong> {agent.description || 'No description'}</p>
                  <p><strong>Model:</strong> {agent.model} ({agent.provider})</p>
                  <p><strong>Temperature:</strong> {agent.temperature}</p>
                  <p><strong>Max Tokens:</strong> {agent.max_tokens}</p>
                  <p><strong>Max Iterations:</strong> {agent.max_iterations}</p>
                  <p><strong>Max Tool Calls:</strong> {agent.max_tool_calls}</p>
                  <p><strong>Memory:</strong> {agent.enable_memory ? 'Enabled' : 'Disabled'} {agent.enable_memory ? `(${agent.memory_window} window)` : ''}</p>
                  <p><strong>Tools:</strong> {agent.tools.length}</p>
                  <p><strong>Avg Execution Time:</strong> {agent.avg_execution_time_ms}ms</p>
                  <p><strong>Last Executed:</strong> {agent.last_executed_at ? format(new Date(agent.last_executed_at), 'MMM dd, HH:mm') : 'Never'}</p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="flex items-center justify-between"><CardTitle>Actions</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {agent.status === 'active' && (
                    <Button variant="outline" size="sm" onClick={() => onUpdateStatus(agent.id, 'inactive')}>
                      <Pause className="h-4 w-4 mr-1" /> Pause
                    </Button>
                  )}
                  {agent.status === 'inactive' && (
                    <Button size="sm" onClick={() => onUpdateStatus(agent.id, 'active')}>
                      <Play className="h-4 w-4 mr-1" /> Activate
                    </Button>
                  )}
                  {agent.status === 'draft' && (
                    <Button size="sm" onClick={() => onUpdateStatus(agent.id, 'active')}>
                      <CheckCircle className="h-4 w-4 mr-1" /> Activate
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => { const name = prompt('New name:', `${agent.name} (copy)`); if (name) onDuplicate(agent.id, name); }}>
                    <Copy className="h-4 w-4 mr-1" /> Duplicate
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => { if (confirm('Delete this agent?')) onDelete(agent.id); }} className="text-red-600 hover:text-red-700">
                    <Trash2 className="h-4 w-4 mr-1" /> Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="config" className="space-y-6">
            <Card>
              <CardHeader><CardTitle>System Prompt</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-sm bg-slate-100 p-4 rounded overflow-auto max-h-96 whitespace-pre-wrap">{agent.system_prompt || 'No system prompt set'}</pre>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Guardrails</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-64">{JSON.stringify(agent.guardrails, null, 2)}</pre>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Examples</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-64">{JSON.stringify(agent.examples, null, 2)}</pre>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Memory Config</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-64">{JSON.stringify(agent.memory_config, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="tools" className="space-y-4">
            {agent.tools.length === 0 ? (
              <p className="text-slate-500 text-center py-8">No tools configured</p>
            ) : (
              <div className="space-y-3">
                {agent.tools.map((tool, index) => (
                  <Card key={index}>
                    <CardHeader className="flex flex-row items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-slate-400 font-mono">#{index + 1}</span>
                        <div className="p-2 bg-violet-100 rounded">
                          <Wrench className="h-4 w-4 text-violet-600" />
                        </div>
                        <div>
                          <h4 className="font-medium">{tool.name}</h4>
                          <p className="text-sm text-slate-500">{tool.type} • {tool.description}</p>
                        </div>
                      </div>
                      <Badge variant="outline">{tool.type}</Badge>
                    </CardHeader>
                    <CardContent>
                      <pre className="text-xs bg-slate-100 p-3 rounded overflow-auto max-h-48">{JSON.stringify(tool.parameters, null, 2)}</pre>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="executions">
            <p className="text-slate-500 text-center py-8">Execution history would be displayed here</p>
          </TabsContent>
        </Tabs>
      </div>
    </Modal>
  );
}

// Execution Detail Modal
function ExecutionDetailModal({ execution, onClose }: { execution: AgentExecution; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">Execution #{execution.id.slice(0, 8)}</h2>
            <p className="text-slate-500">{execution.agent_name}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(executionStatusColors[execution.status])}>{execution.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Steps" value={execution.steps.length} icon={<List className="h-5 w-5" />} />
          <StatCard label="Tokens" value={execution.tokens_used.total} icon={<Database className="h-5 w-5" />} />
          <StatCard label="Time" value={`${execution.execution_time_ms}ms`} icon={<Clock className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Input</CardTitle></CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap">{execution.input}</p>
          </CardContent>
        </Card>

        {execution.output && (
          <Card>
            <CardHeader><CardTitle>Output</CardTitle></CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap">{execution.output}</p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle>Execution Steps ({execution.steps.length})</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {execution.steps.map((step, index) => (
                <div key={index} className="p-4 bg-slate-50 rounded-lg border-l-4 border-violet-500">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs font-mono text-slate-500">Step {step.step}</span>
                    <Badge variant="outline" className="text-xs capitalize">{step.type}</Badge>
                    {step.tool_name && <Badge variant="secondary" className="text-xs">{step.tool_name}</Badge>}
                    <span className="text-xs text-slate-400 ml-auto">{format(new Date(step.timestamp), 'HH:mm:ss')}</span>
                  </div>
                  <p className="text-sm text-slate-700">{step.content}</p>
                  {step.tool_input && (
                    <details className="mt-2">
                      <summary className="text-xs text-slate-500 cursor-pointer">Tool Input</summary>
                      <pre className="text-xs bg-slate-100 p-2 rounded mt-1 overflow-auto">{JSON.stringify(step.tool_input, null, 2)}</pre>
                    </details>
                  )}
                  {step.tool_output && (
                    <details className="mt-2">
                      <summary className="text-xs text-slate-500 cursor-pointer">Tool Output</summary>
                      <pre className="text-xs bg-slate-100 p-2 rounded mt-1 overflow-auto">{JSON.stringify(step.tool_output, null, 2)}</pre>
                    </details>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {execution.error_message && (
          <Card className="border-red-200">
            <CardHeader><CardTitle className="text-red-700">Error</CardTitle></CardHeader>
            <CardContent><p className="text-red-600">{execution.error_message}</p></CardContent>
          </Card>
        )}
      </div>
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

async function createFromTemplate(template: AgentTemplate) {
  console.log('Create from template:', template.type);
}

async function executeAgent(agentId: string) {
  const input = prompt('Enter input for the agent:');
  if (input) {
    // Would call execute
    console.log('Execute agent:', agentId, input);
  }
}

async function duplicateAgent(agentId: string) {
  const name = prompt('New name:');
  if (name) {
    // Would call duplicate
    console.log('Duplicate agent:', agentId, name);
  }
}
