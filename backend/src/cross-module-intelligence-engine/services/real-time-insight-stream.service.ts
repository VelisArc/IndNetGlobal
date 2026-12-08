import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { v4 as uuidv4 } from 'uuid';

interface RealTimeInsight {
  insightId: string;
  tenantId: string;
  type: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  message: string;
  data: any;
  sourceModule: string;
  relatedModules: string[];
  timestamp: Date;
  expiresAt?: Date;
  ttl?: number;
}

interface SubscriptionFilter {
  subscriptionId: string;
  tenantId: string;
  insightTypes: string[];
  modules: string[];
  minPriority: 'critical' | 'high' | 'medium' | 'low';
  webhookUrl?: string;
}

@Injectable()
export class RealTimeInsightStreamService {
  private readonly logger = new Logger(RealTimeInsightStreamService.name);
  private readonly subscriptions: Map<string, SubscriptionFilter[]> = new Map();
  private readonly insightBuffer: Map<string, RealTimeInsight[]> = new Map();
  private readonly maxBufferSize = 1000;

  constructor(
    @InjectQueue('real-time-streaming')
    private readonly streamingQueue: Queue,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async publishInsight(insight: RealTimeInsight): Promise<void> {
    insight.insightId = insight.insightId || uuidv4();
    insight.timestamp = insight.timestamp || new Date();

    if (insight.ttl) {
      insight.expiresAt = new Date(Date.now() + insight.ttl);
    }

    await this.streamingQueue.add('real-time-insight', insight, {
      priority: this.getPriorityValue(insight.priority),
      delay: 0,
    });

    await this.bufferInsight(insight);
    await this.distributeToSubscriptions(insight);

    this.logger.debug(`Published insight ${insight.insightId} for tenant ${insight.tenantId}`);
  }

  private async bufferInsight(insight: RealTimeInsight): Promise<void> {
    const key = insight.tenantId;
    if (!this.insightBuffer.has(key)) {
      this.insightBuffer.set(key, []);
    }

    const buffer = this.insightBuffer.get(key)!;
    buffer.unshift(insight);

    if (buffer.length > this.maxBufferSize) {
      buffer.pop();
    }
  }

  private async distributeToSubscriptions(insight: RealTimeInsight): Promise<void> {
    const subscriptions = this.subscriptions.get(insight.tenantId) || [];

    for (const sub of subscriptions) {
      if (this.matchesSubscription(insight, sub)) {
        await this.deliverToSubscription(insight, sub);
      }
    }
  }

  private matchesSubscription(insight: RealTimeInsight, sub: SubscriptionFilter): boolean {
    if (sub.insightTypes.length && !sub.insightTypes.includes(insight.type)) return false;
    if (sub.modules.length && !sub.modules.includes(insight.sourceModule)) return false;

    const priorityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
    if (priorityOrder[insight.priority] < priorityOrder[sub.minPriority]) return false;

    return true;
  }

  private async deliverToSubscription(insight: RealTimeInsight, sub: SubscriptionFilter): Promise<void> {
    if (sub.webhookUrl) {
      await this.streamingQueue.add('webhook-delivery', {
        webhookUrl: sub.webhookUrl,
        payload: insight,
        subscriptionId: sub.subscriptionId,
      }, { attempts: 3, backoff: { type: 'exponential', delay: 1000 } });
    }

    await this.eventEmitter.emitAsync(`insight.subscription.${sub.subscriptionId}`, insight);
  }

  async subscribe(tenantId: string, filter: SubscriptionFilter): Promise<void> {
    if (!this.subscriptions.has(tenantId)) {
      this.subscriptions.set(tenantId, []);
    }
    this.subscriptions.get(tenantId)!.push(filter);
    this.logger.log(`Added subscription ${filter.subscriptionId} for tenant ${tenantId}`);
  }

  async unsubscribe(tenantId: string, subscriptionId: string): Promise<void> {
    const subs = this.subscriptions.get(tenantId);
    if (subs) {
      const index = subs.findIndex(s => s.subscriptionId === subscriptionId);
      if (index !== -1) {
        subs.splice(index, 1);
        this.logger.log(`Removed subscription ${subscriptionId} for tenant ${tenantId}`);
      }
    }
  }

  async getBufferedInsights(tenantId: string, limit: number = 100): Promise<RealTimeInsight[]> {
    const buffer = this.insightBuffer.get(tenantId) || [];
    return buffer.slice(0, limit);
  }

  async getInsightsSince(tenantId: string, since: Date): Promise<RealTimeInsight[]> {
    const buffer = this.insightBuffer.get(tenantId) || [];
    return buffer.filter(i => i.timestamp >= since);
  }

  async createInsightFromEvent(event: any): Promise<RealTimeInsight | null> {
    const insightTemplates: Record<string, (event: any) => RealTimeInsight> = {
      'anomaly.detected': (e) => ({
        insightId: uuidv4(),
        tenantId: e.tenantId,
        type: 'anomaly_alert',
        priority: e.anomaly.severity,
        title: `Anomaly Detected: ${e.anomaly.anomalyType}`,
        message: e.anomaly.description,
        data: { anomaly: e.anomaly },
        sourceModule: e.anomaly.module,
        relatedModules: [e.anomaly.module],
        timestamp: new Date(),
      }),
      'correlation.rule_triggered': (e) => ({
        insightId: uuidv4(),
        tenantId: e.tenantId,
        type: 'correlation_alert',
        priority: 'medium',
        title: `Correlation Alert: ${e.rule.moduleA} ↔ ${e.rule.moduleB}`,
        message: `Strong correlation detected (r=${e.correlation.correlation.toFixed(3)})`,
        data: { rule: e.rule, correlation: e.correlation },
        sourceModule: e.rule.moduleA,
        relatedModules: [e.rule.moduleA, e.rule.moduleB],
        timestamp: new Date(),
      }),
      'insight.validated': (e) => ({
        insightId: uuidv4(),
        tenantId: e.tenantId,
        type: 'validation_result',
        priority: e.error > 0.2 ? 'high' : 'low',
        title: `Prediction Validated`,
        message: `Prediction error: ${(e.error * 100).toFixed(1)}%`,
        data: { insightId: e.insightId, actualValue: e.actualValue, error: e.error },
        sourceModule: 'intelligence',
        relatedModules: [],
        timestamp: new Date(),
      }),
      'model.drift_detected': (e) => ({
        insightId: uuidv4(),
        tenantId: e.tenantId,
        type: 'model_drift',
        priority: e.driftScore > 0.3 ? 'critical' : 'high',
        title: `Model Drift Detected`,
        message: `Model ${e.modelId} showing drift score ${e.driftScore.toFixed(3)}`,
        data: { modelId: e.modelId, driftScore: e.driftScore },
        sourceModule: 'ml-platform',
        relatedModules: [],
        timestamp: new Date(),
      }),
    };

    const template = insightTemplates[event.type];
    if (!template) return null;

    return template(event);
  }

  private getPriorityValue(priority: string): number {
    const map = { critical: 1, high: 2, medium: 3, low: 4 };
    return map[priority as keyof typeof map] || 3;
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async cleanupExpiredInsights(): Promise<void> {
    const now = new Date();
    for (const [tenantId, buffer] of this.insightBuffer.entries()) {
      const initialLength = buffer.length;
      const filtered = buffer.filter(i => !i.expiresAt || i.expiresAt > now);
      if (filtered.length !== initialLength) {
        this.insightBuffer.set(tenantId, filtered);
        this.logger.debug(`Cleaned up ${initialLength - filtered.length} expired insights for tenant ${tenantId}`);
      }
    }
  }

  async getStreamStats(): Promise<any> {
    let totalBuffered = 0;
    let totalSubscriptions = 0;
    for (const buffer of this.insightBuffer.values()) {
      totalBuffered += buffer.length;
    }
    for (const subs of this.subscriptions.values()) {
      totalSubscriptions += subs.length;
    }

    const queueStats = await this.streamingQueue.getJobCounts();

    return {
      bufferedInsights: totalBuffered,
      activeSubscriptions: totalSubscriptions,
      tenantsWithBuffers: this.insightBuffer.size,
      tenantsWithSubscriptions: this.subscriptions.size,
      queue: queueStats,
    };
  }
}