import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { KubeflowIntegrationService } from './kubeflow-integration.service';
import { Pipeline, PipelineStatus } from './entities/pipeline.entity';
import { PipelineRun, PipelineRunStatus, PipelineRunTrigger } from './entities/pipeline-run.entity';

@Injectable()
export class PipelineOrchestratorService {
  constructor(
    @InjectRepository(Pipeline)
    private readonly pipelineRepository: Repository<Pipeline>,
    @InjectRepository(PipelineRun)
    private readonly runRepository: Repository<PipelineRun>,
    private readonly kubeflow: KubeflowIntegrationService,
  ) {}

  async executePipeline(input: {
    pipelineId: string;
    organizationId: string;
    parameters?: Record<string, any>;
    triggeredBy: string;
    trigger?: PipelineRunTrigger;
  }): Promise<PipelineRun> {
    const pipeline = await this.pipelineRepository.findOne({
      where: { id: input.pipelineId, organizationId: input.organizationId },
    });
    if (!pipeline) throw new NotFoundException('Pipeline not found');

    const run = this.runRepository.create({
      id: randomUUID(),
      pipelineId: pipeline.id,
      runId: `${pipeline.id}-${randomUUID()}`,
      status: PipelineRunStatus.QUEUED,
      trigger: input.trigger ?? PipelineRunTrigger.API,
      parameters: { ...(pipeline.defaultParameters ?? {}), ...(input.parameters ?? {}) },
      triggeredBy: input.triggeredBy,
      queuedAt: new Date(),
      nodeStatuses: [],
      executionLog: [],
    });
    let saved = await this.runRepository.save(run);

    if (!this.kubeflow.isConnected()) return saved;
    try {
      saved.pipeline = pipeline;
      await this.kubeflow.submitPipelineRun(saved);
      saved.status = PipelineRunStatus.RUNNING;
      saved.startedAt = new Date();
      pipeline.status = pipeline.status === PipelineStatus.DRAFT ? PipelineStatus.ACTIVE : pipeline.status;
      await this.pipelineRepository.save(pipeline);
      return await this.runRepository.save(saved);
    } catch (error) {
      saved.status = PipelineRunStatus.FAILED;
      saved.error = error instanceof Error ? error.message : String(error);
      saved.completedAt = new Date();
      await this.runRepository.save(saved);
      throw error;
    }
  }
}
