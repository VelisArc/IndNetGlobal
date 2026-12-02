import {
  agentCapabilityMatch,
  agentLoadScore,
  agentReputation,
  selectBestAgents,
  swarmHealth,
  computeConsensus,
  decomposeTask,
  aggregateResults,
} from './swarm-math.util';

describe('Swarm Math Core', () => {
  describe('agentCapabilityMatch', () => {
    it('returns 1 when all required capabilities match', () => {
      expect(
        agentCapabilityMatch(['a', 'b', 'c'], ['a', 'b']),
      ).toBe(1);
    });

    it('returns 0 when no capabilities match', () => {
      expect(agentCapabilityMatch(['x'], ['a', 'b'])).toBe(0);
    });

    it('returns 0 for empty agent capabilities', () => {
      expect(agentCapabilityMatch([], ['a'])).toBe(0);
    });

    it('returns 1 for empty required capabilities', () => {
      expect(agentCapabilityMatch(['a'], [])).toBe(1);
    });
  });

  describe('agentLoadScore', () => {
    it('returns 0 for idle agent', () => {
      expect(agentLoadScore(0, 0, 0, 0)).toBe(0);
    });

    it('penalizes high failure rate', () => {
      const withFailures = agentLoadScore(10, 2, 8, 0);
      const withoutFailures = agentLoadScore(10, 10, 0, 0);
      expect(withFailures).toBeGreaterThan(withoutFailures);
    });

    it('penalizes high latency', () => {
      const highLatency = agentLoadScore(10, 10, 0, 10000);
      const lowLatency = agentLoadScore(10, 10, 0, 100);
      expect(highLatency).toBeGreaterThan(lowLatency);
    });
  });

  describe('agentReputation', () => {
    it('returns 50 for no history', () => {
      expect(agentReputation(0, 0, 1)).toBe(50);
    });

    it('returns 100 for perfect history', () => {
      expect(agentReputation(10, 0, 1)).toBe(100);
    });

    it('returns 0 for perfect failure history', () => {
      expect(agentReputation(0, 10, 1)).toBe(0);
    });
  });

  describe('selectBestAgents', () => {
    const agents = [
      {
        id: 'a1',
        capabilities: ['analysis'],
        status: 'active',
        taskCount: 0,
        successCount: 0,
        failureCount: 0,
        averageLatencyMs: 100,
        weight: 1,
        reputationScore: 50,
      },
      {
        id: 'a2',
        capabilities: ['analysis', 'negotiation'],
        status: 'active',
        taskCount: 0,
        successCount: 0,
        failureCount: 0,
        averageLatencyMs: 100,
        weight: 1,
        reputationScore: 50,
      },
    ];

    it('picks agents with more capabilities', () => {
      const result = selectBestAgents(
        agents,
        ['analysis', 'negotiation'],
        1,
      );
      expect(result[0].id).toBe('a2');
    });

    it('filters out non-active agents', () => {
      const offline = { ...agents[0], status: 'offline' };
      const result = selectBestAgents(
        [offline, agents[1]],
        ['analysis'],
        1,
      );
      expect(result[0].id).toBe('a2');
    });
  });

  describe('swarmHealth', () => {
    it('returns 100 for perfect health', () => {
      expect(swarmHealth(5, 5, 5, 100, 100, 0)).toBe(100);
    });

    it('returns reduced health for no active agents', () => {
      const perfect = swarmHealth(5, 5, 5, 0, 0, 0);
      const degraded = swarmHealth(5, 0, 5, 0, 0, 0);
      expect(degraded).toBeLessThan(perfect);
    });
  });

  describe('computeConsensus', () => {
    it('reaches majority consensus', () => {
      const votes = {
        v1: { value: 'approve', weight: 1, confidence: 1 },
        v2: { value: 'approve', weight: 1, confidence: 1 },
        v3: { value: 'reject', weight: 1, confidence: 1 },
      };
      const result = computeConsensus(votes, 'majority', 1);
      expect(result.reached).toBe(true);
      expect(result.decision).toBe('approve');
    });

    it('rejects on veto', () => {
      const votes = {
        v1: { value: 'approve', weight: 1, confidence: 1 },
        v2: { value: 'veto', weight: 1, confidence: 1 },
      };
      const result = computeConsensus(votes, 'veto', 1);
      expect(result.decision).toBe('rejected');
    });

    it('requires unanimity', () => {
      const votes = {
        v1: { value: 'approve', weight: 1, confidence: 1 },
        v2: { value: 'reject', weight: 1, confidence: 1 },
      };
      const result = computeConsensus(votes, 'unanimous', 1);
      expect(result.reached).toBe(false);
    });
  });

  describe('decomposeTask', () => {
    it('decomposes analysis task into phases', () => {
      const result = decomposeTask('analysis', { data: 'x' });
      expect(result.length).toBeGreaterThan(1);
      expect(result[0].subTaskType).toBe('data_collection');
    });

    it('returns single task for unknown type', () => {
      const result = decomposeTask('monitoring', { x: 1 });
      expect(result.length).toBe(1);
    });
  });

  describe('aggregateResults', () => {
    it('aggregates sub-task results', () => {
      const result = aggregateResults([
        { subTaskType: 'collect', output: { a: 1 }, success: true },
        { subTaskType: 'analyze', output: { b: 2 }, success: true },
      ]);
      expect(result._all_success).toBe(true);
      expect(result._sub_task_count).toBe(2);
    });

    it('marks partial failure', () => {
      const result = aggregateResults([
        { subTaskType: 'collect', output: { a: 1 }, success: true },
        { subTaskType: 'analyze', output: null, success: false },
      ]);
      expect(result._all_success).toBe(false);
    });
  });
});
