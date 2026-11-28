import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import {
  SupplyChainNode,
  SupplyChainTier,
  NodeType,
  RelationshipType,
  RiskLevel,
  VisibilityLevel,
  AlertType,
  DataSourceType,
  SupplyChainLink,
  SupplyChainEvent,
  SupplyChainMap,
  RiskAssessment,
  ScenarioPlan,
  MultiTierKPI,
} from '../entities/multi-tier-visibility.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/services/notification.service';

interface NodeFilters {
  organizationId: string;
  tier?: SupplyChainTier;
  nodeType?: NodeType;
  riskLevel?: RiskLevel;
  visibilityLevel?: VisibilityLevel;
  search?: string;
  parentNodeId?: string;
}

@Injectable()
export class MultiTierVisibilityService {
  private readonly logger = new Logger(MultiTierVisibilityService.name);

  constructor(
    @InjectRepository(SupplyChainNode)
    private readonly nodeRepo: Repository<SupplyChainNode>,
    @InjectRepository(SupplyChainLink)
    private readonly linkRepo: Repository<SupplyChainLink>,
    @InjectRepository(SupplyChainEvent)
    private readonly eventRepo: Repository<SupplyChainEvent>,
    @InjectRepository(SupplyChainMap)
    private readonly mapRepo: Repository<SupplyChainMap>,
    @InjectRepository(RiskAssessment)
    private readonly riskAssessmentRepo: Repository<RiskAssessment>,
    @InjectRepository(ScenarioPlan)
    private readonly scenarioPlanRepo: Repository<ScenarioPlan>,
    @InjectRepository(MultiTierKPI)
    private readonly kpiRepo: Repository<MultiTierKPI>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Supply Chain Node Management
  // ============================================================

  async createNode(
    dto: {
      name: string;
      code: string;
      nodeType: NodeType;
      tier: SupplyChainTier;
      supplierId?: string;
      parentNodeId?: string;
      location?: any;
      contact?: any;
      capabilities?: any;
      performanceMetrics?: any;
      financialHealth?: any;
      riskFactors?: any[];
      compliance?: any;
      visibilityLevel?: VisibilityLevel;
      dataSources?: any[];
      relationships?: any[];
      subSuppliers?: any[];
    },
    actorId: string,
    organizationId: string,
  ): Promise<SupplyChainNode> {
    const existing = await this.nodeRepo.findOne({
      where: { organization_id: organizationId, code: dto.code },
    });
    if (existing) throw new ConflictException('Node with this code already exists');

    // Validate tier hierarchy
    if (dto.parentNodeId) {
      const parent = await this.getNode(organizationId, dto.parentNodeId);
      if (parent.tier >= dto.tier) {
        throw new BadRequestException('Child node must have a higher tier number than parent');
      }
    }

    const node = this.nodeRepo.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: actorId,
      visibility_level: dto.visibilityLevel || VisibilityLevel.NONE,
      risk_factors: dto.riskFactors || [],
      data_sources: dto.dataSources || [],
      relationships: dto.relationships || [],
      sub_suppliers: dto.subSuppliers || [],
      alerts: [],
    });

    const saved = await this.nodeRepo.save(node);

    // Update parent's sub_suppliers
    if (dto.parentNodeId) {
      await this.addSubSupplier(organizationId, dto.parentNodeId, {
        node_id: saved.id,
        tier: dto.tier,
        relationship_type: RelationshipType.DIRECT_SUPPLY,
        volume_share: 0,
        criticality: 'medium',
        visibility_level: dto.visibilityLevel || VisibilityLevel.NONE,
      });
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'supply_chain_node.create',
      resource_type: 'supply_chain_node',
      resource_id: saved.id,
      metadata: { name: saved.name, code: saved.code, tier: saved.tier, node_type: saved.node_type },
    });

    return saved;
  }

  async getNode(organizationId: string, id: string): Promise<SupplyChainNode> {
    const node = await this.nodeRepo.findOne({
      where: { id, organization_id: organizationId },
      relations: ['supplier', 'parentNode', 'outgoingLinks', 'incomingLinks'],
    });
    if (!node) throw new NotFoundException('Supply chain node not found');
    return node;
  }

  async getNodeWithHierarchy(organizationId: string, id: string, maxDepth = 3): Promise<SupplyChainNode> {
    const node = await this.getNode(organizationId, id);

    // Recursively load children up to maxDepth
    await this.loadChildrenRecursive(node, organizationId, 1, maxDepth);

    return node;
  }

  private async loadChildrenRecursive(
    node: SupplyChainNode,
    organizationId: string,
    currentDepth: number,
    maxDepth: number,
  ): Promise<void> {
    if (currentDepth >= maxDepth) return;

    const children = await this.nodeRepo.find({
      where: { parent_node_id: node.id, organization_id: organizationId },
    });

    for (const child of children) {
      await this.loadChildrenRecursive(child, organizationId, currentDepth + 1, maxDepth);
    }
  }

  async listNodes(filters: NodeFilters, page = 1, limit = 50): Promise<{ items: SupplyChainNode[]; total: number }> {
    const { organizationId, tier, nodeType, riskLevel, visibilityLevel, search, parentNodeId } = filters;

    const where: any = { organization_id: organizationId };
    if (tier) where.tier = tier;
    if (nodeType) where.node_type = nodeType;
    if (riskLevel) {
      // Risk level is in risk_factors JSONB - would need custom query
    }
    if (visibilityLevel) where.visibility_level = visibilityLevel;
    if (parentNodeId) where.parent_node_id = parentNodeId;

    const qb = this.nodeRepo.createQueryBuilder('n').where(where);

    if (search) {
      qb.andWhere('(n.name ILIKE :search OR n.code ILIKE :search OR n.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    qb.orderBy('n.tier', 'ASC').addOrderBy('n.name', 'ASC').skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async updateNode(
    organizationId: string,
    id: string,
    dto: Partial<any>,
    actorId: string,
  ): Promise<SupplyChainNode> {
    const node = await this.getNode(organizationId, id);

    const allowedFields = [
      'name', 'node_type', 'tier', 'supplier_id', 'parent_node_id',
      'location', 'contact', 'capabilities', 'performance_metrics',
      'financial_health', 'risk_factors', 'compliance', 'visibility_level',
      'data_sources', 'relationships', 'sub_suppliers',
    ];

    for (const key of allowedFields) {
      if (dto[key] !== undefined) (node as any)[key] = dto[key];
    }

    node.updated_at = new Date();
    const saved = await this.nodeRepo.save(node);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'supply_chain_node.update',
      resource_type: 'supply_chain_node',
      resource_id: id,
      metadata: dto,
    });

    return saved;
  }

  async deleteNode(organizationId: string, id: string, actorId: string): Promise<void> {
    const node = await this.getNode(organizationId, id);

    // Check for children
    const childrenCount = await this.nodeRepo.count({ where: { parent_node_id: id } });
    if (childrenCount > 0) {
      throw new BadRequestException('Cannot delete node with child nodes');
    }

    // Remove from parent's sub_suppliers
    if (node.parent_node_id) {
      await this.removeSubSupplier(organizationId, node.parent_node_id, id);
    }

    await this.nodeRepo.remove(node);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'supply_chain_node.delete',
      resource_type: 'supply_chain_node',
      resource_id: id,
    });
  }

  private async addSubSupplier(
    organizationId: string,
    parentNodeId: string,
    subSupplier: any,
  ): Promise<void> {
    const parent = await this.getNode(organizationId, parentNodeId);
    const subSuppliers = parent.sub_suppliers || [];

    const existing = subSuppliers.find((s: any) => s.node_id === subSupplier.node_id);
    if (!existing) {
      subSuppliers.push(subSupplier);
      parent.sub_suppliers = subSuppliers;
      await this.nodeRepo.save(parent);
    }
  }

  private async removeSubSupplier(
    organizationId: string,
    parentNodeId: string,
    subSupplierNodeId: string,
  ): Promise<void> {
    const parent = await this.getNode(organizationId, parentNodeId);
    parent.sub_suppliers = (parent.sub_suppliers || []).filter(
      (s: any) => s.node_id !== subSupplierNodeId,
    );
    await this.nodeRepo.save(parent);
  }

  // ============================================================
  // Link Management
  // ============================================================

  async createLink(
    dto: {
      sourceNodeId: string;
      targetNodeId: string;
      relationshipType: RelationshipType;
      volumeShare?: number;
      strength?: number;
      contractDetails?: any;
      logistics?: any;
      quality?: any;
      risk?: any;
      startDate?: Date;
      endDate?: Date;
    },
    actorId: string,
    organizationId: string,
  ): Promise<SupplyChainLink> {
    const source = await this.getNode(organizationId, dto.sourceNodeId);
    const target = await this.getNode(organizationId, dto.targetNodeId);

    // Prevent circular references
    if (await this.wouldCreateCycle(dto.sourceNodeId, dto.targetNodeId)) {
      throw new BadRequestException('Link would create circular reference');
    }

    const existing = await this.linkRepo.findOne({
      where: { source_node_id: dto.sourceNodeId, target_node_id: dto.targetNodeId },
    });
    if (existing) throw new ConflictException('Link already exists');

    const link = this.linkRepo.create({
      ...dto,
      volume_share: dto.volumeShare || 0,
      strength: dto.strength || 1,
      organization_id: organizationId,
      status: 'active',
    });

    const saved = await this.linkRepo.save(link);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'supply_chain_link.create',
      resource_type: 'supply_chain_link',
      resource_id: saved.id,
      metadata: { source: dto.sourceNodeId, target: dto.targetNodeId, type: dto.relationshipType },
    });

    return saved;
  }

  private async wouldCreateCycle(sourceId: string, targetId: string): Promise<boolean> {
    // Check if target can reach source through existing links
    const visited = new Set<string>();
    const queue = [targetId];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current === sourceId) return true;
      if (visited.has(current)) continue;
      visited.add(current);

      const outgoing = await this.linkRepo.find({
        where: { source_node_id: current, status: 'active' },
      });
      for (const link of outgoing) {
        queue.push(link.target_node_id);
      }
    }

    return false;
  }

  async getLinks(organizationId: string, nodeId?: string): Promise<SupplyChainLink[]> {
    const where: any = { organization_id: organizationId };
    if (nodeId) {
      // Get both incoming and outgoing
      const outgoing = await this.linkRepo.find({ where: { source_node_id: nodeId, ...where } });
      const incoming = await this.linkRepo.find({ where: { target_node_id: nodeId, ...where } });
      return [...outgoing, ...incoming];
    }
    return this.linkRepo.find({ where });
  }

  // ============================================================
  // Event/Alert Management
  // ============================================================

  async createEvent(
    dto: {
      nodeId: string;
      eventType: AlertType;
      severity: RiskLevel;
      title: string;
      description: string;
      impact?: any;
      rootCause?: any;
      recommendedActions?: any[];
    },
    actorId: string,
    organizationId: string,
  ): Promise<SupplyChainEvent> {
    const node = await this.getNode(organizationId, dto.nodeId);

    const event = this.eventRepo.create({
      ...dto,
      node_id: dto.nodeId,
      timestamp: new Date(),
      detected_at: new Date(),
      organization_id: organizationId,
    });

    const saved = await this.eventRepo.save(event);

    // Add to node alerts
    node.alerts = node.alerts || [];
    node.alerts.push({
      alert_id: saved.id,
      type: dto.eventType,
      severity: dto.severity,
      message: dto.title,
      created_at: new Date(),
      acknowledged: false,
      resolved: false,
    });
    await this.nodeRepo.save(node);

    // Send notifications for high/critical severity
    if (['high', 'critical'].includes(dto.severity)) {
      await this.notificationService.sendNotification({
        organization_id: organizationId,
        type: 'supply_chain_alert',
        title: `Supply Chain Alert: ${dto.title}`,
        message: `${dto.description} (Node: ${node.name}, Tier: ${node.tier})`,
        priority: dto.severity === 'critical' ? 'critical' : 'high',
        channels: ['in_app', 'email', 'sms'],
        metadata: { node_id: dto.nodeId, event_id: saved.id, severity: dto.severity },
      });
    }

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'supply_chain_event.create',
      resource_type: 'supply_chain_event',
      resource_id: saved.id,
      metadata: { node_id: dto.nodeId, event_type: dto.eventType, severity: dto.severity },
    });

    return saved;
  }

  async getEvents(
    organizationId: string,
    filters?: {
      nodeId?: string;
      eventType?: AlertType;
      severity?: RiskLevel;
      startDate?: Date;
      endDate?: Date;
      acknowledged?: boolean;
    },
    page = 1,
    limit = 50,
  ): Promise<{ items: SupplyChainEvent[]; total: number }> {
    const where: any = { organization_id: organizationId };
    if (filters?.nodeId) where.node_id = filters.nodeId;
    if (filters?.eventType) where.event_type = filters.eventType;
    if (filters?.severity) where.severity = filters.severity;
    if (filters?.acknowledged !== undefined) where.acknowledged = filters.acknowledged;
    if (filters?.startDate && filters?.endDate) where.timestamp = Between(filters.startDate, filters.endDate);

    const [items, total] = await this.eventRepo.findAndCount({
      where,
      order: { timestamp: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: ['node', 'acknowledgedBy'],
    });

    return { items, total };
  }

  async acknowledgeEvent(organizationId: string, eventId: string, actorId: string): Promise<SupplyChainEvent> {
    const event = await this.eventRepo.findOne({
      where: { id: eventId, organization_id: organizationId },
    });
    if (!event) throw new NotFoundException('Event not found');

    event.acknowledged = true;
    event.acknowledged_by_id = actorId;

    // Update node alert
    const node = await this.getNode(organizationId, event.node_id);
    const alert = node.alerts?.find((a: any) => a.alert_id === eventId);
    if (alert) {
      alert.acknowledged = true;
      await this.nodeRepo.save(node);
    }

    return this.eventRepo.save(event);
  }

  // ============================================================
  // Supply Chain Mapping
  // ============================================================

  async createMap(
    dto: {
      name: string;
      description?: string;
      nodes: any[];
      links: any[];
      viewConfig?: any;
    },
    actorId: string,
    organizationId: string,
  ): Promise<SupplyChainMap> {
    if (dto.viewConfig?.is_default) {
      await this.mapRepo.update({ organization_id: organizationId, is_default: true }, { is_default: false });
    }

    const map = this.mapRepo.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: actorId,
      status: 'draft',
    });

    return this.mapRepo.save(map);
  }

  async getMap(organizationId: string, id: string): Promise<SupplyChainMap> {
    const map = await this.mapRepo.findOne({
      where: { id, organization_id: organizationId },
    });
    if (!map) throw new NotFoundException('Supply chain map not found');
    return map;
  }

  async listMaps(organizationId: string): Promise<SupplyChainMap[]> {
    return this.mapRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async generateMapFromData(
    organizationId: string,
    name: string,
    rootNodeId: string,
    maxDepth = 3,
  ): Promise<SupplyChainMap> {
    const rootNode = await this.getNodeWithHierarchy(organizationId, rootNodeId, maxDepth);

    const nodes: any[] = [];
    const links: any[] = [];
    const processedNodes = new Set<string>();

    const traverse = (node: SupplyChainNode, x: number, y: number, depth: number) => {
      if (processedNodes.has(node.id)) return;
      processedNodes.add(node.id);

      nodes.push({
        node_id: node.id,
        x: x + (Math.random() - 0.5) * 100,
        y: y + depth * 150 + (Math.random() - 0.5) * 50,
        label: `${node.name} (Tier ${node.tier})`,
        color: this.getTierColor(node.tier),
        size: 10 + (4 - depth) * 5,
      });

      for (const link of node.outgoingLinks || []) {
        links.push({
          source_id: node.id,
          target_id: link.target_node_id,
          label: link.relationship_type,
          color: '#666',
          width: 1 + link.volume_share / 20,
        });
        traverse(link.targetNode, x + 200, y, depth + 1);
      }
    };

    traverse(rootNode, 400, 100, 1);

    return this.createMap(
      {
        name,
        description: `Auto-generated map from ${rootNode.name}`,
        nodes,
        links,
        viewConfig: { center: { x: 400, y: 100 }, zoom: 1, filters: {}, layers: [] },
      },
      'system',
      organizationId,
    );
  }

  private getTierColor(tier: SupplyChainTier): string {
    const colors = {
      [SupplyChainTier.TIER_1]: '#3B82F6', // Blue
      [SupplyChainTier.TIER_2]: '#10B981', // Green
      [SupplyChainTier.TIER_3]: '#F59E0B', // Amber
      [SupplyChainTier.TIER_N]: '#EF4444', // Red
    };
    return colors[tier] || '#6B7280';
  }

  // ============================================================
  // Risk Assessment
  // ============================================================

  async createRiskAssessment(
    dto: {
      nodeId?: string;
      name: string;
      description?: string;
      assessmentType: string;
      methodology: any;
      findings?: any[];
    },
    actorId: string,
    organizationId: string,
  ): Promise<RiskAssessment> {
    const assessment = this.riskAssessmentRepo.create({
      ...dto,
      node_id: dto.nodeId,
      organization_id: organizationId,
      assessor_id: actorId,
      status: 'draft',
    });

    return this.riskAssessmentRepo.save(assessment);
  }

  async runRiskAssessment(
    organizationId: string,
    nodeId: string,
    actorId: string,
  ): Promise<RiskAssessment> {
    const node = await this.getNode(organizationId, nodeId);

    const assessment = await this.createRiskAssessment(
      {
        nodeId,
        name: `Risk Assessment: ${node.name}`,
        assessmentType: 'comprehensive',
        methodology: {
          framework: 'ISO 31000',
          criteria: [
            { name: 'Financial Stability', weight: 0.2, scale: '1-5' },
            { name: 'Operational Resilience', weight: 0.2, scale: '1-5' },
            { name: 'Geopolitical Risk', weight: 0.15, scale: '1-5' },
            { name: 'Compliance', weight: 0.15, scale: '1-5' },
            { name: 'Cyber Security', weight: 0.1, scale: '1-5' },
            { name: 'Environmental', weight: 0.1, scale: '1-5' },
            { name: 'Single Source Dependency', weight: 0.1, scale: '1-5' },
          ],
          scoring_model: 'weighted_average',
        },
      },
      actorId,
      organizationId,
    );

    // Run assessment logic
    const findings = await this.assessNodeRisks(node);
    assessment.findings = findings;
    assessment.status = 'completed';
    assessment.assessment_date = new Date();
    assessment.next_assessment_date = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);

    // Calculate overall score
    const totalScore = findings.reduce((sum, f) => sum + f.risk_score, 0);
    const avgScore = findings.length > 0 ? totalScore / findings.length : 0;

    assessment.overall_score = {
      total_risks: findings.length,
      critical_count: findings.filter(f => f.risk_level === RiskLevel.CRITICAL).length,
      high_count: findings.filter(f => f.risk_level === RiskLevel.HIGH).length,
      medium_count: findings.filter(f => f.risk_level === RiskLevel.MEDIUM).length,
      low_count: findings.filter(f => f.risk_level === RiskLevel.LOW).length,
      average_score: avgScore,
      risk_appetite_alignment: avgScore < 10,
    };

    return this.riskAssessmentRepo.save(assessment);
  }

  private async assessNodeRisks(node: SupplyChainNode): Promise<any[]> {
    const findings: any[] = [];
    const criteria = [
      { id: 'financial', name: 'Financial Stability', weight: 0.2 },
      { id: 'operational', name: 'Operational Resilience', weight: 0.2 },
      { id: 'geopolitical', name: 'Geopolitical Risk', weight: 0.15 },
      { id: 'compliance', name: 'Compliance', weight: 0.15 },
      { id: 'cyber', name: 'Cyber Security', weight: 0.1 },
      { id: 'environmental', name: 'Environmental', weight: 0.1 },
      { id: 'dependency', name: 'Single Source Dependency', weight: 0.1 },
    ];

    for (const criterion of criteria) {
      // Simulate risk scoring based on node data
      const likelihood = Math.floor(Math.random() * 5) + 1;
      const impact = Math.floor(Math.random() * 5) + 1;
      const riskScore = likelihood * impact;

      let riskLevel: RiskLevel = RiskLevel.LOW;
      if (riskScore >= 20) riskLevel = RiskLevel.CRITICAL;
      else if (riskScore >= 15) riskLevel = RiskLevel.HIGH;
      else if (riskScore >= 10) riskLevel = RiskLevel.MEDIUM;

      findings.push({
        risk_id: `risk_${criterion.id}`,
        category: criterion.name,
        description: `Assessed ${criterion.name.toLowerCase()} for ${node.name}`,
        likelihood,
        impact,
        risk_score: riskScore,
        risk_level: riskLevel,
        existing_controls: ['Monitoring', 'Contractual safeguards'],
        control_effectiveness: 0.7,
        residual_risk: riskScore * 0.3,
        mitigation_plan: `Implement enhanced monitoring for ${criterion.name.toLowerCase()}`,
        owner: 'Supply Chain Manager',
        due_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
        status: 'open',
      });
    }

    return findings;
  }

  async getRiskAssessments(organizationId: string, nodeId?: string): Promise<RiskAssessment[]> {
    const where: any = { organization_id: organizationId };
    if (nodeId) where.node_id = nodeId;
    return this.riskAssessmentRepo.find({ where, order: { created_at: 'DESC' } });
  }

  // ============================================================
  // Scenario Planning
  // ============================================================

  async createScenarioPlan(
    dto: {
      name: string;
      description?: string;
      scenarioType: string;
      assumptions: any;
    },
    actorId: string,
    organizationId: string,
  ): Promise<ScenarioPlan> {
    const plan = this.scenarioPlanRepo.create({
      ...dto,
      organization_id: organizationId,
      created_by_id: actorId,
      status: 'draft',
    });

    return this.scenarioPlanRepo.save(plan);
  }

  async runScenarioSimulation(
    organizationId: string,
    planId: string,
    actorId: string,
  ): Promise<ScenarioPlan> {
    const plan = await this.scenarioPlanRepo.findOne({
      where: { id: planId, organization_id: organizationId },
    });
    if (!plan) throw new NotFoundException('Scenario plan not found');

    // Run simulation logic
    const results = await this.simulateScenario(plan);

    plan.simulation_results = results;
    plan.status = 'simulated';

    return this.scenarioPlanRepo.save(plan);
  }

  private async simulateScenario(plan: ScenarioPlan): Promise<any> {
    // In production, run actual supply chain simulation
    // For now, return mock results
    return {
      total_impact: 0.35,
      affected_revenue: 2500000,
      affected_volume: 15000,
      max_delay_days: 14,
      recovery_time_days: 30,
      node_impacts: [],
      bottleneck_nodes: [],
      alternative_paths: [],
    };
  }

  async listScenarioPlans(organizationId: string): Promise<ScenarioPlan[]> {
    return this.scenarioPlanRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  // ============================================================
  // KPIs & Analytics
  // ============================================================

  async computeDailyKPIs(organizationId: string, date: Date): Promise<MultiTierKPI> {
    const nodes = await this.nodeRepo.find({ where: { organization_id: organizationId } });

    const tierCounts = {
      [SupplyChainTier.TIER_1]: 0,
      [SupplyChainTier.TIER_2]: 0,
      [SupplyChainTier.TIER_3]: 0,
      [SupplyChainTier.TIER_N]: 0,
    };

    let totalVisibility = 0;
    let realTimeNodes = 0;
    let riskSum = 0;
    let criticalRisks = 0;
    let highRisks = 0;
    let activeAlerts = 0;
    let onTimeSum = 0;
    let defectSum = 0;
    let leadTimeSum = 0;
    let singleSourceCount = 0;
    let alternateCoverage = 0;

    for (const node of nodes) {
      tierCounts[node.tier]++;
      totalVisibility += this.getVisibilityScore(node.visibility_level);
      if (node.data_sources?.some((ds) => ds.last_sync && Date.now() - new Date(ds.last_sync).getTime() < 3600000)) {
        realTimeNodes++;
      }

      const riskFactors = node.risk_factors || [];
      for (const rf of riskFactors) {
        riskSum += this.getRiskScore(rf.level);
        if (rf.level === RiskLevel.CRITICAL) criticalRisks++;
        if (rf.level === RiskLevel.HIGH) highRisks++;
      }

      activeAlerts += node.alerts?.filter((a: any) => !a.acknowledged && !a.resolved).length || 0;

      const perf = node.performance_metrics;
      onTimeSum += perf?.on_time_delivery_rate || 0;
      defectSum += perf?.defect_rate || 0;
      leadTimeSum += perf?.lead_time_days || 0;

      // Check single source dependency
      const relationships = node.relationships || [];
      if (relationships.length === 1) singleSourceCount++;
      alternateCoverage += relationships.length > 1 ? 100 : 0;
    }

    const totalNodes = nodes.length;
    const avgRisk = totalNodes > 0 ? riskSum / totalNodes : 0;

    const kpi = this.kpiRepo.create({
      date,
      tier_1_visibility: tierCounts[SupplyChainTier.TIER_1] > 0 ? 100 : 0,
      tier_2_visibility: tierCounts[SupplyChainTier.TIER_2] > 0 ? 100 : 0,
      tier_3_visibility: tierCounts[SupplyChainTier.TIER_3] > 0 ? 100 : 0,
      tier_n_visibility: tierCounts[SupplyChainTier.TIER_N] > 0 ? 100 : 0,
      total_nodes_mapped: totalNodes,
      nodes_with_real_time_data: realTimeNodes,
      overall_risk_score: avgRisk,
      critical_risk_count: criticalRisks,
      high_risk_count: highRisks,
      active_alerts: activeAlerts,
      avg_on_time_delivery: totalNodes > 0 ? onTimeSum / totalNodes : 0,
      avg_defect_rate: totalNodes > 0 ? defectSum / totalNodes : 0,
      avg_lead_time_days: totalNodes > 0 ? leadTimeSum / totalNodes : 0,
      single_source_dependency: totalNodes > 0 ? (singleSourceCount / totalNodes) * 100 : 0,
      alternate_source_coverage: totalNodes > 0 ? alternateCoverage / totalNodes : 0,
      recovery_time_objective_hours: 24,
      recovery_point_objective_hours: 4,
      organization_id: organizationId,
    });

    return this.kpiRepo.save(kpi);
  }

  async getKPIs(organizationId: string, dateFrom: Date, dateTo: Date): Promise<MultiTierKPI[]> {
    return this.kpiRepo.find({
      where: { organization_id: organizationId, date: Between(dateFrom, dateTo) },
      order: { date: 'ASC' },
    });
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  private getVisibilityScore(level: VisibilityLevel): number {
    const scores = {
      [VisibilityLevel.NONE]: 0,
      [VisibilityLevel.BASIC]: 25,
      [VisibilityLevel.STANDARD]: 50,
      [VisibilityLevel.DETAILED]: 75,
      [VisibilityLevel.FULL]: 100,
    };
    return scores[level] || 0;
  }

  private getRiskScore(level: RiskLevel): number {
    const scores = {
      [RiskLevel.LOW]: 1,
      [RiskLevel.MEDIUM]: 5,
      [RiskLevel.HIGH]: 15,
      [RiskLevel.CRITICAL]: 30,
      [RiskLevel.UNKNOWN]: 10,
    };
    return scores[level] || 0;
  }
}
