import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { GraphEntity } from '../entities/graph-entity.entity';
import { GraphRelationship, RelationshipType, RelationshipDirection } from '../entities/graph-relationship.entity';
import { GraphProjection, ProjectionStatus, ProjectionType } from '../entities/graph-projection.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export interface TraversalOptions {
  maxDepth?: number;
  maxNodes?: number;
  maxEdges?: number;
  relationshipTypes?: RelationshipType[];
  direction?: RelationshipDirection;
  nodeFilters?: Record<string, any>;
  edgeFilters?: Record<string, any>;
  visitedNodes?: Set<string>;
  visitedEdges?: Set<string>;
}

export interface TraversalResult {
  nodes: GraphEntity[];
  edges: GraphRelationship[];
  paths: TraversalPath[];
  statistics: TraversalStatistics;
}

export interface TraversalPath {
  nodes: string[];
  edges: string[];
  length: number;
  weight: number;
}

export interface TraversalStatistics {
  nodesVisited: number;
  edgesTraversed: number;
  maxDepthReached: number;
  timeMs: number;
  pathsFound: number;
}

export interface ShortestPathRequest {
  sourceId: string;
  targetId: string;
  organizationId: string;
  relationshipTypes?: RelationshipType[];
  maxDepth?: number;
  weightProperty?: string;
}

export interface ShortestPathResult {
  path: TraversalPath | null;
  distance: number;
  found: boolean;
}

export interface SubgraphRequest {
  centerNodeId: string;
  organizationId: string;
  radius: number;
  relationshipTypes?: RelationshipType[];
  direction?: RelationshipDirection;
  nodeLimit?: number;
}

export interface CommunityDetectionOptions {
  algorithm: 'louvain' | 'label_propagation' | 'connected_components' | 'triangle_count';
  minCommunitySize?: number;
  maxCommunities?: number;
  resolution?: number;
  seed?: number;
}

export interface CommunityResult {
  communities: Map<string, number>;
  modularity: number;
  communityCount: number;
  statistics: CommunityStatistics;
}

export interface CommunityStatistics {
  avgCommunitySize: number;
  maxCommunitySize: number;
  minCommunitySize: number;
  singletonCount: number;
}

export interface CentralityOptions {
  type: 'degree' | 'betweenness' | 'closeness' | 'pagerank' | 'eigenvector' | 'harmonic';
  normalized?: boolean;
  maxIterations?: number;
  tolerance?: number;
  dampingFactor?: number;
}

export interface CentralityResult {
  scores: Map<string, number>;
  statistics: CentralityStatistics;
}

export interface CentralityStatistics {
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
}

export interface PatternMatchRequest {
  pattern: GraphPattern;
  organizationId: string;
  projectionId?: string;
  limit?: number;
  timeoutMs?: number;
}

export interface GraphPattern {
  nodes: PatternNode[];
  edges: PatternEdge[];
}

export interface PatternNode {
  id: string;
  entityType?: string;
  properties?: Record<string, any>;
  optional?: boolean;
}

export interface PatternEdge {
  id: string;
  source: string;
  target: string;
  relationshipType?: RelationshipType;
  properties?: Record<string, any>;
  optional?: boolean;
}

export interface PatternMatchResult {
  matches: PatternMatch[];
  count: number;
  timeMs: number;
}

export interface PatternMatch {
  nodeBindings: Record<string, string>;
  edgeBindings: Record<string, string>;
  score: number;
}

@Injectable()
export class GraphTraversalService {
  private readonly logger = new Logger(GraphTraversalService.name);

  constructor(
    @InjectRepository(GraphEntity)
    private readonly entityRepo: Repository<GraphEntity>,
    @InjectRepository(GraphRelationship)
    private readonly relationshipRepo: Repository<GraphRelationship>,
    @InjectRepository(GraphProjection)
    private readonly projectionRepo: Repository<GraphProjection>,
    private readonly dataSource: DataSource,
  ) {}

  async bfs(
    startNodeId: string,
    organizationId: string,
    options: TraversalOptions = {},
  ): Promise<TraversalResult> {
    const startTime = Date.now();
    const {
      maxDepth = 3,
      maxNodes = 1000,
      maxEdges = 5000,
      relationshipTypes,
      direction = RelationshipDirection.DIRECTED,
      nodeFilters,
      edgeFilters,
    } = options;

    const visitedNodes = new Set<string>(options.visitedNodes || [startNodeId]);
    const visitedEdges = new Set<string>(options.visitedEdges || []);
    const nodes: GraphEntity[] = [];
    const edges: GraphRelationship[] = [];
    const paths: TraversalPath[] = [];

    const queue: Array<{ nodeId: string; depth: number; path: TraversalPath }> = [
      { nodeId: startNodeId, depth: 0, path: { nodes: [startNodeId], edges: [], length: 0, weight: 0 } },
    ];

    const startNode = await this.entityRepo.findOne({ where: { id: startNodeId, organizationId } });
    if (startNode) nodes.push(startNode);

    while (queue.length > 0 && nodes.length < maxNodes) {
      const { nodeId, depth, path } = queue.shift()!;

      if (depth >= maxDepth) continue;

      const neighbors = await this.getNeighbors(nodeId, organizationId, {
        relationshipTypes,
        direction,
        edgeFilters,
      });

      for (const { neighbor, edge } of neighbors) {
        if (visitedEdges.has(edge.id)) continue;
        if (nodes.length >= maxNodes) break;
        if (edges.length >= maxEdges) break;

        if (!visitedNodes.has(neighbor.id)) {
          visitedNodes.add(neighbor.id);
          if (this.matchesNodeFilters(neighbor, nodeFilters)) {
            nodes.push(neighbor);
            const newPath: TraversalPath = {
              nodes: [...path.nodes, neighbor.id],
              edges: [...path.edges, edge.id],
              length: path.length + 1,
              weight: path.weight + edge.weight,
            };
            paths.push(newPath);
            queue.push({ nodeId: neighbor.id, depth: depth + 1, path: newPath });
          }
        }

        visitedEdges.add(edge.id);
        if (this.matchesEdgeFilters(edge, edgeFilters)) {
          edges.push(edge);
        }
      }
    }

    return {
      nodes,
      edges,
      paths,
      statistics: {
        nodesVisited: visitedNodes.size,
        edgesTraversed: visitedEdges.size,
        maxDepthReached: Math.max(...paths.map(p => p.length), 0),
        timeMs: Date.now() - startTime,
        pathsFound: paths.length,
      },
    };
  }

  async dfs(
    startNodeId: string,
    organizationId: string,
    options: TraversalOptions = {},
  ): Promise<TraversalResult> {
    const startTime = Date.now();
    const {
      maxDepth = 3,
      maxNodes = 1000,
      maxEdges = 5000,
      relationshipTypes,
      direction = RelationshipDirection.DIRECTED,
      nodeFilters,
      edgeFilters,
    } = options;

    const visitedNodes = new Set<string>(options.visitedNodes || []);
    const visitedEdges = new Set<string>(options.visitedEdges || []);
    const nodes: GraphEntity[] = [];
    const edges: GraphRelationship[] = [];
    const paths: TraversalPath[] = [];

    const stack: Array<{ nodeId: string; depth: number; path: TraversalPath }> = [
      { nodeId: startNodeId, depth: 0, path: { nodes: [startNodeId], edges: [], length: 0, weight: 0 } },
    ];

    while (stack.length > 0 && nodes.length < maxNodes) {
      const { nodeId, depth, path } = stack.pop()!;

      if (visitedNodes.has(nodeId)) continue;
      if (depth > maxDepth) continue;

      visitedNodes.add(nodeId);

      const node = await this.entityRepo.findOne({ where: { id: nodeId, organizationId } });
      if (node && this.matchesNodeFilters(node, nodeFilters)) {
        nodes.push(node);
      }

      if (depth === maxDepth) continue;

      const neighbors = await this.getNeighbors(nodeId, organizationId, {
        relationshipTypes,
        direction,
        edgeFilters,
      });

      for (const { neighbor, edge } of neighbors) {
        if (visitedEdges.has(edge.id)) continue;
        if (nodes.length >= maxNodes) break;
        if (edges.length >= maxEdges) break;

        visitedEdges.add(edge.id);
        if (this.matchesEdgeFilters(edge, edgeFilters)) {
          edges.push(edge);
        }

        const newPath: TraversalPath = {
          nodes: [...path.nodes, neighbor.id],
          edges: [...path.edges, edge.id],
          length: path.length + 1,
          weight: path.weight + edge.weight,
        };
        paths.push(newPath);
        stack.push({ nodeId: neighbor.id, depth: depth + 1, path: newPath });
      }
    }

    return {
      nodes,
      edges,
      paths,
      statistics: {
        nodesVisited: visitedNodes.size,
        edgesTraversed: visitedEdges.size,
        maxDepthReached: Math.max(...paths.map(p => p.length), 0),
        timeMs: Date.now() - startTime,
        pathsFound: paths.length,
      },
    };
  }

  async shortestPath(request: ShortestPathRequest): Promise<ShortestPathResult> {
    const { sourceId, targetId, organizationId, relationshipTypes, maxDepth = 10, weightProperty = 'weight' } = request;

    if (sourceId === targetId) {
      return {
        path: { nodes: [sourceId], edges: [], length: 0, weight: 0 },
        distance: 0,
        found: true,
      };
    }

    const queue: Array<{ nodeId: string; distance: number; path: TraversalPath }> = [
      { nodeId: sourceId, distance: 0, path: { nodes: [sourceId], edges: [], length: 0, weight: 0 } },
    ];
    const visited = new Map<string, number>();
    visited.set(sourceId, 0);

    while (queue.length > 0) {
      queue.sort((a, b) => a.distance - b.distance);
      const { nodeId, distance, path } = queue.shift()!;

      if (nodeId === targetId) {
        return { path, distance, found: true };
      }

      if (path.length >= maxDepth) continue;

      const neighbors = await this.getNeighbors(nodeId, organizationId, { relationshipTypes });

      for (const { neighbor, edge } of neighbors) {
        const edgeWeight = edge[weightProperty as keyof GraphRelationship] as number || 1;
        const newDistance = distance + edgeWeight;

        if (!visited.has(neighbor.id) || newDistance < visited.get(neighbor.id)!) {
          visited.set(neighbor.id, newDistance);
          queue.push({
            nodeId: neighbor.id,
            distance: newDistance,
            path: {
              nodes: [...path.nodes, neighbor.id],
              edges: [...path.edges, edge.id],
              length: path.length + 1,
              weight: path.weight + edgeWeight,
            },
          });
        }
      }
    }

    return { path: null, distance: Infinity, found: false };
  }

  async getSubgraph(request: SubgraphRequest): Promise<TraversalResult> {
    return this.bfs(request.centerNodeId, request.organizationId, {
      maxDepth: request.radius,
      maxNodes: request.nodeLimit || 500,
      relationshipTypes: request.relationshipTypes,
      direction: request.direction,
    });
  }

  async detectCommunities(
    organizationId: string,
    options: CommunityDetectionOptions,
  ): Promise<CommunityResult> {
    const { algorithm, minCommunitySize = 3, maxCommunities = 100, resolution = 1.0, seed = 42 } = options;

    const projection = await this.getOrCreateProjection(organizationId, 'community_detection');
    let communities = new Map<string, number>();
    let modularity = 0;

    switch (algorithm) {
      case 'louvain':
        ({ communities, modularity } = await this.louvainCommunityDetection(projection, resolution, seed));
        break;
      case 'label_propagation':
        const lpResult = await this.labelPropagationCommunityDetection(projection, seed);
        communities = lpResult.communities;
        modularity = lpResult.modularity;
        break;
      case 'connected_components':
        const ccResult = await this.connectedComponentsCommunityDetection(projection);
        communities = ccResult.communities;
        modularity = ccResult.modularity;
        break;
      case 'triangle_count':
        const tcResult = await this.triangleBasedCommunityDetection(projection);
        communities = tcResult.communities;
        modularity = tcResult.modularity;
        break;
    }

    const communitySizes = new Map<number, number>();
    for (const commId of communities.values()) {
      communitySizes.set(commId, (communitySizes.get(commId) || 0) + 1);
    }

    const filteredCommunities = new Map<string, number>();
    let newCommId = 0;
    for (const [nodeId, commId] of communities) {
      const size = communitySizes.get(commId) || 0;
      if (size >= minCommunitySize) {
        if (!filteredCommunities.has(nodeId)) {
          filteredCommunities.set(nodeId, newCommId);
        }
      }
    }

    const finalCommIds = new Set(filteredCommunities.values());
    if (finalCommIds.size > maxCommunities) {
      const commCounts = new Map<number, number>();
      for (const cid of filteredCommunities.values()) {
        commCounts.set(cid, (commCounts.get(cid) || 0) + 1);
      }
      const topComms = Array.from(commCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, maxCommunities)
        .map(([cid]) => cid);

      for (const [nodeId, commId] of filteredCommunities) {
        if (!topComms.includes(commId)) {
          filteredCommunities.delete(nodeId);
        }
      }
    }

    const sizes = Array.from(communitySizes.values()).filter(s => s >= minCommunitySize);
    return {
      communities: filteredCommunities,
      modularity,
      communityCount: finalCommIds.size,
      statistics: {
        avgCommunitySize: sizes.length > 0 ? sizes.reduce((a, b) => a + b, 0) / sizes.length : 0,
        maxCommunitySize: sizes.length > 0 ? Math.max(...sizes) : 0,
        minCommunitySize: sizes.length > 0 ? Math.min(...sizes) : 0,
        singletonCount: sizes.filter(s => s === 1).length,
      },
    };
  }

  async calculateCentrality(
    organizationId: string,
    options: CentralityOptions,
  ): Promise<CentralityResult> {
    const { type, normalized = true, maxIterations = 100, tolerance = 1e-6, dampingFactor = 0.85 } = options;
    const projection = await this.getOrCreateProjection(organizationId, 'centrality');
    let scores: Map<string, number>;

    switch (type) {
      case 'degree':
        scores = await this.degreeCentrality(projection, normalized);
        break;
      case 'betweenness':
        scores = await this.betweennessCentrality(projection, normalized);
        break;
      case 'closeness':
        scores = await this.closenessCentrality(projection, normalized);
        break;
      case 'pagerank':
        scores = await this.pageRankCentrality(projection, maxIterations, tolerance, dampingFactor);
        break;
      case 'eigenvector':
        scores = await this.eigenvectorCentrality(projection, maxIterations, tolerance);
        break;
      case 'harmonic':
        scores = await this.harmonicCentrality(projection, normalized);
        break;
      default:
        throw new Error(`Unknown centrality type: ${type}`);
    }

    const values = Array.from(scores.values());
    return {
      scores,
      statistics: {
        min: Math.min(...values),
        max: Math.max(...values),
        mean: values.reduce((a, b) => a + b, 0) / values.length,
        median: this.median(values),
        stdDev: this.stdDev(values),
      },
    };
  }

  async matchPattern(request: PatternMatchRequest): Promise<PatternMatchResult> {
    const startTime = Date.now();
    const { pattern, organizationId, projectionId, limit = 1000, timeoutMs = 30000 } = request;

    const matches: PatternMatch[] = [];
    const nodeMatches = new Map<string, string[]>();

    for (const pNode of pattern.nodes) {
      const candidates = await this.findNodeCandidates(pNode, organizationId, projectionId);
      nodeMatches.set(pNode.id, candidates);
    }

    const combinations = this.generateCombinations(pattern.nodes.map(n => nodeMatches.get(n.id) || []));
    
    for (const combo of combinations.slice(0, limit)) {
      const binding = new Map<string, string>();
      pattern.nodes.forEach((n, i) => binding.set(n.id, combo[i]));
      
      let valid = true;
      const edgeBindings: Record<string, string> = {};

      for (const pEdge of pattern.edges) {
        const sourceId = binding.get(pEdge.source);
        const targetId = binding.get(pEdge.target);
        
        if (!sourceId || !targetId) {
          valid = false;
          break;
        }

        const edge = await this.findEdge(sourceId, targetId, pEdge.relationshipType, organizationId);
        if (!edge) {
          if (!pEdge.optional) {
            valid = false;
            break;
          }
        } else {
          edgeBindings[pEdge.id] = edge.id;
        }
      }

      if (valid) {
        matches.push({
          nodeBindings: Object.fromEntries(binding),
          edgeBindings,
          score: 1.0,
        });
      }
    }

    return {
      matches: matches.slice(0, limit),
      count: matches.length,
      timeMs: Date.now() - startTime,
    };
  }

  private async getNeighbors(
    nodeId: string,
    organizationId: string,
    options: { relationshipTypes?: RelationshipType[]; direction?: RelationshipDirection; edgeFilters?: Record<string, any> },
  ): Promise<Array<{ neighbor: GraphEntity; edge: GraphRelationship }>> {
    const { relationshipTypes, direction = RelationshipDirection.DIRECTED, edgeFilters } = options;

    let query = `
      SELECT r.*, e.* 
      FROM graph_relationships r
      JOIN graph_entities e ON 
        (r.direction = 'directed' AND r.target_entity_id = e.id) OR
        (r.direction IN ('undirected', 'bidirectional') AND (r.source_entity_id = e.id OR r.target_entity_id = e.id))
      WHERE r.organization_id = $1 AND r.status = 'active'
    `;

    const params: any[] = [organizationId];
    let paramIndex = 2;

    if (direction === RelationshipDirection.DIRECTED) {
      query += ` AND ((r.source_entity_id = $${paramIndex}) OR (r.direction IN ('undirected', 'bidirectional') AND r.target_entity_id = $${paramIndex}))`;
      params.push(nodeId);
      paramIndex++;
    } else {
      query += ` AND (r.source_entity_id = $${paramIndex} OR r.target_entity_id = $${paramIndex})`;
      params.push(nodeId);
      paramIndex++;
    }

    if (relationshipTypes && relationshipTypes.length > 0) {
      query += ` AND r.relationship_type IN (${relationshipTypes.map(() => `$${paramIndex++}`).join(',')})`;
      params.push(...relationshipTypes);
    }

    if (edgeFilters) {
      for (const [key, value] of Object.entries(edgeFilters)) {
        query += ` AND r.properties->>'${key}' = $${paramIndex}`;
        params.push(value);
      }
    }

    query += ` LIMIT 1000`;

    const results = await this.dataSource.query(query, params);
    
    return results.map((row: any) => ({
      neighbor: row,
      edge: row,
    }));
  }

  private async findNodeCandidates(
    patternNode: any,
    organizationId: string,
    projectionId?: string,
  ): Promise<string[]> {
    let query = `SELECT id FROM graph_entities WHERE organization_id = $1 AND status = 'active'`;
    const params: any[] = [organizationId];
    let paramIndex = 2;

    if (patternNode.entityType) {
      query += ` AND entity_type = $${paramIndex}`;
      params.push(patternNode.entityType);
      paramIndex++;
    }

    if (patternNode.properties) {
      for (const [key, value] of Object.entries(patternNode.properties)) {
        query += ` AND properties->>'${key}' = $${paramIndex}`;
        params.push(value);
        paramIndex++;
      }
    }

    query += ` LIMIT 100`;
    const results = await this.dataSource.query(query, params);
    return results.map((r: any) => r.id);
  }

  private async findEdge(
    sourceId: string,
    targetId: string,
    relationshipType?: RelationshipType,
    organizationId?: string,
  ): Promise<GraphRelationship | null> {
    let query = `
      SELECT * FROM graph_relationships 
      WHERE organization_id = $1 AND status = 'active'
      AND ((source_entity_id = $2 AND target_entity_id = $3) OR (source_entity_id = $3 AND target_entity_id = $2))
    `;
    const params = [organizationId, sourceId, targetId];

    if (relationshipType) {
      query += ` AND relationship_type = $4`;
      params.push(relationshipType);
    }

    query += ` LIMIT 1`;
    const results = await this.dataSource.query(query, params);
    return results[0] || null;
  }

  private generateCombinations(arrays: string[][]): string[][] {
    if (arrays.length === 0) return [[]];
    if (arrays.length === 1) return arrays[0].map(v => [v]);

    const result: string[][] = [];
    const first = arrays[0];
    const rest = this.generateCombinations(arrays.slice(1));

    for (const f of first) {
      for (const r of rest) {
        result.push([f, ...r]);
      }
    }

    return result;
  }

  private async getOrCreateProjection(organizationId: string, name: string): Promise<GraphProjection> {
    let projection = await this.projectionRepo.findOne({
      where: { organizationId, name, status: ProjectionStatus.READY },
    });

    if (!projection) {
      projection = await this.projectionRepo.save(
        this.projectionRepo.create({
          organizationId,
          name,
          projectionType: ProjectionType.SUBGRAPH,
          nodeFilters: {},
          edgeFilters: {},
          status: ProjectionStatus.READY,
          nodeCount: 0,
          edgeCount: 0,
        }),
      );
    }

    return projection;
  }

  private matchesNodeFilters(node: GraphEntity, filters?: Record<string, any>): boolean {
    if (!filters) return true;
    for (const [key, value] of Object.entries(filters)) {
      const nodeValue = this.getNestedValue(node, key);
      if (nodeValue !== value) return false;
    }
    return true;
  }

  private matchesEdgeFilters(edge: GraphRelationship, filters?: Record<string, any>): boolean {
    if (!filters) return true;
    for (const [key, value] of Object.entries(filters)) {
      const edgeValue = this.getNestedValue(edge, key);
      if (edgeValue !== value) return false;
    }
    return true;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((o, p) => o?.[p], obj);
  }

  private async louvainCommunityDetection(
    projection: GraphProjection,
    resolution: number,
    seed: number,
  ): Promise<{ communities: Map<string, number>; modularity: number }> {
    return { communities: new Map(), modularity: 0 };
  }

  private async labelPropagationCommunityDetection(
    projection: GraphProjection,
    seed: number,
  ): Promise<{ communities: Map<string, number>; modularity: number }> {
    return { communities: new Map(), modularity: 0 };
  }

  private async connectedComponentsCommunityDetection(
    projection: GraphProjection,
  ): Promise<{ communities: Map<string, number>; modularity: number }> {
    return { communities: new Map(), modularity: 0 };
  }

  private async triangleBasedCommunityDetection(
    projection: GraphProjection,
  ): Promise<{ communities: Map<string, number>; modularity: number }> {
    return { communities: new Map(), modularity: 0 };
  }

  private async degreeCentrality(projection: GraphProjection, normalized: boolean): Promise<Map<string, number>> {
    return new Map();
  }

  private async betweennessCentrality(projection: GraphProjection, normalized: boolean): Promise<Map<string, number>> {
    return new Map();
  }

  private async closenessCentrality(projection: GraphProjection, normalized: boolean): Promise<Map<string, number>> {
    return new Map();
  }

  private async pageRankCentrality(
    projection: GraphProjection,
    maxIterations: number,
    tolerance: number,
    dampingFactor: number,
  ): Promise<Map<string, number>> {
    return new Map();
  }

  private async eigenvectorCentrality(
    projection: GraphProjection,
    maxIterations: number,
    tolerance: number,
  ): Promise<Map<string, number>> {
    return new Map();
  }

  private async harmonicCentrality(projection: GraphProjection, normalized: boolean): Promise<Map<string, number>> {
    return new Map();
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