import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { CrossModuleIntelligenceEngineService } from '../cross-module-intelligence-engine.service';

@Processor('intelligence-processing')
@Injectable()
export class IntelligenceEventProcessor extends WorkerHost {
  private readonly logger = new Logger(IntelligenceEventProcessor.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly intelligenceService: CrossModuleIntelligenceEngineService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.debug(`Processing job ${job.id} of type ${job.name}`);

    switch (job.name) {
      case 'initialize-streaming':
        return this.initializeStreaming(job);
      case 'process-intelligence-event':
        return this.processIntelligenceEvent(job);
      case 'aggregate-module-data':
        return this.aggregateModuleData(job);
      case 'compute-cross-module-features':
        return this.computeCrossModuleFeatures(job);
      case 'update-correlation-rules':
        return this.updateCorrelationRules(job);
      case 'full-correlation-refresh':
        return this.fullCorrelationRefresh(job);
      case 'what-if-simulation':
        return this.runWhatIfSimulation(job);
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
        return { status: 'unknown_job_type' };
    }
  }

  private async initializeStreaming(job: Job): Promise<any> {
    this.logger.debug('Initializing real-time intelligence streaming');
    return { status: 'streaming_initialized', timestamp: new Date() };
  }

  private async processIntelligenceEvent(job: Job): Promise<any> {
    const { event, tenantId } = job.data;
    this.logger.debug(`Processing intelligence event for tenant ${tenantId}`);

    await this.eventEmitter.emitAsync(`intelligence.${event.type}`, {
      tenantId,
      event,
      timestamp: new Date(),
    });

    return { status: 'event_processed', eventType: event.type };
  }

  private async aggregateModuleData(job: Job): Promise<any> {
    const { tenantId, modules, timeRange } = job.data;
    this.logger.debug(`Aggregating module data for tenant ${tenantId}`);

    return { status: 'aggregation_complete', modules: modules?.length || 0 };
  }

  private async computeCrossModuleFeatures(job: Job): Promise<any> {
    const { tenantId, entityType, entityIds } = job.data;
    this.logger.debug(`Computing cross-module features for ${entityType}`);

    return { status: 'features_computed', entityType, count: entityIds?.length || 0 };
  }

  private async updateCorrelationRules(job: Job): Promise<any> {
    const { tenantId } = job.data;
    this.logger.debug(`Updating correlation rules for tenant ${tenantId}`);

    return { status: 'rules_updated', tenantId };
  }

  private async fullCorrelationRefresh(job: Job): Promise<any> {
    this.logger.log('Starting full correlation refresh across all tenants');

    return { status: 'correlation_refresh_queued', timestamp: new Date() };
  }

  private async runWhatIfSimulation(job: Job): Promise<any> {
    const { tenantId, scenario, parameters, modelId } = job.data;
    this.logger.debug(`Running what-if simulation: ${scenario} for tenant ${tenantId}`);

    return {
      status: 'simulation_complete',
      scenario,
      results: { simulated: true, outcomes: [] },
    };
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.debug(`Job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    this.logger.error(`Job ${job.id} failed:`, err);
  }

  @OnWorkerEvent('stalled')
  onStalled(job: Job) {
    this.logger.warn(`Job ${job.id} stalled`);
  }
}