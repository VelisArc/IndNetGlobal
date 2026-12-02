/**
 * Pure-math core for AI Agent Swarm orchestration.
 * No external dependencies. All functions are deterministic and side-effect free.
 */

/** Agent capability match score between 0 and 1. */
export function agentCapabilityMatch(
  agentCapabilities: string[],
  requiredCapabilities: string[],
): number {
  if (!requiredCapabilities || requiredCapabilities.length === 0) return 1;
  if (!agentCapabilities || agentCapabilities.length === 0) return 0;
  const requiredSet = new Set(requiredCapabilities.map((c) => c.toLowerCase()));
  const agentSet = new Set(agentCapabilities.map((c) => c.toLowerCase()));
  let matched = 0;
  for (const cap of requiredSet) {
    if (agentSet.has(cap)) matched++;
  }
  return matched / requiredSet.size;
}

/** Agent load score: lower is better (less loaded). 0 = idle, 1 = saturated. */
export function agentLoadScore(
  taskCount: number,
  successCount: number,
  failureCount: number,
  averageLatencyMs: number,
): number {
  const total = taskCount || 1;
  const failureRate = failureCount / total;
  const latencyPenalty = Math.min(averageLatencyMs / 5000, 1); // cap at 5s
  return Math.min(1, failureRate * 0.6 + latencyPenalty * 0.4);
}

/** Agent reputation score 0-100 based on history. */
export function agentReputation(
  successCount: number,
  failureCount: number,
  weight: number,
): number {
  const total = successCount + failureCount;
  if (total === 0) return 50;
  const base = (successCount / total) * 100;
  return Math.min(100, Math.max(0, base * weight));
}

/** Select best agents for a task from a candidate list. */
export function selectBestAgents(
  agents: Array<{
    id: string;
    capabilities: string[];
    status: string;
    taskCount: number;
    successCount: number;
    failureCount: number;
    averageLatencyMs: number;
    weight: number;
    reputationScore: number;
  }>,
  requiredCapabilities: string[],
  count: number,
): Array<{ id: string; score: number }> {
  const now = Date.now();
  const scored = agents
    .filter((a) => a.status === 'active' || a.status === 'idle')
    .map((a) => {
      const capabilityScore = agentCapabilityMatch(
        a.capabilities,
        requiredCapabilities,
      );
      const loadScore = agentLoadScore(
        a.taskCount,
        a.successCount,
        a.failureCount,
        a.averageLatencyMs,
      );
      const reputation = agentReputation(
        a.successCount,
        a.failureCount,
        a.weight,
      ) / 100;
      // Weighted composite: capability 40%, availability (1-load) 30%, reputation 30%
      const score =
        capabilityScore * 0.4 + (1 - loadScore) * 0.3 + reputation * 0.3;
      return { id: a.id, score };
    })
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, count);
}

/** Compute swarm health score 0-100. */
export function swarmHealth(
  agentCount: number,
  activeAgentCount: number,
  targetAgentCount: number,
  totalTasks: number,
  completedTasks: number,
  failedTasks: number,
): number {
  const coverage =
    targetAgentCount > 0
      ? Math.min(1, activeAgentCount / targetAgentCount)
      : 0;
  const totalDone = completedTasks + failedTasks;
  const successRate = totalDone > 0 ? completedTasks / totalDone : 1;
  const scaling = agentCount >= Math.max(1, Math.round(targetAgentCount * 0.5)) ? 1 : 0.5;
  return Math.round((coverage * 0.4 + successRate * 0.4 + scaling * 0.2) * 100);
}

/** Compute consensus result from votes. */
export function computeConsensus(
  votes: Record<string, { value: any; weight: number; confidence: number }>,
  mechanism: 'majority' | 'unanimous' | 'weighted' | 'plurality' | 'veto',
  requiredVotes: number,
): {
  decision: any;
  confidence: number;
  reached: boolean;
  voteCount: number;
} {
  const voteEntries = Object.entries(votes);
  const voteCount = voteEntries.length;
  if (voteCount === 0) {
    return { decision: null, confidence: 0, reached: false, voteCount: 0 };
  }

  if (mechanism === 'unanimous') {
    const values = new Set(voteEntries.map(([, v]) => v.value));
    const allSame = values.size === 1;
    const reached = allSame && voteCount >= requiredVotes;
    return {
      decision: allSame ? voteEntries[0][1].value : null,
      confidence: allSame ? 1 : 0,
      reached,
      voteCount,
    };
  }

  if (mechanism === 'veto') {
    const hasVeto = voteEntries.some(
      ([, v]) => v.value === false || v.value === 'reject' || v.value === 'veto',
    );
    return {
      decision: hasVeto ? 'rejected' : 'approved',
      confidence: hasVeto ? 0.9 : 0.7,
      reached: voteCount >= requiredVotes,
      voteCount,
    };
  }

  // Weighted tally
  const tally: Record<string, { weight: number; confidence: number }> = {};
  for (const [, v] of voteEntries) {
    const key = String(v.value);
    if (!tally[key]) tally[key] = { weight: 0, confidence: 0 };
    tally[key].weight += v.weight;
    tally[key].confidence += v.confidence;
  }

  const sorted = Object.entries(tally).sort(
    ([, a], [, b]) => b.weight - a.weight || b.confidence - a.confidence,
  );

  const top = sorted[0];
  const totalWeight = sorted.reduce((sum, [, w]) => sum + w.weight, 0);
  const confidence = totalWeight > 0 ? top[1].weight / totalWeight : 0;

  let reached = false;
  if (mechanism === 'majority') {
    reached = top[1].weight > totalWeight / 2 && voteCount >= requiredVotes;
  } else if (mechanism === 'plurality') {
    reached = voteCount >= requiredVotes;
  } else if (mechanism === 'weighted') {
    reached = confidence >= 0.6 && voteCount >= requiredVotes;
  }

  return {
    decision: reached ? top[0] : null,
    confidence,
    reached,
    voteCount,
  };
}

/** Decompose a task into sub-tasks for parallel agent execution. */
export function decomposeTask(
  taskType: string,
  inputData: Record<string, any>,
): Array<{ subTaskType: string; input: Record<string, any>; dependsOn: string[] }> {
  const subTasks: Array<{ subTaskType: string; input: Record<string, any>; dependsOn: string[] }> = [];
  const baseInput = { ...inputData };

  switch (taskType) {
    case 'analysis':
      subTasks.push({
        subTaskType: 'data_collection',
        input: { ...baseInput, phase: 'collect' },
        dependsOn: [],
      });
      subTasks.push({
        subTaskType: 'data_analysis',
        input: { ...baseInput, phase: 'analyze' },
        dependsOn: ['data_collection'],
      });
      subTasks.push({
        subTaskType: 'insight_generation',
        input: { ...baseInput, phase: 'insights' },
        dependsOn: ['data_analysis'],
      });
      break;
    case 'negotiation':
      subTasks.push({
        subTaskType: 'position_analysis',
        input: { ...baseInput, phase: 'position' },
        dependsOn: [],
      });
      subTasks.push({
        subTaskType: 'strategy_formulation',
        input: { ...baseInput, phase: 'strategy' },
        dependsOn: ['position_analysis'],
      });
      subTasks.push({
        subTaskType: 'offer_generation',
        input: { ...baseInput, phase: 'offer' },
        dependsOn: ['strategy_formulation'],
      });
      break;
    case 'matching':
      subTasks.push({
        subTaskType: 'candidate_sourcing',
        input: { ...baseInput, phase: 'source' },
        dependsOn: [],
      });
      subTasks.push({
        subTaskType: 'candidate_scoring',
        input: { ...baseInput, phase: 'score' },
        dependsOn: ['candidate_sourcing'],
      });
      subTasks.push({
        subTaskType: 'recommendation',
        input: { ...baseInput, phase: 'recommend' },
        dependsOn: ['candidate_scoring'],
      });
      break;
    case 'optimization':
      subTasks.push({
        subTaskType: 'constraint_analysis',
        input: { ...baseInput, phase: 'constraints' },
        dependsOn: [],
      });
      subTasks.push({
        subTaskType: 'objective_calculation',
        input: { ...baseInput, phase: 'objective' },
        dependsOn: ['constraint_analysis'],
      });
      subTasks.push({
        subTaskType: 'solution_search',
        input: { ...baseInput, phase: 'search' },
        dependsOn: ['objective_calculation'],
      });
      break;
    case 'forecasting':
    case 'monitoring':
    case 'generation':
    case 'coordination':
    default:
      subTasks.push({
        subTaskType: taskType,
        input: baseInput,
        dependsOn: [],
      });
      break;
  }

  return subTasks;
}

/** Aggregate sub-task results into a final task result. */
export function aggregateResults(
  subTaskResults: Array<{ subTaskType: string; output: Record<string, any>; success: boolean }>,
): Record<string, any> {
  const aggregated: Record<string, any> = {};
  let allSuccess = true;
  for (const result of subTaskResults) {
    aggregated[result.subTaskType] = result.output;
    if (!result.success) allSuccess = false;
  }
  aggregated._all_success = allSuccess;
  aggregated._sub_task_count = subTaskResults.length;
  aggregated._aggregated_at = new Date().toISOString();
  return aggregated;
}
