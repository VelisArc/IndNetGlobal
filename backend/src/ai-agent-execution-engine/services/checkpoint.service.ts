import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';

import { AiAgentExecution, ExecutionStatus } from '../entities/ai-agent-execution.entity';

export interface CheckpointMetadata {
  id: string;
  executionId: string;
  organizationId: string;
  createdAt: Date;
  stateSizeBytes: number;
  description?: string;
  tags?: Record<string, string>;
  hash?: string;
  compression: 'none' | 'gzip' | 'zstd';
  encrypted: boolean;
  metadata?: Record<string, any>;
}

@Injectable()
export class CheckpointService {
  private readonly logger = new Logger(CheckpointService.name);
  private readonly checkpoints = new Map<string, CheckpointMetadata>();
  private readonly checkpointStates = new Map<string, Record<string, any>>();

  constructor(
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    private readonly configService: ConfigService,
  ) {}

  async createCheckpoint(
    executionId: string,
    organizationId: string,
    state: Record<string, any>,
    description?: string,
    tags?: Record<string, string>,
  ): Promise<CheckpointMetadata> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }

    if (execution.status === ExecutionStatus.COMPLETED || execution.status === ExecutionStatus.FAILED) {
      throw new BadRequestException('Cannot create checkpoint for completed or failed execution');
    }

    // Calculate hash for integrity verification
    const stateString = JSON.stringify(state);
    const hash = crypto.createHash('sha256').update(stateString).digest('hex');

    const checkpoint: CheckpointMetadata = {
      id: uuidv4(),
      executionId,
      organizationId,
      createdAt: new Date(),
      stateSizeBytes: stateString.length,
      description,
      tags,
      hash,
      compression: 'none',
      encrypted: false,
    };

    // Store the state
    this.checkpointStates.set(checkpoint.id, state);

    // Store metadata
    this.checkpoints.set(checkpoint.id, checkpoint);

    this.logger.log(`Created checkpoint ${checkpoint.id} for execution ${executionId}`);

    this.emitEvent('checkpoint.created', {
      checkpointId: checkpoint.id,
      executionId,
      organizationId,
      stateSizeBytes: checkpoint.stateSizeBytes,
    });

    return checkpoint;
  }

  async listCheckpoints(
    executionId: string,
    organizationId: string,
    limit: number = 10,
  ): Promise<CheckpointMetadata[]> {
    const checkpoints = Array.from(this.checkpoints.values())
      .filter(c => c.executionId === executionId && c.organizationId === organizationId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);

    return checkpoints;
  }

  async getCheckpoint(
    checkpointId: string,
    organizationId: string,
  ): Promise<CheckpointMetadata> {
    const checkpoint = this.checkpoints.get(checkpointId);

    if (!checkpoint) {
      throw new NotFoundException(`Checkpoint ${checkpointId} not found`);
    }

    if (checkpoint.organizationId !== organizationId) {
      throw new ForbiddenException('Access denied to this checkpoint');
    }

    return checkpoint;
  }

  async updateCheckpoint(
    checkpointId: string,
    organizationId: string,
    updates: Partial<{
      description: string;
      tags: Record<string, string>;
    }>,
  ): Promise<CheckpointMetadata> {
    const checkpoint = this.checkpoints.get(checkpointId);

    if (!checkpoint) {
      throw new NotFoundException(`Checkpoint ${checkpointId} not found`);
    }

    if (checkpoint.organizationId !== organizationId) {
      throw new ForbiddenException('Access denied to this checkpoint');
    }

    Object.assign(checkpoint, updates);

    return checkpoint;
  }

  async deleteCheckpoint(checkpointId: string, organizationId: string): Promise<void> {
    const checkpoint = this.checkpoints.get(checkpointId);

    if (!checkpoint) {
      throw new NotFoundException(`Checkpoint ${checkpointId} not found`);
    }

    if (checkpoint.organizationId !== organizationId) {
      throw new ForbiddenException('Access denied to this checkpoint');
    }

    this.checkpoints.delete(checkpointId);
    this.checkpointStates.delete(checkpointId);

    this.logger.log(`Deleted checkpoint ${checkpointId}`);
  }

  async restoreFromCheckpoint(
    executionId: string,
    organizationId: string,
    checkpointId: string,
  ): Promise<{ restored: boolean; state?: Record<string, any>; error?: string }> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }

    const checkpoint = this.checkpoints.get(checkpointId);

    if (!checkpoint) {
      throw new NotFoundException(`Checkpoint ${checkpointId} not found`);
    }

    if (checkpoint.executionId !== executionId) {
      throw new BadRequestException('Checkpoint does not belong to this execution');
    }

    if (checkpoint.organizationId !== organizationId) {
      throw new ForbiddenException('Access denied to this checkpoint');
    }

    const state = this.checkpointStates.get(checkpointId);

    if (!state) {
      throw new InternalServerErrorException('Checkpoint state not found or corrupted');
    }

    // Verify hash
    const stateString = JSON.stringify(state);
    const computedHash = crypto.createHash('sha256').update(stateString).digest('hex');

    if (checkpoint.hash && computedHash !== checkpoint.hash) {
      throw new InternalServerErrorException('Checkpoint state has been corrupted');
    }

    // Update execution with restored state
    if (execution.context) {
      execution.context.variables = {
        ...execution.context.variables,
        ...state,
      };
    } else {
      execution.context = {
        variables: state,
      };
    }

    execution.status = ExecutionStatus.QUEUED;
    execution.resumed_at = new Date();

    await this.executionRepository.save(execution);

    this.logger.log(`Restored execution ${executionId} from checkpoint ${checkpointId}`);

    this.emitEvent('checkpoint.restored', {
      checkpointId,
      executionId,
      organizationId,
    });

    return {
      restored: true,
      state,
    };
  }

  async validateCheckpoint(
    checkpointId: string,
    organizationId: string,
  ): Promise<{ valid: boolean; error?: string }> {
    try {
      const checkpoint = this.checkpoints.get(checkpointId);

      if (!checkpoint) {
        return { valid: false, error: 'Checkpoint not found' };
      }

      if (checkpoint.organizationId !== organizationId) {
        return { valid: false, error: 'Access denied' };
      }

      const state = this.checkpointStates.get(checkpointId);

      if (!state) {
        return { valid: false, error: 'State not found' };
      }

      const stateString = JSON.stringify(state);
      const computedHash = crypto.createHash('sha256').update(stateString).digest('hex');

      if (checkpoint.hash && computedHash !== checkpoint.hash) {
        return { valid: false, error: 'State hash mismatch' };
      }

      return { valid: true };
    } catch (error) {
      return { valid: false, error: (error as Error).message };
    }
  }

  async migrateCheckpoint(
    executionId: string,
    organizationId: string,
    fromVersion: string,
    toVersion: string,
  ): Promise<{ migrated: boolean; checkpointId: string }> {
    const executions = await this.executionRepository.find({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!executions) {
      throw new NotFoundException('Execution not found');
    }

    // Get the latest checkpoint
    const checkpoints = await this.listCheckpoints(executionId, organizationId, 1);

    if (checkpoints.length === 0) {
      throw new NotFoundException('No checkpoints found for migration');
    }

    const currentCheckpoints = checkpoints.filter(c => c.hash);

    // In a real implementation, this would apply migration transforms
    for (const checkpoint of currentCheckpoints) {
      const state = this.checkpointStates.get(checkpoint.id);
      if (state) {
        // Apply version migrations (simplified)
        state._version = toVersion;
        this.checkpointStates.set(checkpoint.id, state);

        const stateString = JSON.stringify(state);
        checkpoint.hash = crypto.createHash('sha256').update(stateString).digest('hex');

        this.checkpoints.set(checkpoint.id, checkpoint);
      }
    }

    this.logger.log(`Migrated checkpoint from ${fromVersion} to ${toVersion}`);

    return {
      migrated: true,
      checkpointId: currentCheckpoints[0].id,
    };
  }

  async cleanupCheckpoints(
    executionId: string,
    organizationId: string,
    keepCount: number = 5,
    olderThanDays: number = 30,
  ): Promise<{ deleted: number }> {
    const now = new Date();
    const cutoff = new Date(now.getTime() - olderThanDays * 24 * 60 * 60 * 1000);

    const checkpoints = await this.listCheckpoints(executionId, organizationId, 1000);

    const toDelete = checkpoints
      .filter(c => c.createdAt < cutoff)
      .slice(keepCount);

    let deleted = 0;

    for (const checkpoint of toDelete) {
      await this.deleteCheckpoint(checkpoint.id, organizationId);
      deleted++;
    }

    return { deleted };
  }

  async copyCheckpoint(
    checkpointId: string,
    organizationId: string,
    targetExecutionId: string,
  ): Promise<CheckpointMetadata> {
    const sourceCheckpoints = this.checkpoints.get(checkpointId);

    if (!sourceCheckpoint) {
      throw new NotFoundException(`Checkpoint ${checkpointId} not found`);
    }

    if (sourceCheckpoint.organizationId !== organizationId) {
      throw new ForbiddenException('Access denied to this checkpoint');
    }

    const execution = await this.executionRepository.findOne({
      where: { id: targetExecutionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException(`Target execution ${targetExecutionId} not found`);
    }

    // Create new checkpoint
    const state = this.checkpointStates.get(checkpointId);

    if (!state) {
      throw new InternalServerErrorException('Source checkpoint state not found');
    }

    return await this.createCheckpoint(
      targetExecutionId,
      organizationId,
      state,
      `Copied from checkpoint ${checkpointId}`,
      sourceCheckpoint.tags,
    );
  }

  async exportCheckpoint(
    checkpointId: string,
    organizationId: string,
    format: 'json' | 'encrypted' | 'compressed' = 'json',
  ): Promise<{ data: string; format: string; metadata: CheckpointMetadata }> {
    const checkpoint = this.checkpoints.get(checkpointId);

    if (!checkpoint) {
      throw new NotFoundException(`Checkpoint ${checkpointId} not found`);
    }

    if (checkpoint.organizationId !== organizationId) {
      throw new ForbiddenException('Access denied to this checkpoint');
    }

    const state = this.checkpointStates.get(checkpointId);

    if (!state) {
      throw new InternalServerErrorException('Checkpoint state not found');
    }

    let data = JSON.stringify(state);

    if (format === 'compressed') {
      // In real implementation, would use compression
      data = `[compressed:${data.length} bytes]`;
    } else if (format === 'encrypted') {
      // In real implementation, would encrypt
      data = `[encrypted:${data}]`;
    }

    return {
      data,
      format,
      metadata: checkpoint,
    };
  }

  async importCheckpoint(
    executionId: string,
    organizationId: string,
    state: Record<string, any>,
    format: 'json' | 'encrypted' = 'json',
    encryptionKey?: string,
  ): Promise<CheckpointMetadata> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException(`Execution ${executionId} not found`);
    }

    // In real implementation, would decrypt if needed
    return await this.createCheckpoint(
      executionId,
      organizationId,
      state,
      'Imported checkpoint',
    );
  }

  private emitEvent(event: string, payload: any): void {
    // Would use EventEmitter in real implementation
    this.logger.debug(`Emitted event ${event}: ${JSON.stringify(payload)}`);
  }
}