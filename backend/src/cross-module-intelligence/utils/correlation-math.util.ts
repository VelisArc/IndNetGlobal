/**
 * Cross-Module Intelligence Correlation Mathematics
 * 
 * Core mathematical utilities for:
 * - Temporal correlation analysis
 * - Statistical correlation (Pearson, Spearman, Kendall)
 * - Causal inference
 * - Pattern detection
 * - Anomaly scoring
 * - Signal fusion
 * - Graph algorithms
 */

// ============================================================
// Type Definitions
// ============================================================

export interface TimeSeriesPoint {
  timestamp: number;
  value: number;
  metadata?: Record<string, any>;
}

export interface TimeSeries {
  points: TimeSeriesPoint[];
  entityId: string;
  entityType: string;
  metricName: string;
}

export interface CorrelationResult {
  correlationId: string;
  sourceEntityId: string;
  targetEntityId: string;
  correlationType: string;
  strength: number; // -1 to 1
  confidence: number; // 0 to 1
  pValue: number;
  timeLag: number; // minutes
  method: string;
  evidence: Record<string, any>;
}

export interface SignalCluster {
  clusterId: string;
  signals: string[];
  centroid: number[];
  cohesion: number;
  separation: number;
}

export interface AnomalyScore {
  signalId: string;
  score: number; // 0 to 1
  severity: 'low' | 'medium' | 'high' | 'critical';
  method: string;
  explanation: string;
  contributingFactors: Record<string, number>;
}

export interface CausalInferenceResult {
  causeId: string;
  effectId: string;
  causalStrength: number;
  confidence: number;
  method: 'granger' | 'pc' | 'ges' | 'lingam' | 'custom';
  timeLag: number;
  confounders: string[];
}

// ============================================================
// Statistical Correlation Functions
// ============================================================

/**
 * Calculate Pearson correlation coefficient between two time series
 */
export function pearsonCorrelation(x: number[], y: number[]): { r: number; pValue: number } {
  if (x.length !== y.length || x.length < 3) {
    return { r: 0, pValue: 1 };
  }

  const n = x.length;
  const sumX = x.reduce((a, b) => a + b, 0);
  const sumY = y.reduce((a, b) => a + b, 0);
  const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
  const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
  const sumY2 = y.reduce((sum, yi) => sum + yi * yi, 0);

  const numerator = n * sumXY - sumX * sumY;
  const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));

  if (denominator === 0) return { r: 0, pValue: 1 };

  const r = numerator / denominator;
  const clampedR = Math.max(-1, Math.min(1, r));

  // Calculate p-value using t-distribution
  const t = clampedR * Math.sqrt((n - 2) / (1 - clampedR * clampedR));
  const pValue = 2 * (1 - studentTCDF(Math.abs(t), n - 2));

  return { r: clampedR, pValue };
}

/**
 * Calculate Spearman rank correlation coefficient
 */
export function spearmanCorrelation(x: number[], y: number[]): { rho: number; pValue: number } {
  if (x.length !== y.length || x.length < 3) {
    return { rho: 0, pValue: 1 };
  }

  const rankX = rankArray(x);
  const rankY = rankArray(y);

  const result = pearsonCorrelation(rankX, rankY);
  return { rho: result.r, pValue: result.pValue };
}

/**
 * Calculate Kendall's tau correlation coefficient
 */
export function kendallCorrelation(x: number[], y: number[]): { tau: number; pValue: number } {
  if (x.length !== y.length || x.length < 3) {
    return { tau: 0, pValue: 1 };
  }

  const n = x.length;
  let concordant = 0;
  let discordant = 0;
  let tiesX = 0;
  let tiesY = 0;
  let tiesXY = 0;

  for (let i = 0; i < n - 1; i++) {
    for (let j = i + 1; j < n; j++) {
      const dx = x[j] - x[i];
      const dy = y[j] - y[i];

      if (dx === 0 && dy === 0) {
        tiesXY++;
      } else if (dx === 0) {
        tiesX++;
      } else if (dy === 0) {
        tiesY++;
      } else if (dx * dy > 0) {
        concordant++;
      } else {
        discordant++;
      }
    }
  }

  const totalPairs = n * (n - 1) / 2;
  const tau = (concordant - discordant) / Math.sqrt(
    (totalPairs - tiesX) * (totalPairs - tiesY)
  );

  // Approximate p-value for Kendall's tau
  const z = tau * Math.sqrt(9 * n * (n - 1) / (2 * (2 * n + 5)));
  const pValue = 2 * (1 - normalCDF(Math.abs(z)));

  return { tau, pValue };
}

/**
 * Rank array values (for Spearman correlation)
 */
function rankArray(arr: number[]): number[] {
  const indexed = arr.map((val, idx) => ({ val, idx }));
  indexed.sort((a, b) => a.val - b.val);

  const ranks = new Array(arr.length);
  let rank = 1;
  for (let i = 0; i < indexed.length; i++) {
    if (i > 0 && indexed[i].val === indexed[i - 1].val) {
      ranks[indexed[i].idx] = rank - 0.5;
    } else {
      ranks[indexed[i].idx] = rank;
      rank++;
    }
  }
  return ranks;
}

/**
 * Student's t CDF approximation
 */
function studentTCDF(t: number, df: number): number {
  if (df <= 0) return 0.5;
  const x = df / (t * t + df);
  const a = df / 2;
  const b = 0.5;
  return 1 - 0.5 * incompleteBeta(x, a, b);
}

/**
 * Incomplete beta function approximation
 */
function incompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const lnBeta = logGamma(a) + logGamma(b) - logGamma(a + b);
  const beta = Math.exp(a * Math.log(x) + b * Math.log(1 - x) - lnBeta) / a;

  let sum = 1;
  let term = 1;
  for (let n = 1; n < 100; n++) {
    term *= (b - n) * x / (a + n);
    sum += term;
    if (Math.abs(term) < 1e-10) break;
  }

  return beta * sum;
}

/**
 * Log gamma function (Lanczos approximation)
 */
function logGamma(z: number): number {
  const coef = [
    76.18009172947146,
    -86.50532032941677,
    24.01409824083091,
    -1.231739572450155,
    0.1208650973866179e-2,
    -0.5395239384953e-5
  ];

  let x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;

  for (let i = 0; i < 6; i++) {
    ser += coef[i] / ++y;
  }

  return Math.log(2.5066282746310005 * ser / x) - tmp;
}

/**
 * Normal CDF approximation
 */
function normalCDF(x: number): number {
  const t = 1 / (1 + 0.2316419 * x);
  const d = 0.3989423 * Math.exp(-x * x / 2);
  const prob = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return 1 - prob;
}

// ============================================================
// Temporal Correlation Analysis
// ============================================================

/**
 * Cross-correlation with time lag detection
 */
export function crossCorrelationWithLag(
  series1: TimeSeriesPoint[],
  series2: TimeSeriesPoint[],
  maxLagMinutes: number = 1440, // 24 hours
  intervalMinutes: number = 60
): CorrelationResult[] {
  const results: CorrelationResult[] = [];
  const values1 = series1.map(p => p.value);
  const values2 = series2.map(p => p.value);

  // Align time series
  const aligned = alignTimeSeries(series1, series2, intervalMinutes);
  if (aligned.length < 10) return results;

  const maxLag = Math.floor(maxLagMinutes / intervalMinutes);
  const n = aligned.length;

  for (let lag = -maxLag; lag <= maxLag; lag++) {
    let x: number[], y: number[];

    if (lag < 0) {
      x = aligned.slice(-lag).map(p => p[0]);
      y = aligned.slice(0, lag).map(p => p[1]);
    } else if (lag > 0) {
      x = aligned.slice(0, -lag).map(p => p[0]);
      y = aligned.slice(lag).map(p => p[1]);
    } else {
      x = aligned.map(p => p[0]);
      y = aligned.map(p => p[1]);
    }

    if (x.length < 10) continue;

    const { r, pValue } = pearsonCorrelation(x, y);
    const { rho } = spearmanCorrelation(x, y);

    if (Math.abs(r) > 0.3 && pValue < 0.05) {
      results.push({
        correlationId: `corr_${Date.now()}_${lag}`,
        sourceEntityId: series1[0]?.metadata?.entityId || 'unknown',
        targetEntityId: series2[0]?.metadata?.entityId || 'unknown',
        correlationType: 'temporal',
        strength: r,
        confidence: 1 - pValue,
        pValue,
        timeLag: lag * intervalMinutes,
        method: 'pearson_cross_correlation',
        evidence: {
          pearsonR: r,
          spearmanRho: rho,
          sampleSize: x.length,
          lagMinutes: lag * intervalMinutes,
        },
      });
    }
  }

  return results.sort((a, b) => Math.abs(b.strength) - Math.abs(a.strength));
}

/**
 * Align two time series to common time grid
 */
function alignTimeSeries(
  series1: TimeSeriesPoint[],
  series2: TimeSeriesPoint[],
  intervalMinutes: number
): [number, number][] {
  const intervalMs = intervalMinutes * 60 * 1000;

  const minTime = Math.min(
    Math.min(...series1.map(p => p.timestamp)),
    Math.min(...series2.map(p => p.timestamp))
  );
  const maxTime = Math.max(
    Math.max(...series1.map(p => p.timestamp)),
    Math.max(...series2.map(p => p.timestamp))
  );

  const startTime = Math.floor(minTime / intervalMs) * intervalMs;
  const endTime = Math.ceil(maxTime / intervalMs) * intervalMs;

  const map1 = new Map<number, number>();
  const map2 = new Map<number, number>();

  for (const p of series1) {
    const bucket = Math.round(p.timestamp / intervalMs) * intervalMs;
    map1.set(bucket, p.value);
  }
  for (const p of series2) {
    const bucket = Math.round(p.timestamp / intervalMs) * intervalMs;
    map2.set(bucket, p.value);
  }

  const result: [number, number][] = [];
  for (let t = startTime; t <= endTime; t += intervalMs) {
    const v1 = map1.get(t);
    const v2 = map2.get(t);
    if (v1 !== undefined && v2 !== undefined) {
      result.push([v1, v2]);
    }
  }

  return result;
}

/**
 * Dynamic Time Warping for non-linear temporal alignment
 */
export function dynamicTimeWarping(
  series1: number[],
  series2: number[],
  windowSize: number = 10
): { distance: number; path: [number, number][] } {
  const n = series1.length;
  const m = series2.length;

  const dtw: number[][] = Array(n + 1).fill(null).map(() => Array(m + 1).fill(Infinity));
  dtw[0][0] = 0;

  for (let i = 1; i <= n; i++) {
    const start = Math.max(1, i - windowSize);
    const end = Math.min(m, i + windowSize);
    for (let j = start; j <= end; j++) {
      const cost = Math.abs(series1[i - 1] - series2[j - 1]);
      dtw[i][j] = cost + Math.min(
        dtw[i - 1][j],     // insertion
        dtw[i][j - 1],     // deletion
        dtw[i - 1][j - 1]  // match
      );
    }
  }

  // Backtrack to find path
  const path: [number, number][] = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    path.unshift([i - 1, j - 1]);
    const min = Math.min(dtw[i - 1][j], dtw[i][j - 1], dtw[i - 1][j - 1]);
    if (dtw[i - 1][j - 1] === min) {
      i--; j--;
    } else if (dtw[i - 1][j] === min) {
      i--;
    } else {
      j--;
    }
  }

  return { distance: dtw[n][m], path };
}

// ============================================================
// Signal Fusion & Anomaly Detection
// ============================================================

/**
 * Multi-signal anomaly scoring using ensemble methods
 */
export function ensembleAnomalyScore(
  signals: TimeSeries[],
  methods: ('zscore' | 'iqr' | 'isolation_forest' | 'lof' | 'dbscan')[]
): AnomalyScore[] {
  const scores: AnomalyScore[] = [];

  for (const signal of signals) {
    const values = signal.points.map(p => p.value);
    const methodScores: Record<string, number> = {};

    for (const method of methods) {
      switch (method) {
        case 'zscore':
          methodScores.zscore = zScoreAnomaly(values);
          break;
        case 'iqr':
          methodScores.iqr = iqrAnomaly(values);
          break;
        case 'isolation_forest':
          methodScores.isolation_forest = isolationForestAnomaly(values);
          break;
        case 'lof':
          methodScores.lof = lofAnomaly(values);
          break;
        case 'dbscan':
          methodScores.dbscan = dbscanAnomaly(values);
          break;
      }
    }

    // Ensemble: weighted average
    const weights = { zscore: 0.2, iqr: 0.2, isolation_forest: 0.2, lof: 0.2, dbscan: 0.2 };
    let ensembleScore = 0;
    let totalWeight = 0;
    for (const [method, score] of Object.entries(methodScores)) {
      ensembleScore += score * (weights[method as keyof typeof weights] || 0);
      totalWeight += weights[method as keyof typeof weights] || 0;
    }
    ensembleScore /= totalWeight || 1;

    const severity = ensembleScore > 0.9 ? 'critical' :
                     ensembleScore > 0.7 ? 'high' :
                     ensembleScore > 0.4 ? 'medium' : 'low';

    scores.push({
      signalId: signal.entityId,
      score: ensembleScore,
      severity,
      method: 'ensemble',
      explanation: `Ensemble anomaly score from ${methods.join(', ')}`,
      contributingFactors: methodScores,
    });
  }

  return scores;
}

/**
 * Z-score based anomaly detection
 */
function zScoreAnomaly(values: number[]): number {
  if (values.length < 3) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const std = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length);
  if (std === 0) return 0;
  const maxZ = Math.max(...values.map(v => Math.abs((v - mean) / std)));
  return Math.min(1, maxZ / 4); // Normalize: 4 sigma = 1.0
}

/**
 * IQR based anomaly detection
 */
function iqrAnomaly(values: number[]): number {
  if (values.length < 4) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = percentile(sorted, 25);
  const q3 = percentile(sorted, 75);
  const iqr = q3 - q1;
  if (iqr === 0) return 0;
  const lower = q1 - 1.5 * iqr;
  const upper = q3 + 1.5 * iqr;
  const outliers = values.filter(v => v < lower || v > upper).length;
  return Math.min(1, outliers / values.length * 5);
}

/**
 * Simplified Isolation Forest anomaly score
 */
function isolationForestAnomaly(values: number[]): number {
  if (values.length < 10) return 0;
  // Simplified: use depth-based scoring
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const deviations = values.map(v => Math.abs(v - mean));
  const avgDev = deviations.reduce((a, b) => a + b, 0) / deviations.length;
  const maxDev = Math.max(...deviations);
  return avgDev > 0 ? Math.min(1, maxDev / (avgDev * 3)) : 0;
}

/**
 * Local Outlier Factor (simplified)
 */
function lofAnomaly(values: number[]): number {
  if (values.length < 5) return 0;
  // Simplified LOF: compare local density to neighbors
  const k = Math.min(5, values.length - 1);
  let totalLOF = 0;
  for (let i = 0; i < values.length; i++) {
    const distances = values.map((v, j) => ({ idx: j, dist: Math.abs(v - values[i]) }))
      .sort((a, b) => a.dist - b.dist)
      .slice(1, k + 1);
    const kDist = distances[k - 1]?.dist || 0;
    const lrd = k / distances.reduce((sum, d) => sum + d.dist, 0);
    const neighborLRDs = distances.map(d => {
      const nDistances = values.map((v, j) => ({ idx: j, dist: Math.abs(v - values[d.idx]) }))
        .sort((a, b) => a.dist - b.dist)
        .slice(1, k + 1);
      return k / nDistances.reduce((sum, nd) => sum + nd.dist, 0);
    });
    const avgNeighborLRD = neighborLRDs.reduce((a, b) => a + b, 0) / neighborLRDs.length;
    totalLOF += avgNeighborLRD / (lrd || 1);
  }
  return Math.min(1, (totalLOF / values.length - 1) / 2);
}

/**
 * DBSCAN-based anomaly detection (simplified)
 */
function dbscanAnomaly(values: number[]): number {
  if (values.length < 5) return 0;
  const eps = percentile(values.map((v, i) => 
    Math.min(...values.filter((_, j) => i !== j).map(u => Math.abs(v - u)))
  ), 50);
  const minPts = 3;

  let noiseCount = 0;
  for (let i = 0; i < values.length; i++) {
    const neighbors = values.filter((v, j) => i !== j && Math.abs(v - values[i]) <= eps);
    if (neighbors.length < minPts) noiseCount++;
  }
  return noiseCount / values.length;
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  const weight = idx - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

// ============================================================
// Causal Inference (Granger Causality - Simplified)
// ============================================================

/**
 * Simplified Granger causality test
 */
export function grangerCausality(
  cause: TimeSeriesPoint[],
  effect: TimeSeriesPoint[],
  maxLag: number = 5,
  intervalMinutes: number = 60
): CausalInferenceResult | null {
  const aligned = alignTimeSeries(cause, effect, intervalMinutes);
  if (aligned.length < maxLag + 10) return null;

  const causeValues = aligned.map(p => p[0]);
  const effectValues = aligned.map(p => p[1]);

  // Test if past cause values help predict effect
  let bestFStat = 0;
  let bestLag = 0;

  for (let lag = 1; lag <= maxLag; lag++) {
    const n = aligned.length - lag;
    if (n < 10) continue;

    // Restricted model: effect ~ lagged effect
    const restrictedRSS = calculateRSS(
      effectValues.slice(lag),
      effectValues.slice(0, -lag).map((v, i) => [v]) // Simple AR(1)
    );

    // Unrestricted model: effect ~ lagged effect + lagged cause
    const unrestrictedRSS = calculateRSS(
      effectValues.slice(lag),
      effectValues.slice(0, -lag).map((v, i) => [v, causeValues[i]]) // AR(1) + cause
    );

    if (restrictedRSS > 0 && unrestrictedRSS >= 0) {
      const fStat = ((restrictedRSS - unrestrictedRSS) / 1) / (unrestrictedRSS / (n - 3));
      if (fStat > bestFStat) {
        bestFStat = fStat;
        bestLag = lag;
      }
    }
  }

  if (bestFStat > 3.84) { // Roughly p < 0.05 for F(1, large)
    return {
      causeId: cause[0]?.metadata?.entityId || 'unknown',
      effectId: effect[0]?.metadata?.entityId || 'unknown',
      causalStrength: Math.min(1, bestFStat / 20),
      confidence: Math.min(1, bestFStat / 10),
      method: 'granger',
      timeLag: bestLag * intervalMinutes,
      confounders: [],
    };
  }

  return null;
}

function calculateRSS(y: number[], X: number[][]): number {
  // Simple OLS - in production use proper linear algebra
  if (X.length === 0 || y.length === 0 || X[0].length === 0) return Infinity;
  const n = y.length;
  const k = X[0].length;
  if (n <= k) return Infinity;

  // Simplified: assume single predictor for now
  const x = X.map(row => row[0]);
  const sumX = x.reduce((a, b) => a + b, 0);
  const sumY = y.reduce((a, b) => a + b, 0);
  const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
  const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);

  const denom = n * sumX2 - sumX * sumX;
  if (denom === 0) return Infinity;

  const beta1 = (n * sumXY - sumX * sumY) / denom;
  const beta0 = (sumY - beta1 * sumX) / n;

  return y.reduce((sum, yi, i) => sum + Math.pow(yi - (beta0 + beta1 * x[i]), 2), 0);
}

// ============================================================
// Graph Algorithms
// ============================================================

export interface GraphNode {
  id: string;
  type: string;
  properties: Record<string, any>;
}

export interface GraphEdge {
  source: string;
  target: string;
  type: string;
  weight: number;
  properties: Record<string, any>;
}

export interface Graph {
  nodes: Map<string, GraphNode>;
  edges: Map<string, GraphEdge>;
  adjacency: Map<string, Map<string, GraphEdge>>;
}

export function buildGraph(nodes: GraphNode[], edges: GraphEdge[]): Graph {
  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  const edgeMap = new Map(edges.map(e => [`${e.source}->${e.target}`, e]));
  const adjacency = new Map<string, Map<string, GraphEdge>>();

  for (const edge of edges) {
    if (!adjacency.has(edge.source)) {
      adjacency.set(edge.source, new Map());
    }
    adjacency.get(edge.source)!.set(edge.target, edge);
  }

  return { nodes: nodeMap, edges: edgeMap, adjacency };
}

/**
 * PageRank algorithm for node importance
 */
export function pageRank(
  graph: Graph,
  damping: number = 0.85,
  maxIter: number = 100,
  tol: number = 1e-6
): Map<string, number> {
  const nodes = Array.from(graph.nodes.keys());
  const n = nodes.length;
  if (n === 0) return new Map();

  const scores = new Map(nodes.map(id => [id, 1 / n]));
  const newScores = new Map<string, number>();

  for (let iter = 0; iter < maxIter; iter++) {
    let diff = 0;

    for (const nodeId of nodes) {
      let score = (1 - damping) / n;

      // Sum contributions from incoming edges
      for (const [sourceId, edges] of graph.adjacency) {
        const edge = edges.get(nodeId);
        if (edge) {
          const outEdges = graph.adjacency.get(sourceId);
          const outDegree = outEdges?.size || 1;
          score += damping * scores.get(sourceId)! / outDegree;
        }
      }

      newScores.set(nodeId, score);
      diff += Math.abs(score - scores.get(nodeId)!);
    }

    // Swap
    for (const nodeId of nodes) {
      scores.set(nodeId, newScores.get(nodeId)!);
    }

    if (diff < tol) break;
  }

  return scores;
}

/**
 * Betweenness centrality
 */
export function betweennessCentrality(graph: Graph): Map<string, number> {
  const nodes = Array.from(graph.nodes.keys());
  const centrality = new Map(nodes.map(id => [id, 0]));

  for (const s of nodes) {
    // Single-source shortest paths
    const stack: string[] = [];
    const pred = new Map<string, string[]>();
    const sigma = new Map<string, number>();
    const dist = new Map<string, number>();

    for (const v of nodes) {
      pred.set(v, []);
      sigma.set(v, 0);
      dist.set(v, -1);
    }
    sigma.set(s, 1);
    dist.set(s, 0);

    const queue = [s];
    while (queue.length > 0) {
      const v = queue.shift()!;
      stack.push(v);
      const neighbors = graph.adjacency.get(v);
      if (neighbors) {
        for (const w of neighbors.keys()) {
          if (dist.get(w)! < 0) {
            queue.push(w);
            dist.set(w, dist.get(v)! + 1);
          }
          if (dist.get(w)! === dist.get(v)! + 1) {
            sigma.set(w, sigma.get(w)! + sigma.get(v)!);
            pred.get(w)!.push(v);
          }
        }
      }
    }

    // Accumulation
    const delta = new Map(nodes.map(id => [id, 0]));
    while (stack.length > 0) {
      const w = stack.pop()!;
      for (const v of pred.get(w)!) {
        const c = (sigma.get(v)! / sigma.get(w)!) * (1 + delta.get(w)!);
        delta.set(v, delta.get(v)! + c);
      }
      if (w !== s) {
        centrality.set(w, centrality.get(w)! + delta.get(w)!);
      }
    }
  }

  // Normalize
  const n = nodes.length;
  if (n > 2) {
    const scale = 1 / ((n - 1) * (n - 2));
    for (const [k, v] of centrality) {
      centrality.set(k, v * scale);
    }
  }

  return centrality;
}

/**
 * Community detection using Louvain method (simplified)
 */
export function louvainCommunities(graph: Graph): Map<string, number> {
  const nodes = Array.from(graph.nodes.keys());
  const communities = new Map(nodes.map((id, i) => [id, i]));
  const maxIter = 10;

  for (let iter = 0; iter < maxIter; iter++) {
    let improved = false;

    for (const nodeId of nodes) {
      const bestCommunity = findBestCommunity(nodeId, graph, communities);
      const currentCommunity = communities.get(nodeId)!;
      if (bestCommunity !== currentCommunity) {
        communities.set(nodeId, bestCommunity);
        improved = true;
      }
    }

    if (!improved) break;
  }

  // Renumber communities
  const communityMap = new Map<number, number>();
  let nextId = 0;
  for (const [nodeId, comm] of communities) {
    if (!communityMap.has(comm)) {
      communityMap.set(comm, nextId++);
    }
    communities.set(nodeId, communityMap.get(comm)!);
  }

  return communities;
}

function findBestCommunity(
  nodeId: string,
  graph: Graph,
  communities: Map<string, number>
): number {
  const currentComm = communities.get(nodeId)!;
  const neighbors = graph.adjacency.get(nodeId);
  if (!neighbors) return currentComm;

  // Calculate modularity gain for each neighbor community
  const commWeights = new Map<number, number>();
  for (const [neighborId, edge] of neighbors) {
    const comm = communities.get(neighborId);
    if (comm !== undefined) {
      commWeights.set(comm, (commWeights.get(comm) || 0) + edge.weight);
    }
  }

  let bestComm = currentComm;
  let bestGain = 0;

  for (const [comm, weight] of commWeights) {
    const gain = calculateModularityGain(nodeId, comm, weight, graph, communities);
    if (gain > bestGain) {
      bestGain = gain;
      bestComm = comm;
    }
  }

  return bestComm;
}

function calculateModularityGain(
  nodeId: string,
  targetComm: number,
  weightToComm: number,
  graph: Graph,
  communities: Map<string, number>
): number {
  // Simplified modularity gain
  const nodeDegree = calculateDegree(nodeId, graph);
  const commDegree = calculateCommunityDegree(targetComm, graph, communities);
  const totalWeight = calculateTotalWeight(graph);

  if (totalWeight === 0) return 0;

  return weightToComm / totalWeight - (nodeDegree * commDegree) / (2 * totalWeight * totalWeight);
}

function calculateDegree(nodeId: string, graph: Graph): number {
  let degree = 0;
  const outEdges = graph.adjacency.get(nodeId);
  if (outEdges) {
    for (const edge of outEdges.values()) {
      degree += edge.weight;
    }
  }
  // Add in-degree
  for (const edges of graph.adjacency.values()) {
    const edge = edges.get(nodeId);
    if (edge) degree += edge.weight;
  }
  return degree;
}

function calculateCommunityDegree(
  comm: number,
  graph: Graph,
  communities: Map<string, number>
): number {
  let degree = 0;
  for (const [nodeId, nodeComm] of communities) {
    if (nodeComm === comm) {
      degree += calculateDegree(nodeId, graph);
    }
  }
  return degree;
}

function calculateTotalWeight(graph: Graph): number {
  let total = 0;
  for (const edges of graph.adjacency.values()) {
    for (const edge of edges.values()) {
      total += edge.weight;
    }
  }
  return total;
}

/**
 * Shortest path using Dijkstra
 */
export function shortestPath(
  graph: Graph,
  source: string,
  target: string
): { path: string[]; distance: number } | null {
  const nodes = Array.from(graph.nodes.keys());
  const dist = new Map(nodes.map(id => [id, Infinity]));
  const prev = new Map<string, string | null>();
  const visited = new Set<string>();

  dist.set(source, 0);

  while (true) {
    // Find unvisited node with minimum distance
    let u: string | null = null;
    let minDist = Infinity;
    for (const [nodeId, d] of dist) {
      if (!visited.has(nodeId) && d < minDist) {
        minDist = d;
        u = nodeId;
      }
    }

    if (u === null || u === target) break;

    visited.add(u);
    const neighbors = graph.adjacency.get(u);
    if (neighbors) {
      for (const [v, edge] of neighbors) {
        if (visited.has(v)) continue;
        const alt = dist.get(u)! + edge.weight;
        if (alt < dist.get(v)!) {
          dist.set(v, alt);
          prev.set(v, u);
        }
      }
    }
  }

  if (dist.get(target)! === Infinity) return null;

  // Reconstruct path
  const path: string[] = [];
  let current: string | null = target;
  while (current !== null) {
    path.unshift(current);
    current = prev.get(current) || null;
  }

  return { path, distance: dist.get(target)! };
}

// ============================================================
// Pattern Detection
// ============================================================

export interface Pattern {
  patternId: string;
  type: 'sequence' | 'cycle' | 'trend' | 'seasonal' | 'correlation' | 'causal';
  entities: string[];
  confidence: number;
  description: string;
  parameters: Record<string, any>;
  occurrences: number;
  firstSeen: Date;
  lastSeen: Date;
}

export function detectPatterns(
  signals: TimeSeries[],
  minConfidence: number = 0.7
): Pattern[] {
  const patterns: Pattern[] = [];

  // Detect cyclic patterns
  for (const signal of signals) {
    const cycles = detectCycles(signal);
    for (const cycle of cycles) {
      if (cycle.confidence >= minConfidence) {
        patterns.push({
          patternId: `cycle_${signal.entityId}_${Date.now()}`,
          type: 'cycle',
          entities: [signal.entityId],
          confidence: cycle.confidence,
          description: `Cyclic pattern with period ${cycle.periodMinutes} minutes`,
          parameters: { periodMinutes: cycle.periodMinutes, amplitude: cycle.amplitude },
          occurrences: cycle.occurrences,
          firstSeen: new Date(signal.points[0]?.timestamp || Date.now()),
          lastSeen: new Date(signal.points[signal.points.length - 1]?.timestamp || Date.now()),
        });
      }
    }
  }

  // Detect trends
  for (const signal of signals) {
    const trend = detectTrend(signal);
    if (trend.confidence >= minConfidence) {
      patterns.push({
        patternId: `trend_${signal.entityId}_${Date.now()}`,
        type: 'trend',
        entities: [signal.entityId],
        confidence: trend.confidence,
        description: `${trend.direction} trend with slope ${trend.slope.toFixed(4)}`,
        parameters: { slope: trend.slope, direction: trend.direction, r2: trend.r2 },
        occurrences: 1,
        firstSeen: new Date(signal.points[0]?.timestamp || Date.now()),
        lastSeen: new Date(signal.points[signal.points.length - 1]?.timestamp || Date.now()),
      });
    }
  }

  // Detect cross-signal correlations
  for (let i = 0; i < signals.length; i++) {
    for (let j = i + 1; j < signals.length; j++) {
      const corrs = crossCorrelationWithLag(signals[i].points, signals[j].points);
      for (const corr of corrs) {
        if (corr.confidence >= minConfidence) {
          patterns.push({
            patternId: `corr_${signals[i].entityId}_${signals[j].entityId}_${Date.now()}`,
            type: 'correlation',
            entities: [signals[i].entityId, signals[j].entityId],
            confidence: corr.confidence,
            description: `${corr.strength > 0 ? 'Positive' : 'Negative'} correlation (${corr.strength.toFixed(2)}) with ${corr.timeLag}min lag`,
            parameters: { correlation: corr.strength, lagMinutes: corr.timeLag, pValue: corr.pValue },
            occurrences: 1,
            firstSeen: new Date(),
            lastSeen: new Date(),
          });
        }
      }
    }
  }

  return patterns;
}

function detectCycles(signal: TimeSeries): Array<{ periodMinutes: number; amplitude: number; confidence: number; occurrences: number }> {
  const values = signal.points.map(p => p.value);
  const timestamps = signal.points.map(p => p.timestamp);
  if (values.length < 20) return [];

  // Simple autocorrelation-based cycle detection
  const results: Array<{ periodMinutes: number; amplitude: number; confidence: number; occurrences: number }> = [];

  for (let period = 2; period <= Math.min(100, values.length / 2); period++) {
    let autocorr = 0;
    let count = 0;
    for (let i = 0; i < values.length - period; i++) {
      autocorr += (values[i] - mean(values)) * (values[i + period] - mean(values));
      count++;
    }
    autocorr /= (count * variance(values));
    if (autocorr > 0.5) {
      const amplitude = (Math.max(...values) - Math.min(...values)) / 2;
      results.push({
        periodMinutes: period * (timestamps[1] - timestamps[0]) / (60 * 1000),
        amplitude,
        confidence: autocorr,
        occurrences: Math.floor(values.length / period),
      });
    }
  }

  return results.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
}

function detectTrend(signal: TimeSeries): { slope: number; direction: string; r2: number; confidence: number } {
  const values = signal.points.map(p => p.value);
  const n = values.length;
  if (n < 3) return { slope: 0, direction: 'flat', r2: 0, confidence: 0 };

  const x = Array.from({ length: n }, (_, i) => i);
  const sumX = x.reduce((a, b) => a + b, 0);
  const sumY = values.reduce((a, b) => a + b, 0);
  const sumXY = x.reduce((sum, xi, i) => sum + xi * values[i], 0);
  const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
  const sumY2 = values.reduce((sum, yi) => sum + yi * yi, 0);

  const denom = n * sumX2 - sumX * sumX;
  if (denom === 0) return { slope: 0, direction: 'flat', r2: 0, confidence: 0 };

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  const r2 = Math.pow((n * sumXY - sumX * sumY) / Math.sqrt(denom * (n * sumY2 - sumY * sumY)), 2);
  const direction = slope > 0.001 ? 'increasing' : slope < -0.001 ? 'decreasing' : 'flat';

  return { slope, direction, r2, confidence: r2 };
}

function mean(arr: number[]): number {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function variance(arr: number[]): number {
  const m = mean(arr);
  return arr.reduce((sum, v) => sum + Math.pow(v - m, 2), 0) / arr.length;
}

// ============================================================
// Signal Fusion
// ============================================================

export interface FusedSignal {
  entityId: string;
  entityType: string;
  fusedValue: number;
  confidence: number;
  contributingSignals: Array<{
    entityId: string;
    weight: number;
    value: number;
  }>;
  method: 'weighted_average' | 'kalman' | 'bayesian' | 'dempster_shafer';
  timestamp: Date;
}

/**
 * Fuse multiple signals about the same entity
 */
export function fuseSignals(
  signals: TimeSeries[],
  method: 'weighted_average' | 'kalman' | 'bayesian' = 'weighted_average',
  weights?: Map<string, number>
): FusedSignal[] {
  const results: FusedSignal[] = [];

  // Group by entity
  const grouped = new Map<string, TimeSeries[]>();
  for (const signal of signals) {
    const key = `${signal.entityType}:${signal.entityId}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(signal);
  }

  for (const [key, entitySignals] of grouped) {
    const [entityType, entityId] = key.split(':');
    const latestPoints = entitySignals.map(s => s.points[s.points.length - 1]).filter(p => p);

    if (latestPoints.length === 0) continue;

    let fusedValue: number;
    let confidence: number;
    const contributing: FusedSignal['contributingSignals'] = [];

    switch (method) {
      case 'weighted_average': {
        const totalWeight = latestPoints.reduce((sum, p) => {
          const w = weights?.get(`${entityType}:${p.metadata?.entityId}`) || 1;
          return sum + w;
        }, 0);
        fusedValue = latestPoints.reduce((sum, p) => {
          const w = weights?.get(`${entityType}:${p.metadata?.entityId}`) || 1;
          return sum + p.value * w;
        }, 0) / totalWeight;
        confidence = 1 / (1 + latestPoints.length * 0.1); // More signals = higher confidence
        break;
      }
      case 'kalman': {
        // Simplified Kalman filter
        let estimate = latestPoints[0].value;
        let errorCov = 1;
        for (const p of latestPoints) {
          const measurement = p.value;
          const measurementNoise = 0.1;
          const kalmanGain = errorCov / (errorCov + measurementNoise);
          estimate = estimate + kalmanGain * (measurement - estimate);
          errorCov = (1 - kalmanGain) * errorCov;
        }
        fusedValue = estimate;
        confidence = 1 / (1 + errorCov);
        break;
      }
      case 'bayesian': {
        // Simplified Bayesian fusion
        let logOdds = 0;
        for (const p of latestPoints) {
          const prior = 0.5;
          const likelihood = Math.exp(-Math.pow(p.value - 0.5, 2) / 0.5);
          logOdds += Math.log(likelihood / (1 - likelihood));
        }
        fusedValue = 1 / (1 + Math.exp(-logOdds));
        confidence = Math.min(1, latestPoints.length * 0.2);
        break;
      }
    }

    for (const p of latestPoints) {
      const w = weights?.get(`${entityType}:${p.metadata?.entityId}`) || 1;
      contributing.push({
        entityId: p.metadata?.entityId || 'unknown',
        weight: w,
        value: p.value,
      });
    }

    results.push({
      entityId,
      entityType,
      fusedValue,
      confidence,
      contributingSignals: contributing,
      method,
      timestamp: new Date(Math.max(...latestPoints.map(p => p.timestamp))),
    });
  }

  return results;
}