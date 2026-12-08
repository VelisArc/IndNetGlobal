import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { CepPattern, CepMatch, CepAlert, CepPatternType, CepActionType, CepStatus } from '../entities/complex-event-processing.entity';
import { StreamProcessor, ProcessorStatus } from '../entities/stream-processor.entity';
import { Organization } from '../../iam/entities/organization.entity';
import {
  CreateCepPatternDto,
  UpdateCepPatternDto,
  CepPatternFilterDto,
  CepMatchQueryDto,
  CepAlertQueryDto,
  CepAlertActionDto,
} from '../dto/cep.dto';

interface PatternMatch {
  patternId: string;
  eventId: string;
  matchedEvents: Record<string, any>[];
  extractedData: Record<string, any>;
  matchedAt: Date;
}

interface CompiledPattern {
  patternId: string;
  ast: PatternAST;
  complexity: number;
  windowConfig?: Record<string, any>;
  windowType?: string;
  windowSizeMs?: number;
  windowSlideMs?: number;
  actions: Record<string, any>[];
  actionConfig?: Record<string, any>;
}

interface PatternAST {
  type: string;
  operands?: PatternAST[];
  conditions?: Record<string, any>[];
  quantifier?: string;
  within?: number;
}

@Injectable()
export class CepService {
  private readonly logger = new Logger(CepService.name);
  private patternEngine: Map<string, CompiledPattern> = new Map();

  constructor(
    @InjectRepository(CepPattern)
    private readonly patternRepository: Repository<CepPattern>,
    @InjectRepository(CepMatch)
    private readonly matchRepository: Repository<CepMatch>,
    @InjectRepository(CepAlert)
    private readonly alertRepository: Repository<CepAlert>,
    @InjectRepository(StreamProcessor)
    private readonly processorRepository: Repository<StreamProcessor>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createPattern(
    dto: CreateCepPatternDto,
    organizationId: string,
    userId: string,
  ): Promise<CepPattern> {
    const organization = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    if (dto.processorId) {
      const processor = await this.processorRepository.findOne({
        where: { id: dto.processorId, organization_id: organizationId },
      });
      if (!processor) {
        throw new NotFoundException('Processor not found');
      }
    }

    const pattern = this.patternRepository.create({
      ...dto,
      processorId: dto.processorId,
      organizationId,
      createdBy: userId,
      status: CepStatus.DRAFT,
    });

    const saved = await this.patternRepository.save(pattern);

    this.eventEmitter.emit('cep.pattern.created', {
      patternId: saved.id,
      organizationId,
      patternType: saved.patternType,
    });

    return saved;
  }

  async compilePattern(patternId: string, userId: string): Promise<CepPattern> {
    const pattern = await this.patternRepository.findOne({
      where: { id: patternId },
      relations: ['processor'],
    });

    if (!pattern) {
      throw new NotFoundException('Pattern not found');
    }

    try {
      const compiled = this.compilePatternDefinition(pattern);
      this.patternEngine.set(patternId, compiled);

      pattern.status = CepStatus.ACTIVE;
      pattern.compilationResult = {
        success: true,
        compiledAt: new Date(),
        ast: compiled.ast,
        estimatedComplexity: compiled.complexity,
      };
      pattern.updatedBy = userId;

      const saved = await this.patternRepository.save(pattern);

      this.eventEmitter.emit('cep.pattern.compiled', {
        patternId,
        complexity: compiled.complexity,
      });

      return saved;
    } catch (error) {
      pattern.status = CepStatus.ERROR;
      pattern.compilationResult = {
        success: false,
        error: error.message,
        compiledAt: new Date(),
      };
      pattern.updatedBy = userId;
      await this.patternRepository.save(pattern);

      throw new BadRequestException(`Pattern compilation failed: ${error.message}`);
    }
  }

  async activatePattern(patternId: string, userId: string): Promise<CepPattern> {
    const pattern = await this.patternRepository.findOne({
      where: { id: patternId },
    });

    if (!pattern) {
      throw new NotFoundException('Pattern not found');
    }

    if (pattern.status === CepStatus.DRAFT) {
      await this.compilePattern(patternId, userId);
    } else if (pattern.status === CepStatus.ERROR) {
      throw new BadRequestException('Cannot activate pattern with compilation errors');
    } else if (pattern.status === CepStatus.ACTIVE) {
      return pattern;
    }

    pattern.status = CepStatus.ACTIVE;
    pattern.updatedBy = userId;

    if (pattern.processorId) {
      const processor = await this.processorRepository.findOne({
        where: { id: pattern.processorId },
      });
      if (processor && processor.status !== ProcessorStatus.ACTIVE) {
        processor.status = ProcessorStatus.ACTIVE;
        await this.processorRepository.save(processor);
      }
    }

    return this.patternRepository.save(pattern);
  }

  async pausePattern(patternId: string, userId: string): Promise<CepPattern> {
    const pattern = await this.patternRepository.findOne({
      where: { id: patternId },
    });

    if (!pattern) {
      throw new NotFoundException('Pattern not found');
    }

    pattern.status = CepStatus.PAUSED;
    pattern.updatedBy = userId;
    this.patternEngine.delete(patternId);

    return this.patternRepository.save(pattern);
  }

  async getPattern(patternId: string): Promise<CepPattern> {
    const pattern = await this.patternRepository.findOne({
      where: { id: patternId },
      relations: ['processor', 'organization'],
    });

    if (!pattern) {
      throw new NotFoundException('Pattern not found');
    }

    return pattern;
  }

  async listPatterns(
    organizationId: string,
    filters: CepPatternFilterDto = {},
  ): Promise<{ data: CepPattern[]; total: number }> {
    const { status, patternType, processorId, search, page = 1, limit = 20 } = filters;

    const query = this.patternRepository
      .createQueryBuilder('pattern')
      .where('pattern.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('pattern.processor', 'processor')
      .orderBy('pattern.created_at', 'DESC');

    if (status) {
      query.andWhere('pattern.status = :status', { status });
    }

    if (patternType) {
      query.andWhere('pattern.patternType = :patternType', { patternType });
    }

    if (processorId) {
      query.andWhere('pattern.processor_id = :processorId', { processorId });
    }

    if (search) {
      query.andWhere('(pattern.name ILIKE :search OR pattern.description ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    query.skip((page - 1) * limit).take(limit);

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async updatePattern(
    patternId: string,
    dto: UpdateCepPatternDto,
    userId: string,
  ): Promise<CepPattern> {
    const pattern = await this.getPattern(patternId);

    if (pattern.status === CepStatus.ACTIVE && (dto.patternDefinition || dto.conditions || dto.windowConfig)) {
      throw new BadRequestException('Cannot modify active pattern definition. Pause first.');
    }

    Object.assign(pattern, dto, { updatedBy: userId });

    if (dto.patternDefinition || dto.conditions || dto.windowConfig) {
      pattern.status = CepStatus.DRAFT;
      pattern.compilationResult = null;
      this.patternEngine.delete(patternId);
    }

    return this.patternRepository.save(pattern);
  }

  async deletePattern(patternId: string): Promise<void> {
    const pattern = await this.getPattern(patternId);

    if (pattern.status === CepStatus.ACTIVE) {
      throw new BadRequestException('Cannot delete active pattern. Pause first.');
    }

    this.patternEngine.delete(patternId);
    await this.patternRepository.remove(pattern);
  }

  async processEvent(
    processorId: string,
    event: Record<string, any>,
  ): Promise<PatternMatch[]> {
    const patterns = await this.patternRepository.find({
      where: { processorId, status: CepStatus.ACTIVE },
    });

    const matches: PatternMatch[] = [];

    for (const pattern of patterns) {
      const compiled = this.patternEngine.get(pattern.id);
      if (!compiled) {
        this.logger.warn(`Pattern ${pattern.id} not compiled, skipping`);
        continue;
      }

      const match = this.executePattern(compiled, pattern, event);
      if (match) {
        matches.push(match);
        await this.recordMatch(pattern, match);
        await this.executeActions(pattern, match);
      }
    }

    return matches;
  }

  async processEventBatch(
    processorId: string,
    events: Record<string, any>[],
  ): Promise<PatternMatch[]> {
    const allMatches: PatternMatch[] = [];

    for (const event of events) {
      const matches = await this.processEvent(processorId, event);
      allMatches.push(...matches);
    }

    return allMatches;
  }

  async getMatches(query: CepMatchQueryDto): Promise<{ data: CepMatch[]; total: number }> {
    const { patternId, eventId, fromDate, toDate, limit = 100, offset = 0 } = query;

    const qb = this.matchRepository
      .createQueryBuilder('match')
      .orderBy('match.matched_at', 'DESC');

    if (patternId) {
      qb.where('match.pattern_id = :patternId', { patternId });
    }

    if (eventId) {
      qb.andWhere('match.event_id = :eventId', { eventId });
    }

    if (fromDate) {
      qb.andWhere('match.matched_at >= :fromDate', { fromDate });
    }

    if (toDate) {
      qb.andWhere('match.matched_at <= :toDate', { toDate });
    }

    qb.skip(offset).take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async getAlerts(query: CepAlertQueryDto): Promise<{ data: CepAlert[]; total: number }> {
    const { patternId, status, severity, fromDate, toDate, limit = 100, offset = 0 } = query;

    const qb = this.alertRepository
      .createQueryBuilder('alert')
      .leftJoinAndSelect('alert.organization', 'org')
      .orderBy('alert.created_at', 'DESC');

    if (patternId) {
      qb.where('alert.pattern_id = :patternId', { patternId });
    }

    if (status) {
      qb.andWhere('alert.status = :status', { status });
    }

    if (severity) {
      qb.andWhere('alert.severity = :severity', { severity });
    }

    if (fromDate) {
      qb.andWhere('alert.created_at >= :fromDate', { fromDate });
    }

    if (toDate) {
      qb.andWhere('alert.created_at <= :toDate', { toDate });
    }

    qb.skip(offset).take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total };
  }

  async acknowledgeAlert(alertId: string, dto: CepAlertActionDto): Promise<CepAlert> {
    const alert = await this.alertRepository.findOne({ where: { id: alertId } });

    if (!alert) {
      throw new NotFoundException('Alert not found');
    }

    alert.status = 'acknowledged';
    alert.acknowledgedBy = dto.acknowledgedBy;
    alert.acknowledgedAt = new Date();

    return this.alertRepository.save(alert);
  }

  async resolveAlert(alertId: string, dto: CepAlertActionDto): Promise<CepAlert> {
    const alert = await this.alertRepository.findOne({ where: { id: alertId } });

    if (!alert) {
      throw new NotFoundException('Alert not found');
    }

    alert.status = 'resolved';
    alert.resolvedBy = dto.resolvedBy;
    alert.resolvedAt = new Date();

    return this.alertRepository.save(alert);
  }

  async getPatternStats(patternId: string): Promise<any> {
    const pattern = await this.getPattern(patternId);

    const matches = await this.matchRepository.count({ where: { patternId } });
    const alerts = await this.alertRepository.count({ where: { patternId } });
    const openAlerts = await this.alertRepository.count({
      where: { patternId, status: 'open' },
    });
    const criticalAlerts = await this.alertRepository.count({
      where: { patternId, severity: 'critical' },
    });

    const recentMatches = await this.matchRepository.find({
      where: { patternId },
      order: { matchedAt: 'DESC' },
      take: 10,
    });

    const avgProcessingTime = recentMatches.length > 0
      ? recentMatches.reduce((sum, m) => sum + (m.processingTimeMs || 0), 0) / recentMatches.length
      : 0;

    return {
      patternId: pattern.id,
      patternName: pattern.name,
      status: pattern.status,
      patternType: pattern.patternType,
      totalMatches: matches,
      totalAlerts: alerts,
      openAlerts,
      criticalAlerts,
      matchCount: pattern.matchCount,
      alertCount: pattern.alertCount,
      errorCount: pattern.errorCount,
      avgProcessingTimeMs: avgProcessingTime,
      lastMatchAt: pattern.lastMatchAt,
      lastErrorAt: pattern.lastErrorAt,
      lastError: pattern.lastError,
      recentMatches: recentMatches.map((m) => ({
        id: m.id,
        matchedAt: m.matchedAt,
        processingTimeMs: m.processingTimeMs,
      })),
    };
  }

  async getOrganizationStats(organizationId: string): Promise<any> {
    const patterns = await this.patternRepository.find({
      where: { organizationId },
    });

    const activePatterns = patterns.filter((p) => p.status === CepStatus.ACTIVE).length;
    const totalMatches = patterns.reduce((sum, p) => sum + p.matchCount, 0);
    const totalAlerts = patterns.reduce((sum, p) => sum + p.alertCount, 0);

    const alertsBySeverity = await this.alertRepository
      .createQueryBuilder('alert')
      .where('alert.organization_id = :organizationId', { organizationId })
      .select('alert.severity', 'severity')
      .addSelect('COUNT(*)', 'count')
      .groupBy('alert.severity')
      .getRawMany();

    const alertsByStatus = await this.alertRepository
      .createQueryBuilder('alert')
      .where('alert.organization_id = :organizationId', { organizationId })
      .select('alert.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('alert.status')
      .getRawMany();

    return {
      totalPatterns: patterns.length,
      activePatterns,
      draftPatterns: patterns.filter((p) => p.status === CepStatus.DRAFT).length,
      pausedPatterns: patterns.filter((p) => p.status === CepStatus.PAUSED).length,
      errorPatterns: patterns.filter((p) => p.status === CepStatus.ERROR).length,
      totalMatches,
      totalAlerts,
      alertsBySeverity,
      alertsByStatus,
      patternsByType: this.groupBy(patterns, 'patternType'),
    };
  }

  private compilePatternDefinition(pattern: CepPattern): CompiledPattern {
    const ast = this.parsePatternDefinition(pattern.patternDefinition, pattern.conditions);
    const complexity = this.estimateComplexity(ast);

    return {
      patternId: pattern.id,
      ast,
      complexity,
      windowConfig: pattern.windowConfig,
      windowType: pattern.windowType,
      windowSizeMs: pattern.windowSizeMs,
      windowSlideMs: pattern.windowSlideMs,
      actions: pattern.actions,
      actionConfig: pattern.actionConfig,
    };
  }

  private parsePatternDefinition(
    definition: Record<string, any>,
    conditions?: Record<string, any>[],
  ): PatternAST {
    return {
      type: definition.type || 'sequence',
      operands: definition.operands || [],
      conditions: conditions || [],
      quantifier: definition.quantifier,
      within: definition.within,
    };
  }

  private estimateComplexity(ast: PatternAST): number {
    let complexity = 1;

    const traverse = (node: PatternAST) => {
      complexity += 1;
      if (node.operands) {
        for (const operand of node.operands) {
          traverse(operand);
        }
      }
      if (node.conditions) {
        complexity += node.conditions.length;
      }
    };

    traverse(ast);
    return complexity;
  }

  private executePattern(
    compiled: CompiledPattern,
    pattern: CepPattern,
    event: Record<string, any>,
  ): PatternMatch | null {
    const startTime = Date.now();

    const matched = this.evaluatePattern(compiled.ast, event);

    if (!matched) {
      return null;
    }

    const processingTimeMs = Date.now() - startTime;

    return {
      patternId: pattern.id,
      eventId: event.id || `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      matchedEvents: [event],
      extractedData: this.extractData(compiled.ast, event),
      matchedAt: new Date(),
    };
  }

  private evaluatePattern(ast: PatternAST, event: Record<string, any>): boolean {
    switch (ast.type) {
      case 'sequence':
        return ast.operands?.every((op) => this.evaluatePattern(op, event)) ?? true;
      case 'conjunction':
        return ast.operands?.every((op) => this.evaluatePattern(op, event)) ?? true;
      case 'disjunction':
        return ast.operands?.some((op) => this.evaluatePattern(op, event)) ?? false;
      case 'negation':
        return !ast.operands?.[0] ? true : !this.evaluatePattern(ast.operands[0], event);
      case 'condition':
        return this.evaluateCondition(ast, event);
      default:
        return true;
    }
  }

  private evaluateCondition(ast: PatternAST, event: Record<string, any>): boolean {
    const condition = ast.conditions?.[0];
    if (!condition) return true;

    const fieldValue = this.getNestedValue(event, condition.field);
    const operator = condition.operator;

    switch (operator) {
      case 'eq':
        return fieldValue === condition.value;
      case 'neq':
        return fieldValue !== condition.value;
      case 'gt':
        return fieldValue > condition.value;
      case 'gte':
        return fieldValue >= condition.value;
      case 'lt':
        return fieldValue < condition.value;
      case 'lte':
        return fieldValue <= condition.value;
      case 'in':
        return condition.value?.includes(fieldValue);
      case 'nin':
        return !condition.value?.includes(fieldValue);
      case 'contains':
        return String(fieldValue).includes(String(condition.value));
      case 'regex':
        return new RegExp(condition.value).test(String(fieldValue));
      case 'exists':
        return fieldValue !== undefined && fieldValue !== null;
      default:
        return true;
    }
  }

  private getNestedValue(obj: Record<string, any>, path: string): any {
    return path.split('.').reduce((o, p) => o?.[p], obj);
  }

  private extractData(ast: PatternAST, event: Record<string, any>): Record<string, any> {
    const extracted: Record<string, any> = {};

    const traverse = (node: PatternAST) => {
      if (node.type === 'condition' && node.conditions) {
        for (const cond of node.conditions) {
          extracted[cond.field] = this.getNestedValue(event, cond.field);
        }
      }
      if (node.operands) {
        for (const operand of node.operands) {
          traverse(operand);
        }
      }
    };

    traverse(ast);
    return extracted;
  }

  private async recordMatch(pattern: CepPattern, match: PatternMatch): Promise<void> {
    const cepMatch = this.matchRepository.create({
      patternId: pattern.id,
      eventId: match.eventId,
      matchedEvents: match.matchedEvents,
      extractedData: match.extractedData,
      matchedAt: match.matchedAt,
      processingTimeMs: match.matchedAt.getTime() - Date.now(),
    });

    await this.matchRepository.save(cepMatch);

    pattern.matchCount++;
    pattern.lastMatchAt = match.matchedAt;
    await this.patternRepository.save(pattern);

    this.eventEmitter.emit('cep.match', {
      patternId: pattern.id,
      matchId: cepMatch.id,
      eventId: match.eventId,
    });
  }

  private async executeActions(pattern: CepPattern, match: PatternMatch): Promise<void> {
    const actionResults: Record<string, any>[] = [];

    for (const action of pattern.actions) {
      try {
        const result = await this.executeAction(action, pattern, match);
        actionResults.push({ action: action.type, success: true, result });
      } catch (error) {
        actionResults.push({ action: action.type, success: false, error: error.message });
        this.logger.error(`Action ${action.type} failed for pattern ${pattern.id}`, error);
      }
    }

    await this.matchRepository.update(
      { patternId: pattern.id, eventId: match.eventId },
      { actionResults },
    );

    for (const action of pattern.actions) {
      if (action.type === CepActionType.ALERT) {
        await this.createAlert(pattern, match, action.config);
      }
    }
  }

  private async executeAction(
    action: Record<string, any>,
    pattern: CepPattern,
    match: PatternMatch,
  ): Promise<any> {
    switch (action.type) {
      case CepActionType.TRANSFORM:
        return this.transformEvent(match.matchedEvents[0], action.config);
      case CepActionType.ENRICH:
        return this.enrichEvent(match.matchedEvents[0], action.config);
      case CepActionType.ROUTE:
        return this.routeEvent(match.matchedEvents[0], action.config);
      case CepActionType.AGGREGATE:
        return this.aggregateEvents(pattern.id, action.config);
      case CepActionType.CALL_WEBHOOK:
        return this.callWebhook(action.config, match);
      case CepActionType.TRIGGER_WORKFLOW:
        return this.triggerWorkflow(action.config, match);
      case CepActionType.STORE:
        return this.storeEvent(match.matchedEvents[0], action.config);
      default:
        return { status: 'unknown_action' };
    }
  }

  private transformEvent(event: Record<string, any>, config: Record<string, any>): any {
    return { ...event, transformed: true, timestamp: new Date() };
  }

  private enrichEvent(event: Record<string, any>, config: Record<string, any>): any {
    return { ...event, enriched: true, enrichmentData: config };
  }

  private routeEvent(event: Record<string, any>, config: Record<string, any>): any {
    return { routed: true, targetTopic: config.targetTopic };
  }

  private aggregateEvents(patternId: string, config: Record<string, any>): any {
    return { aggregated: true, patternId, config };
  }

  private async callWebhook(config: Record<string, any>, match: PatternMatch): Promise<any> {
    return { webhookCalled: true, url: config.url };
  }

  private async triggerWorkflow(config: Record<string, any>, match: PatternMatch): Promise<any> {
    return { workflowTriggered: true, workflowId: config.workflowId };
  }

  private async storeEvent(event: Record<string, any>, config: Record<string, any>): Promise<any> {
    return { stored: true, targetStore: config.targetStore };
  }

  private async createAlert(
    pattern: CepPattern,
    match: PatternMatch,
    config: Record<string, any>,
  ): Promise<void> {
    const alert = this.alertRepository.create({
      patternId: pattern.id,
      matchId: match.eventId,
      title: config.title || `Pattern matched: ${pattern.name}`,
      description: config.description || `Event ${match.eventId} matched pattern ${pattern.name}`,
      severity: config.severity || 'warning',
      status: 'open',
      context: config.context,
      matchedEvents: match.matchedEvents,
      suggestedActions: config.suggestedActions,
      organizationId: pattern.organizationId,
    });

    await this.alertRepository.save(alert);

    pattern.alertCount++;
    await this.patternRepository.save(pattern);

    this.eventEmitter.emit('cep.alert.created', {
      alertId: alert.id,
      patternId: pattern.id,
      severity: alert.severity,
    });
  }

  private groupBy<T>(array: T[], key: keyof T): Record<string, number> {
    return array.reduce((acc, item) => {
      const value = String(item[key]);
      acc[value] = (acc[value] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupOldMatches(): Promise<void> {
    const cutoffDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    await this.matchRepository
      .createQueryBuilder()
      .delete()
      .where('matched_at < :cutoffDate', { cutoffDate })
      .execute();

    this.logger.log('Cleaned up old CEP matches');
  }
}