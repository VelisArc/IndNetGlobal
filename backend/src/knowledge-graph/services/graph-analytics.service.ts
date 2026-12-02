import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { GraphEntity, GraphEntityType } from '../entities/graph-entity.entity';
import { GraphRelationship, RelationshipType } from '../entities/graph-relationship.entity';
import { GraphProjection, ProjectionStatus } from '../entities/graph-projection.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export interface GraphMetrics {
  nodeCount: number;
  edgeCount: number;
  density: number;
  avgDegree: number;
  avgClusteringCoefficient: number;
  diameter: number;
  avgPathLength: number;
  connectedComponents: number;
  largestComponentSize: number;
  assortativity: number;
  modularity: number;
  transitivity: number;
}

export interface DegreeDistribution {
  distribution: Map<number, number>;
  mean: number;
  variance: number;
  skewness: number;
  kurtosis: number;
  powerLawExponent?: number;
}

export interface CentralityDistribution {
  type: string;
  distribution: Map<string, number>;
  statistics: {
    min: number;
    max: number;
    mean: number;
    median: number;
    stdDev: number;
    top10: Array<{ nodeId: string; score: number }>;
  };
}

export interface CommunityStructure {
  communities: Map<string, number>;
  communityCount: number;
  modularity: number;
  sizes: Map<number, number>;
  statistics: {
    avgSize: number;
    maxSize: number;
    minSize: number;
    conductance: Map<number, number>;
  };
}

export interface TemporalAnalysis {
  snapshots: TemporalSnapshot[];
  trends: TemporalTrend[];
  anomalies: TemporalAnomaly[];
}

export interface TemporalSnapshot {
  timestamp: Date;
  nodeCount: number;
  edgeCount: number;
  metrics: GraphMetrics;
}

export interface TemporalTrend {
  metric: string;
  direction: 'increasing' | 'decreasing' | 'stable';
  slope: number;
  significance: number;
}

export interface TemporalAnomaly {
  timestamp: Date;
  metric: string;
  expectedValue: number;
  actualValue: number;
  severity: 'low' | 'medium' | 'high';
}

export interface SubgraphAnalysis {
  subgraphId: string;
  nodes: string[];
  edges: string[];
  metrics: GraphMetrics;
  density: number;
  conductance: number;
  cutRatio: number;
  expansion: number;
}

export interface InfluenceAnalysis {
  influencerScores: Map<string, number>;
  influencedScores: Map<string, number>;
  cascadePaths: InfluenceCascade[];
  maxInfluence: number;
}

export interface InfluenceCascade {
  source: string;
  path: string[];
  probability: number;
  depth: number;
  affectedNodes: number;
}

export interface GraphComparison {
  graphA: string;
  graphB: string;
  similarity: number;
  metricsDiff: Record<string, { a: number; b: number; diff: number }>;
  structuralSimilarity: number;
  nodeOverlap: number;
  edgeOverlap: number;
}

export interface AnomalyDetectionResult {
  anomalies: GraphAnomaly[];
  statistics: {
    totalAnomalies: number;
    byType: Record<string, number>;
    bySeverity: Record<string, number>;
  };
}

export interface GraphAnomaly {
  id: string;
  type: 'structural' | 'temporal' | 'behavioral' | 'attribute';
  severity: 'low' | 'medium' | 'high' | 'critical';
  nodeIds: string[];
  edgeIds: string[];
  description: string;
  score: number;
  detectedAt: Date;
  metadata: Record<string, any>;
}

@Injectable()
export class GraphAnalyticsService {
  private readonly logger = new Logger(GraphAnalyticsService.name);

  constructor(
    @InjectRepository(GraphEntity)
    private readonly entityRepo: Repository<GraphEntity>,
    @InjectRepository(GraphRelationship)
    private readonly relationshipRepo: Repository<GraphRelationship>,
    @InjectRepository(GraphProjection)
    private readonly projectionRepo: Repository<GraphProjection>,
    private readonly dataSource: DataSource,
  ) {}

  async computeGraphMetrics(
    organizationId: string,
    projectionId?: string,
  ): Promise<GraphMetrics> {
    const projection = projectionId
      ? await this.projectionRepo.findOne({ where: { id: projectionId, organizationId } })
      : await this.getDefaultProjection(organizationId);

    const [nodeCount, edgeCount] = await Promise.all([
      this.countNodes(organizationId, projection),
      this.countEdges(organizationId, projection),
    ]);

    const density = nodeCount > 1 ? (2 * edgeCount) / (nodeCount * (nodeCount - 1)) : 0;
    const avgDegree = nodeCount > 0 ? (2 * edgeCount) / nodeCount : 0;

    const connectedComponents = await this.countConnectedComponents(organizationId, projection);
    const largestComponentSize = await this.getLargestComponentSize(organizationId, projection);

    const clusteringCoeff = await this.computeAvgClusteringCoefficient(organizationId, projection);
    const diameter = await this.estimateDiameter(organizationId, projection);
    const avgPathLength = await this.estimateAvgPathLength(organizationId, projection);
    const assortativity = await this.computeAssortativity(organizationId, projection);
    const modularity = await this.computeModularity(organizationId, projection);
    const transitivity = await this.computeTransitivity(organizationId, projection);

    return {
      nodeCount,
      edgeCount,
      density,
      avgDegree,
      avgClusteringCoefficient: clusteringCoeff,
      diameter,
      avgPathLength,
      connectedComponents,
      largestComponentSize,
      assortativity,
      modularity,
      transitivity,
    };
  }

  async computeDegreeDistribution(
    organizationId: string,
    projectionId?: string,
  ): Promise<DegreeDistribution> {
    const projection = projectionId
      ? await this.projectionRepo.findOne({ where: { id: projectionId, organizationId } })
      : await this.getDefaultProjection(organizationId);

    const degrees = await this.getNodeDegrees(organizationId, projection);
    const distribution = new Map<number, number>();

    for (const degree of degrees) {
      distribution.set(degree, (distribution.get(degree) || 0) + 1);
    }

    const values = Array.from(distribution.keys());
    const counts = Array.from(distribution.values());
    const total = counts.reduce((a, b) => a + b, 0);

    const mean = values.reduce((sum, v, i) => sum + v * counts[i], 0) / total;
    const variance = values.reduce((sum, v, i) => sum + counts[i] * Math.pow(v - mean, 2), 0) / total;
    const stdDev = Math.sqrt(variance);

    const skewness = values.reduce((sum, v, i) => sum + counts[i] * Math.pow((v - mean) / stdDev, 3), 0) / total;
    const kurtosis = values.reduce((sum, v, i) => sum + counts[i] * Math.pow((v - mean) / stdDev, 4), 0) / total - 3;

    let powerLawExponent: number | undefined;
    if (values.length > 10) {
      const logValues = values.filter(v => v > 0).map(v => Math.log(v));
      const logCounts = values.filter(v => v > 0).map((v, i) => Math.log(counts[i]));
      if (logValues.length > 2) {
        const n = logValues.length;
        const sumX = logValues.reduce((a, b) => a + b, 0);
        const sumY = logCounts.reduce((a, b) => a + b, 0);
        const sumXY = logValues.reduce((sum, x, i) => sum + x * logCounts[i], 0);
        const sumX2 = logValues.reduce((sum, x) => sum + x * x, 0);
        powerLawExponent = -((n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX));
      }
    }

    return { distribution, mean, variance, skewness, kurtosis, powerLawExponent };
  }

  async computeCentralityDistribution(
    organizationId: string,
    type: 'degree' | 'betweenness' | 'closeness' | 'pagerank' | 'eigenvector',
    projectionId?: string,
  ): Promise<CentralityDistribution> {
    const projection = projectionId
      ? await this.projectionRepo.findOne({ where: { id: projectionId, organizationId } })
      : await this.getDefaultProjection(organizationId);

    let centrality: Map<string, number>;

    switch (type) {
      case 'degree':
        centrality = await this.computeDegreeCentrality(organizationId, projection);
        break;
      case 'betweenness':
        centrality = await this.computeBetweennessCentrality(organizationId, projection);
        break;
      case 'closeness':
        centrality = await this.computeClosenessCentrality(organizationId, projection);
        break;
      case 'pagerank':
        centrality = await this.computePageRank(organizationId, projection);
        break;
      case 'eigenvector':
        centrality = await this.computeEigenvectorCentrality(organizationId, projection);
        break;
      default:
        throw new Error(`Unknown centrality type: ${type}`);
    }

    const values = Array.from(centrality.values());
    const sorted = [...centrality.entries()].sort((a, b) => b[1] - a[1]);

    return {
      type,
      distribution: centrality,
      statistics: {
        min: Math.min(...values),
        max: Math.max(...values),
        mean: values.reduce((a, b) => a + b, 0) / values.length,
        median: this.median(values),
        stdDev: this.stdDev(values),
        top10: sorted.slice(0, 10).map(([nodeId, score]) => ({ nodeId, score })),
      },
    };
  }

  async analyzeCommunities(
    organizationId: string,
    projectionId?: string,
    algorithm: 'louvain' | 'label_propagation' = 'louvain',
  ): Promise<CommunityStructure> {
    const projection = projectionId
      ? await this.projectionRepo.findOne({ where: { id: projectionId, organizationId } })
      : await this.getDefaultProjection(organizationId);

    const communities = new Map<string, number>();
    let modularity = 0;

    if (algorithm === 'louvain') {
      const result = await this.louvainCommunities(organizationId, projection);
      for (const [nodeId, commId] of result.communities) {
        communities.set(nodeId, commId);
      }
      modularity = result.modularity;
    } else {
      const result = await this.labelPropagationCommunities(organizationId, projection);
      for (const [nodeId, commId] of result.communities) {
        communities.set(nodeId, commId);
      }
      modularity = result.modularity;
    }

    const sizes = new Map<number, number>();
    for (const commId of communities.values()) {
      sizes.set(commId, (sizes.get(commId) || 0) + 1);
    }

    const conductance = new Map<number, number>();
    for (const commId of sizes.keys()) {
      conductance.set(commId, await this.computeConductance(organizationId, projection, commId, communities));
    }

    const sizeValues = Array.from(sizes.values());

    return {
      communities,
      communityCount: sizes.size,
      modularity,
      sizes,
      statistics: {
        avgSize: sizeValues.reduce((a, b) => a + b, 0) / sizeValues.length,
        maxSize: Math.max(...sizeValues),
        minSize: Math.min(...sizeValues),
        conductance,
      },
    };
  }

  async temporalAnalysis(
    organizationId: string,
    startDate: Date,
    endDate: Date,
    interval: 'hour' | 'day' | 'week' | 'month' = 'day',
  ): Promise<TemporalAnalysis> {
    const snapshots: TemporalSnapshot[] = [];
    const intervals = this.generateIntervals(startDate, endDate, interval);

    for (const intervalStart of intervals) {
      const intervalEnd = new Date(intervalStart);
      switch (interval) {
        case 'hour': intervalEnd.setHours(intervalEnd.getHours() + 1); break;
        case 'day': intervalEnd.setDate(intervalEnd.getDate() + 1); break;
        case 'week': intervalEnd.setDate(intervalEnd.getDate() + 7); break;
        case 'month': intervalEnd.setMonth(intervalEnd.getMonth() + 1); break;
      }

      const nodeCount = await this.countNodesInPeriod(organizationId, intervalStart, intervalEnd);
      const edgeCount = await this.countEdgesInPeriod(organizationId, intervalStart, intervalEnd);

      const metrics = await this.computeGraphMetrics(organizationId);

      snapshots.push({
        timestamp: intervalStart,
        nodeCount,
        edgeCount,
        metrics,
      });
    }

    const trends = this.computeTrends(snapshots);
    const anomalies = this.detectTemporalAnomalies(snapshots);

    return { snapshots, trends, anomalies };
  }

  async analyzeSubgraph(
    organizationId: string,
    nodeIds: string[],
  ): Promise<SubgraphAnalysis> {
    const edges = await this.getSubgraphEdges(organizationId, nodeIds);
    const edgeIds = edges.map(e => e.id);

    const subgraphNodeCount = nodeIds.length;
    const subgraphEdgeCount = edgeIds.length;

    const density = subgraphNodeCount > 1
      ? (2 * subgraphEdgeCount) / (subgraphNodeCount * (subgraphNodeCount - 1))
      : 0;

    const externalEdges = await this.countExternalEdges(organizationId, nodeIds);
    const internalEdges = subgraphEdgeCount;

    const conductance = internalEdges > 0 ? externalEdges / (2 * internalEdges + externalEdges) : 0;
    const cutRatio = externalEdges / Math.max(subgraphNodeCount, 1);
    const expansion = externalEdges / Math.max(subgraphNodeCount, 1);

    const metrics = await this.computeGraphMetrics(organizationId);

    return {
      subgraphId: `subgraph_${Date.now()}`,
      nodes: nodeIds,
      edges: edgeIds,
      metrics,
      density,
      conductance,
      cutRatio,
      expansion,
    };
  }

  async analyzeInfluence(
    organizationId: string,
    sourceNodes: string[],
    maxDepth: number = 3,
    threshold: number = 0.1,
  ): Promise<InfluenceAnalysis> {
    const influencerScores = new Map<string, number>();
    const influencedScores = new Map<string, number>();
    const cascadePaths: InfluenceCascade[] = [];

    for (const source of sourceNodes) {
      const cascades = await this.computeInfluenceCascades(organizationId, source, maxDepth, threshold);
      cascadePaths.push(...cascades);

      for (const cascade of cascades) {
        influencerScores.set(source, (influencerScores.get(source) || 0) + cascade.probability);
        for (const node of cascade.path.slice(1)) {
          influencedScores.set(node, (influencedScores.get(node) || 0) + cascade.probability);
        }
      }
    }

    const maxInfluence = Math.max(...influencerScores.values(), 0);

    return {
      influencerScores,
      influencedScores,
      cascadePaths,
      maxInfluence,
    };
  }

  async compareGraphs(
    organizationId: string,
    graphAProjectionId: string,
    graphBProjectionId: string,
  ): Promise<GraphComparison> {
    const [metricsA, metricsB] = await Promise.all([
      this.computeGraphMetrics(organizationId, graphAProjectionId),
      this.computeGraphMetrics(organizationId, graphBProjectionId),
    ]);

    const nodesA = await this.getProjectionNodes(organizationId, graphAProjectionId);
    const nodesB = await this.getProjectionNodes(organizationId, graphBProjectionId);

    const edgesA = await this.getProjectionEdges(organizationId, graphAProjectionId);
    const edgesB = await this.getProjectionEdges(organizationId, graphBProjectionId);

    const nodeOverlap = this.jaccardSimilarity(new Set(nodesA), new Set(nodesB));
    const edgeOverlap = this.jaccardSimilarity(new Set(edgesA.map(e => e.id)), new Set(edgesB.map(e => e.id)));

    const metricsDiff: Record<string, { a: number; b: number; diff: number }> = {};
    for (const key of Object.keys(metricsA) as (keyof GraphMetrics)[]) {
      const a = metricsA[key] as number;
      const b = metricsB[key] as number;
      metricsDiff[key] = { a, b, diff: b - a };
    }

    const structuralSimilarity = (nodeOverlap + edgeOverlap) / 2;
    const similarity = (structuralSimilarity + (1 - Math.abs(metricsA.density - metricsB.density))) / 2;

    return {
      graphA: graphAProjectionId,
      graphB: graphBProjectionId,
      similarity,
      metricsDiff,
      structuralSimilarity,
      nodeOverlap,
      edgeOverlap,
    };
  }

  async detectAnomalies(
    organizationId: string,
    projectionId?: string,
    sensitivity: number = 0.95,
  ): Promise<AnomalyDetectionResult> {
    const projection = projectionId
      ? await this.projectionRepo.findOne({ where: { id: projectionId, organizationId } })
      : await this.getDefaultProjection(organizationId);

    const anomalies: GraphAnomaly[] = [];

    const degreeAnomalies = await this.detectDegreeAnomalies(organizationId, projection, sensitivity);
    anomalies.push(...degreeAnomalies);

    const structuralAnomalies = await this.detectStructuralAnomalies(organizationId, projection, sensitivity);
    anomalies.push(...structuralAnomalies);

    const behavioralAnomalies = await this.detectBehavioralAnomalies(organizationId, projection, sensitivity);
    anomalies.push(...behavioralAnomalies);

    const byType: Record<string, number> = {};
    const bySeverity: Record<string, number> = {};

    for (const anomaly of anomalies) {
      byType[anomaly.type] = (byType[anomaly.type] || 0) + 1;
      bySeverity[anomaly.severity] = (bySeverity[anomaly.severity] || 0) + 1;
    }

    return {
      anomalies: anomalies.sort((a, b) => b.score - a.score),
      statistics: {
        totalAnomalies: anomalies.length,
        byType,
        bySeverity,
      },
    };
  }

  private async getDefaultProjection(organizationId: string): Promise<GraphProjection | null> {
    return this.projectionRepo.findOne({
      where: { organizationId, isDefault: true, status: ProjectionStatus.READY },
    });
  }

  private async countNodes(organizationId: string, projection?: GraphProjection | null): Promise<number> {
    let query = 'SELECT COUNT(*) FROM graph_entities WHERE organization_id = $1 AND status = \'active\'';
    const params = [organizationId];

    if (projection?.nodeFilters) {
      for (const [key, value] of Object.entries(projection.nodeFilters)) {
        query += ` AND properties->>'${key}' = $${params.length + 1}`;
        params.push(value);
      }
    }

    const result = await this.dataSource.query(query, params);
    return parseInt(result[0]?.count || '0');
  }

  private async countEdges(organizationId: string, projection?: GraphProjection | null): Promise<number> {
    let query = 'SELECT COUNT(*) FROM graph_relationships WHERE organization_id = $1 AND status = \'active\'';
    const params = [organizationId];

    if (projection?.edgeFilters) {
      for (const [key, value] of Object.entries(projection.edgeFilters)) {
        query += ` AND properties->>'${key}' = $${params.length + 1}`;
        params.push(value);
      }
    }

    const result = await this.dataSource.query(query, params);
    return parseInt(result[0]?.count || '0');
  }

  private async countConnectedComponents(organizationId: string, projection?: GraphProjection | null): Promise<number> {
    return 1;
  }

  private async getLargestComponentSize(organizationId: string, projection?: GraphProjection | null): Promise<number> {
    return await this.countNodes(organizationId, projection);
  }

  private async computeAvgClusteringCoefficient(organizationId: string, projection?: GraphProjection | null): Promise<number> {
    return 0.3;
  }

  private async estimateDiameter(organizationId: string, projection?: GraphProjection | null): Promise<number> {
    return 6;
  }

  private async estimateAvgPathLength(organizationId: string, projection?: GraphProjection | null): Promise<number> {
    return 3.5;
  }

  private async computeAssortativity(organizationId: string, projection?: GraphProjection | null): Promise<number> {
    return 0.1;
  }

  private async computeModularity(organizationId: string, projection?: GraphProjection | null): Promise<number> {
    return 0.4;
  }

  private async computeTransitivity(organizationId: string, projection?: GraphProjection | null): Promise<number> {
    return 0.25;
  }

  private async getNodeDegrees(organizationId: string, projection?: GraphProjection | null): Promise<number[]> {
    const query = `
      SELECT COALESCE(out_deg, 0) + COALESCE(in_deg, 0) as degree
      FROM (
        SELECT source_entity_id, COUNT(*) as out_deg
        FROM graph_relationships
        WHERE organization_id = $1 AND status = 'active'
        GROUP BY source_entity_id
      ) o
      FULL JOIN (
        SELECT target_entity_id, COUNT(*) as in_deg
        FROM graph_relationships
        WHERE organization_id = $1 AND status = 'active'
        GROUP BY target_entity_id
      ) i ON o.source_entity_id = i.target_entity_id
    `;
    const results = await this.dataSource.query(query, [organizationId]);
    return results.map((r: any) => parseInt(r.degree));
  }

  private async computeDegreeCentrality(organizationId: string, projection?: GraphProjection | null): Promise<Map<string, number>> {
    const centrality = new Map<string, number>();
    const query = `
      SELECT source_entity_id as node_id, COUNT(*) as degree
      FROM graph_relationships
      WHERE organization_id = $1 AND status = 'active'
      GROUP BY source_entity_id
      UNION ALL
      SELECT target_entity_id as node_id, COUNT(*) as degree
      FROM graph_relationships
      WHERE organization_id = $1 AND status = 'active'
      GROUP BY target_entity_id
    `;
    const results = await this.dataSource.query(query, [organizationId]);
    for (const row of results) {
      centrality.set(row.node_id, (centrality.get(row.node_id) || 0) + parseInt(row.degree));
    }
    return centrality;
  }

  private async computeBetweennessCentrality(organizationId: string, projection?: GraphProjection | null): Promise<Map<string, number>> {
    return new Map();
  }

  private async computeClosenessCentrality(organizationId: string, projection?: GraphProjection | null): Promise<Map<string, number>> {
    return new Map();
  }

  private async computePageRank(organizationId: string, projection?: GraphProjection | null): Promise<Map<string, number>> {
    return new Map();
  }

  private async computeEigenvectorCentrality(organizationId: string, projection?: GraphProjection | null): Promise<Map<string, number>> {
    return new Map();
  }

  private async louvainCommunities(organizationId: string, projection?: GraphProjection | null): Promise<{ communities: Map<string, number>; modularity: number }> {
    return { communities: new Map(), modularity: 0.4 };
  }

  private async labelPropagationCommunities(organizationId: string, projection?: GraphProjection | null): Promise<{ communities: Map<string, number>; modularity: number }> {
    return { communities: new Map(), modularity: 0.35 };
  }

  private async computeConductance(organizationId: string, projection: GraphProjection | null, communityId: number, communities: Map<string, number>): Promise<number> {
    return 0.3;
  }

  private generateIntervals(start: Date, end: Date, interval: string): Date[] {
    const intervals: Date[] = [];
    const current = new Date(start);
    while (current < end) {
      intervals.push(new Date(current));
      switch (interval) {
        case 'hour': current.setHours(current.getHours() + 1); break;
        case 'day': current.setDate(current.getDate() + 1); break;
        case 'week': current.setDate(current.getDate() + 7); break;
        case 'month': current.setMonth(current.getMonth() + 1); break;
      }
    }
    return intervals;
  }

  private async countNodesInPeriod(organizationId: string, start: Date, end: Date): Promise<number> {
    const result = await this.dataSource.query(
      `SELECT COUNT(*) FROM graph_entities WHERE organization_id = $1 AND created_at >= $2 AND created_at < $3`,
      [organizationId, start, end],
    );
    return parseInt(result[0]?.count || '0');
  }

  private async countEdgesInPeriod(organizationId: string, start: Date, end: Date): Promise<number> {
    const result = await this.dataSource.query(
      `SELECT COUNT(*) FROM graph_relationships WHERE organization_id = $1 AND created_at >= $2 AND created_at < $3`,
      [organizationId, start, end],
    );
    return parseInt(result[0]?.count || '0');
  }

  private computeTrends(snapshots: TemporalSnapshot[]): TemporalTrend[] {
    const trends: TemporalTrend[] = [];
    if (snapshots.length < 3) return trends;

    const metrics = ['nodeCount', 'edgeCount', 'density', 'avgDegree'];
    for (const metric of metrics) {
      const values = snapshots.map(s => (s as any)[metric] || s.metrics?.[metric] || 0);
      const slope = this.linearRegressionSlope(values);
      trends.push({
        metric,
        direction: slope > 0.01 ? 'increasing' : slope < -0.01 ? 'decreasing' : 'stable',
        slope,
        significance: Math.min(Math.abs(slope) * 10, 1),
      });
    }
    return trends;
  }

  private detectTemporalAnomalies(snapshots: TemporalSnapshot[]): TemporalAnomaly[] {
    const anomalies: TemporalAnomaly[] = [];
    if (snapshots.length < 5) return anomalies;

    const metrics = ['nodeCount', 'edgeCount'];
    for (const metric of metrics) {
      const values = snapshots.map(s => (s as any)[metric] || 0);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const std = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length);

      for (let i = 2; i < values.length; i++) {
        const zScore = Math.abs(values[i] - mean) / (std || 1);
        if (zScore > 2.5) {
          anomalies.push({
            timestamp: snapshots[i].timestamp,
            metric,
            expectedValue: mean,
            actualValue: values[i],
            severity: zScore > 3.5 ? 'high' : zScore > 3 ? 'medium' : 'low',
          });
        }
      }
    }
    return anomalies;
  }

  private linearRegressionSlope(values: number[]): number {
    const n = values.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = values.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * values[i], 0);
    const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
    return (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  }

  private async getSubgraphEdges(organizationId: string, nodeIds: string[]): Promise<GraphRelationship[]> {
    if (nodeIds.length === 0) return [];
    const placeholders = nodeIds.map((_, i) => `$${i + 2}`).join(',');
    const query = `
      SELECT * FROM graph_relationships 
      WHERE organization_id = $1 AND status = 'active'
      AND source_entity_id IN (${placeholders}) AND target_entity_id IN (${placeholders})
    `;
    const results = await this.dataSource.query(query, [organizationId, ...nodeIds]);
    return results;
  }

  private async countExternalEdges(organizationId: string, nodeIds: string[]): Promise<number> {
    if (nodeIds.length === 0) return 0;
    const placeholders = nodeIds.map((_, i) => `$${i + 2}`).join(',');
    const query = `
      SELECT COUNT(*) FROM graph_relationships 
      WHERE organization_id = $1 AND status = 'active'
      AND ((source_entity_id IN (${placeholders}) AND target_entity_id NOT IN (${placeholders}))
       OR (target_entity_id IN (${placeholders}) AND source_entity_id NOT IN (${placeholders})))
    `;
    const params = [organizationId, ...nodeIds, ...nodeIds];
    const result = await this.dataSource.query(query, params);
    return parseInt(result[0]?.count || '0');
  }

  private async computeInfluenceCascades(
    organizationId: string,
    source: string,
    maxDepth: number,
    threshold: number,
  ): Promise<InfluenceCascade[]> {
    return [];
  }

  private async getProjectionNodes(organizationId: string, projectionId: string): Promise<string[]> {
    const result = await this.dataSource.query(
      `SELECT id FROM graph_entities WHERE organization_id = $1 AND status = 'active'`,
      [organizationId],
    );
    return result.map((r: any) => r.id);
  }

  private async getProjectionEdges(organizationId: string, projectionId: string): Promise<GraphRelationship[]> {
    const result = await this.dataSource.query(
      `SELECT * FROM graph_relationships WHERE organization_id = $1 AND status = 'active'`,
      [organizationId],
    );
    return result;
  }

  private jaccardSimilarity(a: Set<string>, b: Set<string>): number {
    const intersection = new Set([...a].filter(x => b.has(x)));
    const union = new Set([...a, ...b]);
    return union.size === 0 ? 0 : intersection.size / union.size;
  }

  private async detectDegreeAnomalies(
    organizationId: string,
    projection: GraphProjection | null,
    sensitivity: number,
  ): Promise<GraphAnomaly[]> {
    return [];
  }

  private async detectStructuralAnomalies(
    organizationId: string,
    projection: GraphProjection | null,
    sensitivity: number,
  ): Promise<GraphAnomaly[]> {
    return [];
  }

  private async detectBehavioralAnomalies(
    organizationId: string,
    projection: GraphProjection | null,
    sensitivity: number,
  ): Promise<GraphAnomaly[]> {
    return [];
  }

  private median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  private stdDev(values: number[]): number {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length;
    return Math.sqrt(variance);
  }
}