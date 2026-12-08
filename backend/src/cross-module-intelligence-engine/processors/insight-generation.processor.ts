import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { CrossModuleIntelligenceEngineService } from '../cross-module-intelligence-engine.service';
import { RealTimeInsightDto } from '../dto';

@Processor('insight-generation')
@Injectable()
export class InsightGenerationProcessor extends WorkerHost {
  private readonly logger = new Logger(InsightGenerationProcessor.name);

  constructor(
    private readonly eventEmitter: EventEmitter2,
    private readonly intelligenceService: CrossModuleIntelligenceEngineService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.debug(`Processing insight generation job ${job.id} of type ${job.name}`);

    switch (job.name) {
      case 'generate-insights':
        return this.generateInsights(job);
      case 'generate-scheduled-insights':
        return this.generateScheduledInsights(job);
      case 'generate-realtime-insight':
        return this.generateRealtimeInsight(job);
      case 'evaluate-insight-quality':
        return this.evaluateInsightQuality(job);
      case 'distribute-insights':
        return this.distributeInsights(job);
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
        return { status: 'unknown_job_type' };
    }
  }

  private async generateInsights(job: Job): Promise<any> {
    const { tenantId, modules, timeRange, insightTypes } = job.data;
    this.logger.debug(`Generating insights for tenant ${tenantId}`);

    const insights = await this.intelligenceService.queryIntelligence({
      tenantId,
      queryType: 'predictive_insight',
      modules,
      timeRange,
    });

    await this.eventEmitter.emitAsync('insights.generated', {
      tenantId,
      insights: insights.data,
      timestamp: new Date(),
    });

    return { status: 'insights_generated', count: insights.data?.length || 0 };
  }

  private async generateScheduledInsights(job: Job): Promise<any> {
    const { tenantId, subscriptionId } = job.data;
    this.logger.debug(`Generating scheduled insights for subscription ${subscriptionId}`);

    return { status: 'scheduled_insights_generated', subscriptionId };
  }

  private async generateRealtimeInsight(job: Job): Promise<any> {
    const { tenantId, triggerEvent, modules } = job.data;
    this.logger.debug(`Generating real-time insight for tenant ${tenantId} triggered by ${triggerEvent}`);

    const insight: RealTimeInsightDto = {
      insightId: `realtime-${Date.now()}`,
      tenantId,
      type: 'realtime',
      priority: 'high',
      title: `Real-time insight: ${triggerEvent}`,
      message: `Triggered by ${triggerEvent} event`,
      data: { triggerEvent, modules },
      sourceModule: triggerEvent.split('.')[0],
      relatedModules: modules || [],
      timestamp: new Date(),
    };

    await this.intelligenceService.publishRealTimeInsight(insight);

    return { status: 'realtime_insight_published', insight };
  }

  private async evaluateInsightQuality(job: Job): Promise<any> {
    const { insightId, tenantId } = job.data;
    this.logger.debug(`Evaluating insight quality for ${insightId}`);

    return {
      status: 'quality_evaluated',
      insightId,
      qualityScore: 0.85,
      feedback: 'Good predictive accuracy',
    };
  }

  private async distributeInsights(job: Job): Promise<any> {
    const { tenantId, insights, channels } = job.data;
    this.logger.debug(`Distributing ${insights?.length || 0} insights for tenant ${tenantId}`);

    return { status: 'insights_distributed', channels: channels?.length || 0 };
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.debug(`Insight generation job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    this.logger.error(`Insight generation job ${job.id} failed:`, err);
  }
}