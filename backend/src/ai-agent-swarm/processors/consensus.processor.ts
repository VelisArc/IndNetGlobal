import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConsensusEngineService } from '../services/consensus-engine.service';

@Processor('consensus')
@Injectable()
export class ConsensusProcessor extends WorkerHost {
  private readonly logger = new Logger(ConsensusProcessor.name);

  constructor(
    private readonly consensusEngine: ConsensusEngineService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.debug(`Processing consensus job ${job.id} of type ${job.name}`);

    switch (job.name) {
      case 'process-consensus':
        return this.processConsensus(job);
      case 'check-consensus':
        return this.checkConsensus(job);
      case 'finalize-consensus':
        return this.finalizeConsensus(job);
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
        return { status: 'unknown_job_type' };
    }
  }

  private async processConsensus(job: Job): Promise<any> {
    const { roundId } = job.data;
    this.logger.debug(`Processing consensus round ${roundId}`);

    const round = await this.consensusEngine.getRound(roundId);
    if (!round) throw new Error(`Round ${roundId} not found`);

    const result = this.consensusEngine['calculateConsensus'](round);

    if (result.reached || this.consensusEngine['shouldEndRound'](round)) {
      await this.consensusEngine['finalizeConsensus'](round, result);
    }

    return { status: result.reached ? 'consensus_reached' : 'voting_continues', roundId };
  }

  private async checkConsensus(job: Job): Promise<any> {
    const { roundId } = job.data;
    this.logger.debug(`Checking consensus for round ${roundId}`);

    return { status: 'checked', roundId };
  }

  private async finalizeConsensus(job: Job): Promise<any> {
    const { roundId } = job.data;
    this.logger.debug(`Finalizing consensus for round ${roundId}`);

    return { status: 'finalized', roundId };
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.debug(`Consensus job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    this.logger.error(`Consensus job ${job.id} failed:`, err);
  }
}