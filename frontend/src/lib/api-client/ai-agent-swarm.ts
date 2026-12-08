import { apiClient } from './client';

export interface Agent {
  agentId: string;
  tenantId: string;
  name: string;
  description?: string;
  type: string;
  status: string;
  configuration: any;
  capabilities: any;
  systemPrompt: any;
  tools: any[];
  memoryConfig: any;
  llmConfig: any;
  executionCount: number;
  successCount: number;
  errorCount: number;
  lastExecutedAt?: string;
  isActive: boolean;
  isTemplate: boolean;
  templateId?: string;
  costPerExecution: number;
  deployedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Swarm {
  swarmId: string;
  tenantId: string;
  name: string;
  description?: string;
  topologyId: string;
  status: string;
  agentIds: string[];
  configuration: any;
  sharedMemory: any;
  globalContext: any;
  executionCount: number;
  successCount: number;
  errorCount: number;
  lastExecutedAt?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Topology {
  topologyId: string;
  tenantId: string;
  name: string;
  description?: string;
  type: string;
  structure: any;
  routingRules: any;
  consensusConfig: any;
  communicationProtocol: any;
  failureHandling: any;
  isActive: boolean;
  isBuiltIn: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AgentTask {
  taskId: string;
  tenantId: string;
  agentId?: string;
  swarmId?: string;
  name: string;
  description?: string;
  type: string;
  status: string;
  input: any;
  output?: any;
  parameters?: any;
  context?: any;
  scheduledAt?: string;
  startedAt?: string;
  completedAt?: string;
  retryCount: number;
  maxRetries: number;
  errorMessage?: string;
  metadata?: any;
  priority: number;
  createdAt: string;
  updatedAt: string;
}

export interface SwarmExecution {
  executionId: string;
  tenantId: string;
  swarmId: string;
  status: string;
  input: any;
  output?: any;
  intermediateResults?: any;
  startedAt?: string;
  completedAt?: string;
  totalSteps: number;
  completedSteps: number;
  failedSteps: number;
  errorMessage?: string;
  metrics?: any;
  trace?: any;
  createdAt: string;
  updatedAt: string;
}

export interface ConsensusRound {
  roundId: string;
  tenantId: string;
  swarmId: string;
  topic: string;
  status: string;
  proposals: any[];
  votes: any;
  result?: any;
  startedAt?: string;
  completedAt?: string;
  participantCount: number;
  requiredVotes: number;
  config: any;
  createdAt: string;
  updatedAt: string;
}

export interface AgentSkill {
  skillId: string;
  tenantId: string;
  name: string;
  description?: string;
  category: string;
  implementation: any;
  parameters?: any;
  requirements?: any;
  examples?: any[];
  isActive: boolean;
  isBuiltIn: boolean;
  usageCount: number;
  successRate: number;
  createdAt: string;
  updatedAt: string;
}

export interface AgentTemplate {
  name: string;
  type: string;
  description: string;
  configuration: any;
  capabilities: any;
  systemPrompt: any;
  tools: any[];
  memoryConfig: any;
  llmConfig: any;
  skills: string[];
}

export const aiAgentSwarmApi = {
  async getAgents(tenantId: string, filters: { type?: string; status?: string; isTemplate?: boolean } = {}): Promise<Agent[]> {
    const params = new URLSearchParams();
    if (filters.type) params.append('type', filters.type);
    if (filters.status) params.append('status', filters.status);
    if (filters.isTemplate !== undefined) params.append('isTemplate', String(filters.isTemplate));
    return apiClient.get(`/api/v1/ai-swarm/agents?${params}`);
  },

  async getAgent(agentId: string): Promise<Agent> {
    return apiClient.get(`/api/v1/ai-swarm/agents/${agentId}`);
  },

  async createAgent(tenantId: string, config: Partial<Agent> & { templateId?: string }): Promise<Agent> {
    return apiClient.post(`/api/v1/ai-swarm/agents`, { ...config, tenantId });
  },

  async updateAgent(agentId: string, updates: Partial<Agent>): Promise<Agent> {
    return apiClient.put(`/api/v1/ai-swarm/agents/${agentId}`, updates);
  },

  async deleteAgent(agentId: string): Promise<void> {
    return apiClient.delete(`/api/v1/ai-swarm/agents/${agentId}`);
  },

  async deployAgent(agentId: string): Promise<Agent> {
    return apiClient.post(`/api/v1/ai-swarm/agents/${agentId}/deploy`);
  },

  async undeployAgent(agentId: string): Promise<Agent> {
    return apiClient.post(`/api/v1/ai-swarm/agents/${agentId}/undeploy`);
  },

  async getTemplates(): Promise<AgentTemplate[]> {
    return apiClient.get('/api/v1/ai-swarm/templates');
  },

  async getSwarm(swarmId: string): Promise<Swarm> {
    return apiClient.get(`/api/v1/ai-swarm/swarms/${swarmId}`);
  },

  async getSwarms(tenantId: string, filters: { status?: string } = {}): Promise<Swarm[]> {
    const params = new URLSearchParams();
    if (filters.status) params.append('status', filters.status);
    return apiClient.get(`/api/v1/ai-swarm/swarms?${params}`);
  },

  async createSwarm(config: { tenantId: string; name: string; description?: string; topologyId: string; agentIds: string[]; configuration?: any }): Promise<Swarm> {
    return apiClient.post('/api/v1/ai-swarm/swarms', config);
  },

  async updateSwarm(swarmId: string, updates: Partial<Swarm>): Promise<Swarm> {
    return apiClient.put(`/api/v1/ai-swarm/swarms/${swarmId}`, updates);
  },

  async deleteSwarm(swarmId: string): Promise<void> {
    return apiClient.delete(`/api/v1/ai-swarm/swarms/${swarmId}`);
  },

  async executeSwarm(swarmId: string, input: any): Promise<SwarmExecution> {
    return apiClient.post(`/api/v1/ai-swarm/swarms/${swarmId}/execute`, { input });
  },

  async getExecution(executionId: string): Promise<SwarmExecution> {
    return apiClient.get(`/api/v1/ai-swarm/executions/${executionId}`);
  },

  async getExecutions(swarmId: string, limit: number = 50): Promise<SwarmExecution[]> {
    return apiClient.get(`/api/v1/ai-swarm/executions?swarmId=${swarmId}&limit=${limit}`);
  },

  async pauseExecution(executionId: string): Promise<void> {
    return apiClient.post(`/api/v1/ai-swarm/executions/${executionId}/pause`);
  },

  async resumeExecution(executionId: string): Promise<void> {
    return apiClient.post(`/api/v1/ai-swarm/executions/${executionId}/resume`);
  },

  async cancelExecution(executionId: string): Promise<void> {
    return apiClient.post(`/api/v1/ai-swarm/executions/${executionId}/cancel`);
  },

  async getTopology(topologyId: string): Promise<Topology> {
    return apiClient.get(`/api/v1/ai-swarm/topologies/${topologyId}`);
  },

  async getTopologies(tenantId: string, filters: { type?: string; isBuiltIn?: boolean } = {}): Promise<Topology[]> {
    const params = new URLSearchParams();
    if (filters.type) params.append('type', filters.type);
    if (filters.isBuiltIn !== undefined) params.append('isBuiltIn', String(filters.isBuiltIn));
    return apiClient.get(`/api/v1/ai-swarm/topologies?${params}`);
  },

  async createTopology(tenantId: string, config: Partial<Topology>): Promise<Topology> {
    return apiClient.post('/api/v1/ai-swarm/topologies', { ...config, tenantId });
  },

  async updateTopology(topologyId: string, updates: Partial<Topology>): Promise<Topology> {
    return apiClient.put(`/api/v1/ai-swarm/topologies/${topologyId}`, updates);
  },

  async deleteTopology(topologyId: string): Promise<void> {
    return apiClient.delete(`/api/v1/ai-swarm/topologies/${topologyId}`);
  },

  async validateTopology(topologyId: string, agentIds: string[]): Promise<{ valid: boolean; errors: string[] }> {
    return apiClient.post(`/api/v1/ai-swarm/topologies/${topologyId}/validate`, { agentIds });
  },

  async recommendTopology(requirements: {
    taskType: string;
    agentCount: number;
    parallelism: 'low' | 'medium' | 'high';
    consensusRequired: boolean;
    faultTolerance: 'low' | 'medium' | 'high';
  }): Promise<Topology[]> {
    return apiClient.post('/api/v1/ai-swarm/topologies/recommend', requirements);
  },

  async getConsensusRound(roundId: string): Promise<ConsensusRound> {
    return apiClient.get(`/api/v1/ai-swarm/consensus/${roundId}`);
  },

  async getConsensusRounds(swarmId: string, limit: number = 50): Promise<ConsensusRound[]> {
    return apiClient.get(`/api/v1/ai-swarm/consensus?swarmId=${swarmId}&limit=${limit}`);
  },

  async getSkills(tenantId: string, category?: string): Promise<AgentSkill[]> {
    const params = new URLSearchParams();
    if (category) params.append('category', category);
    return apiClient.get(`/api/v1/ai-swarm/skills?${params}`);
  },

  async createSkill(skill: Partial<AgentSkill>): Promise<AgentSkill> {
    return apiClient.post('/api/v1/ai-swarm/skills', skill);
  },

  async getTask(taskId: string): Promise<AgentTask> {
    return apiClient.get(`/api/v1/ai-swarm/tasks/${taskId}`);
  },

  async getTasks(filters: { agentId?: string; swarmId?: string; status?: string; type?: string } = {}): Promise<AgentTask[]> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined) params.append(key, value);
    });
    return apiClient.get(`/api/v1/ai-swarm/tasks?${params}`);
  },
};