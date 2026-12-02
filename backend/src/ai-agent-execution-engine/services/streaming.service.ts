import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { WebSocket } from 'ws';
import { v4 as uuidv4 } from 'uuid';

import { AiAgentExecution, ExecutionStatus } from '../entities/ai-agent-execution.entity';

export interface StreamingConfig {
  enabled: boolean;
  format: 'json' | 'text' | 'binary';
  chunk_size: number;
  buffer_ms: number;
}

export interface StreamMessage {
  type: 'progress' | 'output' | 'log' | 'error' | 'complete';
  data: any;
  timestamp: Date;
  execution_id?: string;
  chunk_id?: string;
}

export interface ActiveStream {
  id: string;
  execution_id: string;
  organization_id: string;
  client_id: string;
  created_at: Date;
  last_activity: Date;
  config: StreamingConfig;
  subscribers: WebSocket[];
}

@Injectable()
export class StreamingService {
  private readonly logger = new Logger(StreamingService.name);
  private readonly activeStreams = new Map<string, ActiveStream>();
  private readonly defaultConfig: StreamingConfig = {
    enabled: true,
    format: 'json',
    chunk_size: 1024,
    buffer_ms: 100,
  };

  constructor(
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Create a streaming session for an execution
   */
  async createStream(
    executionId: string,
    organizationId: string,
    clientId: string,
    config?: Partial<StreamingConfig>,
  ): Promise<{ stream_id: string; websocket_url: string }> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException('Execution not found');
    }

    const streamId = uuidv4();
    const streamConfig: StreamingConfig = {
      enabled: true,
      format: 'json',
      chunk_size: 1024,
      buffer_ms: 100,
      ...config,
    };

    const stream: ActiveStream = {
      id: streamId,
      execution_id: executionId,
      organization_id: organizationId,
      client_id: clientId,
      created_at: new Date(),
      last_activity: new Date(),
      config: streamConfig,
      subscribers: [],
    };

    this.activeStreams.set(streamId, stream);

    return {
      stream_id: streamId,
      websocket_url: `${this.configService.get<string>('WS_URL', 'ws://localhost:3101')}/api/v1/ai-execution-stream/${streamId}`,
    };
  }

  /**
   * Close a streaming session
   */
  async closeStream(streamId: string): Promise<void> {
    const stream = this.activeStreams.get(streamId);
    if (!stream) {
      return;
    }

    // Close all WebSocket connections
    for (const ws of stream.subscribers) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1000, 'Stream closed');
      }
    }

    this.activeStreams.delete(streamId);
  }

  /**
   * Add a WebSocket subscriber to stream
   */
  subscribe(streamId: string, ws: WebSocket): void {
    const stream = this.activeStreams.get(streamId);
    if (!stream) {
      ws.close(1008, 'Stream not found');
      return;
    }

    stream.subscribers.push(ws);

    ws.on('close', () => {
      stream.subscribers = stream.subscribers.filter(s => s !== ws);
    });

    ws.on('error', (error) => {
      this.logger.error(`WebSocket error for stream ${streamId}: ${error.message}`);
    });
  }

  /**
   * Send message to all subscribers of a stream
   */
  async broadcast(
    streamId: string,
    message: StreamMessage,
  ): Promise<number> {
    const stream = this.activeStreams.get(streamId);
    if (!stream) {
      return 0;
    }

    const messageStr = JSON.stringify(message);
    let sentCount = 0;

    for (const ws of stream.subscribers) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(messageStr, { binary: false });
        sentCount++;
      }
    }

    stream.last_activity = new Date();
    return sentCount;
  }

  /**
   * Send partial result chunk
   */
  async sendChunk(
    executionId: string,
    organizationId: string,
    data: any,
    options?: { chunkId?: string; isFinal?: boolean },
  ): Promise<void> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException('Execution not found');
    }

    // Find streams for this execution
    const streams = Array.from(this.activeStreams.values())
      .filter(s => s.execution_id === executionId);

    const message: StreamMessage = {
      type: 'output',
      data,
      timestamp: new Date(),
      execution_id: executionId,
      chunk_id: options?.chunkId || uuidv4(),
    };

    for (const stream of streams) {
      await this.broadcast(stream.id, message);
    }

    // Emit event for external listeners
    this.eventEmitter.emit('ai-agent.execution.chunk', {
      executionId,
      organizationId,
      data,
      chunkId: options?.chunkId,
      isFinal: options?.isFinal || false,
    });
  }

  /**
   * Send progress update
   */
  async sendProgress(
    executionId: string,
    organizationId: string,
    progress: number,
    message?: string,
  ): Promise<void> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException('Execution not found');
    }

    const streams = Array.from(this.activeStreams.values())
      .filter(s => s.execution_id === executionId);

    const progressMessage: StreamMessage = {
      type: 'progress',
      data: { progress, message },
      timestamp: new Date(),
      execution_id: executionId,
    };

    for (const stream of streams) {
      await this.broadcast(stream.id, progressMessage);
    }
  }

  /**
   * Send log message
   */
  async sendLog(
    executionId: string,
    organizationId: string,
    log: { level: 'debug' | 'info' | 'warn' | 'error'; message: string; data?: any },
  ): Promise<void> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException('Execution not found');
    }

    const streams = Array.from(this.activeStreams.values())
      .filter(s => s.execution_id === executionId);

    const logMessage: StreamMessage = {
      type: 'log',
      data: log,
      timestamp: new Date(),
      execution_id: executionId,
    };

    for (const stream of streams) {
      await this.broadcast(stream.id, logMessage);
    }
  }

  /**
   * Send completion notification
   */
  async sendCompletion(
    executionId: string,
    organizationId: string,
    result?: any,
    error?: any,
  ): Promise<void> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new NotFoundException('Execution not found');
    }

    const streams = Array.from(this.activeStreams.values())
      .filter(s => s.execution_id === executionId);

    const completeMessage: StreamMessage = {
      type: 'complete',
      data: {
        success: !error,
        result: execution.result || result,
        error: error,
        metrics: execution.metrics,
      },
      timestamp: new Date(),
      execution_id: executionId,
    };

    for (const stream of streams) {
      await this.broadcast(stream.id, completeMessage);
      // Close stream after completion
      this.closeStream(stream.id).catch(() => {});
    }

    // Emit completion event
    this.eventEmitter.emit('ai-agent.execution.completed', {
      executionId,
      organizationId,
      result: execution.result || result,
    });

    // Close the execution
    execution.status = ExecutionStatus.COMPLETED;
    execution.completed_at = new Date();
    await this.executionRepository.save(execution);
  }

  /**
   * Get active streams for organization
   */
  getActiveStreams(organizationId: string): ActiveStream[] {
    return Array.from(this.activeStreams.values())
      .filter(s => s.organization_id === organizationId);
  }

  /**
   * Get stream by ID
   */
  getStream(streamId: string): ActiveStream | undefined {
    return this.activeStreams.get(streamId);
  }

  /**
   * Check if execution has active streams
   */
  hasActiveStreams(executionId: string): boolean {
    return Array.from(this.activeStreams.values())
      .some(s => s.execution_id === executionId);
  }

  /**
   * Get stream count for execution
   */
  getStreamCount(executionId: string): number {
    return Array.from(this.activeStreams.values())
      .filter(s => s.execution_id === executionId).length;
  }

  /**
   * Clean up expired streams
   */
  cleanupExpiredStreams(): void {
    const now = new Date();
    const expiryMs = 30 * 60 * 1000; // 30 minutes

    for (const [streamId, stream] of this.activeStreams.entries()) {
      if (now.getTime() - stream.last_activity.getTime() > expiryMs) {
        this.logger.debug(`Cleaning up expired stream ${streamId}`);
        this.closeStream(streamId).catch(() => {});
      }
    }
  }
}