import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import {
  CrossModuleSignal,
  SignalSeverity,
  SignalStatus,
} from '../entities/cross-module-signal.entity';
import {
  CorrelationDirection,
  CorrelationStatus,
  CorrelationStrength,
  CorrelationType,
  SignalCorrelation,
} from '../entities/signal-correlation.entity';
import {
  CrossModuleInsight,
  InsightCategory,
  InsightPriority,
  InsightStatus,
  InsightType,
} from '../entities/cross-module-insight.entity';
import {
  GraphEdgeType,
  GraphNodeStatus,
  GraphNodeType,
  GraphTraversalPath,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
} from '../entities/knowledge-graph.entity';

@Injectable()
export class CrossModuleGraphService {
  private readonly logger = new Logger(CrossModuleGraphService.name);

  constructor(
    @InjectRepository(CrossModuleSignal)
    private readonly signalRepo: Repository<CrossModuleSignal>,
    @InjectRepository(SignalCorrelation)
    private readonly correlationRepo: Repository<SignalCorrelation>,
    @InjectRepository(CrossModuleInsight)
    private readonly insightRepo: Repository<CrossModuleInsight>,
    @InjectRepository(KnowledgeGraphNode)
    private readonly nodeRepo: Repository<KnowledgeGraphNode>,
    @InjectRepository(KnowledgeGraphEdge)
    private readonly edgeRepo: Repository<KnowledgeGraphEdge>,
    @InjectRepository(GraphTraversalPath)
    private readonly pathRepo: Repository<GraphTraversalPath>,
  ) {}

  private assertOrg(organizationId: string) {
    if (!organizationId) {
      throw new BadRequestException('Organization context is required');
    }
  }

  // ==================== DASHBOARD ====================

  async getDashboardStats(organizationId: string) {
    this.assertOrg(organizationId);
    const [
      totalSignals,
      activeSignals,
      criticalSignals,
      totalCorrelations,
      validatedCorrelations,
      totalInsights,
      actionableInsights,
      knowledgeGraphNodes,
      knowledgeGraphEdges,
    ] = await Promise.all([
      this.signalRepo.count({ where: { organizationId } }),
      this.signalRepo.count({
        where: { organizationId, status: SignalStatus.ACTIVE },
      }),
      this.signalRepo.count({
        where: { organizationId, severity: SignalSeverity.CRITICAL },
      }),
      this.correlationRepo.count({ where: { organizationId } }),
      this.correlationRepo.count({
        where: { organizationId, status: CorrelationStatus.VALIDATED },
      }),
      this.insightRepo.count({ where: { organizationId } }),
      this.insightRepo.count({
        where: {
          organizationId,
          status: In([
            InsightStatus.GENERATED,
            InsightStatus.REVIEWED,
            InsightStatus.APPROVED,
          ]),
        },
      }),
      this.nodeRepo.count({ where: { organizationId } }),
      this.edgeRepo.count({ where: { organizationId } }),
    ]);

    return {
      totalSignals,
      activeSignals,
      criticalSignals,
      totalCorrelations,
      validatedCorrelations,
      totalInsights,
      actionableInsights,
      knowledgeGraphNodes,
      knowledgeGraphEdges,
      deployedModels: 0,
      activeAgents: 0,
      recentActivity: [
        { type: 'signals', count: totalSignals, period: 'all' },
        { type: 'correlations', count: totalCorrelations, period: 'all' },
        { type: 'insights', count: totalInsights, period: 'all' },
      ],
    };
  }

  async getSignalTrends(organizationId: string, days = 14) {
    this.assertOrg(organizationId);
    const safeDays = Math.min(Math.max(Number(days) || 14, 1), 90);
    const since = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);

    const signals = await this.signalRepo
      .createQueryBuilder('s')
      .where('s.organizationId = :organizationId', { organizationId })
      .andWhere('s.createdAt >= :since', { since })
      .orderBy('s.createdAt', 'ASC')
      .getMany();

    const buckets = new Map<
      string,
      { date: string; count: number; bySeverity: Record<string, number> }
    >();

    for (let i = safeDays - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      buckets.set(d, {
        date: d,
        count: 0,
        bySeverity: { info: 0, low: 0, medium: 0, high: 0, critical: 0 },
      });
    }

    for (const s of signals) {
      const key = new Date(s.createdAt).toISOString().slice(0, 10);
      const bucket = buckets.get(key) || {
        date: key,
        count: 0,
        bySeverity: { info: 0, low: 0, medium: 0, high: 0, critical: 0 },
      };
      bucket.count += 1;
      bucket.bySeverity[s.severity] = (bucket.bySeverity[s.severity] || 0) + 1;
      buckets.set(key, bucket);
    }

    return Array.from(buckets.values());
  }

  async getCorrelationNetwork(organizationId: string, minConfidence = 0.5) {
    this.assertOrg(organizationId);
    const threshold = Number.isFinite(minConfidence) ? minConfidence : 0.5;

    const [signals, correlations] = await Promise.all([
      this.signalRepo.find({
        where: { organizationId },
        order: { createdAt: 'DESC' },
        take: 250,
      }),
      this.correlationRepo
        .createQueryBuilder('c')
        .where('c.organizationId = :organizationId', { organizationId })
        .andWhere('c.confidenceScore >= :threshold', { threshold })
        .orderBy('c.confidenceScore', 'DESC')
        .take(200)
        .getMany(),
    ]);

    const byModule = new Map<
      string,
      { id: string; label: string; module: string; signalCount: number }
    >();
    const signalModule = new Map<string, string>();
    for (const sig of signals) {
      signalModule.set(sig.id, sig.sourceModule);
      const existing = byModule.get(sig.sourceModule) || {
        id: sig.sourceModule,
        label: sig.sourceModule.replace(/_/g, ' '),
        module: sig.sourceModule,
        signalCount: 0,
      };
      existing.signalCount += 1;
      byModule.set(sig.sourceModule, existing);
    }

    const edges: Array<{
      source: string;
      target: string;
      weight: number;
      type: string;
    }> = [];
    for (const corr of correlations) {
      const src = signalModule.get(corr.sourceSignalId) || corr.sourceSignalId;
      const tgt = signalModule.get(corr.targetSignalId) || corr.targetSignalId;
      edges.push({
        source: src,
        target: tgt,
        weight: corr.confidenceScore,
        type: corr.correlationType,
      });
    }

    return {
      nodes: Array.from(byModule.values()),
      edges,
    };
  }

  // ==================== SIGNALS ====================

  async listSignals(
    organizationId: string,
    filters: {
      sourceModule?: string;
      severity?: string;
      status?: string;
      search?: string;
      page?: number;
      limit?: number;
    },
  ) {
    this.assertOrg(organizationId);
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
    const qb = this.signalRepo
      .createQueryBuilder('s')
      .where('s.organizationId = :organizationId', { organizationId });

    if (filters.sourceModule) {
      qb.andWhere('s.sourceModule = :sourceModule', {
        sourceModule: filters.sourceModule,
      });
    }
    if (filters.severity) {
      qb.andWhere('s.severity = :severity', { severity: filters.severity });
    }
    if (filters.status) {
      qb.andWhere('s.status = :status', { status: filters.status });
    }
    if (filters.search) {
      qb.andWhere('(LOWER(s.title) LIKE :q OR LOWER(s.description) LIKE :q)', {
        q: `%${filters.search.toLowerCase()}%`,
      });
    }

    const [data, total] = await qb
      .orderBy('s.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async acknowledgeSignal(organizationId: string, id: string, userId?: string) {
    this.assertOrg(organizationId);
    const signal = await this.signalRepo.findOne({
      where: { id, organizationId },
    });
    if (!signal) throw new NotFoundException(`Signal ${id} not found`);
    signal.status = SignalStatus.ACKNOWLEDGED;
    signal.acknowledgedAt = new Date();
    if (userId) signal.acknowledgedByUserId = userId;
    return this.signalRepo.save(signal);
  }

  async resolveSignal(organizationId: string, id: string, notes?: string) {
    this.assertOrg(organizationId);
    const signal = await this.signalRepo.findOne({
      where: { id, organizationId },
    });
    if (!signal) throw new NotFoundException(`Signal ${id} not found`);
    signal.status = SignalStatus.RESOLVED;
    signal.resolvedAt = new Date();
    if (notes !== undefined) signal.resolutionNotes = notes;
    return this.signalRepo.save(signal);
  }

  async runBatchCorrelation(organizationId: string, timeWindowHours = 24) {
    this.assertOrg(organizationId);
    const hours = Math.min(Math.max(Number(timeWindowHours) || 24, 1), 720);
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);

    const signals = await this.signalRepo
      .createQueryBuilder('s')
      .where('s.organizationId = :organizationId', { organizationId })
      .andWhere('s.createdAt >= :since', { since })
      .orderBy('s.createdAt', 'ASC')
      .take(100)
      .getMany();

    const created: SignalCorrelation[] = [];
    for (let i = 0; i < signals.length; i++) {
      for (let j = i + 1; j < signals.length; j++) {
        const a = signals[i];
        const b = signals[j];
        if (a.sourceModule === b.sourceModule && a.entityId !== b.entityId) {
          continue;
        }
        const sameEntity =
          Boolean(a.entityId) && a.entityId === b.entityId;
        const deltaMin = Math.abs(
          Math.round(
            (new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) /
              60000,
          ),
        );
        if (!sameEntity && deltaMin > hours * 60) continue;

        const existing = await this.correlationRepo.findOne({
          where: {
            organizationId,
            sourceSignalId: a.id,
            targetSignalId: b.id,
          },
        });
        if (existing) continue;

        const confidence = sameEntity
          ? 0.92
          : Math.max(0.45, Math.round((1 - deltaMin / (hours * 60)) * 85) / 100);
        const strength =
          confidence >= 0.8
            ? CorrelationStrength.VERY_STRONG
            : confidence >= 0.6
              ? CorrelationStrength.STRONG
              : confidence >= 0.3
                ? CorrelationStrength.MODERATE
                : CorrelationStrength.WEAK;

        const correlation = this.correlationRepo.create({
          organizationId,
          sourceSignalId: a.id,
          targetSignalId: b.id,
          correlationId: randomUUID(),
          correlationType: sameEntity
            ? CorrelationType.ENTITY_BASED
            : CorrelationType.TEMPORAL,
          strength,
          direction: CorrelationDirection.UNIDIRECTIONAL,
          status: CorrelationStatus.PROPOSED,
          confidenceScore: confidence,
          timeLagMinutes: deltaMin,
          description: `${a.sourceModule}:${a.signalType} correlated with ${b.sourceModule}:${b.signalType}`,
          isAutomated: true,
        });
        created.push(await this.correlationRepo.save(correlation));
        if (created.length >= 25) return created;
      }
    }

    return created;
  }

  // ==================== CORRELATIONS ====================

  async listCorrelations(
    organizationId: string,
    filters: {
      status?: string;
      correlationType?: string;
      minConfidence?: number;
      page?: number;
      limit?: number;
    },
  ) {
    this.assertOrg(organizationId);
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
    const qb = this.correlationRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.sourceSignal', 'sourceSignal')
      .leftJoinAndSelect('c.targetSignal', 'targetSignal')
      .where('c.organizationId = :organizationId', { organizationId });

    if (filters.status) {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters.correlationType) {
      qb.andWhere('c.correlationType = :correlationType', {
        correlationType: filters.correlationType,
      });
    }
    if (filters.minConfidence !== undefined) {
      qb.andWhere('c.confidenceScore >= :minConfidence', {
        minConfidence: Number(filters.minConfidence),
      });
    }

    const [data, total] = await qb
      .orderBy('c.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async validateCorrelation(
    organizationId: string,
    id: string,
    status: string,
    userId?: string,
  ) {
    this.assertOrg(organizationId);
    const corr = await this.correlationRepo.findOne({
      where: { id, organizationId },
    });
    if (!corr) throw new NotFoundException(`Correlation ${id} not found`);
    if (Object.values(CorrelationStatus).includes(status as CorrelationStatus)) {
      corr.status = status as CorrelationStatus;
    }
    corr.validatedAt = new Date();
    if (userId) corr.validatedByUserId = userId;
    return this.correlationRepo.save(corr);
  }

  // ==================== INSIGHTS ====================

  async listInsights(
    organizationId: string,
    filters: {
      status?: string;
      priority?: string;
      category?: string;
      page?: number;
      limit?: number;
    },
  ) {
    this.assertOrg(organizationId);
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
    const qb = this.insightRepo
      .createQueryBuilder('i')
      .where('i.organizationId = :organizationId', { organizationId });

    if (filters.status) qb.andWhere('i.status = :status', { status: filters.status });
    if (filters.priority) qb.andWhere('i.priority = :priority', { priority: filters.priority });
    if (filters.category) qb.andWhere('i.category = :category', { category: filters.category });

    const [data, total] = await qb
      .orderBy('i.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async generateInsights(
    organizationId: string,
    correlationIds: string[] = [],
    userId?: string,
  ) {
    this.assertOrg(organizationId);
    const correlations =
      correlationIds.length > 0
        ? await this.correlationRepo.find({
            where: { organizationId, id: In(correlationIds) },
            relations: ['sourceSignal', 'targetSignal'],
          })
        : await this.correlationRepo.find({
            where: { organizationId },
            relations: ['sourceSignal', 'targetSignal'],
            order: { confidenceScore: 'DESC' },
            take: 10,
          });

    const created: CrossModuleInsight[] = [];
    for (const corr of correlations) {
      const insight = this.insightRepo.create({
        organizationId,
        insightType: InsightType.CORRELATION,
        category: InsightCategory.OPERATIONAL,
        priority:
          corr.confidenceScore >= 0.8
            ? InsightPriority.HIGH
            : InsightPriority.MEDIUM,
        status: InsightStatus.GENERATED,
        title: `Cross-Module Signal Correlation (${Math.round(corr.confidenceScore * 100)}%)`,
        description:
          corr.description ||
          `Correlated operational signals between ${corr.sourceSignal?.sourceModule || 'source'} and ${corr.targetSignal?.sourceModule || 'target'}.`,
        correlationId: corr.id,
        primarySignalId: corr.sourceSignalId,
        supportingSignalIds: [corr.targetSignalId],
        confidenceScore: corr.confidenceScore,
        generatedBy: 'system',
        generatedByUserId: userId,
        isAutomated: true,
      });
      created.push(await this.insightRepo.save(insight));
    }

    return created;
  }

  async updateInsightStatus(
    organizationId: string,
    id: string,
    status: string,
    notes?: string,
    userId?: string,
  ) {
    this.assertOrg(organizationId);
    const insight = await this.insightRepo.findOne({
      where: { id, organizationId },
    });
    if (!insight) throw new NotFoundException(`Insight ${id} not found`);
    if (Object.values(InsightStatus).includes(status as InsightStatus)) {
      insight.status = status as InsightStatus;
    }
    if (notes !== undefined) insight.reviewNotes = notes;
    if (userId) insight.reviewedByUserId = userId;
    insight.reviewedAt = new Date();
    return this.insightRepo.save(insight);
  }

  // ==================== KNOWLEDGE GRAPH ====================

  async getKnowledgeGraph(
    organizationId: string,
    filters: { nodeType?: string; limit?: number } = {},
  ) {
    this.assertOrg(organizationId);
    const limit = Math.min(250, Math.max(10, Number(filters.limit) || 100));
    const nodeQb = this.nodeRepo
      .createQueryBuilder('n')
      .where('n.organizationId = :organizationId', { organizationId })
      .andWhere('n.status = :status', { status: GraphNodeStatus.ACTIVE });

    if (filters.nodeType) {
      nodeQb.andWhere('n.nodeType = :nodeType', { nodeType: filters.nodeType });
    }

    const nodes = await nodeQb
      .orderBy('n.totalDegree', 'DESC')
      .take(limit)
      .getMany();

    const edges = await this.edgeRepo.find({
      where: { organizationId, isActive: true },
      take: limit * 2,
    });

    return { nodes, edges };
  }

  async rebuildKnowledgeGraph(organizationId: string, userId?: string) {
    this.assertOrg(organizationId);
    const signals = await this.signalRepo.find({
      where: { organizationId },
      order: { createdAt: 'DESC' },
      take: 200,
    });

    let nodesCreated = 0;
    const moduleNodes = new Map<string, KnowledgeGraphNode>();
    for (const sig of signals) {
      if (!moduleNodes.has(sig.sourceModule)) {
        let node = await this.nodeRepo.findOne({
          where: {
            organizationId,
            entityType: 'module',
            name: sig.sourceModule,
          },
        });
        if (!node) {
          node = await this.nodeRepo.save(
            this.nodeRepo.create({
              organizationId,
              nodeType: GraphNodeType.SIGNAL,
              entityType: 'module',
              name: sig.sourceModule,
              status: GraphNodeStatus.ACTIVE,
              createdByUserId: userId,
              lastSyncedAt: new Date(),
            }),
          );
          nodesCreated += 1;
        }
        moduleNodes.set(sig.sourceModule, node);
      }
    }

    const correlations = await this.correlationRepo.find({
      where: { organizationId },
      relations: ['sourceSignal', 'targetSignal'],
      take: 200,
    });

    let edgesCreated = 0;
    for (const corr of correlations) {
      const srcMod = corr.sourceSignal?.sourceModule;
      const tgtMod = corr.targetSignal?.sourceModule;
      const srcNode = srcMod ? moduleNodes.get(srcMod) : undefined;
      const tgtNode = tgtMod ? moduleNodes.get(tgtMod) : undefined;
      if (!srcNode || !tgtNode || srcNode.id === tgtNode.id) continue;

      const existing = await this.edgeRepo.findOne({
        where: {
          organizationId,
          sourceNodeId: srcNode.id,
          targetNodeId: tgtNode.id,
          edgeType: GraphEdgeType.CORRELATES_WITH,
        },
      });
      if (!existing) {
        await this.edgeRepo.save(
          this.edgeRepo.create({
            organizationId,
            sourceNodeId: srcNode.id,
            targetNodeId: tgtNode.id,
            edgeType: GraphEdgeType.CORRELATES_WITH,
            weight: corr.confidenceScore,
            confidence: corr.confidenceScore,
            isActive: true,
            createdByUserId: userId,
            source: 'system',
          }),
        );
        edgesCreated += 1;
      }
    }

    await this.computeCentrality(organizationId);
    return {
      nodesCreated,
      edgesCreated,
      totalNodes: moduleNodes.size,
      rebuiltAt: new Date().toISOString(),
    };
  }

  async findShortestPath(
    organizationId: string,
    sourceNodeId: string,
    targetNodeId: string,
    userId?: string,
  ) {
    this.assertOrg(organizationId);
    if (!sourceNodeId || !targetNodeId) {
      throw new BadRequestException('sourceNodeId and targetNodeId are required');
    }

    const edges = await this.edgeRepo.find({
      where: { organizationId, isActive: true },
    });

    const adj = new Map<string, KnowledgeGraphEdge[]>();
    for (const edge of edges) {
      if (!adj.has(edge.sourceNodeId)) adj.set(edge.sourceNodeId, []);
      adj.get(edge.sourceNodeId)!.push(edge);
    }

    const queue: Array<{
      nodeId: string;
      path: Array<{ nodeId: string; edgeId: string; edgeType: string; weight: number }>;
      totalWeight: number;
    }> = [{ nodeId: sourceNodeId, path: [], totalWeight: 0 }];
    const visited = new Set<string>([sourceNodeId]);

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current.nodeId === targetNodeId) {
        const saved = await this.pathRepo.save(
          this.pathRepo.create({
            organizationId,
            sourceNodeId,
            targetNodeId,
            algorithm: 'bfs',
            path: current.path,
            totalWeight: current.totalWeight,
            hopCount: current.path.length,
            requestedByUserId: userId,
          }),
        );
        return saved;
      }

      for (const edge of adj.get(current.nodeId) || []) {
        if (!visited.has(edge.targetNodeId)) {
          visited.add(edge.targetNodeId);
          queue.push({
            nodeId: edge.targetNodeId,
            path: [
              ...current.path,
              {
                nodeId: edge.targetNodeId,
                edgeId: edge.id,
                edgeType: edge.edgeType,
                weight: edge.weight,
              },
            ],
            totalWeight: current.totalWeight + Number(edge.weight || 1),
          });
        }
      }
    }

    return {
      sourceNodeId,
      targetNodeId,
      algorithm: 'bfs',
      path: [],
      hopCount: 0,
      totalWeight: 0,
      reachable: false,
    };
  }

  async computeCentrality(organizationId: string) {
    this.assertOrg(organizationId);
    const [nodes, edges] = await Promise.all([
      this.nodeRepo.find({ where: { organizationId, status: GraphNodeStatus.ACTIVE } }),
      this.edgeRepo.find({ where: { organizationId, isActive: true } }),
    ]);

    const inDeg = new Map<string, number>();
    const outDeg = new Map<string, number>();
    for (const e of edges) {
      outDeg.set(e.sourceNodeId, (outDeg.get(e.sourceNodeId) || 0) + 1);
      inDeg.set(e.targetNodeId, (inDeg.get(e.targetNodeId) || 0) + 1);
    }

    const denom = Math.max(nodes.length - 1, 1);
    const rankings = [];
    for (const node of nodes) {
      const inD = inDeg.get(node.id) || 0;
      const outD = outDeg.get(node.id) || 0;
      const totalD = inD + outD;
      const centrality = Math.round((totalD / denom) * 1000) / 1000;
      node.inDegree = inD;
      node.outDegree = outD;
      node.totalDegree = totalD;
      node.centralityScore = centrality;
      await this.nodeRepo.save(node);
      rankings.push({
        nodeId: node.id,
        name: node.name,
        nodeType: node.nodeType,
        inDegree: inD,
        outDegree: outD,
        totalDegree: totalD,
        centralityScore: centrality,
      });
    }

    rankings.sort((a, b) => b.centralityScore - a.centralityScore);
    return { nodes: rankings, computedAt: new Date().toISOString() };
  }
}
