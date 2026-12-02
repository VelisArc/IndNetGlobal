'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiClient } from '@/lib/api';
import { useAccountAccess } from '@/lib/account-access';
import { formatDistanceToNow } from 'date-fns';

interface Agent {
  id: string;
  name: string;
  description?: string;
  type: string;
  status: string;
  capabilities: string[];
  tools: string[];
  performanceMetrics?: {
    tasksCompleted: number;
    successRate: number;
    avgResponseTimeMs: number;
    totalCostUsd: number;
  };
  isActive: boolean;
  isSystem: boolean;
  systemPrompt?: string;
  llmModelId?: string;
  createdAt: string;
  updatedAt: string;
}

interface Workflow {
  id: string;
  name: string;
  description?: string;
  coordinationPattern: string;
  status: string;
  steps: WorkflowStep[];
  isTemplate: boolean;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

interface WorkflowStep {
  id: string;
  name: string;
  agentType: string;
  agentId?: string;
  taskTemplate: string;
  dependsOn: string[];
  condition?: string;
}

interface Execution {
  id: string;
  workflowId: string;
  workflowName?: string;
  status: string;
  input: Record<string, any>;
  output?: Record<string, any>;
  currentStepId?: string;
  stepStatuses: Record<string, string>;
  totalTokens: number;
  totalCostUsd: number;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
}

interface Task {
  id: string;
  stepId: string;
  stepName?: string;
  agentId?: string;
  agentName?: string;
  agentType: string;
  status: string;
  taskInput: Record<string, any>;
  taskOutput?: Record<string, any>;
  tokensUsed: number;
  costUsd: number;
  durationMs: number;
  errorMessage?: string;
  startedAt?: string;
  completedAt?: string;
}

const AGENT_TYPES = [
  'procurement_specialist',
  'contract_analyst',
  'supplier_evaluator',
  'risk_assessor',
  'spend_analyzer',
  'negotiation_strategist',
  'compliance_checker',
  'demand_forecaster',
  'market_intelligence',
  'custom',
] as const;

const COORDINATION_PATTERNS = [
  'sequential',
  'parallel',
  'pipeline',
  'hierarchical',
  'consensus',
  'auction',
  'voting',
] as const;

const WORKFLOW_STATUSES = ['draft', 'pending', 'running', 'paused', 'completed', 'failed', 'cancelled'];
const EXECUTION_STATUSES = ['pending', 'running', 'paused', 'completed', 'failed', 'cancelled'];
const TASK_STATUSES = ['pending', 'assigned', 'in_progress', 'completed', 'failed', 'skipped'];
const AGENT_STATUSES = ['idle', 'initializing', 'running', 'waiting', 'completed', 'failed', 'terminated'];

export default function AIMultiAgentOrchestrationPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { hasAccess } = useAccountAccess();
  const [activeTab, setActiveTab] = useState<'agents' | 'workflows' | 'executions' | 'analytics'>('agents');
  
  // Agents
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(false);
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [agentForm, setAgentForm] = useState({
    name: '',
    description: '',
    type: 'procurement_specialist' as typeof AGENT_TYPES[number],
    systemPrompt: '',
    capabilities: '' as string,
    tools: '' as string,
    llmModelId: '',
  });

  // Workflows
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [workflowsLoading, setWorkflowsLoading] = useState(false);
  const [showWorkflowModal, setShowWorkflowModal] = useState(false);
  const [editingWorkflow, setEditingWorkflow] = useState<Workflow | null>(null);
  const [workflowForm, setWorkflowForm] = useState({
    name: '',
    description: '',
    coordinationPattern: 'sequential' as typeof COORDINATION_PATTERNS[number],
    steps: [] as WorkflowStep[],
    isTemplate: false,
    tags: '' as string,
  });

  // Executions
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [executionsLoading, setExecutionsLoading] = useState(false);
  const [selectedExecution, setSelectedExecution] = useState<Execution | null>(null);
  const [executionTasks, setExecutionTasks] = useState<Task[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [showExecuteModal, setShowExecuteModal] = useState(false);
  const [executeWorkflowId, setExecuteWorkflowId] = useState('');
  const [executeInput, setExecuteInput] = useState('{}');

  // Analytics
  const [agentAnalytics, setAgentAnalytics] = useState<any>(null);
  const [workflowAnalytics, setWorkflowAnalytics] = useState<any>(null);

  // Fetch data
  const fetchAgents = useCallback(async () => {
    setAgentsLoading(true);
    try {
      const response = await apiClient.get('/api/v1/private/ai-multi-agent-orchestration/agents');
      setAgents(response.data);
    } catch (error) {
      console.error('Failed to fetch agents:', error);
    } finally {
      setAgentsLoading(false);
    }
  }, []);

  const fetchWorkflows = useCallback(async () => {
    setWorkflowsLoading(true);
    try {
      const response = await apiClient.get('/api/v1/private/ai-multi-agent-orchestration/workflows');
      setWorkflows(response.data);
    } catch (error) {
      console.error('Failed to fetch workflows:', error);
    } finally {
      setWorkflowsLoading(false);
    }
  }, []);

  const fetchExecutions = useCallback(async () => {
    setExecutionsLoading(true);
    try {
      const response = await apiClient.get('/api/v1/private/ai-multi-agent-orchestration/executions');
      setExecutions(response.data);
    } catch (error) {
      console.error('Failed to fetch executions:', error);
    } finally {
      setExecutionsLoading(false);
    }
  }, []);

  const fetchExecutionTasks = useCallback(async (executionId: string) => {
    setTasksLoading(true);
    try {
      const response = await apiClient.get(`/api/v1/private/ai-multi-agent-orchestration/executions/${executionId}/tasks`);
      setExecutionTasks(response.data);
    } catch (error) {
      console.error('Failed to fetch execution tasks:', error);
    } finally {
      setTasksLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAgents();
    fetchWorkflows();
    fetchExecutions();
  }, [fetchAgents, fetchWorkflows, fetchExecutions]);

  // Agent handlers
  const handleAgentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const data = {
        ...agentForm,
        capabilities: agentForm.capabilities.split(',').map(s => s.trim()).filter(Boolean),
        tools: agentForm.tools.split(',').map(s => s.trim()).filter(Boolean),
      };
      
      if (editingAgent) {
        await apiClient.put(`/api/v1/private/ai-multi-agent-orchestration/agents/${editingAgent.id}`, data);
      } else {
        await apiClient.post('/api/v1/private/ai-multi-agent-orchestration/agents', data);
      }
      setShowAgentModal(false);
      setEditingAgent(null);
      resetAgentForm();
      fetchAgents();
    } catch (error) {
      console.error('Failed to save agent:', error);
      alert('Failed to save agent');
    }
  };

  const resetAgentForm = () => {
    setAgentForm({
      name: '',
      description: '',
      type: 'procurement_specialist',
      systemPrompt: '',
      capabilities: '',
      tools: '',
      llmModelId: '',
    });
  };

  const handleEditAgent = (agent: Agent) => {
    setEditingAgent(agent);
    setAgentForm({
      name: agent.name,
      description: agent.description || '',
      type: agent.type as typeof AGENT_TYPES[number],
      systemPrompt: agent.systemPrompt || '',
      capabilities: agent.capabilities.join(', '),
      tools: agent.tools.join(', '),
      llmModelId: agent.llmModelId || '',
    });
    setShowAgentModal(true);
  };

  const handleDeleteAgent = async (agentId: string) => {
    if (!confirm('Are you sure you want to delete this agent?')) return;
    try {
      await apiClient.delete(`/api/v1/private/ai-multi-agent-orchestration/agents/${agentId}`);
      fetchAgents();
    } catch (error) {
      console.error('Failed to delete agent:', error);
      alert('Failed to delete agent');
    }
  };

  // Workflow handlers
  const handleWorkflowSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const data = {
        ...workflowForm,
        tags: workflowForm.tags.split(',').map(s => s.trim()).filter(Boolean),
      };
      
      if (editingWorkflow) {
        await apiClient.put(`/api/v1/private/ai-multi-agent-orchestration/workflows/${editingWorkflow.id}`, data);
      } else {
        await apiClient.post('/api/v1/private/ai-multi-agent-orchestration/workflows', data);
      }
      setShowWorkflowModal(false);
      setEditingWorkflow(null);
      resetWorkflowForm();
      fetchWorkflows();
    } catch (error) {
      console.error('Failed to save workflow:', error);
      alert('Failed to save workflow');
    }
  };

  const resetWorkflowForm = () => {
    setWorkflowForm({
      name: '',
      description: '',
      coordinationPattern: 'sequential',
      steps: [],
      isTemplate: false,
      tags: '',
    });
  };

  const handleEditWorkflow = (workflow: Workflow) => {
    setEditingWorkflow(workflow);
    setWorkflowForm({
      name: workflow.name,
      description: workflow.description || '',
      coordinationPattern: workflow.coordinationPattern as typeof COORDINATION_PATTERNS[number],
      steps: workflow.steps,
      isTemplate: workflow.isTemplate,
      tags: workflow.tags.join(', '),
    });
    setShowWorkflowModal(true);
  };

  const handlePublishWorkflow = async (workflowId: string) => {
    try {
      await apiClient.post(`/api/v1/private/ai-multi-agent-orchestration/workflows/${workflowId}/publish`);
      fetchWorkflows();
    } catch (error) {
      console.error('Failed to publish workflow:', error);
      alert('Failed to publish workflow');
    }
  };

  const handleDeleteWorkflow = async (workflowId: string) => {
    if (!confirm('Are you sure you want to delete this workflow?')) return;
    try {
      await apiClient.delete(`/api/v1/private/ai-multi-agent-orchestration/workflows/${workflowId}`);
      fetchWorkflows();
    } catch (error) {
      console.error('Failed to delete workflow:', error);
      alert('Failed to delete workflow');
    }
  };

  // Execution handlers
  const handleExecuteWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let input: Record<string, any>;
      try {
        input = JSON.parse(executeInput);
      } catch {
        alert('Invalid JSON input');
        return;
      }

      await apiClient.post(`/api/v1/private/ai-multi-agent-orchestration/workflows/${executeWorkflowId}/execute`, {
        input,
      });
      setShowExecuteModal(false);
      setExecuteInput('{}');
      fetchExecutions();
    } catch (error) {
      console.error('Failed to execute workflow:', error);
      alert('Failed to execute workflow');
    }
  };

  const handleViewExecution = async (execution: Execution) => {
    setSelectedExecution(execution);
    await fetchExecutionTasks(execution.id);
  };

  const handlePauseExecution = async (executionId: string) => {
    try {
      await apiClient.post(`/api/v1/private/ai-multi-agent-orchestration/executions/${executionId}/pause`);
      fetchExecutions();
      if (selectedExecution?.id === executionId) {
        handleViewExecution({ ...selectedExecution, status: 'paused' });
      }
    } catch (error) {
      console.error('Failed to pause execution:', error);
      alert('Failed to pause execution');
    }
  };

  const handleResumeExecution = async (executionId: string) => {
    try {
      await apiClient.post(`/api/v1/private/ai-multi-agent-orchestration/executions/${executionId}/resume`);
      fetchExecutions();
      if (selectedExecution?.id === executionId) {
        handleViewExecution({ ...selectedExecution, status: 'running' });
      }
    } catch (error) {
      console.error('Failed to resume execution:', error);
      alert('Failed to resume execution');
    }
  };

  const handleCancelExecution = async (executionId: string) => {
    if (!confirm('Are you sure you want to cancel this execution?')) return;
    try {
      await apiClient.post(`/api/v1/private/ai-multi-agent-orchestration/executions/${executionId}/cancel`);
      fetchExecutions();
      setSelectedExecution(null);
    } catch (error) {
      console.error('Failed to cancel execution:', error);
      alert('Failed to cancel execution');
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      draft: 'bg-gray-100 text-gray-800',
      pending: 'bg-yellow-100 text-yellow-800',
      running: 'bg-blue-100 text-blue-800',
      paused: 'bg-orange-100 text-orange-800',
      completed: 'bg-green-100 text-green-800',
      failed: 'bg-red-100 text-red-800',
      cancelled: 'bg-gray-100 text-gray-600',
      idle: 'bg-gray-100 text-gray-800',
      initializing: 'bg-blue-100 text-blue-800',
      waiting: 'bg-yellow-100 text-yellow-800',
      terminated: 'bg-red-100 text-red-800',
      in_progress: 'bg-blue-100 text-blue-800',
      assigned: 'bg-yellow-100 text-yellow-800',
      skipped: 'bg-gray-100 text-gray-600',
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const formatDate = (dateStr: string) => {
    try {
      return formatDistanceToNow(new Date(dateStr), { addSuffix: true });
    } catch {
      return dateStr;
    }
  };

  const addWorkflowStep = () => {
    setWorkflowForm(prev => ({
      ...prev,
      steps: [...prev.steps, {
        id: `step_${Date.now()}`,
        name: '',
        agentType: 'procurement_specialist',
        taskTemplate: '',
        dependsOn: [],
      }],
    }));
  };

  const removeWorkflowStep = (index: number) => {
    setWorkflowForm(prev => ({
      ...prev,
      steps: prev.steps.filter((_, i) => i !== index),
    }));
  };

  const updateWorkflowStep = (index: number, field: keyof WorkflowStep, value: any) => {
    setWorkflowForm(prev => ({
      ...prev,
      steps: prev.steps.map((step, i) => i === index ? { ...step, [field]: value } : step),
    }));
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'agents':
        return (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-semibold">AI Agents</h2>
              <button
                onClick={() => { resetAgentForm(); setEditingAgent(null); setShowAgentModal(true); }}
                className="btn-primary"
              >
                Create Agent
              </button>
            </div>

            {agentsLoading ? (
              <div className="flex justify-center py-12">Loading agents...</div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {agents.map(agent => (
                  <div key={agent.id} className="card p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h3 className="font-medium text-lg">{agent.name}</h3>
                        <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(agent.status)}`}>
                          {agent.status}
                        </span>
                        {agent.isSystem && (
                          <span className="ml-2 px-2 py-1 text-xs rounded-full bg-purple-100 text-purple-800">
                            System
                          </span>
                        )}
                      </div>
                      <div className="flex gap-1">
                        <button
                          onClick={() => handleEditAgent(agent)}
                          className="p-1 text-gray-500 hover:text-gray-700"
                          title="Edit"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        {!agent.isSystem && (
                          <button
                            onClick={() => handleDeleteAgent(agent.id)}
                            className="p-1 text-red-500 hover:text-red-700"
                            title="Delete"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                    {agent.description && (
                      <p className="text-sm text-gray-600 mb-3 line-clamp-2">{agent.description}</p>
                    )}
                    <div className="mb-3">
                      <span className="text-xs text-gray-500">Type: </span>
                      <span className="text-xs font-medium capitalize">{agent.type.replace('_', ' ')}</span>
                    </div>
                    <div className="mb-3">
                      <span className="text-xs text-gray-500">Capabilities: </span>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {agent.capabilities.slice(0, 5).map((cap, i) => (
                          <span key={i} className="px-2 py-0.5 text-xs bg-blue-50 text-blue-700 rounded">
                            {cap}
                          </span>
                        ))}
                        {agent.capabilities.length > 5 && (
                          <span className="px-2 py-0.5 text-xs bg-gray-100 text-gray-600 rounded">
                            +{agent.capabilities.length - 5} more
                          </span>
                        )}
                      </div>
                    </div>
                    {agent.performanceMetrics && (
                      <div className="grid grid-cols-4 gap-2 text-xs">
                        <div>
                          <div className="text-gray-500">Tasks</div>
                          <div className="font-medium">{agent.performanceMetrics.tasksCompleted}</div>
                        </div>
                        <div>
                          <div className="text-gray-500">Success Rate</div>
                          <div className="font-medium">{(agent.performanceMetrics.successRate * 100).toFixed(1)}%</div>
                        </div>
                        <div>
                          <div className="text-gray-500">Avg Time</div>
                          <div className="font-medium">{Math.round(agent.performanceMetrics.avgResponseTimeMs / 1000)}s</div>
                        </div>
                        <div>
                          <div className="text-gray-500">Cost</div>
                          <div className="font-medium">${agent.performanceMetrics.totalCostUsd.toFixed(4)}</div>
                        </div>
                      </div>
                    )}
                    <div className="text-xs text-gray-500 mt-3">
                      Updated {formatDate(agent.updatedAt)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {agents.length === 0 && !agentsLoading && (
              <div className="text-center py-12 text-gray-500">
                No agents created yet. Click "Create Agent" to get started.
              </div>
            )}
          </div>
        );

      case 'workflows':
        return (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-semibold">Workflows</h2>
              <button
                onClick={() => { resetWorkflowForm(); setEditingWorkflow(null); setShowWorkflowModal(true); }}
                className="btn-primary"
              >
                Create Workflow
              </button>
            </div>

            {workflowsLoading ? (
              <div className="flex justify-center py-12">Loading workflows...</div>
            ) : (
              <div className="space-y-4">
                {workflows.map(workflow => (
                  <div key={workflow.id} className="card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-medium text-lg">{workflow.name}</h3>
                          <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(workflow.status)}`}>
                            {workflow.status}
                          </span>
                          {workflow.isTemplate && (
                            <span className="px-2 py-1 text-xs rounded-full bg-purple-100 text-purple-800">
                              Template
                            </span>
                          )}
                        </div>
                        {workflow.description && (
                          <p className="text-sm text-gray-600 mb-2 line-clamp-1">{workflow.description}</p>
                        )}
                        <div className="flex flex-wrap gap-2 text-sm text-gray-500">
                          <span>Pattern: <span className="font-medium capitalize">{workflow.coordinationPattern}</span></span>
                          <span>Steps: <span className="font-medium">{workflow.steps.length}</span></span>
                          <span>Updated: <span className="font-medium">{formatDate(workflow.updatedAt)}</span></span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {workflow.status === 'draft' && (
                          <button
                            onClick={() => handlePublishWorkflow(workflow.id)}
                            className="btn-secondary text-sm"
                          >
                            Publish
                          </button>
                        )}
                        <button
                          onClick={() => handleEditWorkflow(workflow)}
                          className="p-2 text-gray-500 hover:text-gray-700"
                          title="Edit"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => { setExecuteWorkflowId(workflow.id); setExecuteInput('{}'); setShowExecuteModal(true); }}
                          className="btn-primary text-sm"
                        >
                          Execute
                        </button>
                        <button
                          onClick={() => handleDeleteWorkflow(workflow.id)}
                          className="p-2 text-red-500 hover:text-red-700"
                          title="Delete"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {workflows.length === 0 && !workflowsLoading && (
              <div className="text-center py-12 text-gray-500">
                No workflows created yet. Click "Create Workflow" to get started.
              </div>
            )}
          </div>
        );

      case 'executions':
        return (
          <div className="space-y-6">
            <h2 className="text-2xl font-semibold">Executions</h2>

            {selectedExecution ? (
              <div className="space-y-6">
                <div className="card p-4">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-medium">{selectedExecution.workflowName || selectedExecution.workflowId}</h3>
                      <p className="text-sm text-gray-500">Execution ID: {selectedExecution.id}</p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className={`px-3 py-1 rounded-full ${getStatusColor(selectedExecution.status)}`}>
                        {selectedExecution.status}
                      </span>
                      <button
                        onClick={() => setSelectedExecution(null)}
                        className="text-gray-500 hover:text-gray-700"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-4 mb-4 text-sm">
                    <div>
                      <div className="text-gray-500">Total Tokens</div>
                      <div className="font-medium">{selectedExecution.totalTokens.toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-gray-500">Total Cost</div>
                      <div className="font-medium">${selectedExecution.totalCostUsd.toFixed(4)}</div>
                    </div>
                    <div>
                      <div className="text-gray-500">Current Step</div>
                      <div className="font-medium">{selectedExecution.currentStepId || 'N/A'}</div>
                    </div>
                    <div>
                      <div className="text-gray-500">Started</div>
                      <div className="font-medium">{selectedExecution.startedAt ? formatDate(selectedExecution.startedAt) : 'N/A'}</div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    {selectedExecution.status === 'running' && (
                      <button
                        onClick={() => handlePauseExecution(selectedExecution.id)}
                        className="btn-secondary"
                      >
                        Pause
                      </button>
                    )}
                    {selectedExecution.status === 'paused' && (
                      <button
                        onClick={() => handleResumeExecution(selectedExecution.id)}
                        className="btn-primary"
                      >
                        Resume
                      </button>
                    )}
                    {['running', 'paused', 'pending'].includes(selectedExecution.status) && (
                      <button
                        onClick={() => handleCancelExecution(selectedExecution.id)}
                        className="btn-danger"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                <div className="card p-4">
                  <h3 className="font-medium mb-4">Tasks</h3>
                  {tasksLoading ? (
                    <div className="flex justify-center py-8">Loading tasks...</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="border-b text-left text-sm text-gray-500">
                            <th className="pb-2">Step</th>
                            <th className="pb-2">Agent</th>
                            <th className="pb-2">Status</th>
                            <th className="pb-2">Tokens</th>
                            <th className="pb-2">Cost</th>
                            <th className="pb-2">Duration</th>
                            <th className="pb-2">Error</th>
                          </tr>
                        </thead>
                        <tbody>
                          {executionTasks.map(task => (
                            <tr key={task.id} className="border-b">
                              <td className="py-2 text-sm">{task.stepId}</td>
                              <td className="py-2 text-sm">{task.agentName || task.agentType}</td>
                              <td className="py-2">
                                <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(task.status)}`}>
                                  {task.status}
                                </span>
                              </td>
                              <td className="py-2 text-sm">{task.tokensUsed.toLocaleString()}</td>
                              <td className="py-2 text-sm">${task.costUsd.toFixed(4)}</td>
                              <td className="py-2 text-sm">{Math.round(task.durationMs / 1000)}s</td>
                              <td className="py-2 text-sm text-red-500">{task.errorMessage || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                {executionsLoading ? (
                  <div className="flex justify-center py-12">Loading executions...</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b text-left text-sm text-gray-500">
                          <th className="pb-2">Workflow</th>
                          <th className="pb-2">Status</th>
                          <th className="pb-2">Tokens</th>
                          <th className="pb-2">Cost</th>
                          <th className="pb-2">Started</th>
                          <th className="pb-2">Completed</th>
                          <th className="pb-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {executions.map(execution => (
                          <tr key={execution.id} className="border-b hover:bg-gray-50 cursor-pointer"
                            onClick={() => handleViewExecution(execution)}>
                            <td className="py-3">{execution.workflowName || execution.workflowId}</td>
                            <td className="py-3">
                              <span className={`px-2 py-1 text-xs rounded-full ${getStatusColor(execution.status)}`}>
                                {execution.status}
                              </span>
                            </td>
                            <td className="py-3">{execution.totalTokens.toLocaleString()}</td>
                            <td className="py-3">${execution.totalCostUsd.toFixed(4)}</td>
                            <td className="py-3">{execution.startedAt ? formatDate(execution.startedAt) : 'N/A'}</td>
                            <td className="py-3">{execution.completedAt ? formatDate(execution.completedAt) : 'N/A'}</td>
                            <td className="py-3">
                              <button
                                onClick={(e) => { e.stopPropagation(); handleViewExecution(execution); }}
                                className="text-blue-500 hover:text-blue-700 text-sm"
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {executions.length === 0 && !executionsLoading && (
                  <div className="text-center py-12 text-gray-500">
                    No executions yet. Create and execute a workflow to see results here.
                  </div>
                )}
              </>
            )}
          </div>
        );

      case 'analytics':
        return (
          <div className="space-y-6">
            <h2 className="text-2xl font-semibold">Analytics</h2>
            
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div className="card p-4">
                <div className="text-gray-500 text-sm">Total Agents</div>
                <div className="text-3xl font-bold">{agents.length}</div>
              </div>
              <div className="card p-4">
                <div className="text-gray-500 text-sm">Total Workflows</div>
                <div className="text-3xl font-bold">{workflows.length}</div>
              </div>
              <div className="card p-4">
                <div className="text-gray-500 text-sm">Total Executions</div>
                <div className="text-3xl font-bold">{executions.length}</div>
              </div>
              <div className="card p-4">
                <div className="text-gray-500 text-sm">Success Rate</div>
                <div className="text-3xl font-bold">
                  {executions.length > 0
                    ? `${((executions.filter(e => e.status === 'completed').length / executions.length) * 100).toFixed(1)}%`
                    : 'N/A'}
                </div>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="card p-4">
                <h3 className="font-medium mb-4">Agent Performance</h3>
                <div className="space-y-3">
                  {agents.slice(0, 5).map(agent => (
                    agent.performanceMetrics && (
                      <div key={agent.id} className="flex items-center justify-between p-2 bg-gray-50 rounded">
                        <div>
                          <div className="font-medium">{agent.name}</div>
                          <div className="text-xs text-gray-500">{agent.type.replace('_', ' ')}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-medium">{(agent.performanceMetrics.successRate * 100).toFixed(1)}%</div>
                          <div className="text-xs text-gray-500">{agent.performanceMetrics.tasksCompleted} tasks</div>
                        </div>
                      </div>
                    )
                  ))}
                </div>
              </div>

              <div className="card p-4">
                <h3 className="font-medium mb-4">Execution Status Distribution</h3>
                <div className="space-y-3">
                  {WORKFLOW_STATUSES.map(status => {
                    const count = executions.filter(e => e.status === status).length;
                    const percentage = executions.length > 0 ? (count / executions.length) * 100 : 0;
                    return (
                      <div key={status} className="flex items-center gap-3">
                        <span className="w-24 text-sm">{status}</span>
                        <div className="flex-1 h-2 bg-gray-100 rounded overflow-hidden">
                          <div
                            className="h-full rounded"
                            style={{ width: `${percentage}%`, backgroundColor: getStatusColor(status).replace('bg-', '').replace(' text-', '') }}
                          ></div>
                        </div>
                        <span className="w-16 text-sm text-right">{count} ({percentage.toFixed(1)}%)</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">AI Multi-Agent Orchestration</h1>
      </div>

      <div className="border-b">
        <nav className="flex gap-4" aria-label="Tabs">
          {[
            { id: 'agents', label: 'Agents' },
            { id: 'workflows', label: 'Workflows' },
            { id: 'executions', label: 'Executions' },
            { id: 'analytics', label: 'Analytics' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {renderTabContent()}

      {/* Agent Modal */}
      {showAgentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="text-xl font-semibold">{editingAgent ? 'Edit Agent' : 'Create Agent'}</h2>
              <button onClick={() => { setShowAgentModal(false); setEditingAgent(null); resetAgentForm(); }}
                className="text-gray-500 hover:text-gray-700">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleAgentSubmit} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Name *</label>
                <input
                  type="text"
                  value={agentForm.name}
                  onChange={e => setAgentForm({...agentForm, name: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Description</label>
                <textarea
                  value={agentForm.description}
                  onChange={e => setAgentForm({...agentForm, description: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  rows={3}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Type *</label>
                <select
                  value={agentForm.type}
                  onChange={e => setAgentForm({...agentForm, type: e.target.value as typeof AGENT_TYPES[number]})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                >
                  {AGENT_TYPES.map(type => (
                    <option key={type} value={type}>{type.replace('_', ' ')}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">System Prompt *</label>
                <textarea
                  value={agentForm.systemPrompt}
                  onChange={e => setAgentForm({...agentForm, systemPrompt: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  rows={4}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Capabilities (comma-separated)</label>
                <input
                  type="text"
                  value={agentForm.capabilities}
                  onChange={e => setAgentForm({...agentForm, capabilities: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g., supplier evaluation, cost analysis, contract review"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Tools (comma-separated)</label>
                <input
                  type="text"
                  value={agentForm.tools}
                  onChange={e => setAgentForm({...agentForm, tools: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="e.g., web_search, calculator, document_parser"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">LLM Model ID (optional)</label>
                <input
                  type="text"
                  value={agentForm.llmModelId}
                  onChange={e => setAgentForm({...agentForm, llmModelId: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowAgentModal(false); setEditingAgent(null); resetAgentForm(); }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  {editingAgent ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Workflow Modal */}
      {showWorkflowModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="text-xl font-semibold">{editingWorkflow ? 'Edit Workflow' : 'Create Workflow'}</h2>
              <button onClick={() => { setShowWorkflowModal(false); setEditingWorkflow(null); resetWorkflowForm(); }}
                className="text-gray-500 hover:text-gray-700">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleWorkflowSubmit} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Name *</label>
                <input
                  type="text"
                  value={workflowForm.name}
                  onChange={e => setWorkflowForm({...workflowForm, name: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Description</label>
                <textarea
                  value={workflowForm.description}
                  onChange={e => setWorkflowForm({...workflowForm, description: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  rows={3}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Coordination Pattern *</label>
                <select
                  value={workflowForm.coordinationPattern}
                  onChange={e => setWorkflowForm({...workflowForm, coordinationPattern: e.target.value as typeof COORDINATION_PATTERNS[number]})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  required
                >
                  {COORDINATION_PATTERNS.map(pattern => (
                    <option key={pattern} value={pattern}>{pattern}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Tags (comma-separated)</label>
                <input
                  type="text"
                  value={workflowForm.tags}
                  onChange={e => setWorkflowForm({...workflowForm, tags: e.target.value})}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Steps</label>
                <div className="space-y-3">
                  {workflowForm.steps.map((step, index) => (
                    <div key={step.id} className="border p-3 rounded-lg bg-gray-50">
                      <div className="flex justify-between mb-2">
                        <span className="font-medium">Step {index + 1}</span>
                        <button
                          type="button"
                          onClick={() => removeWorkflowStep(index)}
                          className="text-red-500 hover:text-red-700 text-sm"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        <div>
                          <label className="block text-sm font-medium mb-1">Step Name</label>
                          <input
                            type="text"
                            value={step.name}
                            onChange={e => updateWorkflowStep(index, 'name', e.target.value)}
                            className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">Agent Type</label>
                          <select
                            value={step.agentType}
                            onChange={e => updateWorkflowStep(index, 'agentType', e.target.value)}
                            className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          >
                            {AGENT_TYPES.map(type => (
                              <option key={type} value={type}>{type.replace('_', ' ')}</option>
                            ))}
                          </select>
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-sm font-medium mb-1">Task Template</label>
                          <textarea
                            value={step.taskTemplate}
                            onChange={e => updateWorkflowStep(index, 'taskTemplate', e.target.value)}
                            className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            rows={2}
                            placeholder="Describe the task for this step..."
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-sm font-medium mb-1">Depends On (step IDs, comma-separated)</label>
                          <input
                            type="text"
                            value={step.dependsOn.join(', ')}
                            onChange={e => updateWorkflowStep(index, 'dependsOn', e.target.value.split(',').map(s => s.trim()).filter(Boolean))}
                            className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            placeholder="step_1, step_2"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-sm font-medium mb-1">Condition (optional)</label>
                          <input
                            type="text"
                            value={step.condition || ''}
                            onChange={e => updateWorkflowStep(index, 'condition', e.target.value || undefined)}
                            className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                            placeholder="e.g., input.amount > 1000"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={addWorkflowStep}
                    className="btn-secondary w-full"
                  >
                    + Add Step
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowWorkflowModal(false); setEditingWorkflow(null); resetWorkflowForm(); }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  {editingWorkflow ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Execute Modal */}
      {showExecuteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-lg w-full">
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="text-xl font-semibold">Execute Workflow</h2>
              <button onClick={() => { setShowExecuteModal(false); setExecuteInput('{}'); }}
                className="text-gray-500 hover:text-gray-700">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleExecuteWorkflow} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Input (JSON)</label>
                <textarea
                  value={executeInput}
                  onChange={e => setExecuteInput(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono text-sm"
                  rows={10}
                  required
                />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => { setShowExecuteModal(false); setExecuteInput('{}'); }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Execute
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}