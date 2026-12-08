import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { SwarmOrchestratorService } from '../services/swarm-orchestrator.service';

@Processor('swarm-coordination')
@Injectable()
export class SwarmCoordinatorProcessor extends WorkerHost {
  private readonly logger = new Logger(SwarmCoordinatorProcessor.name);

  constructor(
    private readonly swarmOrchestrator: SwarmOrchestratorService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.debug(`Coordinating swarm job ${job.id} of type ${job.name}`);

    switch (job.name) {
      case 'coordinate-swarm':
        return this.coordinateSwarm(job);
      case 'execute-step':
        return this.executeStep(job);
      case 'aggregate-results':
        return this.aggregateResults(job);
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
        return { status: 'unknown_job_type' };
    }
  }

  private async coordinateSwarm(job: Job): Promise<any> {
    const { executionId, swarmId, topology, agents, input, resume } = job.data;
    this.logger.log(`Coordinating swarm ${swarmId} execution ${executionId}`);

    if (resume) {
      this.logger.log(`Resuming execution ${executionId}`);
    }

    const context = { stepResults: new Map() };
    await this.swarmOrchestrator.coordinateStep(executionId, 0, { executionId, swarmId, input, sharedMemory: {}, globalContext: {}, stepResults: context.stepResults });

    return { status: 'coordinated', executionId };
  }

  private async executeStep(job: Job): Promise<any> {
    const { executionId, step } = job.data;
    this.logger.debug(`Executing step ${step} for execution ${executionId}`);

    return { status: 'step_initiated', executionId, step };
  }

  private async aggregateResults(job: Job): Promise<any> {
    const { executionId } = job.data;
    this.logger.debug(`Aggregating results for execution ${executionId}`);

    return { status: 'aggregated', executionId };
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.debug(`Swarm coordination job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    this.logger.error(`Swarm coordination job ${job.id} failed:`, err);
  }
}