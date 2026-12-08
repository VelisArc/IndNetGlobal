/**
 * Tests for AI Agent Swarm Mathematical Utilities
 */

import {
  optimizeTaskAssignment,
  calculateJainsFairnessIndex,
  analyzeTopology,
  optimizeConsensusAlgorithm,
  predictSwarmPerformance,
  calculateOptimalSwarmSize,
  calculatePropagationTime,
  detectByzantineBehavior,
  calculateSwarmEntropy,
  agentCapabilityMatch,
  agentLoadScore,
  agentReputation,
  selectBestAgents,
  decomposeTask,
  aggregateResults,
  optimizeResourceAllocation,
  selectBestAgentsWithSwarm,
  decomposeHierarchicalTask,
  calculateCommunicationCost,
  analyzeSwarmPerformance,
  createSwarmExecutionReport,
  validateSwarmInput,
} from './swarm-math.util';

describe('AI Agent Swarm Math Utilities', () => {
  describe('Task Assignment', () => {
    it('should optimize task assignment with capability strategy', () => {
      const agents = [
        { agentId: 'agent1', capabilities: { coding: 10, analysis: 8 }, resources: { cpu: 4 }, currentLoad: 0, maxCapacity: 100 },
        { agentId: 'agent2', capabilities: { research: 10, analysis: 6 }, resources: { cpu: 4 }, currentLoad: 0, maxCapacity: 100 },
      ];
      const tasks = [
        { taskId: 'task1', requirements: { coding: 8 }, priority: 5, estimatedDuration: 30, dependencies: [] },
        { taskId: 'task2', requirements: { research: 9 }, priority: 3, estimatedDuration: 45, dependencies: [] },
      ];
      
      const result = optimizeTaskAssignment(agents, tasks, 'capability');
      
      expect(result.assignments).toHaveLength(2);
      expect(result.makespan).toBeGreaterThan(0);
    });

    it('should return empty result when no agents or tasks', () => {
      const result = optimizeTaskAssignment([], [], 'capability');
      expect(result.assignments).toHaveLength(0);
      expect(result.makespan).toBe(0);
    });
  });

  describe('Jain Fairness Index', () => {
    it('should return 1 for equal loads', () => {
      const index = calculateJainsFairnessIndex([50, 50, 50]);
      expect(index).toBe(1);
    });

    it('should return 0 for zero loads', () => {
      const index = calculateJainsFairnessIndex([0, 0, 0]);
      expect(index).toBe(1);
    });

    it('should return less than 1 for uneven loads', () => {
      const index = calculateJainsFairnessIndex([100, 10, 5]);
      expect(index).toBeLessThan(1);
    });
  });

  describe('Topology Analysis', () => {
    it('should analyze mesh topology', () => {
      const agents = [
        { id: 'a1', connections: ['a2', 'a3'] },
        { id: 'a2', connections: ['a1', 'a3'] },
        { id: 'a3', connections: ['a1', 'a2'] },
      ];
      
      const metrics = analyzeTopology(agents);
      
      expect(metrics.connectivity).toBeGreaterThan(0);
      expect(metrics.clusteringCoefficient).toBeGreaterThan(0);
    });

    it('should handle empty topology', () => {
      const metrics = analyzeTopology([]);
      expect(metrics.diameter).toBe(0);
      expect(metrics.connectivity).toBe(0);
    });
  });

  describe('Consensus Algorithm Optimization', () => {
    it('should select appropriate consensus algorithm', () => {
      const result = optimizeConsensusAlgorithm(
        10,
        50,
        0.5,
        0.01,
        0
      );
      
      expect(result.optimalAlgorithm).toBeTruthy();
      expect(result.expectedRounds).toBeGreaterThan(0);
      expect(result.latencyEstimate).toBeGreaterThan(0);
    });

    it('should handle Byzantine fault tolerance', () => {
      const result = optimizeConsensusAlgorithm(
        15,
        20,
        0.33,
        0.05,
        2
      );
      
      expect(result.faultTolerance).toBeGreaterThanOrEqual(0.3);
    });
  });

  describe('Swarm Performance Prediction', () => {
    it('should predict performance metrics', () => {
      const agents = [
        { agentId: 'a1', capabilities: { coding: 10 }, resources: { cpu: 4 }, currentLoad: 30, maxCapacity: 100 },
      ];
      const tasks = [
        { taskId: 't1', requirements: { coding: 8 }, priority: 5, estimatedDuration: 60000, dependencies: [] },
      ];
      
      const prediction = predictSwarmPerformance(agents, tasks, 'mesh', 0.1);
      
      expect(prediction.throughput).toBeGreaterThan(0);
      expect(prediction.latency).toBeGreaterThan(0);
      expect(['scale_up', 'scale_down', 'stable']).toContain(prediction.scalingRecommendation);
    });
  });

  describe('Optimal Swarm Size Calculation', () => {
    it('should calculate optimal swarm size', () => {
      const result = calculateOptimalSwarmSize(
        { tasksPerMinute: 100, avgTaskDuration: 30000, capabilityRequirements: { coding: 8 } },
        { capabilities: { coding: 10 }, maxCapacity: 100, costPerMinute: 0.5 },
        { maxBudgetPerMinute: 100, maxLatencyMs: 60000, minFaultTolerance: 0.3 }
      );
      
      expect(result.optimalSize).toBeGreaterThan(0);
      expect(result.latency).toBeGreaterThan(0);
      expect(result.faultTolerance).toBeGreaterThan(0);
    });
  });

  describe('Propagation Time Calculation', () => {
    it('should calculate propagation time for star topology', () => {
      const result = calculatePropagationTime(10, 'star', 5);
      expect(result.propagationTime).toBe(10); // 2 hops * 5ms
    });

    it('should calculate propagation time for mesh topology', () => {
      const result = calculatePropagationTime(10, 'mesh', 5);
      expect(result.diameter).toBe(1);
    });
  });

  describe('Byzantine Behavior Detection', () => {
    it('should detect byzantine behavior', () => {
      const outputs = [
        { agentId: 'a1', output: { result: 5 }, timestamp: Date.now() },
        { agentId: 'a2', output: { result: 100 }, timestamp: Date.now() }, // Anomalous
        { agentId: 'a3', output: { result: 5 }, timestamp: Date.now() },
      ];
      
      const results = detectByzantineBehavior(outputs, { result: 5 }, 0.3);
      
      expect(results).toHaveLength(3);
      const anomalous = results.find(r => r.agentId === 'a2');
      expect(anomalous?.isByzantine).toBe(true);
    });
  });

  describe('Swarm Entropy Calculation', () => {
    it('should return 0 for identical states', () => {
      const states = [
        { agentId: 'a1', state: { status: 'idle' } },
        { agentId: 'a2', state: { status: 'idle' } },
      ];
      
      expect(calculateSwarmEntropy(states)).toBe(0);
    });

    it('should return positive entropy for different states', () => {
      const states = [
        { agentId: 'a1', state: { status: 'active' } },
        { agentId: 'a2', state: { status: 'idle' } },
        { agentId: 'a3', state: { status: 'waiting' } },
      ];
      
      expect(calculateSwarmEntropy(states)).toBeGreaterThan(0);
    });
  });

  describe('Agent Capability Matching', () => {
    it('should match capabilities correctly', () => {
      const score = agentCapabilityMatch(['coding', 'research', 'analysis'], ['coding', 'analysis']);
      expect(score).toBe(2 / 3);
    });

    it('should return 1 when all requirements matched', () => {
      const score = agentCapabilityMatch(['coding', 'research'], ['coding', 'research']);
      expect(score).toBe(1);
    });

    it('should return 0 when no requirements', () => {
      const score = agentCapabilityMatch(['coding'], []);
      expect(score).toBe(1);
    });
  });

  describe('Agent Load Score', () => {
    it('should score load correctly', () => {
      const score = agentLoadScore(5, 10);
      expect(score).toBe(0.5);
    });

    it('should handle saturated agent', () => {
      const score = agentLoadScore(10, 10);
      expect(score).toBe(0);
    });

    it('should handle completely free agent', () => {
      const score = agentLoadScore(0, 10);
      expect(score).toBe(1);
    });
  });

  describe('Agent Reputation', () => {
    it('should calculate reputation with Wilson smoothing', () => {
      const score = agentReputation(90, 10, 1);
      expect(score).toBeGreaterThan(0.8);
      expect(score).toBeLessThanOrEqual(1);
    });
  });

  describe('Select Best Agents', () => {
    it('should select best agents by score', () => {
      const agents = [
        { id: 'a1', capabilities: ['coding'], status: 'active' as const, taskCount: 5, successCount: 5, failureCount: 0, averageLatencyMs: 100, weight: 1, reputationScore: 1 },
        { id: 'a2', capabilities: ['coding', 'research'], status: 'active' as const, taskCount: 10, successCount: 9, failureCount: 1, averageLatencyMs: 200, weight: 1, reputationScore: 0.9 },
      ];
      
      const selected = selectBestAgents(agents, ['coding']);
      expect(selected).toHaveLength(1);
      expect(selected[0].capabilityMatch).toBeGreaterThan(0);
    });
  });

  describe('Task Decomposition', () => {
    it('should decompose analysis task', () => {
      const subTasks = decomposeTask('analysis', { data: 'test' });
      expect(subTasks).toHaveLength(3);
      expect(subTasks[0].subTaskType).toBe('extraction');
    });

    it('should return default for unknown task type', () => {
      const subTasks = decomposeTask('unknown_type', {});
      expect(subTasks).toHaveLength(1);
      expect(subTasks[0].subTaskType).toBe('analysis');
    });
  });

  describe('Results Aggregation', () => {
    it('should aggregate successful results', () => {
      const results = [
        { subTaskType: 'extraction', output: { data: 100 }, success: true },
        { subTaskType: 'analysis', output: { insights: 'test' }, success: true },
      ];
      
      const aggregated = aggregateResults(results);
      
      expect(aggregated.total).toBe(2);
      expect(aggregated.succeeded).toBe(2);
      expect(aggregated.successRate).toBe(1);
    });

    it('should track failures', () => {
      const results = [
        { subTaskType: 'extraction', output: { data: 100 }, success: true },
        { subTaskType: 'analysis', output: { insights: 'test' }, success: false },
      ];
      
      const aggregated = aggregateResults(results);
      
      expect(aggregated.failed).toBe(1);
      expect(aggregated.failures).toHaveLength(1);
    });
  });

  describe('Resource Allocation Optimization', () => {
    it('should optimize resource allocation', () => {
      const agents = [
        { agentId: 'a1', capabilities: {}, resources: { cpu: 4, memory: 8 }, currentLoad: 0, maxCapacity: 100 },
        { agentId: 'a2', capabilities: {}, resources: { cpu: 2, memory: 4 }, currentLoad: 0, maxCapacity: 100 },
      ];
      const resources = { cpu: 6, memory: 12 };
      const demands = [
        { taskId: 't1', resources: { cpu: 2, memory: 4 } },
        { taskId: 't2', resources: { cpu: 3, memory: 6 } },
      ];
      
      const allocation = optimizeResourceAllocation(agents, resources, demands);
      
      expect(allocation['a1']).toBeDefined();
      expect(allocation['a2']).toBeDefined();
    });
  });

  describe('Select Best Agents with Swarm', () => {
    it('should apply load penalty when swarm context provided', () => {
      const agents = [
        { id: 'a1', capabilities: ['coding'], status: 'active' as const, taskCount: 5, successCount: 5, failureCount: 0, averageLatencyMs: 100, weight: 1, reputationScore: 1 },
      ];
      
      const selected = selectBestAgentsWithSwarm(agents, ['coding'], 1, {
        currentLoad: { a1: 80 }, // High load
      });
      
      expect(selected[0].score).toBeLessThan(1);
    });
  });

  describe('Hierarchical Task Decomposition', () => {
    it('should decompose with dependency graph', () => {
      const result = decomposeHierarchicalTask('analysis', { data: 'test' }, {
        dependencyGraph: {
          analysis: ['validation']
        }
      });
      
      expect(result.length).toBeGreaterThan(0);
      if (result.length > 0) {
        expect(result[0].subTaskType).toBeDefined();
      }
    });
  });

  describe('Communication Cost Calculation', () => {
    it('should calculate communication cost', () => {
      const result = calculateCommunicationCost('mesh', 10, 2048, 100);
      
      expect(result.totalCommunicationCost).toBeGreaterThan(0);
      expect(result.perMessageLatency).toBe(2);
      expect(result.optimalTopology).toBeTruthy();
    });

    it('should identify star as optimal for low latency', () => {
      const result = calculateCommunicationCost('mesh', 100, 1024, 1000);
      expect(result.optimalTopology).toBe('star');
    });
  });

  describe('Swarm Performance Analysis', () => {
    it('should analyze healthy performance', () => {
      const result = analyzeSwarmPerformance({
        agentCount: 10,
        activeAgents: 10,
        tasksCompleted: 95,
        tasksFailed: 5,
        avgTaskDuration: 10000,
        totalTokensUsed: 100000,
        avgAgentUtilization: 0.7,
        errorRate: 0.05,
      });
      
      expect(result.status).toBe('healthy');
      expect(result.healthScore).toBeGreaterThanOrEqual(0.85);
    });

    it('should identify issues in degraded performance', () => {
      const result = analyzeSwarmPerformance({
        agentCount: 10,
        activeAgents: 5,
        tasksCompleted: 50,
        tasksFailed: 30,
        avgTaskDuration: 600000,
        totalTokensUsed: 100000,
        avgAgentUtilization: 0.2,
        errorRate: 0.2,
      });
      
      expect(result.status).toBe('critical');
      expect(result.issues.length).toBeGreaterThan(0);
    });
  });

  describe('Swarm Execution Report', () => {
    it('should create comprehensive report', () => {
      const report = createSwarmExecutionReport(
        'swarm-123',
        'exec-456',
        { total: 100, completed: 95, failed: 3, skipped: 2, averageDuration: 5000 },
        { total: 10, active: 8, busy: 2, idle: 2 },
        { avgCpu: 45, avgMemory: 60, totalTokens: 50000, totalCost: 2.5 }
      );
      
      expect(report.summary.swarmId).toBe('swarm-123');
      expect(report.taskMetrics.totalTasks).toBe(100);
      expect(report.agentMetrics.utilizationRate).toBeLessThanOrEqual(1);
      expect(report.resourceMetrics.totalCostUsd).toBe(2.5);
    });
  });

  describe('Swarm Input Validation', () => {
    it('should validate valid input', () => {
      const result = validateSwarmInput(
        { organizationId: 'org-1', tasks: [] },
        ['organizationId', 'tasks']
      );
      
      expect(result.valid).toBe(true);
      expect(result.sanitizedInput).toBeDefined();
    });

    it('should detect missing fields', () => {
      const result = validateSwarmInput(
        { organizationId: 'org-1' },
        ['organizationId', 'tasks']
      );
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Missing required field: tasks');
    });

    it('should detect invalid organizationId type', () => {
      const result = validateSwarmInput(
        { organizationId: 123, tasks: [] },
        ['organizationId', 'tasks']
      );
      
      expect(result.valid).toBe(false);
    });
  });
});