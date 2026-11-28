import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  StreamSource,
  StreamProcessor,
  StreamAlert,
  StreamAlertRule,
  StreamDashboard,
  StreamSourceType,
  StreamStatus,
  ProcessingMode,
  WindowType,
  AggregationType,
  PatternType,
  AlertSeverity,
  AlertStatus,
  StreamSourceDTO,
  StreamProcessorDTO,
  StreamAlertRuleDTO,
  StreamDashboardDTO,
  StreamQueryDTO,
  PatternDefinition,
  PatternNode,
} from '../entities/streaming-analytics.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { EnhancedEntitlementsService } from '../../entitlements/services/enhanced-entitlements.service';
import { AiMlService } from '../../ai-ml/ai-ml.service';

interface StreamExecutionContext {
  source: StreamSource;
  processor: StreamProcessor;
  checkpoint: Record<string, any>;
  watermark: number;
  state: Record<string, any>;
}

@Injectable()
export class StreamingAnalyticsService {
  private readonly logger = new Logger(StreamingAnalyticsService.name);
  private activeStreams: Map<string, StreamExecutionContext> = new Map();
  private alertCooldowns: Map<string, number> = new Map();

  constructor(
    @InjectRepository(StreamSource)
    private readonly sourceRepo: Repository<StreamSource>,
    @InjectRepository(StreamProcessor)
    private readonly processorRepo: Repository<StreamProcessor>,
    @InjectRepository(StreamAlert)
    private readonly alertRepo: Repository<StreamAlert>,
    @InjectRepository(StreamAlertRule)
    private readonly alertRuleRepo: Repository<StreamAlertRule>,
    @InjectRepository(StreamDashboard)
    private readonly dashboardRepo: Repository<StreamDashboard>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly entitlementsService: EnhancedEntitlementsService,
    private readonly aiMlService: AiMlService,
  ) {}

  // ============================================================
  // Stream Source Management
  // ============================================================

  async createStreamSource(
    organizationId: string,
    dto: StreamSourceDTO,
    createdBy: string,
  ): Promise<StreamSource> {
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'analytics.real_time_streaming',
      1,
    );

    const source = this.sourceRepo.create({
      organization_id: organizationId,
      name: dto.name,
      description: dto.description,
      source_type: dto.source_type,
      connection_config: dto.connection_config,
      schema: dto.schema,
      processing_config: {
        parallelism: 1,
        checkpoint_interval_ms: 60000,
        processing_mode: ProcessingMode.AT_LEAST_ONCE,
        backpressure_strategy: 'buffer',
        max_buffer_size: 10000,
        ...dto.processing_config,
      },
      status: StreamStatus.CREATED,
      metadata: {},
    });

    const saved = await this.sourceRepo.save(source);
    this.eventEmitter.emit('streaming.source.created', { source: saved });
    return saved;
  }

  async getStreamSource(organizationId: string, sourceId: string): Promise<StreamSource> {
    const source = await this.sourceRepo.findOne({
      where: { id: sourceId, organization_id: organizationId },
    });
    if (!source) throw new NotFoundException('Stream source not found');
    return source;
  }

  async listStreamSources(
    organizationId: string,
    filters: {
      source_type?: StreamSourceType;
      status?: StreamStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: StreamSource[]; total: number }> {
    const { source_type, status, page = 1, limit = 20 } = filters;
    const qb = this.sourceRepo
      .createQueryBuilder('src')
      .where('src.organization_id = :orgId', { orgId: organizationId })
      .andWhere('src.deleted_at IS NULL');

    if (source_type) qb.andWhere('src.source_type = :sourceType', { sourceType: source_type });
    if (status) qb.andWhere('src.status = :status', { status });

    qb.orderBy('src.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async startStreamSource(organizationId: string, sourceId: string, startedBy: string): Promise<StreamSource> {
    const source = await this.getStreamSource(organizationId, sourceId);

    if (source.status === StreamStatus.RUNNING) {
      throw new BadRequestException('Stream source is already running');
    }

    source.status = StreamStatus.STARTING;
    source.started_by = startedBy;
    source.started_at = new Date();
    await this.sourceRepo.save(source);

    // Initialize stream connection
    try {
      await this.initializeStreamConnection(source);
      source.status = StreamStatus.RUNNING;
      await this.sourceRepo.save(source);
      this.eventEmitter.emit('streaming.source.started', { source });
    } catch (error) {
      source.status = StreamStatus.ERROR;
      source.error_message = error.message;
      await this.sourceRepo.save(source);
      throw error;
    }

    return source;
  }

  async stopStreamSource(organizationId: string, sourceId: string, stoppedBy: string): Promise<StreamSource> {
    const source = await this.getStreamSource(organizationId, sourceId);

    if (source.status !== StreamStatus.RUNNING && source.status !== StreamStatus.DEGRADED) {
      throw new BadRequestException('Stream source is not running');
    }

    source.status = StreamStatus.STOPPING;
    await this.sourceRepo.save(source);

    // Close stream connection
    await this.closeStreamConnection(source);

    source.status = StreamStatus.STOPPED;
    source.stopped_at = new Date();
    await this.sourceRepo.save(source);

    this.eventEmitter.emit('streaming.source.stopped', { source });
    return source;
  }

  async updateStreamSource(
    organizationId: string,
    sourceId: string,
    updates: Partial<StreamSourceDTO>,
    updatedBy: string,
  ): Promise<StreamSource> {
    const source = await this.getStreamSource(organizationId, sourceId);

    if (source.status === StreamStatus.RUNNING) {
      throw new BadRequestException('Cannot update running stream source. Stop it first.');
    }

    Object.assign(source, updates);
    const saved = await this.sourceRepo.save(source);
    this.eventEmitter.emit('streaming.source.updated', { source: saved });
    return saved;
  }

  private async initializeStreamConnection(source: StreamSource): Promise<void> {
    // In production, establish connection to Kafka, Pulsar, etc.
    // For now, simulate
    this.logger.log(`Initializing stream connection for ${source.name} (${source.source_type})`);

    // Create execution context
    const context: StreamExecutionContext = {
      source,
      processor: null as any,
      checkpoint: {},
      watermark: Date.now(),
      state: {},
    };

    this.activeStreams.set(source.id, context);
  }

  private async closeStreamConnection(source: StreamSource): Promise<void> {
    this.logger.log(`Closing stream connection for ${source.name}`);
    this.activeStreams.delete(source.id);
  }

  // ============================================================
  // Stream Processor Management
  // ============================================================

  async createStreamProcessor(
    organizationId: string,
    dto: StreamProcessorDTO,
    createdBy: string,
  ): Promise<StreamProcessor> {
    await this.entitlementsService.assertFeatureAccess(
      organizationId,
      'analytics.real_time_streaming',
      1,
    );

    const source = await this.sourceRepo.findOne({
      where: { id: dto.source_id, organization_id: organizationId },
    });
    if (!source) throw new NotFoundException('Stream source not found');

    const processor = this.processorRepo.create({
      organization_id: organizationId,
      source_id: dto.source_id,
      name: dto.name,
      description: dto.description,
      processing_logic: dto.processing_logic,
      window_config: dto.window_config,
      aggregation_config: dto.aggregation_config,
      output_config: dto.output_config,
      scaling_config: dto.scaling_config,
      status: StreamStatus.CREATED,
      metrics: {
        events_processed: 0,
        events_per_second: 0,
        processing_latency_p50_ms: 0,
        processing_latency_p99_ms: 0,
        checkpoint_duration_ms: 0,
        backpressure_time_ms: 0,
        error_count: 0,
        dropped_events: 0,
      },
      metadata: {},
    });

    const saved = await this.processorRepo.save(processor);
    this.eventEmitter.emit('streaming.processor.created', { processor: saved });
    return saved;
  }

  async getStreamProcessor(organizationId: string, processorId: string): Promise<StreamProcessor> {
    const processor = await this.processorRepo.findOne({
      where: { id: processorId, organization_id: organizationId },
      relations: ['source'],
    });
    if (!processor) throw new NotFoundException('Stream processor not found');
    return processor;
  }

  async listStreamProcessors(
    organizationId: string,
    filters: {
      source_id?: string;
      status?: StreamStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: StreamProcessor[]; total: number }> {
    const { source_id, status, page = 1, limit = 20 } = filters;
    const qb = this.processorRepo
      .createQueryBuilder('proc')
      .where('proc.organization_id = :orgId', { orgId: organizationId })
      .andWhere('proc.deleted_at IS NULL');

    if (source_id) qb.andWhere('proc.source_id = :sourceId', { sourceId: source_id });
    if (status) qb.andWhere('proc.status = :status', { status });

    qb.orderBy('proc.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async startStreamProcessor(organizationId: string, processorId: string, startedBy: string): Promise<StreamProcessor> {
    const processor = await this.getStreamProcessor(organizationId, processorId);

    if (processor.status === StreamStatus.RUNNING) {
      throw new BadRequestException('Stream processor is already running');
    }

    if (processor.source.status !== StreamStatus.RUNNING) {
      throw new BadRequestException('Stream source must be running before starting processor');
    }

    processor.status = StreamStatus.STARTING;
    processor.started_by = startedBy;
    processor.started_at = new Date();
    await this.processorRepo.save(processor);

    try {
      await this.initializeStreamProcessor(processor);
      processor.status = StreamStatus.RUNNING;
      await this.processorRepo.save(processor);
      this.eventEmitter.emit('streaming.processor.started', { processor });
    } catch (error) {
      processor.status = StreamStatus.ERROR;
      processor.error_message = error.message;
      await this.processorRepo.save(processor);
      throw error;
    }

    return processor;
  }

  async stopStreamProcessor(organizationId: string, processorId: string, stoppedBy: string): Promise<StreamProcessor> {
    const processor = await this.getStreamProcessor(organizationId, processorId);

    if (processor.status !== StreamStatus.RUNNING && processor.status !== StreamStatus.DEGRADED) {
      throw new BadRequestException('Stream processor is not running');
    }

    processor.status = StreamStatus.STOPPING;
    await this.processorRepo.save(processor);

    await this.shutdownStreamProcessor(processor);

    processor.status = StreamStatus.STOPPED;
    processor.stopped_at = new Date();
    await this.processorRepo.save(processor);

    this.eventEmitter.emit('streaming.processor.stopped', { processor });
    return processor;
  }

  private async initializeStreamProcessor(processor: StreamProcessor): Promise<void> {
    this.logger.log(`Initializing stream processor ${processor.name}`);

    // Update execution context
    const context = this.activeStreams.get(processor.source_id);
    if (context) {
      context.processor = processor;
    }
  }

  private async shutdownStreamProcessor(processor: StreamProcessor): Promise<void> {
    this.logger.log(`Shutting down stream processor ${processor.name}`);
  }

  // ============================================================
  // Pattern Detection (Complex Event Processing)
  // ============================================================

  async detectPatterns(
    processorId: string,
    events: any[],
    patternDefinition: PatternDefinition,
  ): Promise<Array<{ pattern: string; matches: any[]; timestamp: Date }>> {
    const processor = await this.processorRepo.findOne({ where: { id: processorId } });
    if (!processor) throw new NotFoundException('Processor not found');

    const matches = this.evaluatePattern(events, patternDefinition.pattern);

    return matches.map(match => ({
      pattern: patternDefinition.name,
      matches: match.events,
      timestamp: new Date(),
    }));
  }

  private evaluatePattern(events: any[], pattern: PatternNode): Array<{ events: any[] }> {
    const matches: Array<{ events: any[] }> = [];

    switch (pattern.type) {
      case PatternType.SEQUENCE:
        if (pattern.children) {
          const sequenceMatches = this.findSequence(events, pattern.children, pattern.within_ms);
          matches.push(...sequenceMatches);
        }
        break;
      case PatternType.AND:
        if (pattern.children) {
          const andMatches = this.findAnd(events, pattern.children);
          matches.push(...andMatches);
        }
        break;
      case PatternType.OR:
        if (pattern.children) {
          const orMatches = this.findOr(events, pattern.children);
          matches.push(...orMatches);
        }
        break;
      case PatternType.NOT:
        if (pattern.children && pattern.children.length === 1) {
          const notMatches = this.findNot(events, pattern.children[0]);
          matches.push(...notMatches);
        }
        break;
      case PatternType.WITHIN:
        if (pattern.children && pattern.children.length === 1 && pattern.within_ms) {
          const withinMatches = this.findWithin(events, pattern.children[0], pattern.within_ms);
          matches.push(...withinMatches);
        }
        break;
      case PatternType.FOLLOWED_BY:
        if (pattern.children && pattern.children.length === 2) {
          const followedByMatches = this.findFollowedBy(events, pattern.children[0], pattern.children[1], pattern.within_ms);
          matches.push(...followedByMatches);
        }
        break;
      case PatternType.EVERY:
        if (pattern.children && pattern.children.length === 1) {
          const everyMatches = this.findEvery(events, pattern.children[0], pattern.quantifier);
          matches.push(...everyMatches);
        }
        break;
    }

    return matches;
  }

  private findSequence(events: any[], patterns: PatternNode[], withinMs?: number): Array<{ events: any[] }> {
    const matches: Array<{ events: any[] }> = [];
    const eventCount = events.length;

    for (let i = 0; i < eventCount; i++) {
      const sequence: any[] = [];
      let currentEventIndex = i;
      let matched = true;

      for (const pattern of patterns) {
        let found = false;
        for (let j = currentEventIndex; j < eventCount; j++) {
          if (this.matchesPattern(events[j], pattern)) {
            sequence.push(events[j]);
            currentEventIndex = j + 1;
            found = true;
            break;
          }
        }
        if (!found) {
          matched = false;
          break;
        }
      }

      if (matched && sequence.length === patterns.length) {
        // Check time window
        if (withinMs) {
          const firstTime = new Date(sequence[0].timestamp).getTime();
          const lastTime = new Date(sequence[sequence.length - 1].timestamp).getTime();
          if (lastTime - firstTime <= withinMs) {
            matches.push({ events: sequence });
          }
        } else {
          matches.push({ events: sequence });
        }
      }
    }

    return matches;
  }

  private findAnd(events: any[], patterns: PatternNode[]): Array<{ events: any[] }> {
    const matches: Array<{ events: any[] }> = [];

    for (const event of events) {
      let allMatch = true;
      for (const pattern of patterns) {
        if (!this.matchesPattern(event, pattern)) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        matches.push({ events: [event] });
      }
    }

    return matches;
  }

  private findOr(events: any[], patterns: PatternNode[]): Array<{ events: any[] }> {
    const matches: Array<{ events: any[] }> = [];

    for (const event of events) {
      for (const pattern of patterns) {
        if (this.matchesPattern(event, pattern)) {
          matches.push({ events: [event] });
          break;
        }
      }
    }

    return matches;
  }

  private findNot(events: any[], pattern: PatternNode): Array<{ events: any[] }> {
    const matches: Array<{ events: any[] }> = [];

    for (const event of events) {
      if (!this.matchesPattern(event, pattern)) {
        matches.push({ events: [event] });
      }
    }

    return matches;
  }

  private findWithin(events: any[], pattern: PatternNode, withinMs: number): Array<{ events: any[] }> {
    const matches: Array<{ events: any[] }> = [];

    for (let i = 0; i < events.length; i++) {
      if (this.matchesPattern(events[i], pattern)) {
        const windowStart = new Date(events[i].timestamp).getTime();
        const windowEvents = [events[i]];

        for (let j = i + 1; j < events.length; j++) {
          const eventTime = new Date(events[j].timestamp).getTime();
          if (eventTime - windowStart <= withinMs) {
            windowEvents.push(events[j]);
          } else {
            break;
          }
        }

        matches.push({ events: windowEvents });
      }
    }

    return matches;
  }

  private findFollowedBy(events: any[], patternA: PatternNode, patternB: PatternNode, withinMs?: number): Array<{ events: any[] }> {
    const matches: Array<{ events: any[] }> = [];

    for (let i = 0; i < events.length; i++) {
      if (this.matchesPattern(events[i], patternA)) {
        for (let j = i + 1; j < events.length; j++) {
          if (this.matchesPattern(events[j], patternB)) {
            if (withinMs) {
              const timeA = new Date(events[i].timestamp).getTime();
              const timeB = new Date(events[j].timestamp).getTime();
              if (timeB - timeA <= withinMs) {
                matches.push({ events: [events[i], events[j]] });
              }
            } else {
              matches.push({ events: [events[i], events[j]] });
            }
            break;
          }
        }
      }
    }

    return matches;
  }

  private findEvery(events: any[], pattern: PatternNode, quantifier?: { min: number; max?: number }): Array<{ events: any[] }> {
    const matches: Array<{ events: any[] }> = [];
    let count = 0;

    for (const event of events) {
      if (this.matchesPattern(event, pattern)) {
        count++;
        if (quantifier && quantifier.max && count > quantifier.max) {
          break;
        }
      }
    }

    if (!quantifier || count >= (quantifier?.min || 1)) {
      matches.push({ events: events.filter(e => this.matchesPattern(e, pattern)) });
    }

    return matches;
  }

  private matchesPattern(event: any, pattern: PatternNode): boolean {
    if (!pattern.condition) return true;

    try {
      // Simple condition evaluation - in production use expression language
      const condition = pattern.condition;
      for (const [key, value] of Object.entries(event)) {
        const regex = new RegExp(`\\b${key}\\b`, 'g');
        condition.replace(regex, JSON.stringify(value));
      }
      // eslint-disable-next-line no-eval
      return eval(condition);
    } catch {
      return false;
    }
  }

  // ============================================================
  // Windowed Aggregations
  // ============================================================

  async computeWindowedAggregation(
    processorId: string,
    events: any[],
    windowConfig: StreamProcessor['window_config'],
    aggregationConfig: StreamProcessor['aggregation_config'],
  ): Promise<any[]> {
    const processor = await this.processorRepo.findOne({ where: { id: processorId } });
    if (!processor) throw new NotFoundException('Processor not found');

    const windowedEvents = this.assignToWindows(events, windowConfig);
    const results: any[] = [];

    for (const [windowKey, windowEvents] of Object.entries(windowedEvents)) {
      const groups = this.groupEvents(windowEvents, aggregationConfig.group_by);

      for (const [groupKey, groupEvents] of Object.entries(groups)) {
        const result: any = { window_key: windowKey, group_key: groupKey };

        for (const agg of aggregationConfig.aggregations) {
          const values = groupEvents.map(e => this.getNestedValue(e, agg.field)).filter(v => v !== undefined);
          result[agg.output_field] = this.computeAggregation(values, agg.type, agg.parameters);
        }

        results.push(result);
      }
    }

    return results;
  }

  private assignToWindows(events: any[], windowConfig: StreamProcessor['window_config']): Record<string, any[]> {
    const windows: Record<string, any[]> = {};

    if (!windowConfig) return windows;

    for (const event of events) {
      const timestamp = new Date(event[windowConfig.window_type === WindowType.COUNT ? 'sequence' : 'timestamp']).getTime();
      let windowKey: string;

      switch (windowConfig.window_type) {
        case WindowType.TUMBLING:
          windowKey = Math.floor(timestamp / windowConfig.size_ms).toString();
          break;
        case WindowType.HOPPING:
          for (let start = Math.floor(timestamp / windowConfig.slide_ms!) * windowConfig.slide_ms!;
               start <= timestamp;
               start += windowConfig.slide_ms!) {
            const end = start + windowConfig.size_ms;
            if (timestamp < end) {
              windowKey = `${start}-${end}`;
              break;
            }
          }
          break;
        case WindowType.SESSION:
          // Session windows require stateful processing
          windowKey = `session_${timestamp}`;
          break;
        case WindowType.SLIDING:
          windowKey = `sliding_${Math.floor(timestamp / windowConfig.slide_ms!)}`;
          break;
        case WindowType.COUNT:
          windowKey = `count_${Math.floor(timestamp / windowConfig.count_size!)}`;
          break;
        case WindowType.GLOBAL:
          windowKey = 'global';
          break;
      }

      if (!windows[windowKey]) windows[windowKey] = [];
      windows[windowKey].push(event);
    }

    return windows;
  }

  private groupEvents(events: any[], groupBy: string[]): Record<string, any[]> {
    const groups: Record<string, any[]> = {};

    for (const event of events) {
      const key = groupBy.map(field => this.getNestedValue(event, field)).join('|');
      if (!groups[key]) groups[key] = [];
      groups[key].push(event);
    }

    return groups;
  }

  private computeAggregation(
    values: any[],
    type: AggregationType,
    parameters?: Record<string, any>,
  ): any {
    if (values.length === 0) return null;

    const numericValues = values.map(v => Number(v)).filter(v => !isNaN(v));

    switch (type) {
      case AggregationType.COUNT:
        return values.length;
      case AggregationType.SUM:
        return numericValues.reduce((a, b) => a + b, 0);
      case AggregationType.AVG:
        return numericValues.length > 0 ? numericValues.reduce((a, b) => a + b, 0) / numericValues.length : null;
      case AggregationType.MIN:
        return numericValues.length > 0 ? Math.min(...numericValues) : null;
      case AggregationType.MAX:
        return numericValues.length > 0 ? Math.max(...numericValues) : null;
      case AggregationType.PERCENTILE:
        const p = parameters?.percentile || 0.5;
        const sorted = numericValues.sort((a, b) => a - b);
        const index = Math.ceil(p * sorted.length) - 1;
        return sorted[Math.max(0, index)];
      case AggregationType.STDDEV:
        if (numericValues.length < 2) return 0;
        const mean = numericValues.reduce((a, b) => a + b, 0) / numericValues.length;
        const variance = numericValues.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / numericValues.length;
        return Math.sqrt(variance);
      case AggregationType.VARIANCE:
        if (numericValues.length < 2) return 0;
        const m = numericValues.reduce((a, b) => a + b, 0) / numericValues.length;
        return numericValues.reduce((a, b) => a + Math.pow(b - m, 2), 0) / numericValues.length;
      case AggregationType.FIRST:
        return values[0];
      case AggregationType.LAST:
        return values[values.length - 1];
      case AggregationType.COLLECT:
        return values;
      default:
        return null;
    }
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  // ============================================================
  // Alert Management
  // ============================================================

  async createAlertRule(
    organizationId: string,
    dto: StreamAlertRuleDTO,
    createdBy: string,
  ): Promise<StreamAlertRule> {
    const rule = this.alertRuleRepo.create({
      organization_id: organizationId,
      processor_id: dto.processor_id,
      name: dto.name,
      description: dto.description,
      condition: dto.condition,
      severity: dto.severity,
      cooldown_ms: dto.cooldown_ms ?? 300000,
      auto_resolve: dto.auto_resolve || false,
      auto_resolve_condition: dto.auto_resolve_condition,
      notification_channels: dto.notification_channels,
      enabled: dto.enabled ?? true,
      metadata: {},
    });

    const saved = await this.alertRuleRepo.save(rule);
    this.eventEmitter.emit('streaming.alert_rule.created', { rule: saved });
    return saved;
  }

  async getAlertRule(organizationId: string, ruleId: string): Promise<StreamAlertRule> {
    const rule = await this.alertRuleRepo.createQueryBuilder('rule')
      .where('rule.id = :ruleId', { ruleId })
      .andWhere('rule.organization_id = :organizationId', { organizationId })
      .andWhere('rule.deleted_at IS NULL')
      .getOne();
    if (!rule) throw new NotFoundException('Alert rule not found');
    return rule;
  }

  async updateAlertRule(
    organizationId: string,
    ruleId: string,
    updates: Partial<StreamAlertRuleDTO>,
  ): Promise<StreamAlertRule> {
    const rule = await this.getAlertRule(organizationId, ruleId);
    if (updates.processor_id) await this.getStreamProcessor(organizationId, updates.processor_id);

    const fields: Array<keyof StreamAlertRuleDTO> = [
      'processor_id', 'name', 'description', 'condition', 'severity', 'cooldown_ms',
      'auto_resolve', 'auto_resolve_condition', 'notification_channels', 'enabled',
    ];
    for (const field of fields) {
      if (updates[field] !== undefined) (rule as any)[field] = updates[field];
    }

    const saved = await this.alertRuleRepo.save(rule);
    this.eventEmitter.emit('streaming.alert_rule.updated', { rule: saved });
    return saved;
  }

  async deleteAlertRule(organizationId: string, ruleId: string): Promise<void> {
    const rule = await this.getAlertRule(organizationId, ruleId);
    rule.enabled = false;
    rule.deleted_at = new Date();
    await this.alertRuleRepo.save(rule);
    this.eventEmitter.emit('streaming.alert_rule.deleted', { ruleId, organizationId });
  }

  async listAlertRules(
    organizationId: string,
    filters: {
      processor_id?: string;
      enabled?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: StreamAlertRule[]; total: number }> {
    const { processor_id, enabled } = filters;
    const requestedPage = Number(filters.page ?? 1);
    const requestedLimit = Number(filters.limit ?? 20);
    const page = Number.isFinite(requestedPage) ? Math.max(1, Math.trunc(requestedPage)) : 1;
    const limit = Number.isFinite(requestedLimit) ? Math.min(100, Math.max(1, Math.trunc(requestedLimit))) : 20;
    const qb = this.alertRuleRepo
      .createQueryBuilder('rule')
      .where('rule.organization_id = :orgId', { orgId: organizationId })
      .andWhere('rule.deleted_at IS NULL');

    if (processor_id) qb.andWhere('rule.processor_id = :processorId', { processorId: processor_id });
    if (enabled !== undefined) qb.andWhere('rule.enabled = :enabled', { enabled });

    qb.orderBy('rule.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async evaluateAlertRules(processorId: string, data: any): Promise<void> {
    const rules = await this.alertRuleRepo.find({
      where: { processor_id: processorId, enabled: true },
    });

    for (const rule of rules) {
      const shouldAlert = await this.evaluateAlertCondition(rule, data);

      if (shouldAlert) {
        await this.triggerAlert(rule, data);
      } else if (rule.auto_resolve && rule.auto_resolve_condition) {
        await this.checkAutoResolve(rule, data);
      }
    }
  }

  private async evaluateAlertCondition(rule: StreamAlertRule, data: any): Promise<boolean> {
    const condition = rule.condition;
    const now = Date.now();
    const cooldownKey = `${rule.id}_${JSON.stringify(data)}`;

    // Check cooldown
    const lastAlert = this.alertCooldowns.get(cooldownKey);
    if (lastAlert && now - lastAlert < rule.cooldown_ms) {
      return false;
    }

    try {
      let result = false;

      switch (condition.type) {
        case 'threshold':
          const fieldValue = this.getNestedValue(data, condition.field);
          const threshold = condition.threshold;
          switch (condition.operator) {
            case 'gt': result = fieldValue > threshold; break;
            case 'gte': result = fieldValue >= threshold; break;
            case 'lt': result = fieldValue < threshold; break;
            case 'lte': result = fieldValue <= threshold; break;
            case 'eq': result = fieldValue === threshold; break;
            case 'neq': result = fieldValue !== threshold; break;
          }
          break;
        case 'anomaly':
          // In production, use ML-based anomaly detection
          result = false;
          break;
        case 'pattern':
          // Pattern matching
          result = false;
          break;
        case 'rate_of_change':
          // Rate of change detection
          result = false;
          break;
        case 'custom':
          // Custom expression
          result = this.evaluateExpression(condition.expression, data);
          break;
      }

      if (result) {
        this.alertCooldowns.set(cooldownKey, now);
      }

      return result;
    } catch (error) {
      this.logger.warn(`Alert condition evaluation failed: ${error.message}`);
      return false;
    }
  }

  private async triggerAlert(rule: StreamAlertRule, data: any): Promise<void> {
    const existingAlert = await this.alertRepo.findOne({
      where: {
        rule_id: rule.id,
        status: In([AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED]),
      },
    });

    if (existingAlert) {
      existingAlert.trigger_count += 1;
      existingAlert.last_triggered_at = new Date();
      existingAlert.trigger_data = data;
      await this.alertRepo.save(existingAlert);
    } else {
      const alert = this.alertRepo.create({
        organization_id: rule.organization_id,
        processor_id: rule.processor_id,
        rule_id: rule.id,
        rule_name: rule.name,
        description: rule.description,
        severity: rule.severity,
        status: AlertStatus.ACTIVE,
        trigger_data: data,
        context: {},
        first_triggered_at: new Date(),
        last_triggered_at: new Date(),
        trigger_count: 1,
        notifications_sent: [],
      });

      const saved = await this.alertRepo.save(alert);

      // Send notifications
      await this.sendAlertNotifications(saved, rule);
    }

    this.eventEmitter.emit('streaming.alert.triggered', { rule, data });
  }

  private async checkAutoResolve(rule: StreamAlertRule, data: any): Promise<void> {
    try {
      const shouldResolve = this.evaluateExpression(rule.auto_resolve_condition!, data);

      if (shouldResolve) {
        const activeAlerts = await this.alertRepo.find({
          where: {
            rule_id: rule.id,
            status: In([AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED]),
          },
        });

        for (const alert of activeAlerts) {
          alert.status = AlertStatus.RESOLVED;
          alert.resolved_at = new Date();
          alert.resolved_by = 'system';
          alert.resolution_notes = 'Auto-resolved based on condition';
          await this.alertRepo.save(alert);
        }
      }
    } catch (error) {
      this.logger.warn(`Auto-resolve evaluation failed: ${error.message}`);
    }
  }

  private async sendAlertNotifications(alert: StreamAlert, rule: StreamAlertRule): Promise<void> {
    for (const channel of rule.notification_channels) {
      try {
        // In production, integrate with notification services
        this.logger.log(`Sending ${channel.type} notification for alert ${alert.id}`);

        alert.notifications_sent = [
          ...(alert.notifications_sent || []),
          {
            channel: channel.type,
            recipient: channel.config.recipient || 'default',
            sent_at: new Date(),
            status: 'sent',
          },
        ];
        await this.alertRepo.save(alert);
      } catch (error) {
        this.logger.error(`Failed to send ${channel.type} notification: ${error.message}`);
      }
    }
  }

  async getAlerts(
    organizationId: string,
    filters: {
      processor_id?: string;
      rule_id?: string;
      status?: AlertStatus;
      severity?: AlertSeverity;
      date_from?: Date;
      date_to?: Date;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ items: StreamAlert[]; total: number }> {
    const { processor_id, rule_id, status, severity, date_from, date_to, page = 1, limit = 20 } = filters;
    const qb = this.alertRepo
      .createQueryBuilder('alert')
      .where('alert.organization_id = :orgId', { orgId: organizationId });

    if (processor_id) qb.andWhere('alert.processor_id = :processorId', { processorId: processor_id });
    if (rule_id) qb.andWhere('alert.rule_id = :ruleId', { ruleId: rule_id });
    if (status) qb.andWhere('alert.status = :status', { status });
    if (severity) qb.andWhere('alert.severity = :severity', { severity });
    if (date_from) qb.andWhere('alert.created_at >= :dateFrom', { dateFrom: date_from });
    if (date_to) qb.andWhere('alert.created_at <= :dateTo', { dateTo: date_to });

    qb.orderBy('alert.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async acknowledgeAlert(organizationId: string, alertId: string, userId: string): Promise<StreamAlert> {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: organizationId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    if (alert.status !== AlertStatus.ACTIVE) {
      throw new BadRequestException('Alert is not active');
    }

    alert.status = AlertStatus.ACKNOWLEDGED;
    alert.acknowledged_by = userId;
    alert.acknowledged_at = new Date();
    await this.alertRepo.save(alert);

    this.eventEmitter.emit('streaming.alert.acknowledged', { alert, userId });
    return alert;
  }

  async resolveAlert(
    organizationId: string,
    alertId: string,
    userId: string,
    notes?: string,
  ): Promise<StreamAlert> {
    const alert = await this.alertRepo.findOne({
      where: { id: alertId, organization_id: organizationId },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    if (alert.status === AlertStatus.RESOLVED) {
      throw new BadRequestException('Alert already resolved');
    }

    alert.status = AlertStatus.RESOLVED;
    alert.resolved_by = userId;
    alert.resolved_at = new Date();
    alert.resolution_notes = notes;
    await this.alertRepo.save(alert);

    this.eventEmitter.emit('streaming.alert.resolved', { alert, userId });
    return alert;
  }

  private evaluateExpression(expression: string, data: any): boolean {
    try {
      let expr = expression;
      for (const [key, value] of Object.entries(data)) {
        const regex = new RegExp(`\\b${key}\\b`, 'g');
        expr = expr.replace(regex, JSON.stringify(value));
      }
      // eslint-disable-next-line no-eval
      return eval(expr);
    } catch {
      return false;
    }
  }

  // ============================================================
  // Dashboard Management
  // ============================================================

  async createDashboard(
    organizationId: string,
    dto: StreamDashboardDTO,
    createdBy: string,
  ): Promise<StreamDashboard> {
    const dashboard = this.dashboardRepo.create({
      organization_id: organizationId,
      name: dto.name,
      description: dto.description,
      layout: dto.layout,
      is_public: dto.is_public || false,
      created_by: createdBy,
      metadata: {},
    });

    const saved = await this.dashboardRepo.save(dashboard);
    this.eventEmitter.emit('streaming.dashboard.created', { dashboard: saved });
    return saved;
  }

  async getDashboard(organizationId: string, dashboardId: string): Promise<StreamDashboard> {
    const dashboard = await this.dashboardRepo.findOne({
      where: { id: dashboardId, organization_id: organizationId },
    });
    if (!dashboard) throw new NotFoundException('Dashboard not found');
    return dashboard;
  }

  async listDashboards(
    organizationId: string,
    filters: { page?: number; limit?: number } = {},
  ): Promise<{ items: StreamDashboard[]; total: number }> {
    const { page = 1, limit = 20 } = filters;
    const qb = this.dashboardRepo
      .createQueryBuilder('dash')
      .where('dash.organization_id = :orgId', { orgId: organizationId })
      .andWhere('dash.deleted_at IS NULL')
      .orderBy('dash.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async queryStreamData(dto: StreamQueryDTO): Promise<any[]> {
    // In production, query stream processor state or time-series database
    // For now, return mock data
    return [
      { timestamp: new Date(), value: Math.random() * 100 },
      { timestamp: new Date(Date.now() - 60000), value: Math.random() * 100 },
      { timestamp: new Date(Date.now() - 120000), value: Math.random() * 100 },
    ];
  }

  // ============================================================
  // Metrics & Monitoring
  // ============================================================

  @Cron(CronExpression.EVERY_30_SECONDS)
  async collectMetrics(): Promise<void> {
    const runningProcessors = await this.processorRepo.find({
      where: { status: StreamStatus.RUNNING },
    });

    for (const processor of runningProcessors) {
      // In production, collect actual metrics from Flink/Kafka Streams
      processor.metrics = {
        events_processed: processor.metrics.events_processed + Math.floor(Math.random() * 1000),
        events_per_second: Math.floor(Math.random() * 10000),
        processing_latency_p50_ms: Math.floor(Math.random() * 50),
        processing_latency_p99_ms: Math.floor(Math.random() * 200),
        checkpoint_duration_ms: Math.floor(Math.random() * 1000),
        last_checkpoint_at: new Date(),
        backpressure_time_ms: Math.floor(Math.random() * 1000),
        error_count: processor.metrics.error_count + Math.floor(Math.random() * 5),
        dropped_events: processor.metrics.dropped_events + Math.floor(Math.random() * 10),
      };

      await this.processorRepo.save(processor);
    }

    const runningSources = await this.sourceRepo.find({
      where: { status: StreamStatus.RUNNING },
    });

    for (const source of runningSources) {
      source.metrics = {
        events_per_second: Math.floor(Math.random() * 10000),
        bytes_per_second: Math.floor(Math.random() * 1000000),
        processing_latency_ms: Math.floor(Math.random() * 50),
        backpressure_ratio: Math.random() * 0.1,
        error_rate: Math.random() * 0.01,
        checkpoint_duration_ms: Math.floor(Math.random() * 1000),
        last_checkpoint_at: new Date(),
      };

      await this.sourceRepo.save(source);
    }
  }

  async getProcessorMetrics(organizationId: string, processorId: string): Promise<any> {
    const processor = await this.getStreamProcessor(organizationId, processorId);
    return processor.metrics;
  }

  async getSourceMetrics(organizationId: string, sourceId: string): Promise<any> {
    const source = await this.getStreamSource(organizationId, sourceId);
    return source.metrics;
  }

  async getStreamingOverview(organizationId: string): Promise<{
    total_sources: number;
    running_sources: number;
    total_processors: number;
    running_processors: number;
    total_alerts: number;
    active_alerts: number;
    events_per_second: number;
    avg_latency_ms: number;
  }> {
    const [sources, processors, alerts] = await Promise.all([
      this.sourceRepo.find({ where: { organization_id: organizationId } }),
      this.processorRepo.find({ where: { organization_id: organizationId } }),
      this.alertRepo.find({
        where: { organization_id: organizationId, status: AlertStatus.ACTIVE },
      }),
    ]);

    const runningSources = sources.filter(s => s.status === StreamStatus.RUNNING).length;
    const runningProcessors = processors.filter(p => p.status === StreamStatus.RUNNING).length;
    const totalEventsPerSecond = sources.reduce((sum, s) => sum + (s.metrics?.events_per_second || 0), 0);
    const avgLatency = processors.length > 0
      ? processors.reduce((sum, p) => sum + (p.metrics?.processing_latency_p50_ms || 0), 0) / processors.length
      : 0;

    return {
      total_sources: sources.length,
      running_sources: runningSources,
      total_processors: processors.length,
      running_processors: runningProcessors,
      total_alerts: alerts.length,
      active_alerts: alerts.filter(a => a.status === AlertStatus.ACTIVE).length,
      events_per_second: totalEventsPerSecond,
      avg_latency_ms: Math.round(avgLatency),
    };
  }
}
