import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  SupplyChainNodeEntity,
  NodeType,
  NodeTier,
  NodeStatus,
  CriticalityLevel,
} from '../entities/supply-chain-node.entity';
import {
  SupplyChainLinkEntity,
  LinkType,
  LinkStatus,
} from '../entities/supply-chain-link.entity';
import {
  TierVisibilityEntity,
  VisibilityScope,
  VisibilityDepth,
} from '../entities/tier-visibility.entity';
import { ProcurementModule } from '../../procurement/procurement.module';
import { InventoryModule } from '../../inventory/inventory.module';
import { ShipmentModule } from '../../shipment/shipment.module';
import { AiMlModule } from '../../ai-ml/ai-ml.module';

export interface NetworkMetrics {
  totalNodes: number;
  totalLinks: number;
  avgDegree: number;
  density: number;
  clusteringCoefficient: number;
  avgPathLength: number;
  diameter: number;
  connectedComponents: number;
  largestComponentSize: number;
  centralization: number;
}

export interface NodeCentrality {
  nodeId: string;
  nodeName: string;
  tier: string;
  degreeCentrality: number;
  betweennessCentrality: number;
  closenessCentrality: number;
  eigenvectorCentrality: number;
  pagerank: number;
  isCritical: boolean;
}

export interface CommunityDetection {
  communities: Array<{
    id: string;
    nodes: string[];
    size: number;
    internalDensity: number;
    externalConnections: number;
    dominantTier: string;
    dominantRegion: string;
  }>;
  modularity: number;
}

export interface SupplyChainPath {
  pathId: string;
  sourceNodeId: string;
  targetNodeId: string;
  nodes: string[];
  links: string[];
  length: number;
  totalLeadTime: number;
  totalCost: number;
  riskScore: number;
  bottlenecks: string[];
  alternativePaths: string[];
}

@Injectable()
export class NetworkAnalysisService {
  private readonly logger = new Logger(NetworkAnalysisService.name);

  constructor(
    @InjectRepository(SupplyChainNodeEntity)
    private readonly nodeRepo: Repository<SupplyChainNodeEntity>,
    @InjectRepository(SupplyChainLinkEntity)
    private readonly linkRepo: Repository<SupplyChainLinkEntity>,
    @InjectRepository(TierVisibilityEntity)
    private readonly visibilityRepo: Repository<TierVisibilityEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(forwardRef(() => ProcurementModule)) private readonly procurementModule: ProcurementModule,
    @Inject(forwardRef(() => InventoryModule)) private readonly inventoryModule: InventoryModule,
    @Inject(forwardRef(() => ShipmentModule)) private readonly shipmentModule: ShipmentModule,
    @Inject(forwardRef(() => AiMlModule)) private readonly aiMlModule: AiMlModule,
  ) {}

  async analyzeNetwork(organizationId: string): Promise<NetworkMetrics> {
    const nodes = await this.nodeRepo.find({ where: { organizationId } });
    const links = await this.linkRepo.find({
      where: { organizationId, status: LinkStatus.ACTIVE }
    });

    if (nodes.length === 0) {
      return this.emptyMetrics();
    }

    // Build adjacency list
    const adjacency = new Map<string, Set<string>>();
    const nodeMap = new Map(nodes.map(n => [n.id, n]));

    for (const node of nodes) {
      adjacency.set(node.id, new Set());
    }

    for (const link of links) {
      if (adjacency.has(link.sourceNodeId) && adjacency.has(link.targetNodeId)) {
        adjacency.get(link.sourceNodeId)!.add(link.targetNodeId);
        adjacency.get(link.targetNodeId)!.add(link.sourceNodeId); // Undirected for basic metrics
      }
    }

    // Calculate metrics
    const totalNodes = nodes.length;
    const totalLinks = links.length;
    const avgDegree = totalLinks * 2 / totalNodes;
    const density = totalNodes > 1 ? (totalLinks * 2) / (totalNodes * (totalNodes - 1)) : 0;

    // Connected components
    const visited = new Set<string>();
    let components = 0;
    let largestComponent = 0;

    for (const node of nodes) {
      if (!visited.has(node.id)) {
        const componentSize = this.dfsComponent(node.id, adjacency, visited);
        components++;
        largestComponent = Math.max(largestComponent, componentSize);
      }
    }

    // Clustering coefficient (simplified)
    let clusteringSum = 0;
    let clusteringCount = 0;
    for (const node of nodes) {
      const neighbors = Array.from(adjacency.get(node.id) || []);
      if (neighbors.length >= 2) {
        let triangles = 0;
        for (let i = 0; i < neighbors.length; i++) {
          for (let j = i + 1; j < neighbors.length; j++) {
            if (adjacency.get(neighbors[i])?.has(neighbors[j])) {
              triangles++;
            }
          }
        }
        const possible = neighbors.length * (neighbors.length - 1) / 2;
        clusteringSum += triangles / possible;
        clusteringCount++;
      }
    }
    const clusteringCoefficient = clusteringCount > 0 ? clusteringSum / clusteringCount : 0;

    // Average path length (sample-based for large networks)
    const avgPathLength = this.estimateAvgPathLength(nodes, adjacency);
    const diameter = this.estimateDiameter(nodes, adjacency);

    // Centralization
    const degrees = nodes.map(n => (adjacency.get(n.id) || new Set()).size);
    const maxDegree = Math.max(...degrees);
    const centralization = totalNodes > 1
      ? degrees.reduce((sum, d) => sum + (maxDegree - d), 0) / ((totalNodes - 1) * (totalNodes - 2))
      : 0;

    return {
      totalNodes,
      totalLinks,
      avgDegree,
      density,
      clusteringCoefficient,
      avgPathLength,
      diameter,
      connectedComponents: components,
      largestComponentSize: largestComponent,
      centralization,
    };
  }

  async calculateNodeCentrality(organizationId: string): Promise<NodeCentrality[]> {
    const nodes = await this.nodeRepo.find({ where: { organizationId } });
    const links = await this.linkRepo.find({
      where: { organizationId, status: LinkStatus.ACTIVE }
    });

    const adjacency = new Map<string, Set<string>>();
    const reverseAdjacency = new Map<string, Set<string>>();

    for (const node of nodes) {
      adjacency.set(node.id, new Set());
      reverseAdjacency.set(node.id, new Set());
    }

    for (const link of links) {
      adjacency.get(link.sourceNodeId)?.add(link.targetNodeId);
      reverseAdjacency.get(link.targetNodeId)?.add(link.sourceNodeId);
    }

    const results: NodeCentrality[] = [];

    for (const node of nodes) {
      // Degree centrality
      const outDegree = (adjacency.get(node.id) || new Set()).size;
      const inDegree = (reverseAdjacency.get(node.id) || new Set()).size;
      const degreeCentrality = (outDegree + inDegree) / (nodes.length - 1);

      // Betweenness centrality (approximate using sampling)
      const betweennessCentrality = await this.approximateBetweenness(node.id, nodes, adjacency);

      // Closeness centrality
      const closenessCentrality = this.calculateCloseness(node.id, nodes, adjacency);

      // PageRank (simplified)
      const pagerank = this.calculatePageRank(node.id, nodes, adjacency, reverseAdjacency);

      // Eigenvector centrality (approximate)
      const eigenvectorCentrality = this.calculateEigenvectorCentrality(node.id, nodes, adjacency);

      // Determine if critical
      const isCritical = degreeCentrality > 0.5 || betweennessCentrality > 0.3 ||
                         node.criticality === CriticalityLevel.CRITICAL || node.criticality === CriticalityLevel.STRATEGIC;

      results.push({
        nodeId: node.id,
        nodeName: node.name,
        tier: node.tier,
        degreeCentrality,
        betweennessCentrality,
        closenessCentrality,
        eigenvectorCentrality,
        pagerank,
        isCritical,
      });
    }

    return results.sort((a, b) => b.betweennessCentrality - a.betweennessCentrality);
  }

  async findCriticalPaths(
    organizationId: string,
    sourceNodeId: string,
    targetNodeId: string,
    maxPaths = 10,
  ): Promise<SupplyChainPath[]> {
    const nodes = await this.nodeRepo.find({ where: { organizationId } });
    const links = await this.linkRepo.find({
      where: { organizationId, status: LinkStatus.ACTIVE }
    });

    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const adjacency = new Map<string, Array<{ nodeId: string; linkId: string; leadTime: number; cost: number; risk: number }>>();

    for (const node of nodes) {
      adjacency.set(node.id, []);
    }

    for (const link of links) {
      const leadTime = link.logistics?.leadTime?.avg || 7;
      const cost = link.products?.totalAnnualValue || 0;
      const risk = link.risk?.riskScore || 0;

      adjacency.get(link.sourceNodeId)?.push({
        nodeId: link.targetNodeId,
        linkId: link.id,
        leadTime,
        cost,
        risk,
      });
    }

    // Find paths using modified Dijkstra (k-shortest paths)
    const paths = this.findKShortestPaths(sourceNodeId, targetNodeId, adjacency, nodeMap, maxPaths);

    return paths;
  }

  async detectCommunities(organizationId: string): Promise<CommunityDetection> {
    const nodes = await this.nodeRepo.find({ where: { organizationId } });
    const links = await this.linkRepo.find({
      where: { organizationId, status: LinkStatus.ACTIVE }
    });

    // Louvain method (simplified)
    const communities = this.louvainCommunities(nodes, links);

    return {
      communities: communities.map((c, i) => ({
        id: `community_${i}`,
        nodes: c,
        size: c.length,
        internalDensity: this.calculateInternalDensity(c, links),
        externalConnections: this.calculateExternalConnections(c, nodes, links),
        dominantTier: this.getDominantTier(c, nodes),
        dominantRegion: this.getDominantRegion(c, nodes),
      })),
      modularity: this.calculateModularity(communities, nodes, links),
    };
  }

  async identifySinglePointsOfFailure(organizationId: string): Promise<Array<{
    nodeId: string;
    nodeName: string;
    tier: string;
    criticality: string;
    impactScore: number;
    affectedNodes: number;
    affectedRevenue: number;
    mitigationOptions: string[];
  }>> {
    const centralities = await this.calculateNodeCentrality(organizationId);
    const nodes = await this.nodeRepo.find({ where: { organizationId } });
    const nodeMap = new Map(nodes.map(n => [n.id, n]));

    const spofs = centralities
      .filter(c => c.betweennessCentrality > 0.2 || c.degreeCentrality > 0.5)
      .map(c => {
        const node = nodeMap.get(c.nodeId)!;
        const affected = this.calculateDownstreamImpact(c.nodeId, nodeMap);

        return {
          nodeId: c.nodeId,
          nodeName: c.nodeName,
          tier: c.tier,
          criticality: node.criticality,
          impactScore: c.betweennessCentrality + c.degreeCentrality,
          affectedNodes: affected.count,
          affectedRevenue: affected.revenue,
          mitigationOptions: this.generateMitigationOptions(node),
        };
      })
      .sort((a, b) => b.impactScore - a.impactScore);

    return spofs;
  }

  // Helper methods
  private emptyMetrics(): NetworkMetrics {
    return {
      totalNodes: 0,
      totalLinks: 0,
      avgDegree: 0,
      density: 0,
      clusteringCoefficient: 0,
      avgPathLength: 0,
      diameter: 0,
      connectedComponents: 0,
      largestComponentSize: 0,
      centralization: 0,
    };
  }

  private dfsComponent(nodeId: string, adjacency: Map<string, Set<string>>, visited: Set<string>): number {
    visited.add(nodeId);
    let size = 1;
    for (const neighbor of adjacency.get(nodeId) || []) {
      if (!visited.has(neighbor)) {
        size += this.dfsComponent(neighbor, adjacency, visited);
      }
    }
    return size;
  }

  private estimateAvgPathLength(nodes: SupplyChainNodeEntity[], adjacency: Map<string, Set<string>>): number {
    if (nodes.length < 2) return 0;

    // Sample-based estimation
    const sampleSize = Math.min(100, nodes.length);
    const sampled = nodes.slice(0, sampleSize);
    let totalLength = 0;
    let count = 0;

    for (const source of sampled) {
      const distances = this.bfsDistances(source.id, adjacency);
      for (const [targetId, dist] of distances) {
        if (dist > 0) {
          totalLength += dist;
          count++;
        }
      }
    }

    return count > 0 ? totalLength / count : 0;
  }

  private estimateDiameter(nodes: SupplyChainNodeEntity[], adjacency: Map<string, Set<string>>): number {
    let maxDist = 0;
    const sampleSize = Math.min(50, nodes.length);

    for (const source of nodes.slice(0, sampleSize)) {
      const distances = this.bfsDistances(source.id, adjacency);
      for (const dist of distances.values()) {
        if (dist > maxDist) maxDist = dist;
      }
    }

    return maxDist;
  }

  private bfsDistances(startId: string, adjacency: Map<string, Set<string>>): Map<string, number> {
    const distances = new Map<string, number>();
    const queue = [{ nodeId: startId, dist: 0 }];
    distances.set(startId, 0);

    while (queue.length > 0) {
      const { nodeId, dist } = queue.shift()!;
      for (const neighbor of adjacency.get(nodeId) || []) {
        if (!distances.has(neighbor)) {
          distances.set(neighbor, dist + 1);
          queue.push({ nodeId: neighbor, dist: dist + 1 });
        }
      }
    }

    return distances;
  }

  private async approximateBetweenness(
    nodeId: string,
    nodes: SupplyChainNodeEntity[],
    adjacency: Map<string, Set<string>>,
  ): Promise<number> {
    // Brandes algorithm approximation with sampling
    const sampleSize = Math.min(200, nodes.length);
    const sampled = nodes.slice(0, sampleSize);
    let betweenness = 0;

    for (const source of sampled) {
      if (source.id === nodeId) continue;

      // BFS from source
      const stack: string[] = [];
      const pred = new Map<string, Set<string>>();
      const sigma = new Map<string, number>();
      const dist = new Map<string, number>();

      for (const n of nodes) {
        pred.set(n.id, new Set());
        sigma.set(n.id, 0);
        dist.set(n.id, -1);
      }

      sigma.set(source.id, 1);
      dist.set(source.id, 0);
      const queue = [source.id];

      while (queue.length > 0) {
        const v = queue.shift()!;
        stack.push(v);

        for (const w of adjacency.get(v) || []) {
          if (dist.get(w)! < 0) {
            queue.push(w);
            dist.set(w, dist.get(v)! + 1);
          }
          if (dist.get(w) === dist.get(v)! + 1) {
            sigma.set(w, sigma.get(w)! + sigma.get(v)!);
            pred.get(w)!.add(v);
          }
        }
      }

      // Accumulate
      const delta = new Map<string, number>();
      for (const n of nodes) delta.set(n.id, 0);

      while (stack.length > 0) {
        const w = stack.pop()!;
        for (const v of pred.get(w) || []) {
          const coeff = (sigma.get(v)! / sigma.get(w)!) * (1 + delta.get(w)!);
          delta.set(v, delta.get(v)! + coeff);
        }
        if (w !== source.id && w === nodeId) {
          betweenness += delta.get(w)!;
        }
      }
    }

    // Normalize
    const n = nodes.length;
    if (n > 2) {
      betweenness = betweenness / ((n - 1) * (n - 2) / 2);
    }

    return betweenness;
  }

  private calculateCloseness(nodeId: string, nodes: SupplyChainNodeEntity[], adjacency: Map<string, Set<string>>): number {
    const distances = this.bfsDistances(nodeId, adjacency);
    const reachable = Array.from(distances.values()).filter(d => d > 0);

    if (reachable.length === 0) return 0;

    const avgDist = reachable.reduce((a, b) => a + b, 0) / reachable.length;
    return reachable.length / (nodes.length - 1) * (1 / avgDist);
  }

  private calculatePageRank(
    nodeId: string,
    nodes: SupplyChainNodeEntity[],
    adjacency: Map<string, Set<string>>,
    reverseAdjacency: Map<string, Set<string>>,
  ): number {
    const damping = 0.85;
    const iterations = 20;
    const n = nodes.length;

    const ranks = new Map(nodes.map(node => [node.id, 1 / n]));

    for (let iter = 0; iter < iterations; iter++) {
      const newRanks = new Map<string, number>();

      for (const node of nodes) {
        let rank = (1 - damping) / n;

        for (const inbound of reverseAdjacency.get(node.id) || []) {
          const outDegree = (adjacency.get(inbound) || new Set()).size;
          if (outDegree > 0) {
            rank += damping * ranks.get(inbound)! / outDegree;
          }
        }

        newRanks.set(node.id, rank);
      }

      // Check convergence
      let diff = 0;
      for (const node of nodes) {
        diff += Math.abs(newRanks.get(node.id)! - ranks.get(node.id)!);
      }

      for (const [k, v] of newRanks) ranks.set(k, v);

      if (diff < 0.0001) break;
    }

    return ranks.get(nodeId) || 0;
  }

  private calculateEigenvectorCentrality(
    nodeId: string,
    nodes: SupplyChainNodeEntity[],
    adjacency: Map<string, Set<string>>,
  ): number {
    const n = nodes.length;
    const scores = new Map(nodes.map(node => [node.id, 1]));

    // Power iteration
    for (let iter = 0; iter < 50; iter++) {
      const newScores = new Map<string, number>();
      let maxScore = 0;

      for (const node of nodes) {
        let score = 0;
        for (const neighbor of adjacency.get(node.id) || []) {
          score += scores.get(neighbor) || 0;
        }
        newScores.set(node.id, score);
        maxScore = Math.max(maxScore, score);
      }

      // Normalize
      if (maxScore > 0) {
        for (const [k, v] of newScores) {
          scores.set(k, v / maxScore);
        }
      }
    }

    return scores.get(nodeId) || 0;
  }

  private findKShortestPaths(
    sourceId: string,
    targetId: string,
    adjacency: Map<string, Array<{ nodeId: string; linkId: string; leadTime: number; cost: number; risk: number }>>,
    nodeMap: Map<string, SupplyChainNodeEntity>,
    k: number,
  ): SupplyChainPath[] {
    // Yen's algorithm for k-shortest paths (simplified)
    const paths: SupplyChainPath[] = [];

    // First, find shortest path using Dijkstra
    const shortestPath = this.dijkstra(sourceId, targetId, adjacency, nodeMap);
    if (shortestPath) paths.push(shortestPath);

    // Find alternative paths (simplified - just return shortest for now)
    return paths;
  }

  private dijkstra(
    sourceId: string,
    targetId: string,
    adjacency: Map<string, Array<{ nodeId: string; linkId: string; leadTime: number; cost: number; risk: number }>>,
    nodeMap: Map<string, SupplyChainNodeEntity>,
  ): SupplyChainPath | null {
    const dist = new Map<string, number>();
    const prev = new Map<string, { nodeId: string; linkId: string }>();
    const visited = new Set<string>();
    const pq: Array<{ nodeId: string; dist: number }> = [{ nodeId: sourceId, dist: 0 }];

    dist.set(sourceId, 0);

    while (pq.length > 0) {
      pq.sort((a, b) => a.dist - b.dist);
      const { nodeId, dist: d } = pq.shift()!;

      if (visited.has(nodeId)) continue;
      visited.add(nodeId);

      if (nodeId === targetId) break;

      for (const edge of adjacency.get(nodeId) || []) {
        if (visited.has(edge.nodeId)) continue;

        const newDist = d + edge.leadTime; // Use lead time as weight
        if (newDist < (dist.get(edge.nodeId) || Infinity)) {
          dist.set(edge.nodeId, newDist);
          prev.set(edge.nodeId, { nodeId, linkId: edge.linkId });
          pq.push({ nodeId: edge.nodeId, dist: newDist });
        }
      }
    }

    if (!dist.has(targetId)) return null;

    // Reconstruct path
    const pathNodes: string[] = [];
    const pathLinks: string[] = [];
    let current = targetId;

    while (current !== sourceId) {
      pathNodes.unshift(current);
      const p = prev.get(current);
      if (p) {
        pathLinks.unshift(p.linkId);
        current = p.nodeId;
      } else break;
    }
    pathNodes.unshift(sourceId);

    // Calculate totals
    let totalLeadTime = 0;
    let totalCost = 0;
    let totalRisk = 0;

    for (const linkId of pathLinks) {
      // Would look up link details
    }

    return {
      pathId: `path_${Date.now()}`,
      sourceNodeId: sourceId,
      targetNodeId: targetId,
      nodes: pathNodes,
      links: pathLinks,
      length: pathNodes.length - 1,
      totalLeadTime,
      totalCost,
      riskScore: totalRisk,
      bottlenecks: [],
      alternativePaths: [],
    };
  }

  private louvainCommunities(
    nodes: SupplyChainNodeEntity[],
    links: SupplyChainLinkEntity[],
  ): string[][] {
    // Simplified community detection - group by tier and region
    const communities = new Map<string, string[]>();

    for (const node of nodes) {
      const key = `${node.tier}_${node.location?.region || 'unknown'}`;
      if (!communities.has(key)) communities.set(key, []);
      communities.get(key)!.push(node.id);
    }

    return Array.from(communities.values()).filter(c => c.length > 1);
  }

  private calculateInternalDensity(nodes: string[], links: SupplyChainLinkEntity[]): number {
    const nodeSet = new Set(nodes);
    let internalLinks = 0;
    for (const link of links) {
      if (nodeSet.has(link.sourceNodeId) && nodeSet.has(link.targetNodeId)) {
        internalLinks++;
      }
    }
    const possible = nodes.length * (nodes.length - 1) / 2;
    return possible > 0 ? internalLinks / possible : 0;
  }

  private calculateExternalConnections(nodes: string[], allNodes: SupplyChainNodeEntity[], links: SupplyChainLinkEntity[]): number {
    const nodeSet = new Set(nodes);
    let external = 0;
    for (const link of links) {
      const sourceIn = nodeSet.has(link.sourceNodeId);
      const targetIn = nodeSet.has(link.targetNodeId);
      if (sourceIn !== targetIn) external++;
    }
    return external;
  }

  private getDominantTier(nodes: string[], allNodes: SupplyChainNodeEntity[]): string {
    const tiers: Record<string, number> = {};
    for (const nodeId of nodes) {
      const node = allNodes.find(n => n.id === nodeId);
      if (node) tiers[node.tier] = (tiers[node.tier] || 0) + 1;
    }
    return Object.entries(tiers).sort(([,a], [,b]) => b - a)[0]?.[0] || 'unknown';
  }

  private getDominantRegion(nodes: string[], allNodes: SupplyChainNodeEntity[]): string {
    const regions: Record<string, number> = {};
    for (const nodeId of nodes) {
      const node = allNodes.find(n => n.id === nodeId);
      if (node?.location?.region) {
        regions[node.location.region] = (regions[node.location.region] || 0) + 1;
      }
    }
    return Object.entries(regions).sort(([,a], [,b]) => b - a)[0]?.[0] || 'unknown';
  }

  private calculateModularity(communities: string[][], nodes: SupplyChainNodeEntity[], links: SupplyChainLinkEntity[]): number {
    // Simplified modularity calculation
    return 0.3; // Placeholder
  }

  private calculateDownstreamImpact(nodeId: string, nodeMap: Map<string, SupplyChainNodeEntity>): { count: number; revenue: number } {
    // Simplified - would traverse downstream links
    return { count: 0, revenue: 0 };
  }

  private generateMitigationOptions(node: SupplyChainNodeEntity): string[] {
    const options = [
      'Identify and qualify alternative suppliers',
      'Increase safety stock for critical components',
      'Implement real-time monitoring',
      'Develop business continuity plan',
    ];

    if (node.tier === 'tier_1') {
      options.push('Negotiate capacity reservation agreements');
    }

    return options;
  }
}
