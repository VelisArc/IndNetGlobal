/**
 * AI Agent Swarm Mathematical Utilities
 * Advanced algorithms for task distribution, load balancing, consensus optimization,
 * topology analysis, and swarm intelligence
 */

export interface AgentCapabilityVector {
  agentId: string;
  capabilities: Record<string, number>;
  resources: Record<string, number>;
  currentLoad: number;
  maxCapacity: number;
}

export interface TaskRequirementVector {
  taskId: string;
  requirements: Record<string, number>;
  priority: number;
  estimatedDuration: number;
  dependencies: string[];
}

export interface TopologyMetrics {
  diameter: number;
  clusteringCoefficient: number;
  averagePathLength: number;
  connectivity: number;
  robustness: number;
}

export interface LoadBalancingResult {
  assignments: Array<{ taskId: string; agentId: string; score: number }>;
  loadDistribution: Record<string, number>;
  makespan: number;
  fairnessIndex: number; // Jain's fairness index
}

export interface ConsensusOptimization {
  optimalAlgorithm: string;
  expectedRounds: number;
  communicationComplexity: number;
  faultTolerance: number;
  latencyEstimate: number;
}

export interface SwarmPerformancePrediction {
  throughput: number; // tasks per minute
  latency: number; // average task completion time
  resourceUtilization: Record<string, number>;
  bottleneckAgents: string[];
  scalingRecommendation: string;
}

/**
 * Calculate optimal task assignment using Hungarian algorithm variant
 * Maximizes capability match while minimizing load imbalance
 */
export function optimizeTaskAssignment(
  agents: AgentCapabilityVector[],
  tasks: TaskRequirementVector[],
  strategy: 'capability' | 'load' | 'hybrid' | 'priority' = 'hybrid',
): LoadBalancingResult {
  if (agents.length === 0 || tasks.length === 0) {
    return { assignments: [], loadDistribution: {}, makespan: 0, fairnessIndex: 0 };
  }

  const assignments: Array<{ taskId: string; agentId: string; score: number }> = [];
  const agentLoads: Record<string, number> = {};
  const agentMaxCapacity: Record<string, number> = {};

  // Initialize loads
  for (const agent of agents) {
    agentLoads[agent.agentId] = agent.currentLoad;
    agentMaxCapacity[agent.agentId] = agent.maxCapacity;
  }

  // Sort tasks by priority
  const sortedTasks = [...tasks].sort((a, b) => b.priority - a.priority);

  for (const task of sortedTasks) {
    let bestAgent: AgentCapabilityVector | null = null;
    let bestScore = -1;

    for (const agent of agents) {
      // Check if agent can handle task
      if (!canAgentHandleTask(agent, task)) continue;

      // Check capacity
      const projectedLoad = agentLoads[agent.agentId] + task.estimatedDuration;
      if (projectedLoad > agentMaxCapacity[agent.agentId]) continue;

      // Calculate score based on strategy
      let score = 0;
      switch (strategy) {
        case 'capability':
          score = calculateCapabilityMatch(agent, task);
          break;
        case 'load':
          score = 1 - (agentLoads[agent.agentId] / agentMaxCapacity[agent.agentId]);
          break;
        case 'hybrid':
          score = 0.7 * calculateCapabilityMatch(agent, task) +
            0.3 * (1 - agentLoads[agent.agentId] / agentMaxCapacity[agent.agentId]);
          break;
        case 'priority':
          score = calculateCapabilityMatch(agent, task) * task.priority;
          break;
      }

      if (score > bestScore) {
        bestScore = score;
        bestAgent = agent;
      }
    }

    if (bestAgent) {
      assignments.push({ taskId: task.taskId, agentId: bestAgent.agentId, score: bestScore });
      agentLoads[bestAgent.agentId] += task.estimatedDuration;
    }
  }

  // Calculate metrics
  const loadValues = Object.values(agentLoads);
  const makespan = Math.max(...loadValues, 0);
  const fairnessIndex = calculateJainsFairnessIndex(loadValues);
  const loadDistribution = { ...agentLoads };

  return { assignments, loadDistribution, makespan, fairnessIndex };
}

/**
 * Calculate capability match between agent and task
 */
function calculateCapabilityMatch(agent: AgentCapabilityVector, task: TaskRequirementVector): number {
  if (!task.requirements || Object.keys(task.requirements).length === 0) return 1;

  let totalMatch = 0;
  let requirementCount = 0;

  for (const [capability, requiredLevel] of Object.entries(task.requirements)) {
    const agentLevel = agent.capabilities[capability] || 0;
    requirementCount++;

    if (agentLevel >= requiredLevel) {
      totalMatch += 1;
    } else {
      totalMatch += agentLevel / requiredLevel;
    }
  }

  return requirementCount > 0 ? totalMatch / requirementCount : 0;
}

/**
 * Check if agent can handle task based on requirements
 */
function canAgentHandleTask(agent: AgentCapabilityVector, task: TaskRequirementVector): boolean {
  if (!task.requirements) return true;

  for (const [capability, requiredLevel] of Object.entries(task.requirements)) {
    const agentLevel = agent.capabilities[capability] || 0;
    if (agentLevel < requiredLevel) return false;
  }
  return true;
}

/**
 * Calculate Jain's Fairness Index for load distribution
 * Returns value between 0 and 1 (1 = perfectly fair)
 */
export function calculateJainsFairnessIndex(loads: number[]): number {
  if (loads.length === 0) return 1;

  const sum = loads.reduce((a, b) => a + b, 0);
  const sumSquares = loads.reduce((a, b) => a + b * b, 0);

  if (sumSquares === 0) return 1;

  return (sum * sum) / (loads.length * sumSquares);
}

/**
 * Analyze swarm topology and calculate network metrics
 */
export function analyzeTopology(
  agents: Array<{ id: string; connections: string[] }>,
): TopologyMetrics {
  const n = agents.length;
  if (n === 0) {
    return { diameter: 0, clusteringCoefficient: 0, averagePathLength: 0, connectivity: 0, robustness: 0 };
  }

  // Build adjacency matrix
  const adjMatrix: number[][] = Array(n).fill(null).map(() => Array(n).fill(0));
  const idToIndex = new Map<string, number>();

  agents.forEach((agent, i) => idToIndex.set(agent.id, i));

  for (let i = 0; i < n; i++) {
    for (const connId of agents[i].connections) {
      const j = idToIndex.get(connId);
      if (j !== undefined) {
        adjMatrix[i][j] = 1;
        adjMatrix[j][i] = 1;
      }
    }
  }

  // Calculate all-pairs shortest paths (Floyd-Warshall)
  const dist: number[][] = Array(n).fill(null).map(() => Array(n).fill(Infinity));
  for (let i = 0; i < n; i++) {
    dist[i][i] = 0;
    for (let j = 0; j < n; j++) {
      if (adjMatrix[i][j] === 1) dist[i][j] = 1;
    }
  }

  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (dist[i][k] + dist[k][j] < dist[i][j]) {
          dist[i][j] = dist[i][k] + dist[k][j];
        }
      }
    }
  }

  // Calculate diameter (longest shortest path)
  let diameter = 0;
  let totalPathLength = 0;
  let reachablePairs = 0;

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i !== j && dist[i][j] !== Infinity) {
        diameter = Math.max(diameter, dist[i][j]);
        totalPathLength += dist[i][j];
        reachablePairs++;
      }
    }
  }

  const averagePathLength = reachablePairs > 0 ? totalPathLength / reachablePairs : 0;

  // Calculate clustering coefficient
  let totalClustering = 0;
  for (let i = 0; i < n; i++) {
    const neighbors = [];
    for (let j = 0; j < n; j++) {
      if (adjMatrix[i][j] === 1) neighbors.push(j);
    }

    if (neighbors.length >= 2) {
      let triangles = 0;
      for (let a = 0; a < neighbors.length; a++) {
        for (let b = a + 1; b < neighbors.length; b++) {
          if (adjMatrix[neighbors[a]][neighbors[b]] === 1) triangles++;
        }
      }
      const possible = (neighbors.length * (neighbors.length - 1)) / 2;
      totalClustering += triangles / possible;
    }
  }
  const clusteringCoefficient = n > 0 ? totalClustering / n : 0;

  // Calculate connectivity (fraction of reachable pairs)
  const connectivity = n > 1 ? reachablePairs / (n * (n - 1)) : 1;

  // Calculate robustness (average node connectivity)
  let totalNodeConnectivity = 0;
  for (let i = 0; i < n; i++) {
    // Simplified: degree of node
    const degree = agents[i].connections.length;
    totalNodeConnectivity += degree;
  }
  const robustness = n > 0 ? totalNodeConnectivity / n / (n - 1) : 0;

  return {
    diameter,
    clusteringCoefficient,
    averagePathLength,
    connectivity,
    robustness,
  };
}

/**
 * Optimize consensus algorithm selection based on swarm characteristics
 */
export function optimizeConsensusAlgorithm(
  swarmSize: number,
  networkLatency: number, // ms
  faultToleranceRequired: number, // 0-1
  messageLossRate: number, // 0-1
  byzantineNodes: number = 0,
): ConsensusOptimization {
  // Decision matrix for consensus algorithm selection
  const algorithms = [
    {
      name: 'majority_vote',
      faultTolerance: 0.5,
      byzantineTolerance: 0,
      rounds: 1,
      messages: swarmSize * (swarmSize - 1),
      latency: networkLatency * 2,
    },
    {
      name: 'weighted_vote',
      faultTolerance: 0.5,
      byzantineTolerance: 0,
      rounds: 1,
      messages: swarmSize * (swarmSize - 1),
      latency: networkLatency * 2,
    },
    {
      name: 'raft',
      faultTolerance: 0.5,
      byzantineTolerance: 0,
      rounds: Math.ceil(Math.log2(swarmSize)),
      messages: swarmSize * Math.ceil(Math.log2(swarmSize)),
      latency: networkLatency * Math.ceil(Math.log2(swarmSize)) * 2,
    },
    {
      name: 'paxos',
      faultTolerance: 0.5,
      byzantineTolerance: 0,
      rounds: 2,
      messages: swarmSize * swarmSize * 2,
      latency: networkLatency * 4,
    },
    {
      name: 'bft',
      faultTolerance: (swarmSize - 1) / 3 / swarmSize,
      byzantineTolerance: (swarmSize - 1) / 3,
      rounds: 3,
      messages: swarmSize * swarmSize * 3,
      latency: networkLatency * 6,
    },
  ];

  // Filter algorithms that meet requirements
  const viable = algorithms.filter(alg => {
    const crashTolerance = alg.faultTolerance * (1 - messageLossRate);
    return crashTolerance >= faultToleranceRequired && alg.byzantineTolerance >= byzantineNodes;
  });

  if (viable.length === 0) {
    // Return best effort
    return {
      optimalAlgorithm: 'majority_vote',
      expectedRounds: 1,
      communicationComplexity: swarmSize * (swarmSize - 1),
      faultTolerance: 0.5 * (1 - messageLossRate),
      latencyEstimate: networkLatency * 2,
    };
  }

  // Select algorithm with lowest latency
  const best = viable.reduce((min, alg) => alg.latency < min.latency ? alg : min, viable[0]);

  return {
    optimalAlgorithm: best.name,
    expectedRounds: best.rounds,
    communicationComplexity: best.messages,
    faultTolerance: best.faultTolerance * (1 - messageLossRate),
    latencyEstimate: best.latency,
  };
}

/**
 * Predict swarm performance based on configuration
 */
export function predictSwarmPerformance(
  agents: AgentCapabilityVector[],
  taskQueue: TaskRequirementVector[],
  topology: 'star' | 'mesh' | 'hierarchical' | 'ring' | 'tree',
  coordinationOverhead: number = 0.1,
): SwarmPerformancePrediction {
  const agentCount = agents.length;
  const totalCapacity = agents.reduce((sum, a) => sum + a.maxCapacity, 0);
  const avgCapability = agents.reduce((sum, a) => {
    const caps = Object.values(a.capabilities);
    return sum + (caps.length > 0 ? caps.reduce((a, b) => a + b, 0) / caps.length : 0);
  }, 0) / agentCount;

  // Estimate throughput based on topology
  const topologyFactors = {
    star: 0.9,
    mesh: 0.7,
    hierarchical: 0.8,
    ring: 0.6,
    tree: 0.75,
  };

  const topologyFactor = topologyFactors[topology] || 0.7;
  const effectiveCapacity = totalCapacity * topologyFactor * (1 - coordinationOverhead);

  // Estimate task processing rate
  const avgTaskDuration = taskQueue.length > 0
    ? taskQueue.reduce((sum, t) => sum + t.estimatedDuration, 0) / taskQueue.length
    : 60000; // Default 1 minute

  const throughput = (effectiveCapacity / avgTaskDuration) * 60000; // tasks per minute

  // Estimate latency
  const baseLatency = avgTaskDuration;
  const coordinationLatency = baseLatency * coordinationOverhead;
  const networkLatency = topology === 'mesh' ? 10 : topology === 'star' ? 5 : 15; // ms
  const latency = baseLatency + coordinationLatency + networkLatency;

  // Resource utilization
  const resourceUtilization: Record<string, number> = {};
  for (const agent of agents) {
    for (const [resource, value] of Object.entries(agent.resources)) {
      if (typeof value === 'number') {
        resourceUtilization[resource] = (resourceUtilization[resource] || 0) + value;
      }
    }
  }

  // Normalize utilization
  for (const resource of Object.keys(resourceUtilization)) {
    const maxCapacity = agents.reduce((sum, a) => sum + (a.resources[resource] as number || 0), 0);
    if (maxCapacity > 0) {
      resourceUtilization[resource] = resourceUtilization[resource] / maxCapacity;
    }
  }

  // Identify bottlenecks
  const bottleneckAgents = agents
    .filter(a => a.currentLoad / a.maxCapacity > 0.8)
    .map(a => a.agentId);

  // Scaling recommendation
  let scalingRecommendation = 'stable';
  const avgUtilization = Object.values(resourceUtilization).reduce((a, b) => a + b, 0) /
    (Object.keys(resourceUtilization).length || 1);

  if (avgUtilization > 0.85) scalingRecommendation = 'scale_up';
  else if (avgUtilization < 0.3) scalingRecommendation = 'scale_down';
  else if (bottleneckAgents.length > agentCount * 0.3) scalingRecommendation = 'rebalance';

  return {
    throughput: Math.round(throughput * 100) / 100,
    latency: Math.round(latency * 100) / 100,
    resourceUtilization,
    bottleneckAgents,
    scalingRecommendation,
  };
}

/**
 * Calculate optimal swarm size for given workload
 */
export function calculateOptimalSwarmSize(
  workload: {
    tasksPerMinute: number;
    avgTaskDuration: number;
    capabilityRequirements: Record<string, number>;
  },
  agentTemplate: {
    capabilities: Record<string, number>;
    maxCapacity: number;
    costPerMinute: number;
  },
  constraints: {
    maxBudgetPerMinute: number;
    maxLatencyMs: number;
    minFaultTolerance: number;
  },
): { optimalSize: number; estimatedCost: number; estimatedLatency: number; faultTolerance: number } {
  // Calculate minimum agents needed for throughput
  const minAgentsForThroughput = Math.ceil(
    (workload.tasksPerMinute * workload.avgTaskDuration) / (agentTemplate.maxCapacity * 60000),
  );

  // Calculate minimum agents for fault tolerance
  const minAgentsForFaultTolerance = Math.ceil(1 / (1 - constraints.minFaultTolerance));

  // Calculate maximum agents for budget
  const maxAgentsForBudget = Math.floor(constraints.maxBudgetPerMinute / agentTemplate.costPerMinute);

  // Start with minimum required
  let optimalSize = Math.max(minAgentsForThroughput, minAgentsForFaultTolerance);
  optimalSize = Math.min(optimalSize, maxAgentsForBudget);

  // Refine by checking latency
  const estimatedLatency = workload.avgTaskDuration * (1 + 0.1 * Math.log2(optimalSize));

  if (estimatedLatency > constraints.maxLatencyMs) {
    // Need more agents to reduce latency through parallelism
    const parallelismFactor = constraints.maxLatencyMs / workload.avgTaskDuration;
    optimalSize = Math.ceil(optimalSize / parallelismFactor);
    optimalSize = Math.min(optimalSize, maxAgentsForBudget);
  }

  const estimatedCost = optimalSize * agentTemplate.costPerMinute;
  const faultTolerance = 1 - 1 / optimalSize;

  return {
    optimalSize,
    estimatedCost,
    estimatedLatency: Math.round(estimatedLatency),
    faultTolerance: Math.round(faultTolerance * 100) / 100,
  };
}

/**
 * Calculate information propagation time in swarm
 */
export function calculatePropagationTime(
  swarmSize: number,
  topology: 'star' | 'mesh' | 'hierarchical' | 'ring' | 'tree',
  messageLatency: number, // ms per hop
  fanout?: number,
): { diameter: number; propagationTime: number; totalMessages: number } {
  let diameter: number;
  let totalMessages: number;

  switch (topology) {
    case 'star':
      diameter = 2;
      totalMessages = swarmSize - 1;
      break;
    case 'mesh':
      diameter = 1;
      totalMessages = swarmSize * (swarmSize - 1);
      break;
    case 'hierarchical':
      const levels = Math.ceil(Math.log(swarmSize) / Math.log(fanout || 3));
      diameter = levels * 2;
      totalMessages = swarmSize * 2; // Approximate
      break;
    case 'ring':
      diameter = Math.floor(swarmSize / 2);
      totalMessages = swarmSize;
      break;
    case 'tree':
      const treeLevels = Math.ceil(Math.log(swarmSize) / Math.log(fanout || 2));
      diameter = treeLevels * 2;
      totalMessages = swarmSize * 2;
      break;
    default:
      diameter = swarmSize;
      totalMessages = swarmSize * swarmSize;
  }

  return {
    diameter,
    propagationTime: diameter * messageLatency,
    totalMessages,
  };
}

/**
 * Byzantine fault detection using statistical analysis
 */
export function detectByzantineBehavior(
  agentOutputs: Array<{ agentId: string; output: any; timestamp: number }>,
  expectedOutput: any,
  threshold: number = 0.3,
): Array<{ agentId: string; anomalyScore: number; isByzantine: boolean }> {
  // This is a simplified detection - in practice would use more sophisticated methods
  const results = agentOutputs.map(({ agentId, output }) => {
    // Calculate similarity to expected output
    const similarity = calculateOutputSimilarity(output, expectedOutput);
    const anomalyScore = 1 - similarity;

    return {
      agentId,
      anomalyScore: Math.round(anomalyScore * 10000) / 10000,
      isByzantine: anomalyScore > threshold,
    };
  });

  // Also check for collusion (agents producing identical wrong outputs)
  const outputGroups = new Map<string, string[]>();
  for (const { agentId, output } of agentOutputs) {
    const key = JSON.stringify(output);
    if (!outputGroups.has(key)) outputGroups.set(key, []);
    outputGroups.get(key)!.push(agentId);
  }

  // If a group of agents (> threshold) produce same unexpected output, flag them
  for (const [output, agents] of outputGroups) {
    const similarity = calculateOutputSimilarity(JSON.parse(output), expectedOutput);
    if (similarity < 0.5 && agents.length > agentOutputs.length * threshold) {
      for (const agentId of agents) {
        const result = results.find(r => r.agentId === agentId);
        if (result) {
          result.isByzantine = true;
          result.anomalyScore = Math.max(result.anomalyScore, 0.8);
        }
      }
    }
  }

  return results;
}

function calculateOutputSimilarity(output1: any, output2: any): number {
  if (output1 === output2) return 1;
  if (typeof output1 !== 'object' || typeof output2 !== 'object') return 0;
  if (!output1 || !output2) return 0;

  const keys1 = Object.keys(output1);
  const keys2 = Object.keys(output2);
  const allKeys = new Set([...keys1, ...keys2]);

  let matches = 0;
  for (const key of allKeys) {
    const val1 = output1[key];
    const val2 = output2[key];
    if (val1 === val2) matches++;
    else if (typeof val1 === 'object' && typeof val2 === 'object') {
      matches += calculateOutputSimilarity(val1, val2);
    }
  }

  return allKeys.size > 0 ? matches / allKeys.size : 1;
}

/**
 * Calculate swarm entropy (measure of diversity/uncertainty)
 */
export function calculateSwarmEntropy(
  agentStates: Array<{ agentId: string; state: Record<string, any> }>,
): number {
  if (agentStates.length <= 1) return 0;

  // Create state signatures
  const signatures = agentStates.map(s => JSON.stringify(s.state));
  const uniqueStates = new Set(signatures);

  if (uniqueStates.size === 1) return 0; // All same
  if (uniqueStates.size === agentStates.length) return 1; // All different

  // Calculate Shannon entropy
  const stateCounts = new Map<string, number>();
  for (const sig of signatures) {
    stateCounts.set(sig, (stateCounts.get(sig) || 0) + 1);
  }

  let entropy = 0;
  const total = signatures.length;
  for (const count of stateCounts.values()) {
    const p = count / total;
    entropy -= p * Math.log2(p);
  }

  // Normalize to 0-1
  const maxEntropy = Math.log2(total);
  return maxEntropy > 0 ? entropy / maxEntropy : 0;
}

/**
 * Swarm agent profile used by the assignment and scoring helpers.
 */
export interface SwarmAgentProfile {
  id: string;
  capabilities: string[];
  status: string;
  taskCount: number;
  successCount: number;
  failureCount: number;
  averageLatencyMs: number;
  weight: number;
  reputationScore: number;
}

export interface ScoredAgent {
  id: string;
  score: number;
  capabilityMatch: number;
  loadScore: number;
  reputation: number;
}

/**
 * Score how well an agent's capabilities cover the required capabilities.
 * Returns a value between 0 and 1.
 */
export function agentCapabilityMatch(
  agentCapabilities: string[],
  requiredCapabilities: string[],
): number {
  if (!requiredCapabilities || requiredCapabilities.length === 0) return 1;
  if (!agentCapabilities || agentCapabilities.length === 0) return 0;

  const agentSet = new Set(agentCapabilities);
  const matches = requiredCapabilities.filter((cap) => agentSet.has(cap)).length;
  return matches / requiredCapabilities.length;
}

/**
 * Compute a load score for an agent (0 = saturated, 1 = completely free).
 */
export function agentLoadScore(taskCount: number, maxCapacity: number = 10): number {
  const capacity = Math.max(maxCapacity, 1);
  return Math.max(0, 1 - taskCount / capacity);
}

/**
 * Compute an agent's reputation score from its historical outcomes.
 * Returns a value between 0 and 1.
 */
export function agentReputation(
  successCount: number,
  failureCount: number,
  weight: number = 1,
): number {
  const total = successCount + failureCount;
  // Wilson-ish smoothed success rate with the agent's configured weight.
  const smoothedRate = (successCount + weight) / (total + 2 * weight);
  return Math.round(Math.min(1, Math.max(0, smoothedRate)) * 10000) / 10000;
}

/**
 * Rank agents for a task given the required capabilities.
 * Combines capability match, load and reputation into a single score.
 */
export function selectBestAgents(
  agents: SwarmAgentProfile[],
  requiredCapabilities: string[],
  count: number = 1,
): ScoredAgent[] {
  const scored: ScoredAgent[] = agents.map((agent) => {
    const capabilityMatch = agentCapabilityMatch(agent.capabilities, requiredCapabilities);
    const loadScore = agentLoadScore(agent.taskCount ?? 0, (agent.capabilities?.length ?? 1) + 9);
    const reputation = agentReputation(
      agent.successCount ?? 0,
      agent.failureCount ?? 0,
      agent.weight ?? 1,
    );

    // Weighted blend: capability match dominates, reputation next, load last.
    const score = 0.6 * capabilityMatch + 0.25 * reputation + 0.15 * loadScore;
    return {
      id: agent.id,
      score: Math.round(score * 10000) / 10000,
      capabilityMatch,
      loadScore,
      reputation,
    };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(count, 0));
}

/**
 * Aggregate swarm health into a single status report.
 */
export function swarmHealth(
  totalAgents: number,
  activeAgents: number,
  targetAgentCount: number,
  totalTasks: number,
  completedTasks: number,
  failedTasks: number,
): {
  score: number;
  status: 'healthy' | 'degraded' | 'critical';
  agentUtilization: number;
  taskSuccessRate: number;
  agentsMissing: number;
} {
  const agentUtilization = targetAgentCount > 0 ? activeAgents / targetAgentCount : 0;
  const processedTasks = completedTasks + failedTasks;
  const taskSuccessRate = processedTasks > 0 ? completedTasks / processedTasks : 1;
  const agentCoverage = totalAgents > 0 ? activeAgents / totalAgents : 0;

  const score = Math.round(
    (0.4 * agentCoverage + 0.4 * taskSuccessRate + 0.2 * agentUtilization) * 100,
  ) / 100;

  let status: 'healthy' | 'degraded' | 'critical' = 'healthy';
  if (score < 0.4) status = 'critical';
  else if (score < 0.75) status = 'degraded';

  return {
    score,
    status,
    agentUtilization: Math.round(agentUtilization * 100) / 100,
    taskSuccessRate: Math.round(taskSuccessRate * 10000) / 10000,
    agentsMissing: Math.max(0, targetAgentCount - activeAgents),
  };
}

/**
 * Decompose a task into ordered sub-tasks based on its type and payload.
 */
export function decomposeTask(
  taskType: string,
  input: Record<string, any>,
): Array<{ subTaskType: string; input: Record<string, any> }> {
  const payload = input || {};

  const plans: Record<string, Array<{ subTaskType: string; input: Record<string, any> }>> = {
    analysis: [
      { subTaskType: 'extraction', input: { phase: 'extract', ...payload } },
      { subTaskType: 'reasoning', input: { phase: 'reason', ...payload } },
      { subTaskType: 'summarization', input: { phase: 'summarize', ...payload } },
    ],
    research: [
      { subTaskType: 'planning', input: { phase: 'plan', ...payload } },
      { subTaskType: 'research', input: { phase: 'gather', ...payload } },
      { subTaskType: 'validation', input: { phase: 'validate', ...payload } },
    ],
    code_generation: [
      { subTaskType: 'planning', input: { phase: 'design', ...payload } },
      { subTaskType: 'code_generation', input: { phase: 'implement', ...payload } },
      { subTaskType: 'validation', input: { phase: 'review', ...payload } },
    ],
    data_processing: [
      { subTaskType: 'extraction', input: { phase: 'ingest', ...payload } },
      { subTaskType: 'data_processing', input: { phase: 'transform', ...payload } },
      { subTaskType: 'validation', input: { phase: 'verify', ...payload } },
    ],
  };

  return (
    plans[taskType] ?? [
      { subTaskType: 'analysis', input: { phase: 'execute', ...payload } },
    ]
  );
}

/**
 * Compute the consensus outcome from weighted votes.
 */
export function computeConsensus(
  votes: Record<string, { value: any; weight?: number; confidence?: number }>,
  mechanism: string = 'majority',
  requiredVotes: number = 1,
): { reached: boolean; decision: any; confidence: number; totalVotes: number } {
  const entries = Object.entries(votes || {});
  const totalVotes = entries.length;

  if (totalVotes === 0) {
    return { reached: false, decision: null, confidence: 0, totalVotes: 0 };
  }

  let winningValue: any = null;
  let winningWeight = 0;
  let totalWeight = 0;

  const weightByValue = new Map<string, number>();
  for (const [, vote] of entries) {
    const voteWeight = vote.weight ?? 1;
    totalWeight += voteWeight;
    const key = JSON.stringify(vote.value);
    weightByValue.set(key, (weightByValue.get(key) ?? 0) + voteWeight);
  }

  for (const [key, weight] of weightByValue.entries()) {
    if (weight > winningWeight) {
      winningWeight = weight;
      winningValue = JSON.parse(key);
    }
  }

  const required = Math.max(requiredVotes, 1);
  let reached: boolean;
  switch (mechanism) {
    case 'unanimous':
      reached = totalVotes >= required && weightByValue.size === 1;
      break;
    case 'weighted':
      reached =
        totalWeight > 0 &&
        (weightedShare(weightByValue, winningWeight) ?? 0) >= 0.5 &&
        totalVotes >= required;
      break;
    case 'veto':
      reached = totalVotes >= required && (winningWeight ?? 0) === totalWeight;
      break;
    case 'plurality':
      reached = totalVotes >= required;
      break;
    case 'majority':
    default:
      reached = totalWeight > 0 && winningWeight > totalWeight / 2 && totalVotes >= required;
      break;
  }

  const confidence =
    totalWeight > 0
      ? Math.round((winningWeight / totalWeight) * 10000) / 10000
      : 0;

  return { reached, decision: reached ? winningValue : null, confidence, totalVotes };
}

function weightedShare(weightByValue: Map<string, number>, winningWeight: number): number | undefined {
  let total = 0;
  for (const weight of weightByValue.values()) total += weight;
  return total > 0 ? winningWeight / total : undefined;
}

/**
 * Aggregate sub-task results into a single result object.
 */
export function aggregateResults(
  results: Array<{ subTaskType: string; output?: Record<string, any>; success?: boolean }>,
): {
  total: number;
  succeeded: number;
  failed: number;
  successRate: number;
  combined: Record<string, any>;
  failures: Array<{ subTaskType: string }>;
} {
  const total = results.length;
  const succeeded = results.filter((r) => r.success !== false).length;
  const failed = total - succeeded;

  const combined: Record<string, any> = {};
  const failures: Array<{ subTaskType: string }> = [];
  for (const result of results) {
    if (result.success === false) {
      failures.push({ subTaskType: result.subTaskType });
      continue;
    }
    combined[result.subTaskType] = result.output ?? {};
  }

  return {
    total,
    succeeded,
    failed,
    successRate: total > 0 ? Math.round((succeeded / total) * 10000) / 10000 : 1,
    combined,
    failures,
  };
}

/**
 * Optimize resource allocation across swarm agents
 */
export function optimizeResourceAllocation(
  agents: AgentCapabilityVector[],
  totalResources: Record<string, number>,
  taskDemands: Array<{ taskId: string; resources: Record<string, number> }>,
): Record<string, Record<string, number>> {
  const allocation: Record<string, Record<string, number>> = {};

  // Initialize
  for (const agent of agents) {
    allocation[agent.agentId] = {};
    for (const resource of Object.keys(totalResources)) {
      allocation[agent.agentId][resource] = 0;
    }
  }

  // Sort tasks by priority (if available) or size
  const sortedTasks = [...taskDemands].sort((a, b) => {
    const aTotal = Object.values(a.resources).reduce((s, v) => s + v, 0);
    const bTotal = Object.values(b.resources).reduce((s, v) => s + v, 0);
    return bTotal - aTotal; // Largest first
  });

  // Available resources
  const available = { ...totalResources };

  for (const task of sortedTasks) {
    // Find best agent for this task's resource needs
    let bestAgent: AgentCapabilityVector | null = null;
    let bestFit = Infinity;

    for (const agent of agents) {
      let canFit = true;
      let waste = 0;

      for (const [resource, demand] of Object.entries(task.resources)) {
        const agentAlloc = allocation[agent.agentId][resource] || 0;
        const agentCap = agent.resources[resource] || 0;
        const avail = available[resource] || 0;

        if (agentAlloc + demand > agentCap || avail < demand) {
          canFit = false;
          break;
        }
        waste += agentCap - (agentAlloc + demand);
      }

      if (canFit && waste < bestFit) {
        bestFit = waste;
        bestAgent = agent;
      }
    }

    if (bestAgent) {
      for (const [resource, demand] of Object.entries(task.resources)) {
        allocation[bestAgent.agentId][resource] += demand;
        available[resource] -= demand;
      }
    }
  }

  return allocation;
}

// Add missing FEDERATED consensus mechanism to ConsensusMechanism enum usage
export interface ConsensusMechanismConfig {
  FEDERATED: {
    name: 'federated';
    faultTolerance: number;
    rounds: number;
    messages: number;
    latency: number;
  };
}

/**
 * Select the best agents based on capability matching and scoring
 * This is an alias for selectBestAgents with additional swarm context
 */
export function selectBestAgentsWithSwarm(
  agents: SwarmAgentProfile[],
  requiredCapabilities: string[],
  count: number,
  swarmContext?: {
    currentLoad: Record<string, number>;
    performanceHistory?: Array<{ agentId: string; successRate: number }>;
  },
): ScoredAgent[] {
  let scored = selectBestAgents(agents, requiredCapabilities, count);
  
  if (swarmContext?.currentLoad) {
    scored = scored.map(agent => {
      const loadFactor = swarmContext.currentLoad[agent.id] || 0;
      const loadPenalty = loadFactor / 100; // Assume 100 is max load
      return {
        ...agent,
        score: Math.max(0, agent.score * (1 - loadPenalty * 0.5)), // Load penalty factor
      };
    });
    scored = scored.sort((a, b) => b.score - a.score).slice(0, count);
  }
  
  return scored;
}

/**
 * Decompose a complex task into hierarchical sub-tasks with dependency resolution
 */
export function decomposeHierarchicalTask(
  taskType: string,
  input: Record<string, any>,
  options?: {
    maxDepth?: number;
    enableParallelization?: boolean;
    dependencyGraph?: Record<string, string[]>;
  },
): Array<{ 
  subTaskType: string; 
  input: Record<string, any>; 
  dependsOn?: string[]; 
  parallel?: boolean;
  priority?: number;
 }> {
  const basicDecomposition = decomposeTask(taskType, input);
  const maxDepth = options?.maxDepth ?? 3;
  const enableParallel = options?.enableParallelization ?? true;
  const dependencyGraph = options?.dependencyGraph ?? {};
  
  const hierarchical: Array<{ 
    subTaskType: string; 
    input: Record<string, any>; 
    dependsOn?: string[]; 
    parallel?: boolean;
    priority?: number;
  }> = [];
  
  let idCounter = 0;
  function generateId() {
    return `sub_${++idCounter}`;
  }
  
  function processSubTasks(
    subTasks: Array<{ subTaskType: string; input: Record<string, any> }>,
    parentId?: string,
    depth: number = 0,
  ): void {
    if (depth >= maxDepth) return;
    
    for (const subTask of subTasks) {
      const subId = generateId();
      
      // Check for explicit dependencies
      const explicitDeps = dependencyGraph[depth > 0 ? parentId! : taskType] || [];
      
      hierarchical.push({
        subTaskType: subTask.subTaskType,
        input: subTask.input,
        dependsOn: explicitDeps.length > 0 ? explicitDeps : parentId ? [parentId] : undefined,
        parallel: enableParallel && depth < maxDepth - 1,
        priority: depth === 0 ? 10 : depth === 1 ? 5 : 1,
      });
      
      // Recursively decompose if this type has defined sub-decomposition rules
      const nestedPlan = decomposeTask(subTask.subTaskType, subTask.input);
      if (nestedPlan.length > 1 && depth < maxDepth - 1) {
        processSubTasks(nestedPlan, subId, depth + 1);
      }
    }
  }
  
  processSubTasks(basicDecomposition);
  return hierarchical;
}

/**
 * Calculate communication cost between agents in the swarm
 */
export function calculateCommunicationCost(
  topology: 'star' | 'mesh' | 'hierarchical' | 'ring' | 'tree' | 'federated',
  agentCount: number,
  messageSizeBytes: number = 1024,
  bandwidthMbps: number = 100,
): {
  totalCommunicationCost: number;
  perMessageLatency: number;
  networkOverhead: number;
  optimalTopology: string;
} {
  const messageOverheadBytes = 256; // Protocol overhead
  const totalMessageBytes = messageSizeBytes + messageOverheadBytes;
  const bandwidthBytes = bandwidthMbps * 125000; // Convert Mbps to B/s
  const latencyByTopology: Record<string, number> = {
    star: 5,
    mesh: 2,
    hierarchical: 10,
    ring: 15,
    tree: 12,
    federated: 25,
  };
  
  let communicationCount: number;
  let networkOverhead: number;
  
  switch (topology) {
    case 'star':
      communicationCount = agentCount * (agentCount - 1);
      networkOverhead = 0.1;
      break;
    case 'mesh':
      communicationCount = agentCount * (agentCount - 1);
      networkOverhead = 0.2;
      break;
    case 'hierarchical':
      communicationCount = agentCount * 2;
      networkOverhead = 0.15;
      break;
    case 'ring':
      communicationCount = agentCount;
      networkOverhead = 0.05;
      break;
    case 'tree':
      communicationCount = agentCount * 1.5;
      networkOverhead = 0.12;
      break;
    case 'federated':
      communicationCount = agentCount * 3;
      networkOverhead = 0.25;
      break;
    default:
      communicationCount = agentCount * 2;
      networkOverhead = 0.15;
  }
  
  const totalDataTransfer = communicationCount * totalMessageBytes;
  const transferTime = totalDataTransfer / bandwidthBytes;
  const totalCommunicationCost = transferTime * networkOverhead;
  const perMessageLatency = latencyByTopology[topology] ?? 10;
  
  // Calculate optimal topology
  let optimalLatency = Infinity;
  let optimalTopology = topology;
  for (const [topo, latency] of Object.entries(latencyByTopology) as Array<[typeof topology, number]>) {
    if (latency < optimalLatency) {
      optimalLatency = latency;
      optimalTopology = topo;
    }
  }
  
  return {
    totalCommunicationCost,
    perMessageLatency,
    networkOverhead: Math.round(networkOverhead * 100) / 100,
    optimalTopology,
  };
}

/**
 * Analyze swarm performance metrics and provide recommendations
 */
export function analyzeSwarmPerformance(
  metrics: {
    agentCount: number;
    activeAgents: number;
    tasksCompleted: number;
    tasksFailed: number;
    avgTaskDuration: number;
    totalTokensUsed: number;
    avgAgentUtilization: number;
    errorRate: number;
  },
  thresholds: {
    maxErrorRate: number;
    minAgentUtilization: number;
    maxTaskDuration: number;
  } = {
    maxErrorRate: 0.05,
    minAgentUtilization: 0.3,
    maxTaskDuration: 300000, // 5 minutes
  },
): {
  healthScore: number;
  status: 'healthy' | 'warning' | 'critical';
  issues: string[];
  recommendations: string[];
} {
  const issues: string[] = [];
  const recommendations: string[] = [];
  
  // Calculate error rate
  const errorRate = metrics.tasksCompleted + metrics.tasksFailed > 0
    ? metrics.tasksFailed / (metrics.tasksCompleted + metrics.tasksFailed)
    : 0;
  
  // Calculate agent utilization health
  const agentUtilizationHealth = metrics.avgAgentUtilization >= thresholds.minAgentUtilization;
  
  // Calculate task duration health
  const taskDurationHealth = metrics.avgTaskDuration <= thresholds.maxTaskDuration;
  
  // Calculate error rate health
  const errorRateHealth = errorRate <= thresholds.maxErrorRate;
  
  // Count issues
  if (!errorRateHealth) {
    issues.push(`High error rate: ${(errorRate * 100).toFixed(2)}% (threshold: ${thresholds.maxErrorRate * 100}%)`);
    recommendations.push('Investigate failing tasks and implement retry logic');
  }
  
  if (!agentUtilizationHealth) {
    issues.push(`Low agent utilization: ${(metrics.avgAgentUtilization * 100).toFixed(1)}% (threshold: ${thresholds.minAgentUtilization * 100}%)`);
    recommendations.push('Scale down agents or redistribute workload');
  }
  
  if (!taskDurationHealth) {
    issues.push(`High average task duration: ${metrics.avgTaskDuration}ms (threshold: ${thresholds.maxTaskDuration}ms)`);
    recommendations.push('Optimize task execution or increase agent capacity');
  }
  
  // Calculate health score
  const healthScore = (
    (errorRateHealth ? 1 : 0.4) * 0.4 +
    (agentUtilizationHealth ? 1 : 0.5) * 0.3 +
    (taskDurationHealth ? 1 : 0.3) * 0.3
  );
  
  let status: 'healthy' | 'warning' | 'critical';
  if (healthScore >= 0.85) status = 'healthy';
  else if (healthScore >= 0.6) status = 'warning';
  else status = 'critical';
  
  return {
    healthScore: Math.round(healthScore * 100) / 100,
    status,
    issues,
    recommendations,
  };
}

/**
 * Create a swarm execution report with all relevant metrics
 */
export function createSwarmExecutionReport(
  swarmId: string,
  executionId: string,
  tasks: {
    total: number;
    completed: number;
    failed: number;
    skipped: number;
    averageDuration: number;
  },
  agents: {
    total: number;
    active: number;
    busy: number;
    idle: number;
  },
  resourceUsage: {
    avgCpu: number;
    avgMemory: number;
    totalTokens: number;
    totalCost: number;
  },
): Record<string, any> {
  const taskSuccessRate = tasks.total > 0 ? tasks.completed / tasks.total : 0;
  const agentUtilization = agents.total > 0 ? (agents.active + agents.busy) / agents.total : 0;
  
  return {
    summary: {
      swarmId,
      executionId,
      generatedAt: new Date().toISOString(),
    },
    taskMetrics: {
      totalTasks: tasks.total,
      completedTasks: tasks.completed,
      failedTasks: tasks.failed,
      skippedTasks: tasks.skipped,
      successRate: Math.round(taskSuccessRate * 10000) / 100,
      averageDurationMs: tasks.averageDuration,
    },
    agentMetrics: {
      totalAgents: agents.total,
      activeAgents: agents.active,
      busyAgents: agents.busy,
      idleAgents: agents.idle,
      utilizationRate: Math.round(agentUtilization * 100) / 100,
    },
    resourceMetrics: {
      avgCpuPercent: resourceUsage.avgCpu,
      avgMemoryPercent: resourceUsage.avgMemory,
      totalTokensUsed: resourceUsage.totalTokens,
      totalCostUsd: resourceUsage.totalCost,
    },
    healthIndicators: {
      status: taskSuccessRate > 0.95 ? 'healthy' : taskSuccessRate > 0.8 ? 'degraded' : 'critical',
      recommendations: taskSuccessRate < 0.95 
        ? ['Review failed tasks and agent configurations'] 
        : ['System operating normally'],
    },
  };
}

/**
 * Validate swarm input parameters
 */
export function validateSwarmInput(
  input: any,
  requiredFields: string[] = ['organizationId', 'tasks'],
): {
  valid: boolean;
  errors: string[];
  sanitizedInput?: Record<string, any>;
} {
  const errors: string[] = [];
  
  if (!input || typeof input !== 'object') {
    errors.push('Input must be a valid object');
    return { valid: false, errors };
  }
  
  for (const field of requiredFields) {
    if (!(field in input)) {
      errors.push(`Missing required field: ${field}`);
    }
  }
  
  if (input.organizationId && typeof input.organizationId !== 'string') {
    errors.push('organizationId must be a string');
  }
  
  if (input.tasks && !Array.isArray(input.tasks)) {
    errors.push('tasks must be an array');
  }
  
  return {
    valid: errors.length === 0,
    errors,
    sanitizedInput: errors.length === 0 ? input : undefined,
  };
}