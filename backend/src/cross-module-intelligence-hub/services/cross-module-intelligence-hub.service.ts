import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, IsNull, Not, DeepPartial, FindOptionsWhere, FindOptionsOrder } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import {
  CorrelationRule,
  CorrelationResult,
  IntelligenceInsight,
  InsightTemplate,
  CrossModuleQuery,
  QueryTemplate,
  KnowledgeGraph,
  GraphEntity,
  GraphRelationship,
  Signal,
  SignalRule,
  InsightType,
  InsightStatus,
  InsightSeverity,
  InsightSource,
} from '../entities';

@Injectable()
export class CrossModuleIntelligenceHubService {
  private readonly logger = new Logger(CrossModuleIntelligenceHubService.name);

  constructor(
    @InjectRepository(CorrelationRule)
    private readonly correlationRuleRepo: Repository<CorrelationRule>,
    @InjectRepository(CorrelationResult)
    private readonly correlationResultRepo: Repository<CorrelationResult>,
    @InjectRepository(IntelligenceInsight)
    private readonly insightRepo: Repository<IntelligenceInsight>,
    @InjectRepository(InsightTemplate)
    private readonly insightTemplateRepo: Repository<InsightTemplate>,
    @InjectRepository(CrossModuleQuery)
    private readonly crossModuleQueryRepo: Repository<CrossModuleQuery>,
    @InjectRepository(QueryTemplate)
    private readonly queryTemplateRepo: Repository<QueryTemplate>,
    @InjectRepository(KnowledgeGraph)
    private readonly knowledgeGraphRepo: Repository<KnowledgeGraph>,
    @InjectRepository(GraphEntity)
    private readonly graphEntityRepo: Repository<GraphEntity>,
    @InjectRepository(GraphRelationship)
    private readonly graphRelationshipRepo: Repository<GraphRelationship>,
    @InjectRepository(Signal)
    private readonly signalRepo: Repository<Signal>,
    @InjectRepository(SignalRule)
    private readonly signalRuleRepo: Repository<SignalRule>,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,
  ) {}

  // ============================================================
  // Intelligence Insights
  // ============================================================

  async createInsight(
    organizationId: string,
    createdBy: string,
    data: Partial<IntelligenceInsight>,
  ): Promise<IntelligenceInsight> {
    const insight = this.insightRepo.create({
      ...data,
      organizationId,
      createdBy,
      status: data.status || InsightStatus.NEW,
    } as DeepPartial<IntelligenceInsight>);
    return this.insightRepo.save(insight);
  }

  async findInsight(id: string, organizationId: string): Promise<IntelligenceInsight> {
    const insight = await this.insightRepo.findOne({
      where: { id, organizationId },
    });
    if (!insight) {
      throw new NotFoundException(`Insight ${id} not found`);
    }
    return insight;
  }

  async listInsights(
    organizationId: string,
    filters: {
      type?: InsightType;
      status?: InsightStatus;
      severity?: InsightSeverity;
      sourceModule?: string;
      entityType?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: IntelligenceInsight[]; total: number }> {
    const query = this.insightRepo.createQueryBuilder('insight')
      .where('insight.organizationId = :organizationId', { organizationId });

    if (filters.type) {
      query.andWhere('insight.type = :type', { type: filters.type });
    }
    if (filters.status) {
      query.andWhere('insight.status = :status', { status: filters.status });
    }
    if (filters.severity) {
      query.andWhere('insight.severity = :severity', { severity: filters.severity });
    }
    if (filters.sourceModule) {
      query.andWhere('insight.sourceModule = :sourceModule', { sourceModule: filters.sourceModule });
    }
    if (filters.entityType) {
      query.andWhere('insight.entityType = :entityType', { entityType: filters.entityType });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('insight.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updateInsightStatus(
    id: string,
    organizationId: string,
    status: InsightStatus,
    userId: string,
  ): Promise<IntelligenceInsight> {
    const insight = await this.findInsight(id, organizationId);
    insight.status = status;
    insight.updatedBy = userId;
    if (status === InsightStatus.ACKNOWLEDGED) {
      insight.acknowledgedAt = new Date();
      insight.acknowledgedBy = userId;
    } else if (status === InsightStatus.ACTED_UPON) {
      insight.actedUponAt = new Date();
      insight.actedUponBy = userId;
    }
    return this.insightRepo.save(insight);
  }

  // ============================================================
  // Correlation Rules
  // ============================================================

  async createCorrelationRule(
    organizationId: string,
    createdBy: string,
    data: Partial<CorrelationRule>,
  ): Promise<CorrelationRule> {
    const rule = this.correlationRuleRepo.create({
      ...data,
      organizationId,
      createdBy,
    });
    return this.correlationRuleRepo.save(rule);
  }

  async findCorrelationRule(id: string, organizationId: string): Promise<CorrelationRule> {
    const rule = await this.correlationRuleRepo.findOne({
      where: { id, organizationId },
    });
    if (!rule) {
      throw new NotFoundException(`Correlation rule ${id} not found`);
    }
    return rule;
  }

  async listCorrelationRules(
    organizationId: string,
    filters: { enabled?: boolean; page?: number; limit?: number } = {},
  ): Promise<{ data: CorrelationRule[]; total: number }> {
    const query = this.correlationRuleRepo.createQueryBuilder('rule')
      .where('rule.organizationId = :organizationId', { organizationId });

    if (filters.enabled !== undefined) {
      query.andWhere('rule.enabled = :enabled', { enabled: filters.enabled });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('rule.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ============================================================
  // Cross-Module Queries
  // ============================================================

  async createCrossModuleQuery(
    organizationId: string,
    createdBy: string,
    data: Partial<CrossModuleQuery>,
  ): Promise<CrossModuleQuery> {
    const query = this.crossModuleQueryRepo.create({
      ...data,
      organizationId,
      createdBy,
    });
    return this.crossModuleQueryRepo.save(query);
  }

  async findCrossModuleQuery(id: string, organizationId: string): Promise<CrossModuleQuery> {
    const query = await this.crossModuleQueryRepo.findOne({
      where: { id, organizationId },
    });
    if (!query) {
      throw new NotFoundException(`Cross-module query ${id} not found`);
    }
    return query;
  }

  async executeCrossModuleQuery(
    id: string,
    organizationId: string,
    parameters: Record<string, any>,
  ): Promise<any> {
    const query = await this.findCrossModuleQuery(id, organizationId);
    // This would execute the query against multiple modules
    // Implementation depends on the query engine
    return { results: [], metadata: { executionTime: 0 } };
  }

  // ============================================================
  // Knowledge Graph
  // ============================================================

  async createKnowledgeGraph(
    organizationId: string,
    createdBy: string,
    data: Partial<KnowledgeGraph>,
  ): Promise<KnowledgeGraph> {
    const graph = this.knowledgeGraphRepo.create({
      ...data,
      organizationId,
      createdBy,
    });
    return this.knowledgeGraphRepo.save(graph);
  }

  async addGraphEntity(
    graphId: string,
    organizationId: string,
    data: Partial<GraphEntity>,
  ): Promise<GraphEntity> {
    const graph = await this.knowledgeGraphRepo.findOne({
      where: { id: graphId, organizationId },
    });
    if (!graph) {
      throw new NotFoundException(`Knowledge graph ${graphId} not found`);
    }
    const entity = this.graphEntityRepo.create({
      ...data,
      graphId,
    });
    return this.graphEntityRepo.save(entity);
  }

  async addGraphRelationship(
    graphId: string,
    organizationId: string,
    data: Partial<GraphRelationship>,
  ): Promise<GraphRelationship> {
    const graph = await this.knowledgeGraphRepo.findOne({
      where: { id: graphId, organizationId },
    });
    if (!graph) {
      throw new NotFoundException(`Knowledge graph ${graphId} not found`);
    }
    const relationship = this.graphRelationshipRepo.create({
      ...data,
      graphId,
    });
    return this.graphRelationshipRepo.save(relationship);
  }

  // ============================================================
  // Signals
  // ============================================================

  async createSignal(
    organizationId: string,
    data: Partial<Signal>,
  ): Promise<Signal> {
    const signal = this.signalRepo.create({
      ...data,
      organizationId,
    });
    return this.signalRepo.save(signal);
  }

  async findSignal(id: string, organizationId: string): Promise<Signal> {
    const signal = await this.signalRepo.findOne({
      where: { id, organizationId },
    });
    if (!signal) {
      throw new NotFoundException(`Signal ${id} not found`);
    }
    return signal;
  }

  async listSignals(
    organizationId: string,
    filters: { sourceModule?: string; entityType?: string; page?: number; limit?: number } = {},
  ): Promise<{ data: Signal[]; total: number }> {
    const query = this.signalRepo.createQueryBuilder('signal')
      .where('signal.organizationId = :organizationId', { organizationId });

    if (filters.sourceModule) {
      query.andWhere('signal.sourceModule = :sourceModule', { sourceModule: filters.sourceModule });
    }
    if (filters.entityType) {
      query.andWhere('signal.entityType = :entityType', { entityType: filters.entityType });
    }

    const page = filters.page || 1;
    const limit = filters.limit || 25;

    query.orderBy('signal.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  // ============================================================
  // Scheduled Jobs
  // ============================================================

  @Cron('*/15 * * * *')
  async processCorrelationRules(): Promise<void> {
    this.logger.debug('Processing correlation rules...');
    // Implementation for running correlation analysis
  }

  @Cron(CronExpression.EVERY_HOUR)
  async generateInsights(): Promise<void> {
    this.logger.debug('Generating cross-module insights...');
    // Implementation for generating insights from signals and correlations
  }
}