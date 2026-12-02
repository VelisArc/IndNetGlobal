/**
 * AI Agent Swarm API Client
 * Distributed multi-agent orchestration with consensus-based decision making.
 *
 * Endpoints are organisation-scoped server side (orgId is extracted from the
 * JWT by the backend); the browser only supplies filters and payloads.
 */

import { apiGet, apiPost, apiPut, apiDelete } from './api';

export type SwarmStatus =
  | 'draft'
  | 'active'
  | 'paused'
  | 'scaling'
  | 'degraded'
  | 'stopped'
  | 'archived';

export type SwarmTopology =
  | 'star'
  | 'mesh'
  | 'ring'
  | 'hierarchical'
  | 'swarm'
  | 'adaptive';

export type SwarmAgentStatus =
  | 'registering'
  | 'active'
  | 'idle'
  | 'busy'
  | 'degraded'
  | 'draining'
  | 'failed'
  | 'offline'
  | 'retired';

export type AgentRole =
  | 'coordinator'
  | 'worker'
  | 'specialist'
  | 'sentinel'
  | 'analyst'
  | 'negotiator'
  | 'observer';

export type SwarmTaskStatus =
  | 'pending'
  | 'assigned'
  | 'in_progress'
  | 'blocked'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'delegated';

export type SwarmTaskPriority = 'low' | 'medium' | 'high' | 'critical';

export type SwarmTaskType =
  | 'analysis'
  | 'negotiation'
  | 'matching'
  | 'optimization'
  | 'monitoring'
  | 'forecasting'
  | 'generation'
  | 'coordination';

export interface AgentSwarm {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  status: SwarmStatus;
  topology: SwarmTopology;
  min_agents: number;
  max_agents: number;
  target_agent_count: number;
  capabilities: string[] | null;
  resource_budget: Record<string, any> | null;
  health_thresholds: Record<string, any> | null;
  total_tasks: number;
  completed_tasks: number;
  failed_tasks: number;
  last_health_check: Record<string, any> | null;
  last_active_at: string | null;
  archived_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  agents?: SwarmAgent[];
  health?: number;
  agentCount?: number;
}

export interface SwarmAgent {
  id: string;
  organization_id: string;
  swarm_id: string;
  name: string;
  description: string | null;
  status: SwarmAgentStatus;
  role: AgentRole;
  capabilities: string[] | null;
  specializations: string[] | null;
  resource_profile: Record<string, any> | null;
  task_count: number;
  success_count: number;
  failure_count: number;
  average_latency_ms: number;
  weight: number;
  reputation_score: number;
  last_heartbeat: string | null;
  last_task_at: string | null;
  retired_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface SwarmTask {
  id: string;
  organization_id: string;
  swarm_id: string;
  name: string;
  description: string | null;
  task_type: SwarmTaskType;
  priority: SwarmTaskPriority;
  status: SwarmTaskStatus;
  input_data: Record<string, any> | null;
  required_capabilities: string[] | null;
  result_data: Record<string, any> | null;
  assigned_agent_id: string | null;
  agent_scores: Record<string, number> | null;
  delegation_count: number;
  retry_count: number;
  max_retries: number;
  consensus: Record<string, any> | null;
  scheduled_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  deadline_at: string | null;
  cancelled_at: string | null;
  error_info: Record<string, any> | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface SwarmExecution {
  id: string;
  organization_id: string;
  swarm_id: string;
  name: string;
  description: string | null;
  status: string;
  trigger_data: Record<string, any> | null;
  output_data: Record<string, any> | null;
  task_count: number;
  completed_task_count: number;
  failed_task_count: number;
  consensus_count: number;
  total_latency_ms: number;
  started_at: string | null;
  completed_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface SwarmConsensus {
  id: string;
  organization_id: string;
  task_id: string;
  status: string;
  mechanism: string;
  proposal: Record<string, any> | null;
  decision: Record<string, any> | null;
  required_votes: number;
  received_votes: number;
  votes: Record<string, any> | null;
  confidence_score: number;
  reached_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface SwarmMessage {
  id: string;
  organization_id: string;
  swarm_id: string;
  from_agent_id: string;
  to_agent_id: string | null;
  message_type: string;
  priority: string;
  payload: Record<string, any> | null;
  parent_message_id: string | null;
  delivery_attempts: number;
  delivered: boolean;
  delivered_at: string | null;
  read_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SwarmHealth {
  swarmId: string;
  status: string;
  topology: string;
  health: number;
  agentCount: number;
  activeAgentCount: number;
  targetAgentCount: number;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  successRate: number;
  lastHealthCheck: string;
}

export interface SwarmDashboard {
  totalSwarms: number;
  activeSwarms: number;
  draftSwarms: number;
  pausedSwarms: number;
  totalTasks: number;
  totalCompleted: number;
  totalFailed: number;
  successRate: number;
  agentStats: Array<{ status: string; count: string }>;
  taskStats: Array<{ status: string; count: string }>;
  swarms: Array<{
    id: string;
    name: string;
    status: string;
    topology: string;
    totalTasks: number;
    completedTasks: number;
    failedTasks: number;
  }>;
  generatedAt: string;
}

// ==================== SWARMS ====================

export interface CreateSwarmRequest {
  name: string;
  description?: string;
  topology?: SwarmTopology;
  minAgents?: number;
  maxAgents?: number;
  targetAgentCount?: number;
  capabilities?: string[];
  resourceBudget?: Record<string, any>;
  healthThresholds?: Record<string, any>;
}

export interface ListSwarmsResponse {
  swarms: AgentSwarm[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface UpdateSwarmRequest {
  name?: string;
  description?: string;
  status?: SwarmStatus;
  topology?: SwarmTopology;
  minAgents?: number;
  maxAgents?: number;
  targetAgentCount?: number;
  capabilities?: string[];
  resourceBudget?: Record<string, any>;
  healthThresholds?: Record<string, any>;
}

export const aiAgentSwarmApi = {
  // ==================== SWARMS ====================

  createSwarm: (data: CreateSwarmRequest) =>
    apiPost<AgentSwarm>('/private/ai-agent-swarm/swarms', data),

  listSwarms: (filters?: {
    status?: string;
    topology?: string;
    page?: number;
    limit?: number;
  }) => apiGet<ListSwarmsResponse>('/private/ai-agent-swarm/swarms', filters),

  getSwarm: (swarmId: string) =>
    apiGet<AgentSwarm>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}`),

  updateSwarm: (swarmId: string, data: UpdateSwarmRequest) =>
    apiPut<AgentSwarm>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}`, data),

  deleteSwarm: (swarmId: string) =>
    apiDelete<{ deleted: boolean }>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}`),

  getSwarmHealth: (swarmId: string) =>
    apiGet<SwarmHealth>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}/health`),

  // ==================== AGENTS ====================

  registerAgent: (swarmId: string, data: {
    name: string;
    description?: string;
    role?: AgentRole;
    capabilities?: string[];
    specializations?: string[];
    resourceProfile?: Record<string, any>;
  }) =>
    apiPost<SwarmAgent>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}/agents`, data),

  listAgents: (swarmId: string) =>
    apiGet<SwarmAgent[]>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}/agents`),

  updateAgentStatus: (swarmId: string, agentId: string, status: SwarmAgentStatus) =>
    apiPut<SwarmAgent>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}/agents/${encodeURIComponent(agentId)}/status`, { status }),

  recordHeartbeat: (agentId: string, data: {
    status?: string;
    taskCount?: number;
    latencyMs?: number;
  }) =>
    apiPost<SwarmAgent>(`/private/ai-agent-swarm/agents/${encodeURIComponent(agentId)}/heartbeat`, data),

  // ==================== TASKS ====================

  createTask: (swarmId: string, data: {
    name: string;
    description?: string;
    taskType?: SwarmTaskType;
    priority?: SwarmTaskPriority;
    inputData?: Record<string, any>;
    requiredCapabilities?: string[];
    maxRetries?: number;
    deadlineAt?: string;
  }) =>
    apiPost<SwarmTask>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}/tasks`, data),

  listTasks: (swarmId: string) =>
    apiGet<SwarmTask[]>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}/tasks`),

  assignBestAgent: (taskId: string) =>
    apiPost<{ task: SwarmTask; agent: SwarmAgent; score: number }>(`/private/ai-agent-swarm/tasks/${encodeURIComponent(taskId)}/assign`, {}),

  completeTask: (taskId: string, data: {
    outputData?: Record<string, any>;
    success?: boolean;
    errorInfo?: Record<string, any>;
  }) =>
    apiPost<SwarmTask>(`/private/ai-agent-swarm/tasks/${encodeURIComponent(taskId)}/complete`, data),

  decomposeTask: (taskId: string) =>
    apiPost<{ parentTaskId: string; subTasks: SwarmTask[] }>(`/private/ai-agent-swarm/tasks/${encodeURIComponent(taskId)}/decompose`, {}),

  aggregateResults: (taskId: string) =>
    apiGet<{ taskId: string; aggregated: Record<string, any> }>(`/private/ai-agent-swarm/tasks/${encodeURIComponent(taskId)}/aggregate`),

  // ==================== CONSENSUS ====================

  proposeConsensus: (data: {
    taskId: string;
    mechanism?: string;
    requiredVotes?: number;
    voteValue: any;
    voterWeight?: number;
    voterConfidence?: number;
  }) =>
    apiPost<SwarmConsensus>('/private/ai-agent-swarm/consensus/propose', data),

  castConsensusVote: (consensusId: string, data: {
    value: any;
    weight?: number;
    confidence?: number;
  }) =>
    apiPost<{ consensus: SwarmConsensus; consensusResult: any }>(`/private/ai-agent-swarm/consensus/${encodeURIComponent(consensusId)}/vote`, data),

  // ==================== EXECUTIONS ====================

  createExecution: (swarmId: string, data: {
    name: string;
    description?: string;
    triggerData?: Record<string, any>;
  }) =>
    apiPost<SwarmExecution>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}/executions`, data),

  listExecutions: (swarmId: string) =>
    apiGet<SwarmExecution[]>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}/executions`),

  // ==================== MESSAGES ====================

  sendMessage: (swarmId: string, data: {
    fromAgentId: string;
    toAgentId?: string;
    messageType?: string;
    priority?: string;
    payload?: Record<string, any>;
    parentMessageId?: string;
  }) =>
    apiPost<SwarmMessage>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}/messages`, data),

  listMessages: (swarmId: string) =>
    apiGet<SwarmMessage[]>(`/private/ai-agent-swarm/swarms/${encodeURIComponent(swarmId)}/messages`),

  // ==================== DASHBOARD ====================

  getDashboard: () =>
    apiGet<SwarmDashboard>('/private/ai-agent-swarm/dashboard'),
};
