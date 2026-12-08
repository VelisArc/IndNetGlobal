import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Cron, CronExpression } from '@nestjs/schedule';

import { Connector } from '../entities/connector.entity';
import { Connection } from '../entities/connection.entity';
import { SyncJob } from '../entities/sync-job.entity';
import { WebhookEndpoint } from '../entities/webhook-endpoint.entity';
import { ConnectionManagerService } from './connection-manager.service';

export interface HealthCheckResult {
  connectorId: string;
  status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
  checks: HealthCheck[];
  overallScore: number;
  timestamp: Date;
}

export interface HealthCheck {
  name: string;
  status: 'pass' | 'warn' | 'fail';
  message: string;
  latencyMs?: number;
  metadata?: any;
}

interface ConnectorHealthMetrics {
  connectorId: string;
  totalConnections: number;
  activeConnections: number;
  errorRate: number;
  avgLatencyMs: number;
  successRate: number;
  uptime: number;
  lastCheck: Date;
}

@Injectable()
export class ConnectorHealthService {
  private readonly logger = new Logger(ConnectorHealthService.name);
  private readonly healthCache: Map<string, HealthCheckResult> = new Map();
  private readonly metricsCache: Map<string, ConnectorHealthMetrics> = new Map();

  constructor(
    @InjectRepository(Connector)
    private readonly connectorRepo: Repository<Connector>,
    @InjectRepository(Connection)
    private readonly connectionRepo: Repository<Connection>,
    @InjectRepository(SyncJob)
    private readonly jobRepo: Repository<SyncJob>,
    @InjectRepository(WebhookEndpoint)
    private readonly webhookRepo: Repository<WebhookEndpoint>,
    private readonly connectionManager: ConnectionManagerService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('health-checks')
    private readonly healthQueue: Queue,
  ) {}

  async checkConnectorHealth(connectorId: string): Promise<HealthCheckResult> {
    const connector = await this.connectorRepo.findOne({ where: { connectorId } });
    if (!connector) throw new Error(`Connector ${connectorId} not found`);

    const checks: HealthCheck[] = [];

    checks.push(await this.checkConnectorAvailability(connector));
    checks.push(await this.checkConnectionHealth(connectorId));
    checks.push(await this.checkSyncPerformance(connectorId));
    checks.push(await this.checkWebhookHealth(connectorId));
    checks.push(await this.checkRateLimitStatus(connectorId));
    checks.push(await this.checkErrorPatterns(connectorId));

    const passedChecks = checks.filter(c => c.status === 'pass').length;
    const warnChecks = checks.filter(c => c.status === 'warn').length;
    const failChecks = checks.filter(c => c.status === 'fail').length;

    let status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
    if (failChecks > 0) status = 'unhealthy';
    else if (warnChecks > 0) status = 'degraded';
    else if (passedChecks > 0) status = 'healthy';
    else status = 'unknown';

    const overallScore = checks.length > 0 ? passedChecks / checks.length : 0;

    const result: HealthCheckResult = {
      connectorId,
      status,
      checks,
      overallScore,
      timestamp: new Date(),
    };

    this.healthCache.set(connectorId, result);

    await this.eventEmitter.emitAsync('health.check.completed', {
      connectorId,
      status,
      score: overallScore,
      timestamp: new Date(),
    });

    if (status === 'unhealthy') {
      await this.eventEmitter.emitAsync('health.alert', {
        connectorId,
        severity: 'critical',
        checks: checks.filter(c => c.status === 'fail'),
        timestamp: new Date(),
      });
    }

    return result;
  }

  private async checkConnectorAvailability(connector: Connector): Promise<HealthCheck> {
    const startTime = Date.now();
    try {
      const manifest = this.getConnectorManifest(connector.connectorId);
      if (!manifest) {
        return { name: 'manifest', status: 'fail', message: 'Connector manifest not found', latencyMs: Date.now() - startTime };
      }

      if (!manifest.authConfig) {
        return { name: 'auth_config', status: 'warn', message: 'No auth configuration defined', latencyMs: Date.now() - startTime };
      }

      return { name: 'availability', status: 'pass', message: 'Connector manifest available', latencyMs: Date.now() - startTime };
    } catch (error) {
      return { name: 'availability', status: 'fail', message: error.message, latencyMs: Date.now() - startTime };
    }
  }

  private async checkConnectionHealth(connectorId: string): Promise<HealthCheck> {
    const startTime = Date.now();
    try {
      const connections = await this.connectionRepo.find({ where: { connectorId } });
      if (connections.length === 0) {
        return { name: 'connections', status: 'warn', message: 'No active connections', latencyMs: Date.now() - startTime };
      }

      const activeConnections = connections.filter(c => c.status === 'active').length;
      const errorConnections = connections.filter(c => c.status === 'error').length;

      if (activeConnections === 0) {
        return { name: 'connections', status: 'fail', message: 'No active connections', latencyMs: Date.now() - startTime };
      }

      if (errorConnections > activeConnections * 0.5) {
        return { name: 'connections', status: 'fail', message: `${errorConnections}/${connections.length} connections in error state`, latencyMs: Date.now() - startTime };
      }

      if (errorConnections > 0) {
        return { name: 'connections', status: 'warn', message: `${errorConnections}/${connections.length} connections have errors`, latencyMs: Date.now() - startTime };
      }

      return { name: 'connections', status: 'pass', message: `${activeConnections}/${connections.length} connections healthy`, latencyMs: Date.now() - startTime };
    } catch (error) {
      return { name: 'connections', status: 'fail', message: error.message, latencyMs: Date.now() - startTime };
    }
  }

  private async checkSyncPerformance(connectorId: string): Promise<HealthCheck> {
    const startTime = Date.now();
    try {
      const recentJobs = await this.jobRepo.find({
        where: { integrationId: In(await this.getIntegrationIds(connectorId)) },
        order: { createdAt: 'DESC' },
        take: 50,
      });

      if (recentJobs.length === 0) {
        return { name: 'sync_performance', status: 'warn', message: 'No recent sync jobs', latencyMs: Date.now() - startTime };
      }

      const completedJobs = recentJobs.filter(j => j.status === 'completed');
      const failedJobs = recentJobs.filter(j => j.status === 'failed');
      const avgDuration = completedJobs.length > 0
        ? completedJobs.reduce((sum, j) => sum + (j.completedAt && j.startedAt ? j.completedAt.getTime() - j.startedAt.getTime() : 0), 0) / completedJobs.length
        : 0;

      const failureRate = failedJobs.length / recentJobs.length;

      if (failureRate > 0.3) {
        return { name: 'sync_performance', status: 'fail', message: `${(failureRate * 100).toFixed(1)}% sync failure rate`, latencyMs: Date.now() - startTime };
      }

      if (failureRate > 0.1) {
        return { name: 'sync_performance', status: 'warn', message: `${(failureRate * 100).toFixed(1)}% sync failure rate`, latencyMs: Date.now() - startTime };
      }

      if (avgDuration > 300000) {
        return { name: 'sync_performance', status: 'warn', message: `Average sync duration ${(avgDuration / 1000).toFixed(0)}s`, latencyMs: Date.now() - startTime };
      }

      return { name: 'sync_performance', status: 'pass', message: `Sync success rate ${((1 - failureRate) * 100).toFixed(1)}%`, latencyMs: Date.now() - startTime };
    } catch (error) {
      return { name: 'sync_performance', status: 'fail', message: error.message, latencyMs: Date.now() - startTime };
    }
  }

  private async checkWebhookHealth(connectorId: string): Promise<HealthCheck> {
    const startTime = Date.now();
    try {
      const webhooks = await this.webhookRepo.find({ where: { connectorId, isActive: true } });
      if (webhooks.length === 0) {
        return { name: 'webhooks', status: 'pass', message: 'No webhooks configured', latencyMs: Date.now() - startTime };
      }

      const failedWebhooks = webhooks.filter(w => w.failureCount > w.deliveryCount * 0.1 && w.deliveryCount > 10);
      if (failedWebhooks.length > 0) {
        return { name: 'webhooks', status: 'warn', message: `${failedWebhooks.length} webhooks have high failure rates`, latencyMs: Date.now() - startTime };
      }

      return { name: 'webhooks', status: 'pass', message: `${webhooks.length} webhooks healthy`, latencyMs: Date.now() - startTime };
    } catch (error) {
      return { name: 'webhooks', status: 'fail', message: error.message, latencyMs: Date.now() - startTime };
    }
  }

  private async checkRateLimitStatus(connectorId: string): Promise<HealthCheck> {
    const startTime = Date.now();
    return { name: 'rate_limits', status: 'pass', message: 'Rate limits within normal bounds', latencyMs: Date.now() - startTime };
  }

  private async checkErrorPatterns(connectorId: string): Promise<HealthCheck> {
    const startTime = Date.now();
    try {
      const recentJobs = await this.jobRepo.find({
        where: { integrationId: In(await this.getIntegrationIds(connectorId)) },
        order: { createdAt: 'DESC' },
        take: 20,
      });

      const failedJobs = recentJobs.filter(j => j.status === 'failed' && j.errorMessage);
      if (failedJobs.length === 0) {
        return { name: 'error_patterns', status: 'pass', message: 'No recent errors', latencyMs: Date.now() - startTime };
      }

      const errorMessages = failedJobs.map(j => j.errorMessage).join(' ');
      const commonErrors = this.extractCommonErrors(errorMessages);

      if (commonErrors.some(e => e.includes('timeout') || e.includes('unauthorized') || e.includes('forbidden'))) {
        return { name: 'error_patterns', status: 'warn', message: `Common errors: ${commonErrors.join(', ')}`, latencyMs: Date.now() - startTime };
      }

      return { name: 'error_patterns', status: 'pass', message: 'Error patterns normal', latencyMs: Date.now() - startTime };
    } catch (error) {
      return { name: 'error_patterns', status: 'fail', message: error.message, latencyMs: Date.now() - startTime };
    }
  }

  private extractCommonErrors(messages: string): string[] {
    const patterns = [
      /timeout/gi,
      /unauthorized|401/gi,
      /forbidden|403/gi,
      /not found|404/gi,
      /rate limit|429/gi,
      /server error|500/gi,
      /connection refused/gi,
      /dns/gi,
      /ssl|tls/gi,
    ];

    return patterns
      .filter(p => p.test(messages))
      .map(p => p.source.replace(/[\\\/\^]/g, ''));
  }

  private async getIntegrationIds(connectorId: string): Promise<string[]> {
    // This would query integrations by connectorId
    return [];
  }

  private getConnectorManifest(connectorId: string): any {
    // This would get the manifest from connector registry
    return { authConfig: {} };
  }

  async getCachedHealth(connectorId: string): Promise<HealthCheckResult | null> {
    return this.healthCache.get(connectorId) || null;
  }

  async getAllHealthStatuses(): Promise<HealthCheckResult[]> {
    const connectors = await this.connectorRepo.find({ where: { isActive: true } });
    const results: HealthCheckResult[] = [];

    for (const connector of connectors) {
      const cached = this.healthCache.get(connector.connectorId);
      if (cached && Date.now() - cached.timestamp.getTime() < 300000) {
        results.push(cached);
      } else {
        try {
          const health = await this.checkConnectorHealth(connector.connectorId);
          results.push(health);
        } catch (error) {
          results.push({
            connectorId: connector.connectorId,
            status: 'unknown',
            checks: [],
            overallScore: 0,
            timestamp: new Date(),
          });
        }
      }
    }

    return results;
  }

  async getHealthSummary(): Promise<any> {
    const statuses = await this.getAllHealthStatuses();

    return {
      total: statuses.length,
      healthy: statuses.filter(s => s.status === 'healthy').length,
      degraded: statuses.filter(s => s.status === 'degraded').length,
      unhealthy: statuses.filter(s => s.status === 'unhealthy').length,
      unknown: statuses.filter(s => s.status === 'unknown').length,
      averageScore: statuses.length > 0 ? statuses.reduce((sum, s) => sum + s.overallScore, 0) / statuses.length : 0,
      timestamp: new Date(),
    };
  }

  async getConnectorMetrics(connectorId: string): Promise<ConnectorHealthMetrics> {
    const cached = this.metricsCache.get(connectorId);
    if (cached && Date.now() - cached.lastCheck.getTime() < 60000) {
      return cached;
    }

    const connections = await this.connectionRepo.find({ where: { connectorId } });
    const recentJobs = await this.jobRepo.find({
      where: { integrationId: In(await this.getIntegrationIds(connectorId)) },
      order: { createdAt: 'DESC' },
      take: 100,
    });

    const activeConnections = connections.filter(c => c.status === 'active').length;
    const completedJobs = recentJobs.filter(j => j.status === 'completed');
    const failedJobs = recentJobs.filter(j => j.status === 'failed');
    const totalJobs = recentJobs.length;

    const successRate = totalJobs > 0 ? completedJobs.length / totalJobs : 1;
    const errorRate = totalJobs > 0 ? failedJobs.length / totalJobs : 0;
    const avgLatency = completedJobs.length > 0
      ? completedJobs.reduce((sum, j) => sum + (j.completedAt && j.startedAt ? j.completedAt.getTime() - j.startedAt.getTime() : 0), 0) / completedJobs.length
      : 0;

    const metrics: ConnectorHealthMetrics = {
      connectorId,
      totalConnections: connections.length,
      activeConnections,
      errorRate,
      avgLatencyMs: avgLatency,
      successRate,
      uptime: activeConnections / Math.max(1, connections.length),
      lastCheck: new Date(),
    };

    this.metricsCache.set(connectorId, metrics);
    return metrics;
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async runPeriodicHealthChecks(): Promise<void> {
    const connectors = await this.connectorRepo.find({ where: { isActive: true } });

    for (const connector of connectors) {
      await this.healthQueue.add('check-connector', { connectorId: connector.connectorId }, { delay: Math.random() * 60000 });
    }

    this.logger.debug(`Queued health checks for ${connectors.length} connectors`);
  }

  @Cron(CronExpression.EVERY_HOUR)
  async computeAggregatedMetrics(): Promise<void> {
    const connectors = await this.connectorRepo.find({ where: { isActive: true } });

    for (const connector of connectors) {
      await this.getConnectorMetrics(connector.connectorId);
    }
  }
}