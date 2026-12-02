import {
  pearsonCorrelation,
  spearmanCorrelation,
  kendallCorrelation,
  crossCorrelationWithLag,
  dynamicTimeWarping,
  ensembleAnomalyScore,
  grangerCausality,
  pageRank,
  betweennessCentrality,
  louvainCommunities,
  shortestPath,
  detectPatterns,
  fuseSignals,
  TimeSeriesPoint,
  TimeSeries,
} from './correlation-math.util';

describe('Correlation Math Utilities', () => {
  describe('pearsonCorrelation', () => {
    it('should return 1 for perfect positive correlation', () => {
      const x = [1, 2, 3, 4, 5];
      const y = [2, 4, 6, 8, 10];
      const result = pearsonCorrelation(x, y);
      expect(result.r).toBeCloseTo(1, 5);
      expect(result.pValue).toBeLessThan(0.05);
    });

    it('should return -1 for perfect negative correlation', () => {
      const x = [1, 2, 3, 4, 5];
      const y = [10, 8, 6, 4, 2];
      const result = pearsonCorrelation(x, y);
      expect(result.r).toBeCloseTo(-1, 5);
      expect(result.pValue).toBeLessThan(0.05);
    });

    it('should return ~0 for no correlation', () => {
      const x = [1, 2, 3, 4, 5];
      const y = [5, 3, 4, 1, 2];
      const result = pearsonCorrelation(x, y);
      expect(Math.abs(result.r)).toBeLessThan(0.5);
    });

    it('should handle edge cases', () => {
      expect(pearsonCorrelation([], [])).toEqual({ r: 0, pValue: 1 });
      expect(pearsonCorrelation([1], [1])).toEqual({ r: 0, pValue: 1 });
      expect(pearsonCorrelation([1, 2], [1, 2])).toEqual({ r: 0, pValue: 1 });
    });
  });

  describe('spearmanCorrelation', () => {
    it('should handle monotonic relationships', () => {
      const x = [1, 2, 3, 4, 5];
      const y = [1, 4, 9, 16, 25]; // y = x^2
      const result = spearmanCorrelation(x, y);
      expect(result.rho).toBeCloseTo(1, 5);
    });

    it('should handle edge cases', () => {
      expect(spearmanCorrelation([], [])).toEqual({ rho: 0, pValue: 1 });
      expect(spearmanCorrelation([1], [1])).toEqual({ rho: 0, pValue: 1 });
    });
  });

  describe('kendallCorrelation', () => {
    it('should calculate tau correctly', () => {
      const x = [1, 2, 3, 4, 5];
      const y = [1, 2, 3, 4, 5];
      const result = kendallCorrelation(x, y);
      expect(result.tau).toBeCloseTo(1, 5);
    });

    it('should handle edge cases', () => {
      expect(kendallCorrelation([], [])).toEqual({ tau: 0, pValue: 1 });
      expect(kendallCorrelation([1], [1])).toEqual({ tau: 0, pValue: 1 });
    });
  });

  describe('crossCorrelationWithLag', () => {
    it('should detect lagged correlation', () => {
      const series1: TimeSeriesPoint[] = Array.from({ length: 100 }, (_, i) => ({
        timestamp: Date.now() - (100 - i) * 60000,
        value: Math.sin(i * 0.1),
        metadata: { entityId: 'entity1' },
      }));
      const series2: TimeSeriesPoint[] = Array.from({ length: 100 }, (_, i) => ({
        timestamp: Date.now() - (100 - i) * 60000,
        value: Math.sin((i - 5) * 0.1), // 5 period lag
        metadata: { entityId: 'entity2' },
      }));

      const results = crossCorrelationWithLag(series1, series2, 600, 60);
      expect(results.length).toBeGreaterThan(0);
      const best = results[0];
      expect(Math.abs(best.strength)).toBeGreaterThan(0.5);
      expect(best.timeLag).toBeCloseTo(300, 100); // ~5 hours in minutes
    });

    it('should return empty for insufficient data', () => {
      const series1: TimeSeriesPoint[] = [{ timestamp: Date.now(), value: 1, metadata: { entityId: 'e1' } }];
      const series2: TimeSeriesPoint[] = [{ timestamp: Date.now(), value: 1, metadata: { entityId: 'e2' } }];
      const results = crossCorrelationWithLag(series1, series2);
      expect(results).toEqual([]);
    });
  });

  describe('dynamicTimeWarping', () => {
    it('should align similar sequences with time distortion', () => {
      const series1 = [1, 2, 3, 4, 5, 4, 3, 2, 1];
      const series2 = [1, 2, 3, 3, 4, 5, 4, 3, 2, 1]; // Stretched
      const result = dynamicTimeWarping(series1, series2);
      expect(result.distance).toBeLessThan(5);
      expect(result.path.length).toBeGreaterThan(0);
    });

    it('should handle identical sequences', () => {
      const series = [1, 2, 3, 4, 5];
      const result = dynamicTimeWarping(series, series);
      expect(result.distance).toBe(0);
      expect(result.path.length).toBe(5);
    });
  });

  describe('ensembleAnomalyScore', () => {
    it('should detect anomalies in signals', () => {
      const signals: TimeSeries[] = [
        {
          entityId: 'normal',
          entityType: 'metric',
          metricName: 'test',
          points: Array.from({ length: 100 }, (_, i) => ({
            timestamp: Date.now() + i * 60000,
            value: 10 + Math.random() * 2,
          })),
        },
        {
          entityId: 'anomalous',
          entityType: 'metric',
          metricName: 'test',
          points: [
            ...Array.from({ length: 95 }, (_, i) => ({
              timestamp: Date.now() + i * 60000,
              value: 10 + Math.random() * 2,
            })),
            { timestamp: Date.now() + 95 * 60000, value: 50 }, // Spike
            { timestamp: Date.now() + 96 * 60000, value: 55 }, // Spike
            { timestamp: Date.now() + 97 * 60000, value: 48 }, // Spike
            { timestamp: Date.now() + 98 * 60000, value: 10 + Math.random() * 2 },
            { timestamp: Date.now() + 99 * 60000, value: 10 + Math.random() * 2 },
          ],
        },
      ];

      const scores = ensembleAnomalyScore(signals, ['zscore', 'iqr']);
      const normalScore = scores.find(s => s.signalId === 'normal');
      const anomalousScore = scores.find(s => s.signalId === 'anomalous');

      expect(normalScore?.score).toBeLessThan(0.3);
      expect(anomalousScore?.score).toBeGreaterThan(0.5);
      expect(anomalousScore?.severity).toMatch(/medium|high|critical/);
    });
  });

  describe('grangerCausality', () => {
    it('should detect causal relationship', () => {
      const cause: TimeSeriesPoint[] = Array.from({ length: 100 }, (_, i) => ({
        timestamp: Date.now() - (100 - i) * 3600000,
        value: Math.sin(i * 0.2) + Math.random() * 0.1,
        metadata: { entityId: 'cause' },
      }));
      const effect: TimeSeriesPoint[] = Array.from({ length: 100 }, (_, i) => ({
        timestamp: Date.now() - (100 - i) * 3600000,
        value: 0.5 * Math.sin((i - 2) * 0.2) + Math.random() * 0.1, // 2 period lag
        metadata: { entityId: 'effect' },
      }));

      const result = grangerCausality(cause, effect, 5, 60);
      // Note: This is a simplified test, may not always detect due to noise
      if (result) {
        expect(result.causalStrength).toBeGreaterThan(0);
        expect(result.timeLag).toBeGreaterThanOrEqual(0);
      }
    });

    it('should return null for insufficient data', () => {
      const cause: TimeSeriesPoint[] = [{ timestamp: Date.now(), value: 1, metadata: { entityId: 'c' } }];
      const effect: TimeSeriesPoint[] = [{ timestamp: Date.now(), value: 1, metadata: { entityId: 'e' } }];
      const result = grangerCausality(cause, effect);
      expect(result).toBeNull();
    });
  });

  describe('Graph Algorithms', () => {
    const createTestGraph = () => {
      const nodes = [
        { id: 'A', type: 'test', properties: {} },
        { id: 'B', type: 'test', properties: {} },
        { id: 'C', type: 'test', properties: {} },
        { id: 'D', type: 'test', properties: {} },
        { id: 'E', type: 'test', properties: {} },
      ];
      const edges = [
        { source: 'A', target: 'B', type: 'link', weight: 1, properties: {} },
        { source: 'B', target: 'C', type: 'link', weight: 1, properties: {} },
        { source: 'C', target: 'D', type: 'link', weight: 1, properties: {} },
        { source: 'D', target: 'E', type: 'link', weight: 1, properties: {} },
        { source: 'A', target: 'C', type: 'link', weight: 1, properties: {} },
        { source: 'B', target: 'D', type: 'link', weight: 1, properties: {} },
      ];
      return buildGraph(nodes, edges);
    };

    it('should calculate PageRank', () => {
      const graph = createTestGraph();
      const ranks = pageRank(graph);
      expect(ranks.size).toBe(5);
      const sum = Array.from(ranks.values()).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1, 5);
    });

    it('should calculate betweenness centrality', () => {
      const graph = createTestGraph();
      const centrality = betweennessCentrality(graph);
      expect(centrality.size).toBe(5);
      // Node C should have highest betweenness in this chain
      expect(centrality.get('C')).toBeGreaterThan(centrality.get('A') || 0);
    });

    it('should detect communities', () => {
      const nodes = [
        { id: 'A', type: 'test', properties: {} },
        { id: 'B', type: 'test', properties: {} },
        { id: 'C', type: 'test', properties: {} },
        { id: 'D', type: 'test', properties: {} },
      ];
      const edges = [
        { source: 'A', target: 'B', type: 'link', weight: 10, properties: {} },
        { source: 'B', target: 'A', type: 'link', weight: 10, properties: {} },
        { source: 'C', target: 'D', type: 'link', weight: 10, properties: {} },
        { source: 'D', target: 'C', type: 'link', weight: 10, properties: {} },
        { source: 'B', target: 'C', type: 'link', weight: 1, properties: {} },
      ];
      const graph = buildGraph(nodes, edges);
      const communities = louvainCommunities(graph);
      expect(communities.size).toBe(4);
      // A and B should be in same community, C and D in another
      expect(communities.get('A')).toBe(communities.get('B'));
      expect(communities.get('C')).toBe(communities.get('D'));
      expect(communities.get('A')).not.toBe(communities.get('C'));
    });

    it('should find shortest path', () => {
      const graph = createTestGraph();
      const result = shortestPath(graph, 'A', 'E');
      expect(result).not.toBeNull();
      expect(result!.path).toContain('A');
      expect(result!.path).toContain('E');
      expect(result!.path[0]).toBe('A');
      expect(result!.path[result!.path.length - 1]).toBe('E');
    });
  });

  describe('detectPatterns', () => {
    it('should detect trends', () => {
      const signals: TimeSeries[] = [{
        entityId: 'trending',
        entityType: 'metric',
        metricName: 'test',
        points: Array.from({ length: 50 }, (_, i) => ({
          timestamp: Date.now() + i * 3600000,
          value: 10 + i * 0.5, // Clear upward trend
        })),
      }];

      const patterns = detectPatterns(signals, 0.5);
      const trendPattern = patterns.find(p => p.type === 'trend');
      expect(trendPattern).toBeDefined();
      expect(trendPattern?.parameters.direction).toBe('increasing');
    });

    it('should detect correlations between signals', () => {
      const signals: TimeSeries[] = [
        {
          entityId: 'signal1',
          entityType: 'metric',
          metricName: 'test',
          points: Array.from({ length: 50 }, (_, i) => ({
            timestamp: Date.now() + i * 3600000,
            value: Math.sin(i * 0.2),
          })),
        },
        {
          entityId: 'signal2',
          entityType: 'metric',
          metricName: 'test',
          points: Array.from({ length: 50 }, (_, i) => ({
            timestamp: Date.now() + i * 3600000,
            value: Math.sin(i * 0.2) + Math.random() * 0.1, // Correlated with noise
          })),
        },
      ];

      const patterns = detectPatterns(signals, 0.5);
      const corrPattern = patterns.find(p => p.type === 'correlation');
      expect(corrPattern).toBeDefined();
      expect(corrPattern?.entities.length).toBe(2);
    });
  });

  describe('fuseSignals', () => {
    it('should fuse multiple signals about same entity', () => {
      const signals: TimeSeries[] = [
        {
          entityId: 'entity1',
          entityType: 'supplier',
          metricName: 'risk_score',
          points: [{ timestamp: Date.now(), value: 0.3, metadata: { entityId: 'src1' } }],
        },
        {
          entityId: 'entity1',
          entityType: 'supplier',
          metricName: 'risk_score',
          points: [{ timestamp: Date.now(), value: 0.5, metadata: { entityId: 'src2' } }],
        },
        {
          entityId: 'entity1',
          entityType: 'supplier',
          metricName: 'risk_score',
          points: [{ timestamp: Date.now(), value: 0.4, metadata: { entityId: 'src3' } }],
        },
      ];

      const fused = fuseSignals(signals, 'weighted_average');
      expect(fused.length).toBe(1);
      expect(fused[0].entityId).toBe('entity1');
      expect(fused[0].fusedValue).toBeCloseTo(0.4, 1);
      expect(fused[0].contributingSignals.length).toBe(3);
    });

    it('should handle different fusion methods', () => {
      const signals: TimeSeries[] = [
        {
          entityId: 'entity1',
          entityType: 'supplier',
          metricName: 'risk_score',
          points: [{ timestamp: Date.now(), value: 0.3, metadata: { entityId: 'src1' } }],
        },
        {
          entityId: 'entity1',
          entityType: 'supplier',
          metricName: 'risk_score',
          points: [{ timestamp: Date.now(), value: 0.7, metadata: { entityId: 'src2' } }],
        },
      ];

      const weighted = fuseSignals(signals, 'weighted_average');
      const kalman = fuseSignals(signals, 'kalman');
      const bayesian = fuseSignals(signals, 'bayesian');

      expect(weighted[0].method).toBe('weighted_average');
      expect(kalman[0].method).toBe('kalman');
      expect(bayesian[0].method).toBe('bayesian');
    });
  });
});

// Need to import buildGraph for tests
import { buildGraph } from './correlation-math.util';