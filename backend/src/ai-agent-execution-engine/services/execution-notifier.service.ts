import {
  Injectable,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

import { AiAgentExecution, ExecutionStatus } from '../entities/ai-agent-execution.entity';
import { NotificationsService } from '../../notifications/notifications.service';

export interface NotificationChannel {
  type: 'email' | 'slack' | 'discord' | 'webhook' | 'sms' | 'push';
  config: {
    recipients?: string[];
    url?: string;
    token?: string;
    channelId?: string;
    webhookSecret?: string;
    events?: string[];
  };
}

@Injectable()
export class ExecutionNotifierService {
  private readonly logger = new Logger(ExecutionNotifierService.name);
  private readonly notificationEndpoints: Map<string, NotificationChannel> = new Map();
  private readonly rateLimiter: Map<string, number> = new Map();
  private readonly rateLimitWindow = 60000; // 1 minute
  private readonly maxNotificationsPerWindow = 30;

  constructor(
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    private readonly notificationsService: NotificationsService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Send notification for execution status change
   */
  async notifyStatusChange(
    execution: AiAgentExecution,
    previousStatus: ExecutionStatus,
    options?: { 
      channels?: NotificationChannel[];
      suppressEvents?: boolean;
    },
  ): Promise<void> {
    const notifications = execution.notifications;
    
    if (!notifications || !notifications.on_completion && !notifications.on_failure && 
        (notifications.on_success && execution.status !== ExecutionStatus.COMPLETED)) {
      return;
    }

    const shouldNotify = 
      (execution.status === ExecutionStatus.COMPLETED && notifications.on_success) ||
      (execution.status === ExecutionStatus.FAILED && notifications.on_failure) ||
      (execution.status === ExecutionStatus.CANCELLED && notifications.on_completion);

    if (!shouldNotify) {
      return;
    }

    const notificationChannels = options?.channels || this.getChannelsForExecution(execution);
    
    await Promise.allSettled(
      notificationChannels.map(channel => this.sendNotification(execution, channel))
    );
  }

  /**
   * Send real-time progress notification
   */
  async notifyProgress(
    executionId: string,
    progress: number,
    organizationId: string,
    message?: string,
  ): Promise<void> {
    const execution = await this.executionRepository.findOne({
      where: { id: executionId, organization_id: organizationId },
    });

    if (!execution) {
      throw new BadRequestException('Execution not found');
    }

    // Only send progress notifications if enabled
    const notifications = execution.notifications;
    if (!notifications?.on_progress) return;

    const progressData = {
      executionId,
      progress,
      message,
      organizationId,
      timestamp: new Date().toISOString(),
    };

    // Send via platform notification center
    await this.notificationsService.sendNotification({
      organization_id: organizationId,
      type: 'execution_progress',
      title: `Execution Progress: ${progress}%`,
      message: message || `Execution ${execution.name} is ${progress}% complete`,
      priority: progress > 90 ? 'high' : 'normal',
      resource_type: 'ai_execution',
      resource_id: executionId,
      action_data: { ...progressData, channel: 'ai_executions', user_id: execution.triggered_by || 'system' },
    });

    // Emit event for external listeners
    this.emitProgressEvent(executionId, progress, message);
  }

  /**
   * Subscribe to execution events via webhook
   */
  async subscribeToEvents(
    executionId: string,
    webhookUrl: string,
    events: string[],
    secret?: string,
  ): Promise<{ subscriptionId: string; webhookUrl: string; events: string[] }> {
    const subscriptionId = this.generateId();
    const normalizedUrl = webhookUrl.trim();

    // Validate URL
    if (!this.isValidWebhookUrl(normalizedUrl)) {
      throw new BadRequestException('Invalid webhook URL');
    }

    // Store subscription
    this.notificationEndpoints.set(`${executionId}:${subscriptionId}`, {
      type: 'webhook',
      config: {
        url: normalizedUrl,
        token: secret,
        events: events as any,
      },
    });

    return {
      subscriptionId,
      webhookUrl: normalizedUrl,
      events,
    };
  }

  /**
   * Unsubscribe from execution events
   */
  async unsubscribeFromEvents(
    executionId: string,
    subscriptionId: string,
  ): Promise<boolean> {
    return this.notificationEndpoints.delete(`${executionId}:${subscriptionId}`);
  }

  /**
   * Get all subscriptions for an execution
   */
  async getSubscriptions(executionId: string): Promise<Array<{ subscriptionId: string; type: string; url: string; events: string[] }>> {
    const subscriptions: Array<{ subscriptionId: string; type: string; url: string; events: string[] }> = [];

    for (const [key, channel] of this.notificationEndpoints) {
      if (key.startsWith(`${executionId}:`)) {
        subscriptions.push({
          subscriptionId: key.split(':')[1],
          type: channel.type,
          url: channel.config.url || channel.config.recipients?.join(',') || '',
          events: (channel.config as any).events || [],
        });
      }
    }

    return subscriptions;
  }

  /**
   * Send webhook notification
   */
  private async sendWebHookNotification(
    execution: AiAgentExecution,
    channel: NotificationChannel,
  ): Promise<void> {
    const payload = {
      event: 'execution_status_change',
      timestamp: new Date().toISOString(),
      data: {
        executionId: execution.id,
        executionName: execution.name,
        status: execution.status,
        previousStatus: 'unknown',
        organizationId: execution.organization_id,
        output: execution.result,
        error: execution.error,
        metrics: execution.metrics,
      },
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'IndNetGlobal-AI-Agent-Execution-Engine/1.0',
    };

    // Add HMAC signature if secret provided
    if (channel.config.webhookSecret) {
      const crypto = require('crypto');
      const signature = crypto
        .createHmac('sha256', channel.config.webhookSecret)
        .update(JSON.stringify(payload))
        .digest('hex');
      headers['X-IndNetGlobal-Signature'] = `sha256=${signature}`;
    }

    try {
      await axios.post(channel.config.url, payload, { headers, timeout: 10000 });
      this.logger.log(`Webhook notification sent to ${channel.config.url}`);
    } catch (error) {
      this.logger.error(`Failed to send webhook notification: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Send email notification
   */
  private async sendEmailNotification(
    execution: AiAgentExecution,
    channel: NotificationChannel,
  ): Promise<void> {
    const recipients = channel.config.recipients || [];
    if (recipients.length === 0) return;

    const title = this.getStatusTitle(execution.status);
    const body = `
Execution: ${execution.name}
Status: ${title}
Organization: ${execution.organization_id}
Started: ${execution.started_at ? new Date(execution.started_at).toLocaleString() : 'N/A'}
Completed: ${execution.completed_at ? new Date(execution.completed_at).toLocaleString() : 'N/A'}
Duration: ${execution.metrics?.duration ? `${execution.metrics.duration}ms` : 'N/A'}
    `.trim();

    await this.notificationsService.sendNotification({
      organization_id: execution.organization_id,
      type: 'email',
      title: `[AI Agent] ${title}`,
      message: body,
      priority: 'normal',
      resource_type: 'ai_execution',
      resource_id: execution.id,
      action_data: { recipients, user_id: execution.triggered_by || 'system' },
    });
  }

  /**
   * Send Slack notification
   */
  private async sendSlackNotification(
    execution: AiAgentExecution,
    channel: NotificationChannel,
  ): Promise<void> {
    if (!channel.config.channelId) return;

    const payload = {
      text: `AI Agent Execution Update`,
      attachments: [
        {
          color: this.getStatusColor(execution.status),
          fields: [
            { title: 'Execution', value: execution.name, short: true },
            { title: 'Status', value: this.getStatusTitle(execution.status), short: true },
            { title: 'Duration', value: execution.metrics?.duration ? `${execution.metrics.duration}ms` : 'N/A', short: true },
            { title: 'Organization', value: execution.organization_id, short: true },
          ],
          ts: Math.floor(Date.now() / 1000),
        },
      ],
    };

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (channel.config.token) {
      headers['Authorization'] = `Bearer ${channel.config.token}`;
    }

    try {
      await axios.post(`https://slack.com/api/chat.postMessage`, {
        channel: channel.config.channelId,
        ...payload,
      }, { headers });
    } catch (error) {
      this.logger.error(`Failed to send Slack notification: ${(error as Error).message}`);
    }
  }

  /**
   * Get notification channels for an execution
   */
  private getChannelsForExecution(execution: AiAgentExecution): NotificationChannel[] {
    const channels: NotificationChannel[] = [];
    const notifications = execution.notifications;

    const webhooks = notifications?.channels?.webhook || notifications?.webhook || [];
    if (webhooks.length) {
      webhooks.forEach(url => {
        channels.push({
          type: 'webhook',
          config: { url, webhookSecret: notifications?.webhookSecret },
        });
      });
    }

    const emails = notifications?.channels?.email || notifications?.email || [];
    if (emails.length) {
      emails.forEach(email => {
        channels.push({
          type: 'email',
          config: { recipients: [email] },
        });
      });
    }

    const slacks = notifications?.channels?.slack || notifications?.slack || [];
    if (slacks.length) {
      slacks.forEach(channelId => {
        channels.push({
          type: 'slack',
          config: { channelId },
        });
      });
    }

    return channels;
  }

  /**
   * Send notification based on channel type
   */
  private async sendNotification(
    execution: AiAgentExecution,
    channel: NotificationChannel,
  ): Promise<void> {
    // Rate limiting
    const now = Date.now();
    const lastSent = this.rateLimiter.get(channel.type) || 0;
    if (now - lastSent < this.rateLimitWindow) {
      const remaining = this.rateLimitWindow - (now - lastSent);
      await new Promise(resolve => setTimeout(resolve, remaining));
    }

    this.rateLimiter.set(channel.type, now);

    // Route to appropriate notification method
    switch (channel.type) {
      case 'webhook':
        await this.sendWebHookNotification(execution, channel);
        break;
      case 'email':
        await this.sendEmailNotification(execution, channel);
        break;
      case 'slack':
        await this.sendSlackNotification(execution, channel);
        break;
      case 'discord':
      case 'sms':
      case 'push':
        // Implement other channels as needed
        this.logger.debug(`Channel ${channel.type} not fully implemented`);
        break;
    }
  }

  /**
   * Get status title for display
   */
  private getStatusTitle(status: ExecutionStatus): string {
    const titles: Record<ExecutionStatus, string> = {
      [ExecutionStatus.PENDING]: 'Pending',
      [ExecutionStatus.QUEUED]: 'Queued',
      [ExecutionStatus.RUNNING]: 'Running',
      [ExecutionStatus.PROCESSING]: 'Processing',
      [ExecutionStatus.COMPLETED]: 'Completed',
      [ExecutionStatus.FAILED]: 'Failed',
      [ExecutionStatus.CANCELLED]: 'Cancelled',
      [ExecutionStatus.TIMEOUT]: 'Timed Out',
      [ExecutionStatus.RETRYING]: 'Retrying',
      [ExecutionStatus.PAUSED]: 'Paused',
    };
    return titles[status] || status;
  }

  /**
   * Get status color for display
   */
  private getStatusColor(status: ExecutionStatus): string {
    const colors: Record<ExecutionStatus, string> = {
      [ExecutionStatus.PENDING]: '#808080',
      [ExecutionStatus.QUEUED]: '#FFA500',
      [ExecutionStatus.RUNNING]: '#00AAFF',
      [ExecutionStatus.PROCESSING]: '#00AAFF',
      [ExecutionStatus.COMPLETED]: '#00FF00',
      [ExecutionStatus.FAILED]: '#FF0000',
      [ExecutionStatus.CANCELLED]: '#800080',
      [ExecutionStatus.TIMEOUT]: '#FF8C00',
      [ExecutionStatus.RETRYING]: '#FFFF00',
      [ExecutionStatus.PAUSED]: '#800000',
    };
    return colors[status] || '#808080';
  }

  /**
   * Validate webhook URL
   */
  private isValidWebhookUrl(url: string): boolean {
    try {
      new URL(url);
      const parsed = new URL(url);
      return ['http:', 'https:'].includes(parsed.protocol);
    } catch {
      return false;
    }
  }

  /**
   * Emit progress event for real-time updates
   */
  private emitProgressEvent(executionId: string, progress: number, message?: string): void {
    // Use Socket.IO event for real-time updates
    // This would be implemented with actual Socket.IO integration
  }

  /**
   * Send batch notifications for multiple executions
   */
  async sendBatchNotifications(
    executions: AiAgentExecution[],
    event: 'status_change' | 'progress',
    channelType: 'webhook' | 'email' | 'slack',
  ): Promise<{ success: number; failed: number; errors: string[] }> {
    let success = 0;
    let failed = 0;
    const errors: string[] = [];

    await Promise.allSettled(
      executions.map(async (execution) => {
        try {
          const channels = this.getChannelsForExecution(execution);
          const channel = channels.find(c => c.type === channelType);
          
          if (channel) {
            await this.sendNotification(execution, channel);
            success++;
          } else {
            failed++;
            errors.push(`No ${channelType} channel configured for ${execution.id}`);
          }
        } catch (error) {
          failed++;
          errors.push(`${execution.id}: ${(error as Error).message}`);
        }
      })
    );

    return { success, failed, errors };
  }

  /**
   * Generate a unique ID
   */
  private generateId(): string {
    return typeof crypto !== 'undefined' 
      ? require('crypto').randomUUID()
      : Math.random().toString(36).substring(2) + Date.now().toString(36);
  }
}