import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventPattern, PatternType, PatternStatus, PatternCondition, Quantifier, TemporalRelation, PatternAction, PatternWindowConfig, PatternMetrics } from '../entities/event-pattern.entity';
import { RealtimeMetric } from '../entities/realtime-metric.entity';
import { RealtimeAlert, RealtimeAlertType, RealtimeAlertSeverity, RealtimeAlertStatus } from '../entities/realtime-alert.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export interface EventRecord {
  eventId: string;
  eventType: string;
  timestamp: Date;
  payload: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface PatternMatch {
  patternId: string;
  patternName: string;
  matchId: string;
  matchedEvents: EventRecord[];
  startTime: Date;
  endTime: Date;
  variables: Record<string, any>;
  actions: PatternActionResult[];
}

export interface PatternActionResult {
  actionId: string;
  type: string;
  result: any;
  success: boolean;
  error?: string;
}

export interface CEPEngineStats {
  patternsActive: number;
  eventsProcessed: number;
  matchesFound: number;
  actionsExecuted: number;
  avgLatencyMs: number;
}

@Injectable()
export class ComplexEventProcessingService implements OnModuleInit {
  readonly logger = new Logger(ComplexEventProcessingService.name);
  private activePatterns: Map<string, PatternMatcher> = new Map();
  private eventBuffers: Map<string, EventRecord[]> = new Map();
  private stats: CEPEngineStats = {
    patternsActive: 0,
    eventsProcessed: 0,
    matchesFound: 0,
    actionsExecuted: 0,
    avgLatencyMs: 0,
  };

  constructor(
    @InjectRepository(EventPattern)
    private readonly patternRepo: Repository<EventPattern>,
    @InjectRepository(RealtimeAlert)
    private readonly alertRepo: Repository<RealtimeAlert>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
  ) {}

  async onModuleInit() {
    try {
      await this.loadActivePatterns();
      this.logger.log('ComplexEventProcessingService initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async loadActivePatterns() {
    const patterns = await this.patternRepo.find({
      where: { status: PatternStatus.ACTIVE },
    });

    for (const pattern of patterns) {
      try {
        await this.activatePattern(pattern.id);
      } catch (error) {
        this.logger.error(`Failed to activate pattern ${pattern.id}:`, error);
      }
    }
  }

  async createPattern(data: {
    organizationId: string;
    name: string;
    description?: string;
    patternType: PatternType;
    patternDefinition: any;
    conditions?: PatternCondition[];
    actions?: PatternAction[];
    windowConfig?: PatternWindowConfig;
    outputConfig?: any;
    priority?: number;
    caseSensitive?: boolean;
    createdBy?: string;
  }): Promise<EventPattern> {
    const pattern = this.patternRepo.create({
      ...data,
      status: PatternStatus.DRAFT,
      matchCount: 0,
      avgMatchLatencyMs: 0,
      falsePositiveRate: 0,
      metrics: this.getInitialPatternMetrics(),
    });

    return this.patternRepo.save(pattern);
  }

  async activatePattern(patternId: string): Promise<void> {
    const pattern = await this.patternRepo.findOne({ where: { id: patternId } });
    if (!pattern) throw new Error('Pattern not found');

    if (pattern.status === PatternStatus.ACTIVE) {
      this.logger.warn(`Pattern ${patternId} is already active`);
      return;
    }

    const matcher = new PatternMatcher(pattern, this);
    await matcher.initialize();
    this.activePatterns.set(patternId, matcher);

    await this.patternRepo.update(patternId, { status: PatternStatus.ACTIVE });
    this.stats.patternsActive++;
    this.logger.log(`Pattern ${patternId} activated`);
  }

  async deactivatePattern(patternId: string): Promise<void> {
    const matcher = this.activePatterns.get(patternId);
    if (!matcher) {
      this.logger.warn(`Pattern ${patternId} is not active`);
      return;
    }

    await matcher.shutdown();
    this.activePatterns.delete(patternId);

    await this.patternRepo.update(patternId, { status: PatternStatus.PAUSED });
    this.stats.patternsActive--;
    this.logger.log(`Pattern ${patternId} deactivated`);
  }

  async processEvent(event: EventRecord): Promise<PatternMatch[]> {
    const startTime = Date.now();
    this.stats.eventsProcessed++;

    const matches: PatternMatch[] = [];

    for (const [patternId, matcher] of this.activePatterns) {
      try {
        const patternMatches = await matcher.processEvent(event);
        matches.push(...patternMatches);
      } catch (error) {
        this.logger.error(`Error processing event for pattern ${patternId}:`, error);
      }
    }

    for (const match of matches) {
      this.stats.matchesFound++;
      await this.executeActions(match);
    }

    this.stats.avgLatencyMs = (this.stats.avgLatencyMs + (Date.now() - startTime)) / 2;

    return matches;
  }

  async processEventBatch(events: EventRecord[]): Promise<PatternMatch[]> {
    const allMatches: PatternMatch[] = [];

    for (const event of events) {
      const matches = await this.processEvent(event);
      allMatches.push(...matches);
    }

    return allMatches;
  }

  private async executeActions(match: PatternMatch): Promise<void> {
    const pattern = await this.patternRepo.findOne({ where: { id: match.patternId } });
    if (!pattern || !pattern.actions) return;

    for (const action of pattern.actions) {
      try {
        const result = await this.executeAction(action, match);
        match.actions.push({
          actionId: action.id,
          type: action.type,
          result,
          success: true,
        });
        this.stats.actionsExecuted++;
      } catch (error) {
        match.actions.push({
          actionId: action.id,
          type: action.type,
          result: null,
          success: false,
          error: error.message,
        });
        this.logger.error(`Action ${action.id} failed:`, error);
      }
    }
  }

  private async executeAction(action: PatternAction, match: PatternMatch): Promise<any> {
    switch (action.type) {
      case 'alert':
        return this.createAlertFromMatch(action, match);
      case 'enrich':
        return this.enrichEvent(action, match);
      case 'transform':
        return this.transformEvent(action, match);
      case 'route':
        return this.routeEvent(action, match);
      case 'aggregate':
        return this.aggregateEvents(action, match);
      case 'suppress':
        return this.suppressAlert(action, match);
      case 'custom':
        return this.executeCustomAction(action, match);
      default:
        throw new Error(`Unknown action type: ${action.type}`);
    }
  }

  private async createAlertFromMatch(action: PatternAction, match: PatternMatch): Promise<any> {
    const config = action.config;
    const pattern = await this.patternRepo.findOne({ where: { id: match.patternId } });

    const alert = this.alertRepo.create({
      organizationId: pattern?.organizationId || '',
      alertType: RealtimeAlertType.PATTERN_MATCH,
      severity: config.severity || RealtimeAlertSeverity.WARNING,
      status: RealtimeAlertStatus.FIRING,
      title: config.title || `Pattern matched: ${match.patternName}`,
      description: config.description || `Pattern ${match.patternName} matched with ${match.matchedEvents.length} events`,
      labels: {
        patternId: match.patternId,
        matchId: match.matchId,
        ...config.labels,
      },
      value: match.matchedEvents.length,
      threshold: 1,
      condition: 'gte',
      context: {
        patternId: match.patternId,
        patternName: match.patternName,
        matchedEvents: match.matchedEvents.map(e => e.eventId),
        variables: match.variables,
      },
      annotations: config.annotations || {},
      startsAt: match.startTime,
      patternId: match.patternId,
    } as any);

    const savedAlert = (await this.alertRepo.save(alert) as unknown) as RealtimeAlert;
    return { alertId: savedAlert.id };
  }

  private async enrichEvent(action: PatternAction, match: PatternMatch): Promise<any> {
    return { enriched: true, fields: action.config.fields };
  }

  private async transformEvent(action: PatternAction, match: PatternMatch): Promise<any> {
    return { transformed: true, output: action.config.output };
  }

  private async routeEvent(action: PatternAction, match: PatternMatch): Promise<any> {
    return { routed: true, destination: action.config.destination };
  }

  private async aggregateEvents(action: PatternAction, match: PatternMatch): Promise<any> {
    return { aggregated: true, result: action.config.aggregation };
  }

  private async suppressAlert(action: PatternAction, match: PatternMatch): Promise<any> {
    return { suppressed: true, reason: action.config.reason };
  }

  private async executeCustomAction(action: PatternAction, match: PatternMatch): Promise<any> {
    return { custom: true, handler: action.config.handler };
  }

  async getPatternMetrics(patternId: string): Promise<PatternMetrics | null> {
    const matcher = this.activePatterns.get(patternId);
    if (matcher) {
      return matcher.getMetrics();
    }

    const pattern = await this.patternRepo.findOne({ where: { id: patternId } });
    return pattern?.metrics || null;
  }

  async listPatterns(organizationId: string, status?: PatternStatus): Promise<EventPattern[]> {
    const where: any = { organizationId };
    if (status) where.status = status;
    return this.patternRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async getPattern(patternId: string): Promise<EventPattern | null> {
    return this.patternRepo.findOne({ where: { id: patternId } });
  }

  async updatePattern(patternId: string, data: Partial<EventPattern>): Promise<EventPattern | null> {
    const wasActive = this.activePatterns.has(patternId);
    if (wasActive) {
      await this.deactivatePattern(patternId);
    }

    await this.patternRepo.update(patternId, data);

    if (wasActive && data.status === PatternStatus.ACTIVE) {
      await this.activatePattern(patternId);
    }

    return this.getPattern(patternId);
  }

  async deletePattern(patternId: string): Promise<void> {
    if (this.activePatterns.has(patternId)) {
      await this.deactivatePattern(patternId);
    }
    await this.patternRepo.delete(patternId);
  }

  getEngineStats(): CEPEngineStats {
    return { ...this.stats };
  }

  getInitialPatternMetrics(): PatternMetrics {
    return {
      totalMatches: 0,
      matchesPerSecond: 0,
      avgLatencyMs: 0,
      maxLatencyMs: 0,
      falsePositives: 0,
      truePositives: 0,
      precision: 0,
      recall: 0,
    };
  }
}

class PatternMatcher {
  private pattern: EventPattern;
  private service: ComplexEventProcessingService;
  private state: Map<string, any> = new Map();
  private eventSequence: EventRecord[] = [];
  private windowStart: Date = new Date();
  private metrics: PatternMetrics;

  constructor(pattern: EventPattern, service: ComplexEventProcessingService) {
    this.pattern = pattern;
    this.service = service;
    this.metrics = pattern.metrics || service.getInitialPatternMetrics();
  }

  async initialize(): Promise<void> {
    this.service.logger.debug(`Initializing pattern matcher for ${this.pattern.id}`);
    this.resetWindow();
  }

  async shutdown(): Promise<void> {
    this.service.logger.debug(`Shutting down pattern matcher for ${this.pattern.id}`);
    this.state.clear();
    this.eventSequence = [];
  }

  async processEvent(event: EventRecord): Promise<PatternMatch[]> {
    this.eventSequence.push(event);
    this.trimEventSequence();

    const matches: PatternMatch[] = [];

    switch (this.pattern.patternType) {
      case PatternType.SEQUENCE:
        matches.push(...await this.matchSequence(event));
        break;
      case PatternType.ABSENCE:
        matches.push(...await this.matchAbsence(event));
        break;
      case PatternType.TEMPORAL:
        matches.push(...await this.matchTemporal(event));
        break;
      case PatternType.THRESHOLD:
        matches.push(...await this.matchThreshold(event));
        break;
      case PatternType.AGGREGATION:
        matches.push(...await this.matchAggregation(event));
        break;
      case PatternType.CORRELATION:
        matches.push(...await this.matchCorrelation(event));
        break;
      case PatternType.ANOMALY:
        matches.push(...await this.matchAnomaly(event));
        break;
    }

    for (const match of matches) {
      this.updateMetrics(match);
    }

    return matches;
  }

  private trimEventSequence(): void {
    const windowConfig = this.pattern.windowConfig;
    if (!windowConfig) return;

    const cutoffTime = new Date(Date.now() - windowConfig.sizeMs);
    this.eventSequence = this.eventSequence.filter(e => e.timestamp >= cutoffTime);
  }

  private resetWindow(): void {
    this.windowStart = new Date();
    this.eventSequence = [];
  }

  private async matchSequence(event: EventRecord): Promise<PatternMatch[]> {
    const conditions = this.pattern.conditions || [];
    if (conditions.length === 0) return [];

    const matches: PatternMatch[] = [];
    let currentState = this.state.get('sequenceIndex') || 0;

    const condition = conditions[currentState];
    if (this.evaluateCondition(event, condition)) {
      currentState++;
      this.state.set('sequenceIndex', currentState);

      if (currentState >= conditions.length) {
        const match = this.createMatch(event, conditions.slice(0, currentState));
        matches.push(match);
        this.state.set('sequenceIndex', 0);
      }
    } else if (currentState > 0) {
      this.state.set('sequenceIndex', 0);
    }

    return matches;
  }

  private async matchAbsence(event: EventRecord): Promise<PatternMatch[]> {
    const conditions = this.pattern.conditions || [];
    if (conditions.length === 0) return [];

    const windowConfig = this.pattern.windowConfig;
    if (!windowConfig || !windowConfig.endEvent) return [];

    const endCondition = conditions.find(c => c.field === 'eventType' && c.value === windowConfig.endEvent);
    if (!endCondition) return [];

    if (this.evaluateCondition(event, endCondition)) {
      const expectedCondition = conditions.find(c => c.id !== endCondition.id);
      if (expectedCondition) {
        const hasExpected = this.eventSequence.some(e => this.evaluateCondition(e, expectedCondition));
        if (!hasExpected) {
          return [this.createMatch(event, conditions)];
        }
      }
    }

    return [];
  }

  private async matchTemporal(event: EventRecord): Promise<PatternMatch[]> {
    return [];
  }

  private async matchThreshold(event: EventRecord): Promise<PatternMatch[]> {
    const conditions = this.pattern.conditions || [];
    if (conditions.length === 0) return [];

    const condition = conditions[0];
    if (this.evaluateCondition(event, condition)) {
      return [this.createMatch(event, [condition])];
    }
    return [];
  }

  private async matchAggregation(event: EventRecord): Promise<PatternMatch[]> {
    return [];
  }

  private async matchCorrelation(event: EventRecord): Promise<PatternMatch[]> {
    return [];
  }

  private async matchAnomaly(event: EventRecord): Promise<PatternMatch[]> {
    return [];
  }

  private evaluateCondition(event: EventRecord, condition: PatternCondition): boolean {
    let fieldValue: any;

    if (condition.field === 'eventType') {
      fieldValue = event.eventType;
    } else if (condition.field.startsWith('payload.')) {
      const path = condition.field.substring(8);
      fieldValue = path.split('.').reduce((obj, key) => obj?.[key], event.payload);
    } else if (condition.field.startsWith('metadata.')) {
      const path = condition.field.substring(9);
      fieldValue = path.split('.').reduce((obj, key) => obj?.[key], event.metadata);
    } else {
      fieldValue = event.payload[condition.field];
    }

    if (fieldValue === undefined || fieldValue === null) {
      return condition.operator === 'exists' ? false : true;
    }

    switch (condition.operator) {
      case 'eq': return fieldValue === condition.value;
      case 'neq': return fieldValue !== condition.value;
      case 'gt': return fieldValue > condition.value;
      case 'gte': return fieldValue >= condition.value;
      case 'lt': return fieldValue < condition.value;
      case 'lte': return fieldValue <= condition.value;
      case 'in': return Array.isArray(condition.value) && condition.value.includes(fieldValue);
      case 'nin': return Array.isArray(condition.value) && !condition.value.includes(fieldValue);
      case 'contains': return String(fieldValue).includes(String(condition.value));
      case 'regex': return new RegExp(condition.value).test(String(fieldValue));
      case 'exists': return true;
      default: return false;
    }
  }

  private createMatch(triggerEvent: EventRecord, matchedConditions: PatternCondition[]): PatternMatch {
    const matchedEvents = this.eventSequence.filter(e => 
      matchedConditions.some(c => this.evaluateCondition(e, c))
    );

    if (matchedEvents.length === 0) {
      matchedEvents.push(triggerEvent);
    }

    return {
      patternId: this.pattern.id,
      patternName: this.pattern.name,
      matchId: `match_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      matchedEvents,
      startTime: matchedEvents[0]?.timestamp || triggerEvent.timestamp,
      endTime: triggerEvent.timestamp,
      variables: this.extractVariables(matchedEvents, matchedConditions),
      actions: [],
    };
  }

  private extractVariables(events: EventRecord[], conditions: PatternCondition[]): Record<string, any> {
    const variables: Record<string, any> = {};
    for (const event of events) {
      for (const condition of conditions) {
        if (condition.field.startsWith('payload.')) {
          const key = condition.field.substring(8);
          const value = key.split('.').reduce((obj, k) => obj?.[k], event.payload);
          if (value !== undefined) variables[key] = value;
        }
      }
    }
    return variables;
  }

  private updateMetrics(match: PatternMatch): void {
    this.metrics.totalMatches++;
    this.metrics.matchesPerSecond = this.metrics.totalMatches / Math.max((Date.now() - this.windowStart.getTime()) / 1000, 1);
    const latency = match.endTime.getTime() - match.startTime.getTime();
    this.metrics.avgLatencyMs = (this.metrics.avgLatencyMs * (this.metrics.totalMatches - 1) + latency) / this.metrics.totalMatches;
    this.metrics.maxLatencyMs = Math.max(this.metrics.maxLatencyMs, latency);

    this.pattern.matchCount = this.metrics.totalMatches;
    this.pattern.avgMatchLatencyMs = this.metrics.avgLatencyMs;
  }

  getMetrics(): PatternMetrics {
    return { ...this.metrics };
  }
}
