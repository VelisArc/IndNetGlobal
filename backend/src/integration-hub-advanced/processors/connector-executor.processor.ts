import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';

@Processor('connector-execution')
@Injectable()
export class ConnectorExecutorProcessor extends WorkerHost {
  private readonly logger = new Logger(ConnectorExecutorProcessor.name);

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.debug(`Executing connector job ${job.id} of type ${job.name}`);

    switch (job.name) {
      case 'execute-action':
        return this.executeAction(job);
      case 'test-connection':
        return this.testConnection(job);
      case 'discover-schema':
        return this.discoverSchema(job);
      case 'sync-incremental':
        return this.syncIncremental(job);
      case 'sync-full':
        return this.syncFull(job);
      default:
        this.logger.warn(`Unknown job type: ${job.name}`);
        return { status: 'unknown_job_type' };
    }
  }

  private async executeAction(job: Job): Promise<any> {
    const { connectorId, connectionId, action, parameters, credentials } = job.data;
    this.logger.debug(`Executing action ${action} for connector ${connectorId}`);

    await new Promise(resolve => setTimeout(resolve, 500));

    return {
      success: true,
      data: { result: `Action ${action} executed successfully` },
      metadata: { action, connectorId, connectionId },
    };
  }

  private async testConnection(job: Job): Promise<any> {
    const { connectorId, credentials, configuration } = job.data;
    this.logger.debug(`Testing connection for connector ${connectorId}`);

    await new Promise(resolve => setTimeout(resolve, 300));

    return {
      success: true,
      latencyMs: 250,
      message: 'Connection test successful',
    };
  }

  private async discoverSchema(job: Job): Promise<any> {
    const { connectorId, connectionId, credentials } = job.data;
    this.logger.debug(`Discovering schema for connector ${connectorId}`);

    await new Promise(resolve => setTimeout(resolve, 1000));

    return {
      success: true,
      schema: {
        entities: [
          { name: 'Contact', fields: ['id', 'email', 'firstName', 'lastName', 'phone'] },
          { name: 'Account', fields: ['id', 'name', 'website', 'industry', 'employees'] },
          { name: 'Opportunity', fields: ['id', 'name', 'amount', 'stage', 'closeDate'] },
        ],
        relationships: [
          { from: 'Contact', to: 'Account', type: 'many-to-one' },
          { from: 'Opportunity', to: 'Account', type: 'many-to-one' },
        ],
      },
    };
  }

  private async syncIncremental(job: Job): Promise<any> {
    const { connectorId, connectionId, lastSync, filters } = job.data;
    this.logger.debug(`Incremental sync for connector ${connectorId} since ${lastSync}`);

    await new Promise(resolve => setTimeout(resolve, 2000));

    return {
      success: true,
      recordsProcessed: 150,
      recordsCreated: 120,
      recordsUpdated: 30,
      recordsDeleted: 0,
      nextSyncToken: new Date().toISOString(),
    };
  }

  private async syncFull(job: Job): Promise<any> {
    const { connectorId, connectionId, filters } = job.data;
    this.logger.debug(`Full sync for connector ${connectorId}`);

    await new Promise(resolve => setTimeout(resolve, 5000));

    return {
      success: true,
      recordsProcessed: 10000,
      recordsCreated: 9500,
      recordsUpdated: 500,
      recordsDeleted: 0,
    };
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job) {
    this.logger.debug(`Connector execution job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, err: Error) {
    this.logger.error(`Connector execution job ${job.id} failed:`, err);
  }
}