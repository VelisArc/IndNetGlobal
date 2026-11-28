'use client';

import React, { useState } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Brain, TrendingUp, DollarSign, Zap, Shield, MessageSquare, Bot, FileText, Network, GitBranch, Activity, Cpu, FlaskConical } from 'lucide-react';
import { AIChatInterface } from '@/components/ai/AIChatInterface';
import { PredictiveAnalyticsDashboard } from '@/components/ai/PredictiveAnalyticsDashboard';
import { CostOptimizationDashboard } from '@/components/ai/CostOptimizationDashboard';
import { DocumentIntelligence } from '@/components/ai/DocumentIntelligence';
import { AutoMLDashboard } from '@/components/ai/AutoMLDashboard';
import { CausalAnalysisDashboard } from '@/components/ai/CausalAnalysisDashboard';
import { GraphNeuralNetworkDashboard } from '@/components/ai/GraphNeuralNetworkDashboard';
import { MLOpsDashboard } from '@/components/ai/MLOpsDashboard';
import { SimulationDashboard } from '@/components/ai/SimulationDashboard';
import { cn } from '@/lib/utils';

type AITab = 'chat' | 'predictive' | 'cost' | 'documents' | 'agents' | 'workflows' | 'automl' | 'causal' | 'gnn' | 'mlops' | 'simulation';

const tabConfig: Record<AITab, { label: string; icon: React.ReactNode; description: string }> = {
  chat: {
    label: 'AI Chat',
    icon: <MessageSquare className="h-4 w-4" />,
    description: 'Conversational AI assistant for procurement queries',
  },
  predictive: {
    label: 'Predictive Analytics',
    icon: <TrendingUp className="h-4 w-4" />,
    description: 'Demand forecasting, price trends & supplier risk scoring',
  },
  cost: {
    label: 'Cost Optimization',
    icon: <DollarSign className="h-4 w-4" />,
    description: 'Spend analysis, savings opportunities & substitution finder',
  },
  documents: {
    label: 'Document Intelligence',
    icon: <FileText className="h-4 w-4" />,
    description: 'Quote analysis, invoice verification & contract review',
  },
  agents: {
    label: 'AI Agents',
    icon: <Bot className="h-4 w-4" />,
    description: 'Autonomous agents for procurement automation',
  },
  workflows: {
    label: 'Workflow Builder',
    icon: <Zap className="h-4 w-4" />,
    description: 'Visual workflow designer with AI generation',
  },
  automl: {
    label: 'AutoML Platform',
    icon: <FlaskConical className="h-4 w-4" />,
    description: 'Automated ML pipeline with feature engineering & hyperparameter tuning',
  },
  causal: {
    label: 'Causal Analysis',
    icon: <GitBranch className="h-4 w-4" />,
    description: 'Root cause analysis, treatment effects & counterfactual reasoning',
  },
  gnn: {
    label: 'Graph Neural Networks',
    icon: <Network className="h-4 w-4" />,
    description: 'Supplier networks, risk propagation & graph-based learning',
  },
  mlops: {
    label: 'MLOps Platform',
    icon: <Cpu className="h-4 w-4" />,
    description: 'Model registry, experiments, deployments & A/B testing',
  },
  simulation: {
    label: 'Simulation & Digital Twin',
    icon: <Activity className="h-4 w-4" />,
    description: 'Monte Carlo, stress testing, scenario planning & digital twins',
  },
};

export default function AIAssistantPage() {
  const [activeTab, setActiveTab] = useState<AITab>('chat');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-full mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="lg:hidden p-2 rounded-lg hover:bg-slate-100"
                aria-label="Toggle sidebar"
              >
                <MessageSquare className="h-5 w-5 text-slate-600" />
              </button>
              <div>
                <h1 className="text-xl font-bold text-slate-900">AI Assistant</h1>
                <p className="text-sm text-slate-500">{tabConfig[activeTab].description}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="secondary" className="text-xs">
                <Brain className="h-3 w-3 mr-1" /> Powered by GPT-4o
              </Badge>
              <Badge variant="outline" className="text-xs">
                <Shield className="h-3 w-3 mr-1" /> Enterprise Grade
              </Badge>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="border-t border-slate-200">
          <div className="max-w-full mx-auto px-4 sm:px-6 lg:px-8">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid grid-cols-3 md:grid-cols-6 lg:grid-cols-11 gap-1 p-1 bg-slate-50 rounded-lg w-full">
                {(['chat', 'predictive', 'cost', 'documents', 'agents', 'workflows', 'automl', 'causal', 'gnn', 'mlops', 'simulation'] as AITab[]).map(tab => (
                  <TabsTrigger
                    key={tab}
                    value={tab}
                    className="flex flex-col items-center gap-1 px-3 py-2.5 text-xs min-h-[56px] justify-center"
                  >
                    <span className="flex items-center justify-center">{tabConfig[tab].icon}</span>
                    <span className="font-medium">{tabConfig[tab].label}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <TabsContent value={activeTab} className="animate-fade-in">
          {activeTab === 'chat' && <AIChatInterface />}
          {activeTab === 'predictive' && <PredictiveAnalyticsDashboard />}
          {activeTab === 'cost' && <CostOptimizationDashboard />}
          {activeTab === 'documents' && <DocumentIntelligence />}
          {activeTab === 'agents' && <AgentsDashboard />}
          {activeTab === 'workflows' && <WorkflowsDashboard />}
          {activeTab === 'automl' && <AutoMLDashboard />}
          {activeTab === 'causal' && <CausalAnalysisDashboard />}
          {activeTab === 'gnn' && <GraphNeuralNetworkDashboard />}
          {activeTab === 'mlops' && <MLOpsDashboard />}
          {activeTab === 'simulation' && <SimulationDashboard />}
        </TabsContent>
      </main>
    </div>
  );
}

function AgentsDashboard() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">AI Agents</h2>
          <p className="text-slate-500">Manage autonomous agents for procurement automation</p>
        </div>
        <div className="flex gap-2">
          <button className="px-4 py-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 transition-colors text-sm font-medium flex items-center gap-2">
            <Bot className="h-4 w-4" /> Create Agent
          </button>
          <button className="px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors text-sm font-medium flex items-center gap-2">
            <Bot className="h-4 w-4" /> From Template
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[
          { name: 'Procurement Agent', type: 'Procurement', status: 'active', description: 'Automates quote analysis, supplier matching & PO creation', runs: 142, success: 94 },
          { name: 'Inventory Optimizer', type: 'Inventory', status: 'active', description: 'Monitors stock levels, forecasts demand & triggers reorders', runs: 89, success: 97 },
          { name: 'Supplier Risk Monitor', type: 'Risk', status: 'active', description: 'Continuously assesses supplier financial & operational risk', runs: 56, success: 91 },
          { name: 'Cost Reduction Agent', type: 'Cost', status: 'paused', description: 'Identifies savings through volume discounts & substitution', runs: 34, success: 88 },
          { name: 'Invoice Processor', type: 'Finance', status: 'active', description: '3-way match verification & automated approval routing', runs: 203, success: 99 },
          { name: 'Contract Analyzer', type: 'Legal', status: 'active', description: 'Extracts key terms, obligations & compliance gaps', runs: 28, success: 93 },
        ].map((agent, i) => (
          <div key={i} className="p-4 bg-white rounded-xl border border-slate-200 hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-violet-100 rounded-lg">
                  <Bot className="h-5 w-5 text-violet-600" />
                </div>
                <div>
                  <h3 className="font-medium text-slate-900">{agent.name}</h3>
                  <p className="text-xs text-slate-500 capitalize">{agent.type} Agent</p>
                </div>
              </div>
              <span className={cn('px-2 py-1 rounded-full text-xs font-medium', agent.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')}>
                {agent.status}
              </span>
            </div>
            <p className="text-sm text-slate-600 mb-3">{agent.description}</p>
            <div className="grid grid-cols-2 gap-2 mb-4">
              <div className="p-2 bg-slate-50 rounded-lg">
                <p className="text-xs text-slate-500">Total Runs</p>
                <p className="font-bold text-slate-900">{agent.runs}</p>
              </div>
              <div className="p-2 bg-slate-50 rounded-lg">
                <p className="text-xs text-slate-500">Success Rate</p>
                <p className="font-bold text-emerald-600">{agent.success}%</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button className="flex-1 px-3 py-1.5 text-xs font-medium text-violet-600 hover:bg-violet-50 rounded-lg transition-colors">Configure</button>
              <button className="flex-1 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">View Logs</button>
              <button className="flex-1 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Run</button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8">
        <h3 className="text-lg font-bold text-slate-900 mb-4">Agent Templates</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { name: 'Quote Analysis Agent', category: 'Procurement', complexity: 'Medium', description: 'Analyzes supplier quotes, compares prices, identifies anomalies' },
            { name: 'Supplier Onboarding Agent', category: 'Supplier Mgmt', complexity: 'High', description: 'Automates qualification, risk assessment & approval workflow' },
            { name: 'Inventory Reorder Agent', category: 'Inventory', complexity: 'Low', description: 'Monitors stock, forecasts demand, creates POs automatically' },
            { name: 'Invoice 3-Way Match Agent', category: 'Finance', complexity: 'Medium', description: 'Matches invoices to POs & GRNs, routes exceptions' },
            { name: 'Contract Review Agent', category: 'Legal', complexity: 'High', description: 'Extracts terms, checks compliance, flags risks' },
            { name: 'Cost Optimization Agent', category: 'Cost', complexity: 'High', description: 'Finds volume discounts, substitutions, spec optimizations' },
          ].map((template, i) => (
            <div key={i} className="p-4 bg-white rounded-xl border border-slate-200 hover:shadow-md transition-shadow">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 bg-emerald-100 rounded-lg">
                  <Zap className="h-5 w-5 text-emerald-600" />
                </div>
                <div>
                  <h4 className="font-medium text-slate-900">{template.name}</h4>
                  <p className="text-xs text-slate-500">{template.category}</p>
                </div>
              </div>
              <p className="text-sm text-slate-600 mb-3">{template.description}</p>
              <div className="flex items-center justify-between">
                <Badge variant="outline" className="text-xs">{template.complexity}</Badge>
                <button className="text-sm font-medium text-violet-600 hover:text-violet-700">Deploy</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function WorkflowsDashboard() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Workflow Builder</h2>
          <p className="text-slate-500">Design, deploy & monitor automated procurement workflows</p>
        </div>
        <div className="flex gap-2">
          <button className="px-4 py-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 transition-colors text-sm font-medium flex items-center gap-2">
            <Zap className="h-4 w-4" /> Generate with AI
          </button>
          <button className="px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors text-sm font-medium flex items-center gap-2">
            <FileText className="h-4 w-4" /> From Template
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[
          { name: 'PO Approval Workflow', status: 'running', runs: 156, avgTime: '12m', description: 'Multi-level approval with budget checks & routing' },
          { name: 'Supplier Onboarding', status: 'running', runs: 23, avgTime: '45m', description: 'End-to-end qualification, risk assessment & setup' },
          { name: 'Invoice 3-Way Match', status: 'running', runs: 1247, avgTime: '3m', description: 'Automated PO/GRN/Invoice matching & routing' },
          { name: 'Quote Comparison', status: 'draft', runs: 0, avgTime: '5m', description: 'AI-powered quote analysis & recommendation' },
          { name: 'Contract Renewal Alert', status: 'scheduled', runs: 12, avgTime: '1m', description: 'Monitors expiring contracts & triggers reviews' },
          { name: 'Inventory Reorder', status: 'running', runs: 89, avgTime: '2m', description: 'Stock monitoring & automated PO generation' },
        ].map((wf, i) => (
          <div key={i} className="p-4 bg-white rounded-xl border border-slate-200 hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-violet-100 rounded-lg">
                  <Zap className="h-5 w-5 text-violet-600" />
                </div>
                <div>
                  <h3 className="font-medium text-slate-900">{wf.name}</h3>
                  <p className="text-xs text-slate-500">{wf.runs} runs • Avg {wf.avgTime}</p>
                </div>
              </div>
              <Badge variant={wf.status === 'running' ? 'default' : wf.status === 'draft' ? 'secondary' : 'outline'}>
                {wf.status}
              </Badge>
            </div>
            <p className="text-sm text-slate-600 mb-3">{wf.description}</p>
            <div className="flex gap-2">
              <button className="flex-1 px-3 py-1.5 text-xs font-medium text-violet-600 hover:bg-violet-50 rounded-lg transition-colors">Edit</button>
              <button className="flex-1 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">View Runs</button>
              <button className="flex-1 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">{wf.status === 'running' ? 'Pause' : 'Run'}</button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8">
        <h3 className="text-lg font-bold text-slate-900 mb-4">Workflow Templates</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { name: 'Purchase Order Approval', category: 'Procurement', steps: 8, complexity: 'Medium', description: 'Multi-level approval with amount-based routing & budget checks' },
            { name: 'Supplier Onboarding', category: 'Supplier Mgmt', steps: 12, complexity: 'High', description: 'Qualification, risk assessment, document collection & approval' },
            { name: 'Invoice Processing', category: 'Finance', steps: 6, complexity: 'Medium', description: '3-way match, exception handling & payment scheduling' },
            { name: 'Contract Review', category: 'Legal', steps: 10, complexity: 'High', description: 'Term extraction, compliance check, risk flagging & approval' },
            { name: 'Inventory Replenishment', category: 'Inventory', steps: 5, complexity: 'Low', description: 'Stock monitoring, demand forecast & automated PO creation' },
            { name: 'Quote Evaluation', category: 'Procurement', steps: 7, complexity: 'Medium', description: 'AI analysis, comparison matrix & recommendation generation' },
          ].map((template, i) => (
            <div key={i} className="p-4 bg-white rounded-xl border border-slate-200 hover:shadow-md transition-shadow">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 bg-emerald-100 rounded-lg">
                  <FileText className="h-5 w-5 text-emerald-600" />
                </div>
                <div className="flex-1">
                  <h4 className="font-medium text-slate-900">{template.name}</h4>
                  <p className="text-xs text-slate-500">{template.category}</p>
                </div>
              </div>
              <p className="text-sm text-slate-600 mb-3">{template.description}</p>
              <div className="flex items-center justify-between">
                <div className="flex gap-2">
                  <Badge variant="outline" className="text-xs">{template.steps} steps</Badge>
                  <Badge variant="outline" className="text-xs">{template.complexity}</Badge>
                </div>
                <button className="text-sm font-medium text-violet-600 hover:text-violet-700">Use Template</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8">
        <h3 className="text-lg font-bold text-slate-900 mb-4">Process Discovery</h3>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Discover Automation Opportunities</CardTitle>
            <Badge variant="outline">Beta</Badge>
          </CardHeader>
          <CardContent>
            <p className="text-slate-600 mb-4">Analyze your team's activity logs to find repetitive processes that can be automated.</p>
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <label className="block text-sm font-medium mb-1">Date Range</label>
                <div className="flex gap-2">
                  <input type="date" className="flex-1 rounded-lg border border-slate-200 px-3 py-2" defaultValue="2026-01-01" />
                  <input type="date" className="flex-1 rounded-lg border border-slate-200 px-3 py-2" defaultValue="2026-11-27" />
                </div>
              </div>
              <div className="flex-1">
                <label className="block text-sm font-medium mb-1">Min Frequency</label>
                <input type="number" className="w-full rounded-lg border border-slate-200 px-3 py-2" defaultValue="5" min="1" />
              </div>
              <button className="px-6 py-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 transition-colors font-medium self-end flex items-center gap-2">
                <Zap className="h-4 w-4" /> Discover Processes
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}