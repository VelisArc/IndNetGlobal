import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, DataSource } from 'typeorm';
import {
  SupplyChainNode,
  SupplyChainNodeType,
  NodeRiskLevel,
  RelationshipType,
  MappingStatus,
} from './entities/supply-chain-mapping.entity';
import { SupplyChainRelationship } from './entities/supply-chain-mapping.entity';
import { SupplyChainRiskAssessment } from './entities/supply-chain-mapping.entity';
import {
  requireFields,
  requireString,
  requireNumber,
  requireEnum,
  requireBoolean,
  parsePagination,
} from '../utils/validation.util';
import { AuditService } from '../audit/audit.service';

interface Actor {
  id: string;
  organization_id: string;
}

interface NodeRow {
  id: string;
  node_name: string;
  node_type: SupplyChainNodeType;
  tier_level: number;
  parent_node_id: string | null;
  risk_level: NodeRiskLevel;
  risk_score: number;
  status: MappingStatus;
  annual_spend_usd: number | null;
  country_code: string | null;
  categories_supplied: string[] | null;
}

interface RelRow {
  id: string;
  parent_node_id: string;
  child_node_id: string;
  relationship_type: RelationshipType;
  status: MappingStatus;
}

@Injectable()
export class SupplyChainMappingService {
  private readonly logger = new Logger(SupplyChainMappingService.name);

  constructor(
    @InjectRepository(SupplyChainNode)
    private readonly nodeRepo: Repository<SupplyChainNode>,
    @InjectRepository(SupplyChainRelationship)
    private readonly relRepo: Repository<SupplyChainRelationship>,
    @InjectRepository(SupplyChainRiskAssessment)
    private readonly riskRepo: Repository<SupplyChainRiskAssessment>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  // ========================================================================
  // Nodes
  // ========================================================================

  async listNodes(
    orgId: string,
    filters: {
      node_type?: string;
      tier_level?: number;
      risk_level?: string;
      status?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.node_type) where.node_type = filters.node_type;
    if (filters.tier_level !== undefined) where.tier_level = filters.tier_level;
    if (filters.risk_level) where.risk_level = filters.risk_level;
    if (filters.status) where.status = filters.status;

    const { page, limit, skip, take } = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 50, maxLimit: 200 },
    );

    const [nodes, total] = await this.nodeRepo.findAndCount({
      where,
      order: { tier_level: 'ASC', node_name: 'ASC' },
      skip,
      take,
    });

    return {
      data: nodes.map((n) => this.serializeNode(n)),
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / take), 1),
    };
  }

  async createNode(actor: Actor, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['node_name', 'node_type', 'tier_level']);

    const nodeName = requireString(body.node_name, 'node_name', {
      min: 2,
      max: 150,
    });
    const nodeType = requireEnum(
      body.node_type,
      'node_type',
      Object.values(SupplyChainNodeType),
    );
    const tierLevel = requireNumber(body.tier_level, 'tier_level', {
      min: 0,
      max: 10,
    });
    const riskLevel = requireEnum(
      body.risk_level || NodeRiskLevel.UNKNOWN,
      'risk_level',
      Object.values(NodeRiskLevel),
    );
    const status = requireEnum(
      body.status || MappingStatus.DRAFT,
      'status',
      Object.values(MappingStatus),
    );

    let parentNodeId: string | null = null;
    if (body.parent_node_id) {
      const parent = await this.nodeRepo.findOne({
        where: { id: body.parent_node_id, organization_id: orgId },
      });
      if (!parent) {
        throw new BadRequestException('Parent node not found');
      }
      // Enforce tier consistency: child tier must be parent tier + 1
      if (tierLevel !== (parent.tier_level || 0) + 1) {
        throw new BadRequestException(
          `Child tier_level must be ${(parent.tier_level || 0) + 1} for parent tier ${parent.tier_level}`,
        );
      }
      parentNodeId = parent.id;
    } else if (tierLevel !== 0) {
      throw new BadRequestException(
        'A non-root node (tier > 0) must specify a parent_node_id',
      );
    }

    const existing = await this.nodeRepo.findOne({
      where: {
        organization_id: orgId,
        node_name: nodeName,
        parent_node_id: parentNodeId,
      },
    });
    if (existing) {
      throw new ConflictException(
        `A node named "${nodeName}" already exists under this parent`,
      );
    }

    const node = this.nodeRepo.create({
      organization_id: orgId,
      node_name: nodeName,
      node_type: nodeType,
      tier_level: tierLevel,
      legal_entity_name: requireString(body.legal_entity_name, 'legal_entity_name') || null,
      tax_id: requireString(body.tax_id, 'tax_id') || null,
      registration_number: requireString(body.registration_number, 'registration_number') || null,
      address: body.address || null,
      country_code: requireString(body.country_code, 'country_code') || null,
      state_code: requireString(body.state_code, 'state_code') || null,
      city: requireString(body.city, 'city') || null,
      contact_person: requireString(body.contact_person, 'contact_person') || null,
      contact_email: requireString(body.contact_email, 'contact_email') || null,
      contact_phone: requireString(body.contact_phone, 'contact_phone') || null,
      categories_supplied: Array.isArray(body.categories_supplied)
        ? body.categories_supplied
        : null,
      annual_spend_usd: requireNumber(body.annual_spend_usd, 'annual_spend_usd', { min: 0 }) || null,
      risk_level: riskLevel,
      risk_score: requireNumber(body.risk_score, 'risk_score', { min: 0, max: 100 }) || 0,
      risk_factors: body.risk_factors || null,
      status,
      parent_node_id: parentNodeId,
      created_by: actor.id || null,
    });
    const saved = await this.nodeRepo.save(node);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'supply_chain.node_created',
      resource_type: 'supply_chain_node',
      resource_id: saved.id,
      metadata: {
        node_name: saved.node_name,
        node_type: saved.node_type,
        tier_level: saved.tier_level,
        risk_level: saved.risk_level,
      },
    });

    return this.serializeNode(saved);
  }

  async getNode(orgId: string, id: string) {
    const node = await this.nodeRepo.findOne({ where: { id, organization_id: orgId } });
    if (!node) throw new NotFoundException('Supply chain node not found');

    const children = await this.nodeRepo.find({
      where: { organization_id: orgId, parent_node_id: id },
      order: { node_name: 'ASC' },
    });
    const relationships = await this.relRepo.find({
      where: { organization_id: orgId, parent_node_id: id },
      order: { created_at: 'DESC' },
    });
    const latestRisk = await this.riskRepo.findOne({
      where: { organization_id: orgId, node_id: id },
      order: { assessment_date: 'DESC' },
    });

    return {
      ...this.serializeNode(node),
      children: children.map((c) => this.serializeNode(c)),
      relationships: relationships.map((r) => this.serializeRelationship(r)),
      latest_risk_assessment: latestRisk
        ? {
            id: latestRisk.id,
            risk_level: latestRisk.risk_level,
            risk_score: latestRisk.risk_score,
            risk_factors: latestRisk.risk_factors,
            assessment_notes: latestRisk.assessment_notes,
            assessment_date: latestRisk.assessment_date,
            next_assessment_due: latestRisk.next_assessment_due,
          }
        : null,
    };
  }

  async updateNode(orgId: string, id: string, body: any) {
    const node = await this.nodeRepo.findOne({ where: { id, organization_id: orgId } });
    if (!node) throw new NotFoundException('Supply chain node not found');

    if (body.node_name !== undefined) {
      node.node_name = requireString(body.node_name, 'node_name', { min: 2, max: 150 });
    }
    if (body.node_type !== undefined) {
      node.node_type = requireEnum(
        body.node_type,
        'node_type',
        Object.values(SupplyChainNodeType),
      );
    }
    if (body.tier_level !== undefined) {
      node.tier_level = requireNumber(body.tier_level, 'tier_level', { min: 0, max: 10 });
    }
    if (body.risk_level !== undefined) {
      node.risk_level = requireEnum(
        body.risk_level,
        'risk_level',
        Object.values(NodeRiskLevel),
      );
    }
    if (body.risk_score !== undefined) {
      node.risk_score = requireNumber(body.risk_score, 'risk_score', {
        min: 0,
        max: 100,
      });
    }
    if (body.status !== undefined) {
      node.status = requireEnum(
        body.status,
        'status',
        Object.values(MappingStatus),
      );
    }
    if (body.legal_entity_name !== undefined)
      node.legal_entity_name = requireString(body.legal_entity_name, 'legal_entity_name') || null;
    if (body.tax_id !== undefined)
      node.tax_id = requireString(body.tax_id, 'tax_id') || null;
    if (body.country_code !== undefined)
      node.country_code = requireString(body.country_code, 'country_code') || null;
    if (body.state_code !== undefined)
      node.state_code = requireString(body.state_code, 'state_code') || null;
    if (body.city !== undefined) node.city = requireString(body.city, 'city') || null;
    if (body.contact_person !== undefined)
      node.contact_person = requireString(body.contact_person, 'contact_person') || null;
    if (body.contact_email !== undefined)
      node.contact_email = requireString(body.contact_email, 'contact_email') || null;
    if (body.contact_phone !== undefined)
      node.contact_phone = requireString(body.contact_phone, 'contact_phone') || null;
    if (body.categories_supplied !== undefined)
      node.categories_supplied = Array.isArray(body.categories_supplied)
        ? body.categories_supplied
        : null;
    if (body.annual_spend_usd !== undefined)
      node.annual_spend_usd =
        requireNumber(body.annual_spend_usd, 'annual_spend_usd', { min: 0 }) || null;
    if (body.address !== undefined) node.address = body.address || null;
    if (body.risk_factors !== undefined) node.risk_factors = body.risk_factors || null;

    const saved = await this.nodeRepo.save(node);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: undefined,
      action: 'supply_chain.node_updated',
      resource_type: 'supply_chain_node',
      resource_id: saved.id,
      metadata: { node_name: saved.node_name, risk_level: saved.risk_level },
    });

    return this.serializeNode(saved);
  }

  async assessRisk(actor: Actor, nodeId: string, body: any) {
    const orgId = actor.organization_id;
    const node = await this.nodeRepo.findOne({
      where: { id: nodeId, organization_id: orgId },
    });
    if (!node) throw new NotFoundException('Supply chain node not found');

    const riskLevel = requireEnum(
      body.risk_level,
      'risk_level',
      Object.values(NodeRiskLevel),
    );
    const riskScore = requireNumber(body.risk_score, 'risk_score', {
      min: 0,
      max: 100,
    });

    // Sync node risk fields
    node.risk_level = riskLevel;
    node.risk_score = riskScore;
    node.risk_factors = body.risk_factors || null;
    await this.nodeRepo.save(node);

    const assessment = this.riskRepo.create({
      organization_id: orgId,
      node_id: nodeId,
      risk_level: riskLevel,
      risk_score: riskScore,
      risk_factors: body.risk_factors || null,
      assessment_notes: requireString(body.assessment_notes, 'assessment_notes') || null,
      assessed_by: actor.id || null,
      assessment_date: body.assessment_date
        ? new Date(body.assessment_date)
        : new Date(),
      next_assessment_due: body.next_assessment_due
        ? new Date(body.next_assessment_due)
        : null,
    });
    const saved = await this.riskRepo.save(assessment);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'supply_chain.risk_assessed',
      resource_type: 'supply_chain_node',
      resource_id: nodeId,
      metadata: { risk_level: riskLevel, risk_score: riskScore, assessment_date: assessment.assessment_date },
    });

    return {
      id: saved.id,
      node_id: saved.node_id,
      risk_level: saved.risk_level,
      risk_score: saved.risk_score,
      risk_factors: saved.risk_factors,
      assessment_date: saved.assessment_date,
      next_assessment_due: saved.next_assessment_due,
    };
  }

  // ========================================================================
  // Relationships
  // ========================================================================

  async listRelationships(
    orgId: string,
    filters: {
      parent_node_id?: string;
      child_node_id?: string;
      relationship_type?: string;
    } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.parent_node_id) where.parent_node_id = filters.parent_node_id;
    if (filters.child_node_id) where.child_node_id = filters.child_node_id;
    if (filters.relationship_type) where.relationship_type = filters.relationship_type;

    const rels = await this.relRepo.find({
      where,
      order: { created_at: 'DESC' },
    });
    return rels.map((r) => this.serializeRelationship(r));
  }

  async createRelationship(actor: Actor, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['parent_node_id', 'child_node_id', 'relationship_type']);

    const relationshipType = requireEnum(
      body.relationship_type,
      'relationship_type',
      Object.values(RelationshipType),
    );

    const parent = await this.nodeRepo.findOne({
      where: { id: body.parent_node_id, organization_id: orgId },
    });
    const child = await this.nodeRepo.findOne({
      where: { id: body.child_node_id, organization_id: orgId },
    });
    if (!parent || !child) {
      throw new BadRequestException('Parent or child node not found');
    }
    if (parent.id === child.id) {
      throw new BadRequestException('A node cannot relate to itself');
    }

    // Prevent cycles: child tier must be greater than parent tier
    if (child.tier_level <= parent.tier_level) {
      throw new BadRequestException(
        'Child tier_level must be greater than parent tier_level (prevents cycles)',
      );
    }

    const existing = await this.relRepo.findOne({
      where: {
        organization_id: orgId,
        parent_node_id: body.parent_node_id,
        child_node_id: body.child_node_id,
        relationship_type: relationshipType,
      },
    });
    if (existing) {
      throw new ConflictException('This relationship already exists');
    }

    const rel = this.relRepo.create({
      organization_id: orgId,
      parent_node_id: body.parent_node_id,
      child_node_id: body.child_node_id,
      relationship_type: relationshipType,
      contract_id: requireString(body.contract_id, 'contract_id') || null,
      contract_start_date: body.contract_start_date
        ? new Date(body.contract_start_date)
        : null,
      contract_end_date: body.contract_end_date
        ? new Date(body.contract_end_date)
        : null,
      contracted_value_usd: requireNumber(body.contracted_value_usd, 'contracted_value_usd', { min: 0 }) || null,
      lead_time_days: requireNumber(body.lead_time_days, 'lead_time_days', { min: 0 }) || null,
      moq: requireString(body.moq, 'moq') || null,
      payment_terms: body.payment_terms || null,
      status: MappingStatus.ACTIVE,
      created_by: actor.id || null,
    });
    const saved = await this.relRepo.save(rel);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'supply_chain.relationship_created',
      resource_type: 'supply_chain_relationship',
      resource_id: saved.id,
      metadata: {
        parent_node_id: saved.parent_node_id,
        child_node_id: saved.child_node_id,
        relationship_type: saved.relationship_type,
      },
    });

    return this.serializeRelationship(saved);
  }

  async updateRelationship(orgId: string, id: string, body: any) {
    const rel = await this.relRepo.findOne({ where: { id, organization_id: orgId } });
    if (!rel) throw new NotFoundException('Relationship not found');

    if (body.relationship_type !== undefined) {
      rel.relationship_type = requireEnum(
        body.relationship_type,
        'relationship_type',
        Object.values(RelationshipType),
      );
    }
    if (body.status !== undefined) {
      rel.status = requireEnum(body.status, 'status', Object.values(MappingStatus));
    }
    if (body.contract_id !== undefined)
      rel.contract_id = requireString(body.contract_id, 'contract_id') || null;
    if (body.contract_start_date !== undefined)
      rel.contract_start_date = body.contract_start_date
        ? new Date(body.contract_start_date)
        : null;
    if (body.contract_end_date !== undefined)
      rel.contract_end_date = body.contract_end_date
        ? new Date(body.contract_end_date)
        : null;
    if (body.contracted_value_usd !== undefined)
      rel.contracted_value_usd =
        requireNumber(body.contracted_value_usd, 'contracted_value_usd', { min: 0 }) || null;
    if (body.lead_time_days !== undefined)
      rel.lead_time_days = requireNumber(body.lead_time_days, 'lead_time_days', { min: 0 }) || null;
    if (body.moq !== undefined) rel.moq = requireString(body.moq, 'moq') || null;
    if (body.payment_terms !== undefined) rel.payment_terms = body.payment_terms || null;

    const saved = await this.relRepo.save(rel);
    return this.serializeRelationship(saved);
  }

  // ========================================================================
  // Tier Graph
  // ========================================================================

  async getTierGraph(
    orgId: string,
    options: { root_node_id?: string; max_depth?: number } = {},
  ) {
    const maxDepth = options.max_depth !== undefined
      ? requireNumber(options.max_depth, 'max_depth', { min: 1, max: 20 })
      : 10;

    // Fetch all active nodes and relationships for the org
    const nodes = await this.nodeRepo.find({
      where: { organization_id: orgId, status: MappingStatus.ACTIVE },
      order: { tier_level: 'ASC' },
    });
    const rels = await this.relRepo.find({
      where: { organization_id: orgId, status: MappingStatus.ACTIVE },
    });

    const nodeMap = new Map<string, NodeRow>();
    for (const n of nodes) {
      nodeMap.set(n.id, {
        id: n.id,
        node_name: n.node_name,
        node_type: n.node_type,
        tier_level: n.tier_level,
        parent_node_id: n.parent_node_id,
        risk_level: n.risk_level,
        risk_score: n.risk_score,
        status: n.status,
        annual_spend_usd: n.annual_spend_usd,
        country_code: n.country_code,
        categories_supplied: n.categories_supplied,
      });
    }

    const relList: RelRow[] = rels.map((r) => ({
      id: r.id,
      parent_node_id: r.parent_node_id,
      child_node_id: r.child_node_id,
      relationship_type: r.relationship_type,
      status: r.status,
    }));

    // Build adjacency (parent -> children)
    const childrenMap = new Map<string, string[]>();
    for (const r of relList) {
      const arr = childrenMap.get(r.parent_node_id) || [];
      arr.push(r.child_node_id);
      childrenMap.set(r.parent_node_id, arr);
    }

    // Determine root nodes
    const childIds = new Set(relList.map((r) => r.child_node_id));
    let rootNodes: NodeRow[] = Array.from(nodeMap.values()).filter((n) => !childIds.has(n.id));
    if (options.root_node_id) {
      const root = nodeMap.get(options.root_node_id);
      if (!root) throw new NotFoundException('Root node not found');
      rootNodes = [root];
    }

    // Build tree up to max_depth via BFS
    const buildTree = (startNode: NodeRow, depth: number) => {
      const node: any = {
        id: startNode.id,
        node_name: startNode.node_name,
        node_type: startNode.node_type,
        tier_level: startNode.tier_level,
        risk_level: startNode.risk_level,
        risk_score: startNode.risk_score,
        country_code: startNode.country_code,
        annual_spend_usd: startNode.annual_spend_usd,
        children: [],
      };
      if (depth >= maxDepth) return node;
      const childIds = childrenMap.get(startNode.id) || [];
      for (const cid of childIds) {
        const child = nodeMap.get(cid);
        if (child) {
          node.children.push(buildTree(child, depth + 1));
        }
      }
      return node;
    };

    const trees = rootNodes.map((n) => buildTree(n, 0));

    // Compute statistics
    const totalNodes = nodes.length;
    const totalRelationships = relList.length;
    const byTier: Record<number, number> = {};
    const byRisk: Record<string, number> = {};
    const byType: Record<string, number> = {};
    for (const n of nodes) {
      byTier[n.tier_level] = (byTier[n.tier_level] || 0) + 1;
      byRisk[n.risk_level] = (byRisk[n.risk_level] || 0) + 1;
      byType[n.node_type] = (byType[n.node_type] || 0) + 1;
    }
    const maxTier = Math.max(...nodes.map((n) => n.tier_level), 0);

    return {
      max_depth: maxDepth,
      total_nodes: totalNodes,
      total_relationships: totalRelationships,
      max_tier: maxTier,
      by_tier: byTier,
      by_risk: byRisk,
      by_type: byType,
      trees,
      generated_at: new Date(),
    };
  }

  // ========================================================================
  // Risk Summary
  // ========================================================================

  async getRiskSummary(orgId: string) {
    const nodes = await this.nodeRepo.find({
      where: { organization_id: orgId },
      select: ['id', 'tier_level', 'risk_level', 'risk_score', 'node_type', 'annual_spend_usd'],
    });

    const totalSpend = nodes.reduce(
      (sum, n) => sum + Number(n.annual_spend_usd || 0),
      0,
    );
    const byTierRisk: Record<string, Record<string, number>> = {};
    const riskByTier: Record<number, { low: number; medium: number; high: number; critical: number }> = {};
    let highRiskSpend = 0;
    let criticalRiskSpend = 0;

    for (const n of nodes) {
      const tierKey = `tier_${n.tier_level}`;
      if (!byTierRisk[tierKey]) {
        byTierRisk[tierKey] = { low: 0, medium: 0, high: 0, critical: 0 };
      }
      byTierRisk[tierKey][n.risk_level] = (byTierRisk[tierKey][n.risk_level] || 0) + 1;

      if (!riskByTier[n.tier_level]) {
        riskByTier[n.tier_level] = { low: 0, medium: 0, high: 0, critical: 0 };
      }
      riskByTier[n.tier_level][n.risk_level] =
        (riskByTier[n.tier_level][n.risk_level] || 0) + 1;

      const spend = Number(n.annual_spend_usd || 0);
      if (n.risk_level === NodeRiskLevel.HIGH) highRiskSpend += spend;
      if (n.risk_level === NodeRiskLevel.CRITICAL) criticalRiskSpend += spend;
    }

    const riskCounts: Record<string, number> = {};
    for (const n of nodes) {
      riskCounts[n.risk_level] = (riskCounts[n.risk_level] || 0) + 1;
    }

    const totalNodes = nodes.length;
    const criticalCount = riskCounts[NodeRiskLevel.CRITICAL] || 0;
    const highCount = riskCounts[NodeRiskLevel.HIGH] || 0;

    return {
      total_nodes: totalNodes,
      total_annual_spend_usd: Math.round(totalSpend * 100) / 100,
      risk_distribution: riskCounts,
      high_risk_nodes: highCount,
      critical_risk_nodes: criticalCount,
      high_risk_spend_usd: Math.round(highRiskSpend * 100) / 100,
      critical_risk_spend_usd: Math.round(criticalRiskSpend * 100) / 100,
      by_tier_risk: byTierRisk,
      risk_by_tier: riskByTier,
      generated_at: new Date(),
    };
  }

  // ========================================================================
  // Heatmap (tier x risk)
  // ========================================================================

  async getHeatmap(orgId: string) {
    const nodes = await this.nodeRepo.find({
      where: { organization_id: orgId },
      select: ['tier_level', 'risk_level', 'risk_score', 'annual_spend_usd'],
    });

    const tiers = [...new Set(nodes.map((n) => n.tier_level))].sort((a, b) => a - b);
    const riskLevels = [
      NodeRiskLevel.CRITICAL,
      NodeRiskLevel.HIGH,
      NodeRiskLevel.MEDIUM,
      NodeRiskLevel.LOW,
      NodeRiskLevel.UNKNOWN,
    ];

    const matrix: Array<{
      tier: number;
      risk_level: string;
      node_count: number;
      total_spend_usd: number;
      avg_risk_score: number;
    }> = [];

    for (const tier of tiers) {
      for (const risk of riskLevels) {
        const tierNodes = nodes.filter((n) => n.tier_level === tier && n.risk_level === risk);
        if (tierNodes.length === 0) continue;
        const totalSpend = tierNodes.reduce(
          (sum, n) => sum + Number(n.annual_spend_usd || 0),
          0,
        );
        const avgScore =
          tierNodes.reduce((sum, n) => sum + n.risk_score, 0) / tierNodes.length;
        matrix.push({
          tier,
          risk_level: risk,
          node_count: tierNodes.length,
          total_spend_usd: Math.round(totalSpend * 100) / 100,
          avg_risk_score: Math.round(avgScore * 100) / 100,
        });
      }
    }

    return { tiers, risk_levels: riskLevels, matrix, generated_at: new Date() };
  }

  // ========================================================================
  // Critical Path (nodes with highest risk * spend across tiers)
  // ========================================================================

  async getCriticalPath(orgId: string) {
    const nodes = await this.nodeRepo.find({
      where: { organization_id: orgId },
      select: ['id', 'node_name', 'node_type', 'tier_level', 'risk_level', 'risk_score', 'annual_spend_usd', 'parent_node_id'],
    });

    const riskWeight: Record<string, number> = {
      critical: 5,
      high: 4,
      medium: 3,
      low: 2,
      unknown: 1,
    };

    const scored = nodes.map((n) => {
      const spend = Number(n.annual_spend_usd || 0);
      const weight = riskWeight[n.risk_level] || 1;
      // Criticality score combines risk weight and spend exposure
      const criticality = Math.round((weight / 5) * 100 * (spend > 0 ? Math.min(1, Math.log10(spend + 1) / 6) : 0.1));
      return {
        id: n.id,
        node_name: n.node_name,
        node_type: n.node_type,
        tier_level: n.tier_level,
        risk_level: n.risk_level,
        risk_score: n.risk_score,
        annual_spend_usd: spend,
        criticality_score: criticality,
        parent_node_id: n.parent_node_id,
      };
    });

    scored.sort((a, b) => b.criticality_score - a.criticality_score);

    const top = scored.slice(0, 20);
    const criticalSpend = top.reduce((sum, n) => sum + n.annual_spend_usd, 0);

    return {
      critical_nodes: top,
      total_critical_nodes: top.filter((n) => n.criticality_score >= 70).length,
      critical_spend_usd: Math.round(criticalSpend * 100) / 100,
      generated_at: new Date(),
    };
  }

  // ========================================================================
  // Serializers
  // ========================================================================

  private serializeNode(n: SupplyChainNode) {
    return {
      id: n.id,
      node_name: n.node_name,
      node_type: n.node_type,
      tier_level: n.tier_level,
      legal_entity_name: n.legal_entity_name,
      tax_id: n.tax_id,
      registration_number: n.registration_number,
      address: n.address,
      country_code: n.country_code,
      state_code: n.state_code,
      city: n.city,
      contact_person: n.contact_person,
      contact_email: n.contact_email,
      contact_phone: n.contact_phone,
      categories_supplied: n.categories_supplied,
      annual_spend_usd: n.annual_spend_usd ? Number(n.annual_spend_usd) : null,
      risk_level: n.risk_level,
      risk_score: n.risk_score,
      risk_factors: n.risk_factors,
      status: n.status,
      parent_node_id: n.parent_node_id,
      created_by: n.created_by,
      updated_by: n.updated_by,
      created_at: n.created_at,
      updated_at: n.updated_at,
    };
  }

  private serializeRelationship(r: SupplyChainRelationship) {
    return {
      id: r.id,
      parent_node_id: r.parent_node_id,
      child_node_id: r.child_node_id,
      relationship_type: r.relationship_type,
      contract_id: r.contract_id,
      contract_start_date: r.contract_start_date,
      contract_end_date: r.contract_end_date,
      contracted_value_usd: r.contracted_value_usd ? Number(r.contracted_value_usd) : null,
      lead_time_days: r.lead_time_days,
      moq: r.moq,
      payment_terms: r.payment_terms,
      status: r.status,
      created_by: r.created_by,
      created_at: r.created_at,
      updated_at: r.updated_at,
    };
  }
}
