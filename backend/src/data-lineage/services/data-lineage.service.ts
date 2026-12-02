import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';

export interface DataLineageNode {
  id: string;
  entity_type: 'table' | 'view' | 'column' | 'pipeline' | 'dataset' | 'api';
  entity_id: string;
  name: string;
  organization_id: string;
  metadata: Record<string, any>;
}

export interface DataLineageEdge {
  id: string;
  source_id: string;
  target_id: string;
  relationship_type: 'flows_to' | 'derived_from' | 'references' | 'transforms';
  confidence_score: number;
  organization_id: string;
}

@Injectable()
export class DataLineageService {
  private readonly logger = new Logger(DataLineageService.name);
  private readonly nodes: Map<string, DataLineageNode[]> = new Map();
  private readonly edges: Map<string, DataLineageEdge[]> = new Map();

  constructor(
    @InjectRepository(DataLineageNode)
    private readonly nodeRepo: Repository<DataLineageNode>,
    @InjectRepository(DataLineageEdge)
    private readonly edgeRepo: Repository<DataLineageEdge>,
  ) {}

  // ============================================================
  // NODE MANAGEMENT
  // ============================================================

  async registerDataEntity(
    organizationId: string,
    data: {
      entity_type: 'table' | 'view' | 'column' | 'pipeline' | 'dataset' | 'api';
      entity_id: string;
      name: string;
      metadata?: Record<string, any>;
    },
  ): Promise<DataLineageNode> {
    const node: DataLineageNode = {
      id: `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      entity_type: data.entity_type,
      entity_id: data.entity_id,
      name: data.name,
      organization_id: organizationId,
      metadata: data.metadata || {},
    };

    const orgNodes = this.nodes.get(organizationId) || [];
    orgNodes.push(node);
    this.nodes.set(organizationId, orgNodes);

    this.logger.log(`Registered data entity: ${data.name} (${data.entity_type})`);
    return node;
  }

  async listEntities(
    organizationId: string,
    options: {
      entityType?: string;
      search?: string;
      limit?: number;
    } = {},
  ): Promise<DataLineageNode[]> {
    const all = this.nodes.get(organizationId) || [];
    let filtered = all;

    if (options.entityType) {
      filtered = filtered.filter((n) => n.entity_type === options.entityType);
    }
    if (options.search) {
      const term = options.search.toLowerCase();
      filtered = filtered.filter((n) => n.name.toLowerCase().includes(term));
    }

    return filtered.slice(0, options.limit || 100);
  }

  async getEntity(entityId: string, organizationId: string): Promise<DataLineageNode | null> {
    const all = this.nodes.get(organizationId) || [];
    return all.find((n) => n.id === entityId) || null;
  }

  // ============================================================
  // EDGE / RELATIONSHIP MANAGEMENT
  // ============================================================

  async createDataFlow(
    organizationId: string,
    data: {
      source_id: string;
      target_id: string;
      relationship_type: 'flows_to' | 'derived_from' | 'references' | 'transforms';
      confidence_score?: number;
    },
  ): Promise<DataLineageEdge> {
    const edge: DataLineageEdge = {
      id: `edge_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      source_id: data.source_id,
      target_id: data.target_id,
      relationship_type: data.relationship_type,
      confidence_score: data.confidence_score ?? 1.0,
      organization_id: organizationId,
    };

    const orgEdges = this.edges.get(organizationId) || [];
    orgEdges.push(edge);
    this.edges.set(organizationId, orgEdges);

    this.logger.log(`Created data flow: ${data.source_id} -> ${data.target_id}`);
    return edge;
  }

  async listFlows(
    organizationId: string,
    options: {
      sourceId?: string;
      targetId?: string;
      relationshipType?: string;
    } = {},
  ): Promise<DataLineageEdge[]> {
    const all = this.edges.get(organizationId) || [];
    let filtered = all;

    if (options.sourceId) {
      filtered = filtered.filter((e) => e.source_id === options.sourceId);
    }
    if (options.targetId) {
      filtered = filtered.filter((e) => e.target_id === options.targetId);
    }
    if (options.relationshipType) {
      filtered = filtered.filter((e) => e.relationship_type === options.relationshipType);
    }

    return filtered;
  }

  // ============================================================
  // LINEAGE GRAPH QUERY
  // ============================================================

  async getLineageGraph(
    organizationId: string,
    rootEntityId: string,
    depth: number = 3,
  ): Promise<{
    nodes: DataLineageNode[];
    edges: DataLineageEdge[];
    depth: number;
  }> {
    const orgNodes = this.nodes.get(organizationId) || [];
    const orgEdges = this.edges.get(organizationId) || [];

    const visited = new Set<string>();
    const queue: Array<{ id: string; level: number }> = [{ id: rootEntityId, level: 0 }];
    visited.add(rootEntityId);

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current.level >= depth) continue;

      const flows = orgEdges.filter((e) => e.source_id === current.id);
      for (const flow of flows) {
        if (!visited.has(flow.target_id)) {
          visited.add(flow.target_id);
          queue.push({ id: flow.target_id, level: current.level + 1 });
        }
      }

      const references = orgEdges.filter((e) => e.target_id === current.id);
      for (const ref of references) {
        if (!visited.has(ref.source_id)) {
          visited.add(ref.source_id);
          queue.push({ id: ref.source_id, level: current.level + 1 });
        }
      }
    }

    const subgraphNodes = orgNodes.filter((n) => visited.has(n.id));
    const subgraphEdges = orgEdges.filter((e) => visited.has(e.source_id) && visited.has(e.target_id));

    return {
      nodes: subgraphNodes,
      edges: subgraphEdges,
      depth,
    };
  }

  async getUpstreamDependencies(
    organizationId: string,
    entityId: string,
  ): Promise<{ nodes: DataLineageNode[]; edges: DataLineageEdge[] }> {
    const orgNodes = this.nodes.get(organizationId) || [];
    const orgEdges = this.edges.get(organizationId) || [];

    const upstream = new Set<string>();
    const queue: string[] = [entityId];

    while (queue.length > 0) {
      const current = queue.shift()!;
      const references = orgEdges.filter((e) => e.target_id === current);
      for (const ref of references) {
        if (!upstream.has(ref.source_id)) {
          upstream.add(ref.source_id);
          queue.push(ref.source_id);
        }
      }
    }

    return {
      nodes: orgNodes.filter((n) => upstream.has(n.id)),
      edges: orgEdges.filter((e) => upstream.has(e.source_id) && upstream.has(e.target_id)),
    };
  }

  async getDownstreamImpact(
    organizationId: string,
    entityId: string,
  ): Promise<{ nodes: DataLineageNode[]; edges: DataLineageEdge[] }> {
    const orgNodes = this.nodes.get(organizationId) || [];
    const orgEdges = this.edges.get(organizationId) || [];

    const downstream = new Set<string>();
    const queue: string[] = [entityId];

    while (queue.length > 0) {
      const current = queue.shift()!;
      const flows = orgEdges.filter((e) => e.source_id === current);
      for (const flow of flows) {
        if (!downstream.has(flow.target_id)) {
          downstream.add(flow.target_id);
          queue.push(flow.target_id);
        }
      }
    }

    return {
      nodes: orgNodes.filter((n) => downstream.has(n.id)),
      edges: orgEdges.filter((e) => downstream.has(e.source_id) && downstream.has(e.target_id)),
    };
  }

  // ============================================================
  // IMPACT ANALYSIS
  // ============================================================

  async analyzeImpact(
    organizationId: string,
    entityId: string,
  ): Promise<{
    entity: DataLineageNode | null;
    downstream: DataLineageNode[];
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
    affectedEntities: number;
    recommendedActions: string[];
  }> {
    const entity = await this.getEntity(entityId, organizationId);
    const downstream = await this.getDownstreamImpact(organizationId, entityId);

    const affectedCount = downstream.nodes.length;
    let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';

    if (affectedCount > 50) riskLevel = 'critical';
    else if (affectedCount > 20) riskLevel = 'high';
    else if (affectedCount > 5) riskLevel = 'medium';

    const recommendedActions = this.generateImpactRecommendations(riskLevel, affectedCount);

    return {
      entity,
      downstream: downstream.nodes,
      riskLevel,
      affectedEntities: affectedCount,
      recommendedActions,
    };
  }

  private generateImpactRecommendations(
    riskLevel: string,
    affectedCount: number,
  ): string[] {
    const actions: string[] = [];

    if (riskLevel === 'critical') {
      actions.push('Schedule maintenance window for changes');
      actions.push('Notify all downstream system owners');
      actions.push('Create rollback plan before changes');
    }
    if (riskLevel === 'high') {
      actions.push('Coordinate with dependent teams');
      actions.push('Test changes in staging environment');
    }
    if (riskLevel === 'medium') {
      actions.push('Document change impact assessment');
      actions.push('Monitor downstream systems after deployment');
    }
    if (affectedCount === 0) {
      actions.push('No downstream dependencies detected - safe to modify');
    }

    return actions;
  }

  // ============================================================
  // METRICS
  // ============================================================

  async getLineageMetrics(organizationId: string): Promise<{
    totalEntities: number;
    totalFlows: number;
    entityTypes: Record<string, number>;
    relationshipTypes: Record<string, number>;
    orphanedEntities: number;
  }> {
    const orgNodes = this.nodes.get(organizationId) || [];
    const orgEdges = this.edges.get(organizationId) || [];

    const entityTypes: Record<string, number> = {};
    for (const node of orgNodes) {
      entityTypes[node.entity_type] = (entityTypes[node.entity_type] || 0) + 1;
    }

    const relationshipTypes: Record<string, number> = {};
    for (const edge of orgEdges) {
      relationshipTypes[edge.relationship_type] = (relationshipTypes[edge.relationship_type] || 0) + 1;
    }

    const connectedIds = new Set<string>();
    for (const edge of orgEdges) {
      connectedIds.add(edge.source_id);
      connectedIds.add(edge.target_id);
    }

    const orphanedEntities = orgNodes.filter((n) => !connectedIds.has(n.id)).length;

    return {
      totalEntities: orgNodes.length,
      totalFlows: orgEdges.length,
      entityTypes,
      relationshipTypes,
      orphanedEntities,
    };
  }
}