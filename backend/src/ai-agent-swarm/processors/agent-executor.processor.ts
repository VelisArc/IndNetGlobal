import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { TaskRouterService } from '../services/task-router.service';

@Processor('agent-execution')
@Injectable()
export class AgentExecutorProcessor extends WorkerHost {
  private readonly logger = new Logger(AgentExecutorProcessor.name);

  constructor(
    private readonly taskRouter: TaskRouterService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.debug(`Executing agent task ${job.id} of type ${job.name}`);

    switch (job.name) {
      case 'execute-task':
        return this.executeTask(job);
      case 'execute-skill':
        return this.executeSkill(job);
      case 'run-analysis':
        return this.runAnalysis(job);
      case 'generate-content':
        return this.generateContent(job);
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
        return { status: 'unknown_job_type' };
    }
  }

  private async executeTask(job: Job): Promise<any> {
    const { taskId, agentId, input, context } = job.data;
    this.logger.log(`Executing task ${taskId} with agent ${agentId}`);

    const startTime = Date.now();

    try {
      const agent = await this.getAgent(agentId);
      if (!agent) throw new Error(`Agent ${agentId} not found`);

      const result = await this.runAgent(agent, input, context);

      await this.taskRouter.recordTaskCompletion(agentId, Date.now() - startTime, true);

      return { success: true, output: result, duration: Date.now() - startTime };
    } catch (error) {
      await this.taskRouter.recordTaskCompletion(agentId, Date.now() - startTime, false);
      return { success: false, error: error.message, duration: Date.now() - startTime };
    }
  }

  private async getAgent(agentId: string): Promise<any> {
    return { agentId, configuration: { tools: [], llmConfig: { model: 'gpt-4' } } };
  }

  private async runAgent(agent: any, input: any, context: any): Promise<any> {
    await new Promise(resolve => setTimeout(resolve, 1000));

    return {
      result: `Agent processed input: ${JSON.stringify(input).substring(0, 100)}...`,
      confidence: 0.85 + Math.random() * 0.1,
      metadata: { agentId: agent.agentId, tokensUsed: Math.floor(Math.random() * 2000) + 500 },
    };
  }

  private async executeSkill(job: Job): Promise<any> {
    const { skillId, agentId, parameters } = job.data;
    this.logger.debug(`Executing skill ${skillId} for agent ${agentId}`);

    await new Promise(resolve => setTimeout(resolve, 500));

    return { success: true, output: { skillResult: `Skill ${skillId} executed` } };
  }

  private async runAnalysis(job: Job): Promise<any> {
    const { agentId, data, analysisType } = job.data;
    this.logger.debug(`Running ${analysisType} analysis with agent ${agentId}`);

    await new Promise(resolve => setTimeout(resolve, 2000));

    return {
      success: true,
      analysis: { type: analysisType, findings: ['Finding 1', 'Finding 2'], confidence: 0.9 },
    };
  }

  private async generateContent(job: Job): Promise<any> {
    const { agentId, prompt, contentType } = job.data;
    this.logger.debug(`Generating ${contentType} content with agent ${agentId}`);

    await new Promise(resolve => setTimeout(resolve, 1500));

    return {
      success: true,
      content: `Generated ${contentType} based on prompt: ${prompt.substring(0, 50)}...`,
      metadata: { contentType, length: 500 },
    };
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.debug(`Agent execution job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    this.logger.error(`Agent execution job ${job.id} failed:`, err);
  }
}