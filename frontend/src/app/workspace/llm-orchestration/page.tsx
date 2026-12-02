'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription,
  Button, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
  Table, TableHeader, TableHead, TableRow, TableCell, TableBody,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Badge, Alert, AlertDescription, Dialog, DialogTrigger, DialogContent,
  DialogHeader, DialogTitle, DialogDescription, Textarea, Label,
  Separator, ScrollArea, Tooltip, TooltipProvider, TooltipTrigger, TooltipContent,
  Avatar, AvatarFallback, AvatarImage, Progress, ToggleGroup, ToggleGroupItem,
  Popover, PopoverTrigger, PopoverContent, Checkbox, Switch,
} from '@/components/ui';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { format, formatDistanceToNow } from 'date-fns';
import {
  Bot,
  Brain,
  Zap,
  Database,
  FileText,
  Settings,
  Plus,
  Search,
  Filter,
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  Square as Stop,
  RefreshCw,
  Trash2,
  Edit,
  Eye,
  Copy,
  Download,
  Upload,
  BarChart,
  DollarSign,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Loader2,
  Sparkles,
  Network,
  Layers,
  Terminal,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Menu,
  X,
  Save,
  Send,
  MessageSquare,
  Code,
  Globe,
  Lock,
  Unlock,
  Key,
  Shield,
  Users,
  Cloud,
} from '@/components/icons/lucide-fallback';

const LLMOrchestrationPage = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('models');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProvider, setSelectedProvider] = useState('all');
  const [selectedModelType, setSelectedModelType] = useState('all');
  const [selectedPurpose, setSelectedPurpose] = useState('all');

  // Mock data for demonstration
  const mockModels = [
    { id: '1', provider: 'openai', modelId: 'gpt-4-turbo', displayName: 'GPT-4 Turbo', modelType: 'chat', purposes: ['general_chat', 'contract_analysis', 'code_generation'], maxTokens: 128000, temperature: 0.7, costPer1kInput: 0.01, costPer1kOutput: 0.03, isActive: true, isDefault: true, priority: 10 },
    { id: '2', provider: 'anthropic', modelId: 'claude-3-opus', displayName: 'Claude 3 Opus', modelType: 'chat', purposes: ['contract_analysis', 'negotiation', 'report_generation'], maxTokens: 200000, temperature: 0.5, costPer1kInput: 0.015, costPer1kOutput: 0.075, isActive: true, isDefault: false, priority: 20 },
    { id: '3', provider: 'azure_openai', modelId: 'gpt-4', displayName: 'Azure GPT-4', modelType: 'chat', purposes: ['general_chat', 'sql_generation', 'summarization'], maxTokens: 8192, temperature: 0.7, costPer1kInput: 0.03, costPer1kOutput: 0.06, isActive: true, isDefault: false, priority: 30 },
    { id: '4', provider: 'bedrock', modelId: 'llama-3-70b', displayName: 'Llama 3 70B', modelType: 'chat', purposes: ['general_chat', 'extraction', 'classification'], maxTokens: 8192, temperature: 0.6, costPer1kInput: 0.001, costPer1kOutput: 0.001, isActive: false, isDefault: false, priority: 40 },
    { id: '5', provider: 'cohere', modelId: 'command-r-plus', displayName: 'Command R+', modelType: 'chat', purposes: ['rag_query', 'summarization'], maxTokens: 128000, temperature: 0.3, costPer1kInput: 0.003, costPer1kOutput: 0.015, isActive: true, isDefault: false, priority: 50 },
  ];

  const mockTemplates = [
    { id: '1', name: 'Contract Analysis', version: 3, type: 'system', description: 'Analyze contract for risks and compliance', isActive: true, isSystem: true, updatedAt: '2026-11-20' },
    { id: '2', name: 'Supplier Evaluation', version: 2, type: 'user', description: 'Evaluate supplier based on criteria', isActive: true, isSystem: false, updatedAt: '2026-11-18' },
    { id: '3', name: 'Spend Analysis Report', version: 1, type: 'assistant', description: 'Generate spend analysis report', isActive: true, isSystem: false, updatedAt: '2026-11-15' },
    { id: '4', name: 'Risk Assessment', version: 4, type: 'system', description: 'Assess supplier and contract risks', isActive: true, isSystem: true, updatedAt: '2026-11-22' },
    { id: '5', name: 'Negotiation Strategy', version: 2, type: 'user', description: 'Generate negotiation talking points', isActive: false, isSystem: false, updatedAt: '2026-11-10' },
  ];

  const mockChains = [
    { id: '1', name: 'Contract Review Pipeline', version: 2, description: 'Multi-step contract analysis with risk scoring', steps: 5, isActive: true, isPublished: true, lastRun: '2026-11-25' },
    { id: '2', name: 'Supplier Onboarding', version: 1, description: 'Automated supplier evaluation and scoring', steps: 4, isActive: true, isPublished: true, lastRun: '2026-11-24' },
    { id: '3', name: 'Spend Optimization', version: 3, description: 'Analyze spend patterns and recommend savings', steps: 6, isActive: true, isPublished: false, lastRun: '2026-11-23' },
    { id: '4', name: 'RAG Query Pipeline', version: 1, description: 'Retrieve and generate answers from knowledge base', steps: 3, isActive: true, isPublished: true, lastRun: '2026-11-25' },
    { id: '5', name: 'Demand Forecasting', version: 2, description: 'Time series forecasting with multiple models', steps: 4, isActive: false, isPublished: false, lastRun: '2026-11-20' },
  ];

  const mockExecutions = [
    { id: '1', chainName: 'Contract Review Pipeline', status: 'completed', input: { contractId: 'CTR-001' }, output: { riskScore: 35, issues: 3 }, tokensUsed: 2450, cost: 0.045, duration: '12.3s', startedAt: '2026-11-25T10:30:00' },
    { id: '2', chainName: 'Supplier Onboarding', status: 'completed', input: { supplierId: 'SUP-045' }, output: { score: 82, approved: true }, tokensUsed: 1890, cost: 0.032, duration: '8.7s', startedAt: '2026-11-25T09:15:00' },
    { id: '3', chainName: 'Spend Optimization', status: 'running', input: { category: 'IT Services' }, output: null, tokensUsed: 0, cost: 0, duration: '0s', startedAt: '2026-11-25T11:00:00' },
    { id: '4', chainName: 'RAG Query Pipeline', status: 'completed', input: { query: 'payment terms for supplier ABC' }, output: { answer: 'Net 30 days...', sources: 3 }, tokensUsed: 1200, cost: 0.018, duration: '3.2s', startedAt: '2026-11-25T08:45:00' },
    { id: '5', chainName: 'Demand Forecasting', status: 'failed', input: { productId: 'PROD-123' }, output: null, tokensUsed: 500, cost: 0.008, duration: '15.1s', startedAt: '2026-11-25T07:30:00' },
  ];

  const mockAnalytics = {
    totalRequests: 12543,
    successfulRequests: 12187,
    failedRequests: 356,
    totalTokens: 45234000,
    totalCost: 1247.85,
    avgLatency: 847,
    byModel: [
      { model: 'GPT-4 Turbo', requests: 5420, tokens: 18500000, cost: 523.40 },
      { model: 'Claude 3 Opus', requests: 3210, tokens: 12300000, cost: 412.75 },
      { model: 'Azure GPT-4', requests: 2100, tokens: 8900000, cost: 234.50 },
      { model: 'Llama 3 70B', requests: 1213, tokens: 3800000, cost: 45.60 },
      { model: 'Command R+', requests: 600, tokens: 1734000, cost: 31.60 },
    ],
    byPurpose: [
      { purpose: 'Contract Analysis', requests: 3200, cost: 345.20 },
      { purpose: 'General Chat', requests: 2800, cost: 189.40 },
      { purpose: 'RAG Query', requests: 2100, cost: 156.70 },
      { purpose: 'Code Generation', requests: 1800, cost: 134.50 },
      { purpose: 'Summarization', requests: 1500, cost: 89.30 },
      { purpose: 'Risk Assessment', requests: 1143, cost: 123.80 },
    ],
  };

  const mockKBs = [
    { id: '1', name: 'Contract Templates', documents: 245, chunks: 12340, embeddingModel: 'text-embedding-3-large', status: 'active', lastSync: '2026-11-25T06:00:00' },
    { id: '2', name: 'Supplier Knowledge Base', documents: 189, chunks: 8760, embeddingModel: 'text-embedding-3-large', status: 'active', lastSync: '2026-11-25T06:00:00' },
    { id: '3', name: 'Regulatory Compliance', documents: 67, chunks: 3420, embeddingModel: 'text-embedding-3-small', status: 'active', lastSync: '2026-11-24T06:00:00' },
    { id: '4', name: 'Product Catalog', documents: 523, chunks: 25670, embeddingModel: 'text-embedding-3-large', status: 'indexing', lastSync: '2026-11-25T10:30:00' },
  ];

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
      completed: 'default',
      running: 'secondary',
      failed: 'destructive',
      pending: 'outline',
      active: 'default',
      inactive: 'secondary',
      indexing: 'secondary',
    };
    return variants[status] || 'outline';
  };

  const getProviderIcon = (provider: string) => {
    const icons: Record<string, React.ReactNode> = {
      openai: <Bot className="w-4 h-4" />,
      anthropic: <Brain className="w-4 h-4" />,
      azure_openai: <Cloud className="w-4 h-4" />,
      bedrock: <Database className="w-4 h-4" />,
      cohere: <Network className="w-4 h-4" />,
      mistral: <Zap className="w-4 h-4" />,
      vertex_ai: <Globe className="w-4 h-4" />,
    };
    return icons[provider] || <Bot className="w-4 h-4" />;
  };

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">LLM Orchestration</h1>
          <p className="text-muted-foreground mt-1">
            Manage models, prompts, chains, and monitor AI executions across your organization
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm"><Plus className="w-4 h-4 mr-2" />Add Model</Button>
          <Button variant="outline" size="sm"><FileText className="w-4 h-4 mr-2" />Create Template</Button>
          <Button variant="outline" size="sm"><Layers className="w-4 h-4 mr-2" />Build Chain</Button>
          <Button><Sparkles className="w-4 h-4 mr-2" />New Execution</Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-7">
          <TabsTrigger value="models"><Bot className="w-4 h-4 mr-2" />Models</TabsTrigger>
          <TabsTrigger value="templates"><FileText className="w-4 h-4 mr-2" />Templates</TabsTrigger>
          <TabsTrigger value="chains"><Layers className="w-4 h-4 mr-2" />Chains</TabsTrigger>
          <TabsTrigger value="executions"><Terminal className="w-4 h-4 mr-2" />Executions</TabsTrigger>
          <TabsTrigger value="knowledge"><Database className="w-4 h-4 mr-2" />Knowledge Bases</TabsTrigger>
          <TabsTrigger value="analytics"><BarChart className="w-4 h-4 mr-2" />Analytics</TabsTrigger>
          <TabsTrigger value="benchmarks"><Shield className="w-4 h-4 mr-2" />Benchmarks</TabsTrigger>
        </TabsList>

        {/* Models Tab */}
        <TabsContent value="models" className="space-y-4 mt-4">
          <div className="flex flex-wrap gap-4">
            <Input placeholder="Search models..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-64" />
            <Select value={selectedProvider} onValueChange={setSelectedProvider} className="w-48">
              <SelectTrigger><SelectValue placeholder="All Providers" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Providers</SelectItem>
                <SelectItem value="openai">OpenAI</SelectItem>
                <SelectItem value="anthropic">Anthropic</SelectItem>
                <SelectItem value="azure_openai">Azure OpenAI</SelectItem>
                <SelectItem value="bedrock">AWS Bedrock</SelectItem>
                <SelectItem value="cohere">Cohere</SelectItem>
                <SelectItem value="mistral">Mistral</SelectItem>
                <SelectItem value="vertex_ai">Vertex AI</SelectItem>
              </SelectContent>
            </Select>
            <Select value={selectedModelType} onValueChange={setSelectedModelType} className="w-48">
              <SelectTrigger><SelectValue placeholder="All Types" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="chat">Chat</SelectItem>
                <SelectItem value="completion">Completion</SelectItem>
                <SelectItem value="embedding">Embedding</SelectItem>
                <SelectItem value="reasoning">Reasoning</SelectItem>
                <SelectItem value="multimodal">Multimodal</SelectItem>
              </SelectContent>
            </Select>
            <Select value={selectedPurpose} onValueChange={setSelectedPurpose} className="w-56">
              <SelectTrigger><SelectValue placeholder="All Purposes" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Purposes</SelectItem>
                <SelectItem value="general_chat">General Chat</SelectItem>
                <SelectItem value="contract_analysis">Contract Analysis</SelectItem>
                <SelectItem value="contract_drafting">Contract Drafting</SelectItem>
                <SelectItem value="negotiation">Negotiation</SelectItem>
                <SelectItem value="spend_analysis">Spend Analysis</SelectItem>
                <SelectItem value="supplier_evaluation">Supplier Evaluation</SelectItem>
                <SelectItem value="risk_assessment">Risk Assessment</SelectItem>
                <SelectItem value="demand_forecasting">Demand Forecasting</SelectItem>
                <SelectItem value="code_generation">Code Generation</SelectItem>
                <SelectItem value="rag_query">RAG Query</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10"></TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Provider</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Purposes</TableHead>
                    <TableHead>Context</TableHead>
                    <TableHead>Cost (1k)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-40">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockModels
                    .filter(m => {
                      if (searchQuery && !m.displayName.toLowerCase().includes(searchQuery.toLowerCase()) && !m.modelId.toLowerCase().includes(searchQuery.toLowerCase())) return false;
                      if (selectedProvider !== 'all' && m.provider !== selectedProvider) return false;
                      if (selectedModelType !== 'all' && m.modelType !== selectedModelType) return false;
                      if (selectedPurpose !== 'all' && !m.purposes.includes(selectedPurpose)) return false;
                      return true;
                    })
                    .map((model) => (
                      <TableRow key={model.id}>
                        <TableCell>
                          {getProviderIcon(model.provider)}
                        </TableCell>
                        <TableCell className="font-medium">{model.displayName}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">{model.provider.replace('_', ' ')}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">{model.modelType}</Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {model.purposes.map(p => (
                              <Badge key={p} variant="outline" className="text-xs">{p.replace('_', ' ')}</Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>{model.maxTokens.toLocaleString()}</TableCell>
                        <TableCell>${model.costPer1kInput}/${model.costPer1kOutput}</TableCell>
                        <TableCell>
                          <Badge variant={model.isActive ? 'default' : 'secondary'}>
                            {model.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                          {model.isDefault && <Badge variant="outline" className="ml-1">Default</Badge>}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon"><Eye className="w-4 h-4" /></Button>
                            <Button variant="ghost" size="icon"><Edit className="w-4 h-4" /></Button>
                            <Button variant="ghost" size="icon"><Play className="w-4 h-4" /></Button>
                            <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-500"><Trash2 className="w-4 h-4" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Templates Tab */}
        <TabsContent value="templates" className="space-y-4 mt-4">
          <div className="flex justify-between">
            <Input placeholder="Search templates..." className="w-64" />
            <Button><Plus className="w-4 h-4 mr-2" />Create Template</Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Version</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>System</TableHead>
                    <TableHead>Updated</TableHead>
                    <TableHead className="w-40">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockTemplates.map((template) => (
                    <TableRow key={template.id}>
                      <TableCell className="font-medium">{template.name}</TableCell>
                      <TableCell>v{template.version}</TableCell>
                      <TableCell><Badge variant="outline">{template.type}</Badge></TableCell>
                      <TableCell className="max-w-xs truncate">{template.description}</TableCell>
                      <TableCell><Badge variant={getStatusBadge(template.isActive ? 'active' : 'inactive')}>{template.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
                      <TableCell>{template.isSystem ? <Badge variant="secondary">System</Badge> : <Badge variant="outline">Custom</Badge>}</TableCell>
                      <TableCell>{template.updatedAt}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="icon"><Eye className="w-4 h-4" /></Button>
                          <Button variant="ghost" size="icon"><Edit className="w-4 h-4" /></Button>
                          <Button variant="ghost" size="icon"><Copy className="w-4 h-4" /></Button>
                          <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-500"><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Chains Tab */}
        <TabsContent value="chains" className="space-y-4 mt-4">
          <div className="flex justify-between">
            <Input placeholder="Search chains..." className="w-64" />
            <Button><Layers className="w-4 h-4 mr-2" />Build Chain</Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Version</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Steps</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Published</TableHead>
                    <TableHead>Last Run</TableHead>
                    <TableHead className="w-40">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockChains.map((chain) => (
                    <TableRow key={chain.id}>
                      <TableCell className="font-medium">{chain.name}</TableCell>
                      <TableCell>v{chain.version}</TableCell>
                      <TableCell className="max-w-xs truncate">{chain.description}</TableCell>
                      <TableCell>{chain.steps}</TableCell>
                      <TableCell><Badge variant={getStatusBadge(chain.isActive ? 'active' : 'inactive')}>{chain.isActive ? 'Active' : 'Inactive'}</Badge></TableCell>
                      <TableCell>{chain.isPublished ? <CheckCircle className="w-4 h-4 text-green-500" /> : <XCircle className="w-4 h-4 text-gray-400" />}</TableCell>
                      <TableCell>{chain.lastRun}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="icon"><Eye className="w-4 h-4" /></Button>
                          <Button variant="ghost" size="icon"><Edit className="w-4 h-4" /></Button>
                          <Button variant="ghost" size="icon"><Play className="w-4 h-4" /></Button>
                          <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-500"><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Executions Tab */}
        <TabsContent value="executions" className="space-y-4 mt-4">
          <div className="flex justify-between">
            <Input placeholder="Search executions..." className="w-64" />
            <Button><Sparkles className="w-4 h-4 mr-2" />New Execution</Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chain</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Input</TableHead>
                    <TableHead>Output</TableHead>
                    <TableHead>Tokens</TableHead>
                    <TableHead>Cost</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead className="w-40">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockExecutions.map((exec) => (
                    <TableRow key={exec.id}>
                      <TableCell className="font-medium">{exec.chainName}</TableCell>
                      <TableCell>
                        <Badge variant={getStatusBadge(exec.status)}>
                          {exec.status.charAt(0).toUpperCase() + exec.status.slice(1)}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-sm max-w-[200px] truncate">{JSON.stringify(exec.input)}</TableCell>
                      <TableCell className="font-mono text-sm max-w-[200px] truncate">{exec.output ? JSON.stringify(exec.output).substring(0, 50) + '...' : '-'}</TableCell>
                      <TableCell>{exec.tokensUsed.toLocaleString()}</TableCell>
                      <TableCell>${exec.cost.toFixed(4)}</TableCell>
                      <TableCell>{exec.duration}</TableCell>
                      <TableCell>{format(new Date(exec.startedAt), 'MMM d, HH:mm')}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="icon"><Eye className="w-4 h-4" /></Button>
                          <Button variant="ghost" size="icon"><Download className="w-4 h-4" /></Button>
                          {exec.status === 'running' && <Button variant="ghost" size="icon" className="text-red-500"><Stop className="w-4 h-4" /></Button>}
                          {exec.status !== 'running' && <Button variant="ghost" size="icon"><RefreshCw className="w-4 h-4" /></Button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Knowledge Bases Tab */}
        <TabsContent value="knowledge" className="space-y-4 mt-4">
          <div className="flex justify-between">
            <Input placeholder="Search knowledge bases..." className="w-64" />
            <Button><Database className="w-4 h-4 mr-2" />Create Knowledge Base</Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {mockKBs.map((kb) => (
              <Card key={kb.id}>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    {kb.name}
                    <Badge variant={getStatusBadge(kb.status)}>{kb.status}</Badge>
                  </CardTitle>
                  <CardDescription>Embedding: {kb.embeddingModel}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Documents</span>
                    <span className="font-medium">{kb.documents}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Chunks</span>
                    <span className="font-medium">{kb.chunks.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Last Sync</span>
                    <span className="font-medium">{format(new Date(kb.lastSync), 'MMM d, HH:mm')}</span>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button variant="outline" size="sm" className="flex-1"><Eye className="w-4 h-4 mr-1" />Browse</Button>
                    <Button variant="outline" size="sm" className="flex-1"><RefreshCw className="w-4 h-4 mr-1" />Reindex</Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Analytics Tab */}
        <TabsContent value="analytics" className="space-y-4 mt-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Requests</CardTitle>
                <Bot className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{mockAnalytics.totalRequests.toLocaleString()}</div>
                <p className="text-xs text-muted-foreground">{mockAnalytics.successfulRequests.toLocaleString()} successful, {mockAnalytics.failedRequests} failed</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Tokens</CardTitle>
                <Database className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{(mockAnalytics.totalTokens / 1000000).toFixed(1)}M</div>
                <p className="text-xs text-muted-foreground">Prompt + Completion</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Cost</CardTitle>
                <DollarSign className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">${mockAnalytics.totalCost.toLocaleString()}</div>
                <p className="text-xs text-muted-foreground">This billing period</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Avg Latency</CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{mockAnalytics.avgLatency}ms</div>
                <p className="text-xs text-muted-foreground">P50: 650ms | P95: 1.2s</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Cost by Model</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {mockAnalytics.byModel.map((m) => (
                    <div key={m.model} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                          <Bot className="w-4 h-4 text-primary" />
                        </div>
                        <span className="font-medium">{m.model}</span>
                      </div>
                      <div className="text-right">
                        <div className="font-bold">${m.cost.toFixed(2)}</div>
                        <div className="text-xs text-muted-foreground">{m.requests.toLocaleString()} reqs • {(m.tokens / 1000000).toFixed(1)}M tokens</div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Cost by Purpose</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {mockAnalytics.byPurpose.map((p) => (
                    <div key={p.purpose} className="flex items-center justify-between">
                      <span className="font-medium">{p.purpose.replace('_', ' ')}</span>
                      <div className="text-right">
                        <div className="font-bold">${p.cost.toFixed(2)}</div>
                        <div className="text-xs text-muted-foreground">{p.requests.toLocaleString()} requests</div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Benchmarks Tab */}
        <TabsContent value="benchmarks" className="space-y-4 mt-4">
          <div className="flex justify-between">
            <Input placeholder="Search benchmarks..." className="w-64" />
            <Button><Shield className="w-4 h-4 mr-2" />Run Benchmark</Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Model</TableHead>
                    <TableHead>Benchmark</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Max Score</TableHead>
                    <TableHead>Percentage</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="w-40">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[
                    { model: 'GPT-4 Turbo', benchmark: 'MMLU', category: 'Reasoning', score: 86.4, maxScore: 100, date: '2026-11-20' },
                    { model: 'Claude 3 Opus', benchmark: 'MMLU', category: 'Reasoning', score: 88.2, maxScore: 100, date: '2026-11-18' },
                    { model: 'GPT-4 Turbo', benchmark: 'HumanEval', category: 'Code', score: 92.1, maxScore: 100, date: '2026-11-20' },
                    { model: 'Claude 3 Opus', benchmark: 'HumanEval', category: 'Code', score: 89.7, maxScore: 100, date: '2026-11-18' },
                    { model: 'Command R+', benchmark: 'RAGBench', category: 'RAG', score: 78.5, maxScore: 100, date: '2026-11-15' },
                  ].map((b, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{b.model}</TableCell>
                      <TableCell>{b.benchmark}</TableCell>
                      <TableCell><Badge variant="outline">{b.category}</Badge></TableCell>
                      <TableCell>{b.score}</TableCell>
                      <TableCell>{b.maxScore}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={(b.score / b.maxScore) * 100} className="w-32" />
                          <span className="font-medium text-sm">{(b.score / b.maxScore * 100).toFixed(1)}%</span>
                        </div>
                      </TableCell>
                      <TableCell>{b.date}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon"><Eye className="w-4 h-4" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default LLMOrchestrationPage;