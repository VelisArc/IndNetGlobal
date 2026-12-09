import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { CorrelationRuleEntity, CorrelationRuleType, CorrelationOperator, CorrelationAction } from '../entities/correlation-rule.entity';
import { InsightEntity, InsightType, InsightSeverity, InsightStatus, InsightSource } from '../entities/insight.entity';
import { AnomalyAlertEntity, AnomalyType, AnomalySeverity, AnomalyStatus } from '../entities/anomaly-alert.entity';
import { IntelligenceHubEntity, IntelligenceModuleType } from '../entities/intelligence-hub.entity';
import { DetectionMethod } from '../entities/anomaly-alert.entity';

interface CorrelationContext {
  organization_id: string;
  source_module: string;
  target_modules: string[];
  time_window_minutes: number;
  events: Array<{
    module: string;
    entity_type: string;
    entity_id: string;
    event_type: string;
    timestamp: Date;
    data: Record<string, any>;
  }>;
}

interface CorrelationResult {
  rule_id: string;
  matched: boolean;
  confidence: number;
  matching_events: any[];
  inferred_insights: Partial<InsightEntity>[];
  triggered_actions: CorrelationAction[];
}

@Injectable()
export class CrossModuleCorrelationService implements OnModuleInit {
  private readonly logger = new Logger(CrossModuleCorrelationService.name);
  private activeRules: Map<string, CorrelationRuleEntity> = new Map();
  private eventBuffer: Map<string, CorrelationContext['events']> = new Map();

  constructor(
    @InjectRepository(CorrelationRuleEntity)
    private readonly ruleRepo: Repository<CorrelationRuleEntity>,
    @InjectRepository(InsightEntity)
    private readonly insightRepo: Repository<InsightEntity>,
    @InjectRepository(AnomalyAlertEntity)
    private readonly anomalyRepo: Repository<AnomalyAlertEntity>,
    @InjectRepository(IntelligenceHubEntity)
    private readonly hubRepo: Repository<IntelligenceHubEntity>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    private readonly webhooks: WebhooksService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.loadActiveRules();
      this.logger.log(`Loaded ${this.activeRules.size} active correlation rules`);
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async loadActiveRules(): Promise<void> {
    const rules = await this.ruleRepo.find({ where: { is_active: true } });
    for (const rule of rules) {
      this.activeRules.set(rule.id, rule);
    }
  }

  async ingestEvent(
    organizationId: string,
    module: string,
    entityType: string,
    entityId: string,
    eventType: string,
    data: Record<string, any>,
  ): Promise<void> {
    const contextKey = `${organizationId}:${module}`;
    const buffer = this.eventBuffer.get(contextKey) || [];
    buffer.push({
      module,
      entity_type: entityType,
      entity_id: entityId,
      event_type: eventType,
      timestamp: new Date(),
      data,
    });

    if (buffer.length > 1000) {
      buffer.shift();
    }

    this.eventBuffer.set(contextKey, buffer);
    await this.evaluateRules(organizationId, module);
  }

  private async evaluateRules(organizationId: string, triggerModule: string): Promise<void> {
    const relevantRules = Array.from(this.activeRules.values()).filter(
      (rule) =>
        rule.organization_id === organizationId &&
        (rule.source_modules.includes(triggerModule) || rule.source_modules.includes('*')),
    );

    for (const rule of relevantRules) {
      try {
        const result = await this.evaluateRule(organizationId, rule);
        if (result.matched) {
          await this.executeCorrelationActions(organizationId, rule, result);
        }
      } catch (error) {
        this.logger.error(`Error evaluating rule ${rule.id}: ${error.message}`);
        rule.failure_count += 1;
        await this.ruleRepo.save(rule);
      }
    }
  }

  private async evaluateRule(
    organizationId: string,
    rule: CorrelationRuleEntity,
  ): Promise<CorrelationResult> {
    const allEvents: CorrelationContext['events'] = [];
    for (const module of rule.source_modules) {
      const key = `${organizationId}:${module}`;
      const events = this.eventBuffer.get(key) || [];
      allEvents.push(...events);
    }

    const cutoff = new Date(Date.now() - rule.time_window_minutes * 60 * 1000);
    const recentEvents = allEvents.filter((e) => e.timestamp >= cutoff);

    if (recentEvents.length < rule.minimum_occurrences) {
      return { rule_id: rule.id, matched: false, confidence: 0, matching_events: [], inferred_insights: [], triggered_actions: [] };
    }

    let matches = 0;
    const matchingEvents: any[] = [];

    for (const event of recentEvents) {
      if (this.evaluateConditions(event.data, rule.conditions)) {
        matches++;
        matchingEvents.push(event);
      }
    }

    const confidence = (matches / recentEvents.length) * 100;
    const matched = confidence >= rule.confidence_threshold && matches >= rule.minimum_occurrences;

    const inferredInsights: Partial<InsightEntity>[] = [];
    if (matched) {
      inferredInsights.push(...this.generateInsightsFromCorrelation(rule, matchingEvents, confidence));
    }

    return {
      rule_id: rule.id,
      matched,
      confidence,
      matching_events: matchingEvents,
      inferred_insights: inferredInsights,
      triggered_actions: rule.actions,
    };
  }

  private evaluateConditions(data: Record<string, any>, conditions: Record<string, any>): boolean {
    for (const [field, condition] of Object.entries(conditions)) {
      const value = this.getNestedValue(data, field);
      if (!this.evaluateCondition(value, condition)) {
        return false;
      }
    }
    return true;
  }

  private getNestedValue(obj: Record<string, any>, path: string): any {
    return path.split('.').reduce((o, k) => (o ? o[k] : undefined), obj);
  }

  private evaluateCondition(value: any, condition: any): boolean {
    if (typeof condition === 'object' && condition !== null) {
      const { operator, value: expected, parameters } = condition;
      switch (operator) {
        case CorrelationOperator.EQUALS:
          return value === expected;
        case CorrelationOperator.NOT_EQUALS:
          return value !== expected;
        case CorrelationOperator.GREATER_THAN:
          return Number(value) > Number(expected);
        case CorrelationOperator.LESS_THAN:
          return Number(value) < Number(expected);
        case CorrelationOperator.CONTAINS:
          return String(value).includes(String(expected));
        case CorrelationOperator.PATTERN_MATCH:
          return new RegExp(expected).test(String(value));
        case CorrelationOperator.THRESHOLD_CROSS:
          return Number(value) > Number(expected);
        default:
          return false;
      }
    }
    return value === condition;
  }

  private generateInsightsFromCorrelation(
    rule: CorrelationRuleEntity,
    events: any[],
    confidence: number,
  ): Partial<InsightEntity>[] {
    const insights: Partial<InsightEntity>[] = [];
    const modules = [...new Set(events.map((e) => e.module))];

    insights.push({
      organization_id: rule.organization_id,
      module_type: modules.join(',') || 'cross_module',
      insight_type: InsightType.CORRELATION,
      severity: confidence > 90 ? InsightSeverity.HIGH : confidence > 70 ? InsightSeverity.MEDIUM : InsightSeverity.LOW,
      status: InsightStatus.NEW,
      source: InsightSource.CROSS_MODULE_CORRELATION,
      title: `Cross-module correlation detected: ${rule.name}`,
      description: `Rule "${rule.name}" matched ${events.length} events across ${modules.length} modules with ${confidence.toFixed(1)}% confidence.`,
      summary: `Correlation between ${modules.join(' and ')} detected via rule: ${rule.name}`,
      recommendation: 'Review the correlated events and consider coordinated action across affected modules.',
      impact_score: Math.min(confidence, 100),
      confidence_score: confidence,
      urgency_score: confidence > 85 ? 80 : confidence > 70 ? 60 : 40,
      data_points: events.map((e) => ({
        label: `${e.module}.${e.entity_type}`,
        value: 1,
        timestamp: e.timestamp.toISOString(),
        metadata: e.data,
      })),
      supporting_evidence: {
        rule_id: rule.id,
        rule_name: rule.name,
        matched_events: events.length,
        time_window_minutes: rule.time_window_minutes,
      },
      affected_entities: events.map((e) => ({
        type: e.entity_type,
        id: e.entity_id,
      })),
      correlation_id: rule.id,
      triggered_by: { rule_id: rule.id, events: events.map((e) => e.event_type) },
      metadata: { correlation_rule_id: rule.id, auto_generated: true },
      tags: ['auto-generated', 'correlation', ...modules],
    });

    return insights;
  }

  private async executeCorrelationActions(
    organizationId: string,
    rule: CorrelationRuleEntity,
    result: CorrelationResult,
  ): Promise<void> {
    rule.last_triggered_at = new Date();
    rule.trigger_count += 1;
    rule.success_count += 1;
    await this.ruleRepo.save(rule);

    for (const insightData of result.inferred_insights) {
      const insight = await this.insightRepo.save(this.insightRepo.create(insightData));
      this.eventEmitter.emit('intelligence.insight.created', insight);
    }

    for (const action of result.triggered_actions) {
      await this.executeAction(organizationId, rule, action, result);
    }

    await this.audit.log({
      organization_id: organizationId,
      action: 'intelligence.correlation.triggered',
      resource_type: 'correlation_rule',
      resource_id: rule.id,
      metadata: {
        rule_name: rule.name,
        matched_events: result.matching_events.length,
        confidence: result.confidence,
        insights_created: result.inferred_insights.length,
      },
    });
  }

  private async executeAction(
    organizationId: string,
    rule: CorrelationRuleEntity,
    action: CorrelationAction,
    result: CorrelationResult,
  ): Promise<void> {
    const config = rule.action_config[action] || {};

    switch (action) {
      case CorrelationAction.CREATE_INSIGHT:
        break;
      case CorrelationAction.TRIGGER_ALERT:
        await this.createAlertFromCorrelation(organizationId, rule, result, config);
        break;
      case CorrelationAction.START_WORKFLOW:
        this.eventEmitter.emit('workflow.start', {
          workflow_id: config.workflow_id,
          trigger: 'correlation',
          correlation_rule_id: rule.id,
          data: result,
        });
        break;
      case CorrelationAction.NOTIFY_STAKEHOLDERS:
        await this.notifyStakeholders(organizationId, rule, result, config);
        break;
      case CorrelationAction.LOG_EVENT:
        this.logger.log(`Correlation event logged: ${rule.name}`);
        break;
      case CorrelationAction.UPDATE_METRICS:
        this.eventEmitter.emit('metrics.update', {
          correlation_rule_id: rule.id,
          metrics: config.metrics || {},
        });
        break;
    }
  }

  private async createAlertFromCorrelation(
    organizationId: string,
    rule: CorrelationRuleEntity,
    result: CorrelationResult,
    config: Record<string, any>,
  ): Promise<void> {
    const anomaly = await this.anomalyRepo.save(
      this.anomalyRepo.create({
        organization_id: organizationId,
        anomaly_type: AnomalyType.CORRELATION_BREAKDOWN,
        severity: result.confidence > 90 ? AnomalySeverity.HIGH : AnomalySeverity.MEDIUM,
        status: AnomalyStatus.DETECTED,
        detection_method: DetectionMethod.RULE_BASED,
        module: 'intelligence_hub',
        entity_type: 'correlation_rule',
        entity_id: rule.id,
        metric_name: 'correlation_confidence',
        metric_value: result.confidence,
        expected_value: rule.confidence_threshold,
        deviation_score: result.confidence - rule.confidence_threshold,
        confidence_score: result.confidence,
        contributing_factors: result.matching_events.map((e) => ({
          factor: `${e.module}.${e.event_type}`,
          value: e.data,
          weight: 1 / result.matching_events.length,
          description: `Event from ${e.module}`,
        })),
        root_cause_hypothesis: `Correlation rule "${rule.name}" triggered with ${result.confidence.toFixed(1)}% confidence`,
        tags: ['auto-generated', 'correlation', rule.id],
        metadata: { correlation_rule_id: rule.id },
        detected_at: new Date(),
      }),
    );

    await this.webhooks.dispatchEvent(organizationId, 'intelligence.anomaly.detected', {
      id: anomaly.id,
      correlation_rule_id: rule.id,
    });
  }

  private async notifyStakeholders(
    organizationId: string,
    rule: CorrelationRuleEntity,
    result: CorrelationResult,
    config: Record<string, any>,
  ): Promise<void> {
    const recipients = config.recipients || [];
    const channels = config.channels || ['in_app', 'email'];

    for (const recipient of recipients) {
      await this.webhooks.dispatchEvent(organizationId, 'notification.send', {
        recipient,
        channels,
        subject: `Correlation Alert: ${rule.name}`,
        body: `Rule "${rule.name}" triggered with ${result.confidence.toFixed(1)}% confidence. ${result.matching_events.length} events matched across ${result.matching_events.length > 1 ? 'multiple' : 'a'} module(s).`,
        priority: result.confidence > 90 ? 'high' : 'normal',
        metadata: { correlation_rule_id: rule.id },
      });
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async cleanupOldEvents(): Promise<void> {
    const cutoff = new Date(Date.now() - 60 * 60 * 1000);
    for (const [key, events] of this.eventBuffer.entries()) {
      const filtered = events.filter((e) => e.timestamp >= cutoff);
      if (filtered.length === 0) {
        this.eventBuffer.delete(key);
      } else {
        this.eventBuffer.set(key, filtered);
      }
    }
  }

  async refreshRules(): Promise<void> {
    await this.loadActiveRules();
  }

  async getRuleStatistics(organizationId: string): Promise<Record<string, any>> {
    const rules = await this.ruleRepo.find({ where: { organization_id: organizationId } });
    return {
      total: rules.length,
      active: rules.filter((r) => r.is_active).length,
      by_type: rules.reduce((acc, r) => {
        acc[r.rule_type] = (acc[r.rule_type] || 0) + 1;
        return acc;
      }, {}),
      total_triggers: rules.reduce((sum, r) => sum + r.trigger_count, 0),
      total_successes: rules.reduce((sum, r) => sum + r.success_count, 0),
      total_failures: rules.reduce((sum, r) => sum + r.failure_count, 0),
    };
  }
}