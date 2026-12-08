import { useState, useCallback, useEffect } from 'react';
import { aiAgentSwarmApi, Agent, Swarm, Topology, AgentTask, SwarmExecution, ConsensusRound, AgentSkill, AgentTemplate } from '@/lib/api-client/ai-agent-swarm';

interface UseAIAgentSwarmOptions {
  tenantId: string;
}

export function useAIAgentSwarm(options: UseAIAgentSwarmOptions) {
  const { tenantId } = options;
  
  const [agents, setAgents] = useState<Agent[]>([]);
  const [swarms, setSwarms] = useState<Swarm[]>([]);
  const [topologies, setTopologies] = useState<Topology[]>([]);
  const [executions, setExecutions] = useState<SwarmExecution[]>([]);
  const [consensusRounds, setConsensusRounds] = useState<ConsensusRound[]>([]);
  const [skills, setSkills] = useState<AgentSkill[]>([]);
  const [templates, setTemplates] = useState<AgentTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAgents = useCallback(async (filters: { type?: string; status?: string; isTemplate?: boolean } = {}) => {
    if (!tenantId) return;
    setIsLoading(true);
    try {
      const data = await aiAgentSwarmApi.getAgents(tenantId, filters);
      setAgents(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [tenantId]);

  const loadSwarms = useCallback(async (filters: { status?: string } = {}) => {
    if (!tenantId) return;
    setIsLoading(true);
    try {
      const data = await aiAgentSwarmApi.getSwarms(tenantId, filters);
      setSwarms(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [tenantId]);

  const loadTopologies = useCallback(async (filters: { type?: string; isBuiltIn?: boolean } = {}) => {
    if (!tenantId) return;
    setIsLoading(true);
    try {
      const data = await aiAgentSwarmApi.getTopologies(tenantId, filters);
      setTopologies(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [tenantId]);

  const loadTemplates = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await aiAgentSwarmApi.getTemplates();
      setTemplates(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadSkills = useCallback(async (category?: string) => {
    if (!tenantId) return;
    setIsLoading(true);
    try {
      const data = await aiAgentSwarmApi.getSkills(tenantId, category);
      setSkills(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [tenantId]);

  const loadExecutions = useCallback(async (swarmId: string, limit = 50) => {
    setIsLoading(true);
    try {
      const data = await aiAgentSwarmApi.getExecutions(swarmId, limit);
      setExecutions(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadConsensusRounds = useCallback(async (swarmId: string, limit = 50) => {
    setIsLoading(true);
    try {
      const data = await aiAgentSwarmApi.getConsensusRounds(swarmId, limit);
      setConsensusRounds(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const createAgent = useCallback(async (config: Partial<Agent> & { templateId?: string }) => {
    if (!tenantId) throw new Error('No tenant ID');
    setIsLoading(true);
    try {
      const agent = await aiAgentSwarmApi.createAgent(tenantId, config);
      setAgents(prev => [agent, ...prev]);
      return agent;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [tenantId]);

  const updateAgent = useCallback(async (agentId: string, updates: Partial<Agent>) => {
    setIsLoading(true);
    try {
      const agent = await aiAgentSwarmApi.updateAgent(agentId, updates);
      setAgents(prev => prev.map(a => a.agentId === agentId ? agent : a));
      return agent;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const deleteAgent = useCallback(async (agentId: string) => {
    setIsLoading(true);
    try {
      await aiAgentSwarmApi.deleteAgent(agentId);
      setAgents(prev => prev.filter(a => a.agentId !== agentId));
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const deployAgent = useCallback(async (agentId: string) => {
    setIsLoading(true);
    try {
      const agent = await aiAgentSwarmApi.deployAgent(agentId);
      setAgents(prev => prev.map(a => a.agentId === agentId ? agent : a));
      return agent;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const createSwarm = useCallback(async (config: { name: string; description?: string; topologyId: string; agentIds: string[]; configuration?: any }) => {
    if (!tenantId) throw new Error('No tenant ID');
    setIsLoading(true);
    try {
      const swarm = await aiAgentSwarmApi.createSwarm({ ...config, tenantId });
      setSwarms(prev => [swarm, ...prev]);
      return swarm;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [tenantId]);

  const executeSwarm = useCallback(async (swarmId: string, input: any) => {
    setIsLoading(true);
    try {
      const execution = await aiAgentSwarmApi.executeSwarm(swarmId, input);
      setExecutions(prev => [execution, ...prev]);
      return execution;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const pauseExecution = useCallback(async (executionId: string) => {
    setIsLoading(true);
    try {
      await aiAgentSwarmApi.pauseExecution(executionId);
      setExecutions(prev => prev.map(e => e.executionId === executionId ? { ...e, status: 'paused' } : e));
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const resumeExecution = useCallback(async (executionId: string) => {
    setIsLoading(true);
    try {
      await aiAgentSwarmApi.resumeExecution(executionId);
      setExecutions(prev => prev.map(e => e.executionId === executionId ? { ...e, status: 'running' } : e));
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const cancelExecution = useCallback(async (executionId: string) => {
    setIsLoading(true);
    try {
      await aiAgentSwarmApi.cancelExecution(executionId);
      setExecutions(prev => prev.map(e => e.executionId === executionId ? { ...e, status: 'cancelled' } : e));
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const createTopology = useCallback(async (config: Partial<Topology>) => {
    if (!tenantId) throw new Error('No tenant ID');
    setIsLoading(true);
    try {
      const topology = await aiAgentSwarmApi.createTopology(tenantId, config);
      setTopologies(prev => [topology, ...prev]);
      return topology;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [tenantId]);

  const validateTopology = useCallback(async (topologyId: string, agentIds: string[]) => {
    setIsLoading(true);
    try {
      const result = await aiAgentSwarmApi.validateTopology(topologyId, agentIds);
      return result;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const recommendTopology = useCallback(async (requirements: {
    taskType: string;
    agentCount: number;
    parallelism: 'low' | 'medium' | 'high';
    consensusRequired: boolean;
    faultTolerance: 'low' | 'medium' | 'high';
  }) => {
    setIsLoading(true);
    try {
      const topologies = await aiAgentSwarmApi.recommendTopology(requirements);
      return topologies;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const createSkill = useCallback(async (skill: Partial<AgentSkill>) => {
    setIsLoading(true);
    try {
      const newSkill = await aiAgentSwarmApi.createSkill(skill);
      setSkills(prev => [newSkill, ...prev]);
      return newSkill;
    } catch (err: any) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    agents,
    swarms,
    topologies,
    executions,
    consensusRounds,
    skills,
    templates,
    isLoading,
    error,
    loadAgents,
    loadSwarms,
    loadTopologies,
    loadTemplates,
    loadSkills,
    loadExecutions,
    loadConsensusRounds,
    createAgent,
    updateAgent,
    deleteAgent,
    deployAgent,
    createSwarm,
    executeSwarm,
    pauseExecution,
    resumeExecution,
    cancelExecution,
    createTopology,
    validateTopology,
    recommendTopology,
    createSkill,
    clearError,
  };
}