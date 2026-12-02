import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  ApiGatewayEntity,
  GatewayStatus,
  ApiRouteEntity,
  ApiAnalyticsEntity,
  ApiLogEntity,
} from './entities/api-gateway.entity';

@Injectable()
export class ApiGatewayAdvancedScheduler {
  private readonly logger = new Logger(ApiGatewayAdvancedScheduler.name);

  constructor(
    @InjectRepository(ApiGatewayEntity)
    private readonly gatewayRepo: Repository<ApiGatewayEntity>,
    @InjectRepository(ApiRouteEntity)
    private readonly routeRepo: Repository<ApiRouteEntity>,
    @InjectRepository(ApiAnalyticsEntity)
    private readonly analyticsRepo: Repository<ApiAnalyticsEntity>,
    @InjectRepository(ApiLogEntity)
    private readonly logRepo: Repository<ApiLogEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== ANALYTICS AGGREGATION ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async aggregateRealTimeAnalytics(): Promise<void> {
    this.logger.debug('Aggregating real-time analytics...');

    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const now = new Date();

    // Get all active gateways
    const gateways = await this.gatewayRepo.find({
      where: { status: GatewayStatus.ACTIVE },
    });

    for (const gateway of gateways) {
      await this.aggregateGatewayAnalytics(gateway.id, gateway.organizationId, fiveMinutesAgo, now);
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async aggregateHourlyAnalytics(): Promise<void> {
    this.logger.log('Aggregating hourly analytics...');

    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const now = new Date();

    const gateways = await this.gatewayRepo.find({
      where: { status: GatewayStatus.ACTIVE },
    });

    for (const gateway of gateways) {
      await this.aggregateGatewayAnalytics(gateway.id, gateway.organizationId, hourAgo, now);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async aggregateDailyAnalytics(): Promise<void> {
    this.logger.log('Aggregating daily analytics...');

    const yesterday = new Date();
    yesterday.setHours(0, 0, 0, 0);
    yesterday.setDate(yesterday.getDate() - 1);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const gateways = await this.gatewayRepo.find();

    for (const gateway of gateways) {
      await this.aggregateDailyGatewayAnalytics(gateway.id, gateway.organizationId, yesterday);
    }
  }

  private async aggregateGatewayAnalytics(
    gatewayId: string,
    organizationId: string,
    since: Date,
    until: Date,
  ): Promise<void> {
    // Aggregate logs for this gateway in the time window
    const logs = await this.logRepo
      .createQueryBuilder('log')
      .where('log.gatewayId = :gatewayId', { gatewayId })
      .andWhere('log.organizationId = :organizationId', { organizationId })
      .andWhere('log.timestamp >= :since', { since })
      .andWhere('log.timestamp < :until', { until })
      .getMany();

    if (logs.length === 0) return;

    // Group by route
    const routeStats = new Map<string, {
      totalRequests: number;
      successfulRequests: number;
      failedRequests: number;
      rateLimitedRequests: number;
      unauthorizedRequests: number;
      latencies: number[];
      bandwidthIn: number;
      bandwidthOut: number;
      statusCodes: Record<string, number>;
      methods: Record<string, number>;
      endpoints: Record<string, number>;
      consumers: Record<string, number>;
      errors: Record<string, number>;
    }>();

    for (const log of logs) {
      const routeId = log.routeId || 'unknown';
      let stats = routeStats.get(routeId);
      if (!stats) {
        stats = {
          totalRequests: 0,
          successfulRequests: 0,
          failedRequests: 0,
          rateLimitedRequests: 0,
          unauthorizedRequests: 0,
          latencies: [],
          bandwidthIn: 0,
          bandwidthOut: 0,
          statusCodes: {},
          methods: {},
          endpoints: {},
          consumers: {},
          errors: {},
        };
        routeStats.set(routeId, stats);
      }

      stats.totalRequests++;
      stats.latencies.push(Number(log.latencyMs));
      stats.bandwidthIn += Number(log.requestSize);
      stats.bandwidthOut += Number(log.responseSize);

      const statusCode = log.statusCode.toString();
      stats.statusCodes[statusCode] = (stats.statusCodes[statusCode] || 0) + 1;

      stats.methods[log.method] = (stats.methods[log.method] || 0) + 1;
      stats.endpoints[log.path] = (stats.endpoints[log.path] || 0) + 1;

      if (log.consumerId) {
        stats.consumers[log.consumerId] = (stats.consumers[log.consumerId] || 0) + 1;
      }

      if (log.statusCode >= 200 && log.statusCode < 300) {
        stats.successfulRequests++;
      } else if (log.statusCode === 429) {
        stats.rateLimitedRequests++;
      } else if (log.statusCode === 401 || log.statusCode === 403) {
        stats.unauthorizedRequests++;
      } else {
        stats.failedRequests++;
        if (log.error) {
          const errorType = log.error.code || 'UNKNOWN_ERROR';
          stats.errors[errorType] = (stats.errors[errorType] || 0) + 1;
        }
      }
    }

    // Save aggregated analytics
    const date = new Date(since);
    date.setHours(0, 0, 0, 0);

    for (const [routeId, stats] of routeStats.entries()) {
      const latencies = stats.latencies.sort((a, b) => a - b);
      const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
      const p50 = latencies[Math.floor(latencies.length * 0.5)];
      const p95 = latencies[Math.floor(latencies.length * 0.95)];
      const p99 = latencies[Math.floor(latencies.length * 0.99)];

      const analytics = this.analyticsRepo.create({
        gatewayId,
        routeId: routeId === 'unknown' ? null : routeId,
        organizationId,
        date,
        totalRequests: stats.totalRequests,
        successfulRequests: stats.successfulRequests,
        failedRequests: stats.failedRequests,
        rateLimitedRequests: stats.rateLimitedRequests,
        unauthorizedRequests: stats.unauthorizedRequests,
        avgLatencyMs: avgLatency,
        p50LatencyMs: p50,
        p95LatencyMs: p95,
        p99LatencyMs: p99,
        totalBandwidthIn: stats.bandwidthIn,
        totalBandwidthOut: stats.bandwidthOut,
        statusCodes: stats.statusCodes,
        methods: stats.methods,
        endpoints: stats.endpoints,
        consumers: stats.consumers,
        errors: stats.errors,
      });

      await this.analyticsRepo.save(analytics);
    }

    // Update gateway aggregate counters
    const totalRequests = logs.length;
    const totalErrors = logs.filter(l => l.statusCode >= 400).length;
    const avgLatency = logs.reduce((sum, l) => sum + Number(l.latencyMs), 0) / logs.length;

    await this.gatewayRepo
      .createQueryBuilder()
      .update(ApiGatewayEntity)
      .set({
        requestCount: () => `request_count + ${totalRequests}`,
        errorCount: () => `error_count + ${totalErrors}`,
        avgLatencyMs: () => `((avg_latency_ms * request_count) + ${avgLatency * totalRequests}) / (request_count + ${totalRequests})`,
        lastRequestAt: () => 'NOW()',
      })
      .where('id = :gatewayId', { gatewayId })
      .execute();

    // Update route aggregate counters
    for (const [routeId, stats] of routeStats.entries()) {
      if (routeId !== 'unknown') {
        const avgLatencyRoute = stats.latencies.reduce((a, b) => a + b, 0) / stats.latencies.length;
        await this.routeRepo
          .createQueryBuilder()
          .update(ApiRouteEntity)
          .set({
            requestCount: () => `request_count + ${stats.totalRequests}`,
            errorCount: () => `error_count + ${stats.failedRequests}`,
            avgLatencyMs: () => `((avg_latency_ms * request_count) + ${avgLatencyRoute * stats.totalRequests}) / (request_count + ${stats.totalRequests})`,
            lastRequestAt: () => 'NOW()',
          })
          .where('id = :routeId', { routeId })
          .execute();
      }
    }
  }

  private async aggregateDailyGatewayAnalytics(
    gatewayId: string,
    organizationId: string,
    date: Date,
  ): Promise<void> {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    // Get hourly analytics for the day
    const hourlyAnalytics = await this.analyticsRepo.find({
      where: {
        gatewayId,
        organizationId,
        date: Between(startOfDay, endOfDay),
      },
    });

    if (hourlyAnalytics.length === 0) return;

    // Aggregate into daily
    let totalRequests = 0;
    let successfulRequests = 0;
    let failedRequests = 0;
    let rateLimitedRequests = 0;
    let unauthorizedRequests = 0;
    let totalLatency = 0;
    let totalLatencyCount = 0;
    let totalBandwidthIn = 0;
    let totalBandwidthOut = 0;
    const statusCodes: Record<string, number> = {};
    const methods: Record<string, number> = {};
    const endpoints: Record<string, number> = {};
    const consumers: Record<string, number> = {};
    const errors: Record<string, number> = {};

    for (const hour of hourlyAnalytics) {
      totalRequests += hour.totalRequests;
      successfulRequests += hour.successfulRequests;
      failedRequests += hour.failedRequests;
      rateLimitedRequests += hour.rateLimitedRequests;
      unauthorizedRequests += hour.unauthorizedRequests;
      totalLatency += Number(hour.avgLatencyMs) * hour.totalRequests;
      totalLatencyCount += hour.totalRequests;
      totalBandwidthIn += Number(hour.totalBandwidthIn);
      totalBandwidthOut += Number(hour.totalBandwidthOut);

      for (const [code, count] of Object.entries(hour.statusCodes)) {
        statusCodes[code] = (statusCodes[code] || 0) + count;
      }
      for (const [method, count] of Object.entries(hour.methods)) {
        methods[method] = (methods[method] || 0) + count;
      }
      for (const [endpoint, count] of Object.entries(hour.endpoints)) {
        endpoints[endpoint] = (endpoints[endpoint] || 0) + count;
      }
      for (const [consumer, count] of Object.entries(hour.consumers)) {
        consumers[consumer] = (consumers[consumer] || 0) + count;
      }
      for (const [error, count] of Object.entries(hour.errors)) {
        errors[error] = (errors[error] || 0) + count;
      }
    }

    const avgLatency = totalLatencyCount > 0 ? totalLatency / totalLatencyCount : 0;

    // Check if daily record exists
    const existing = await this.analyticsRepo.findOne({
      where: { gatewayId, organizationId, date: startOfDay, routeId: null },
    });

    if (existing) {
      existing.totalRequests = totalRequests;
      existing.successfulRequests = successfulRequests;
      existing.failedRequests = failedRequests;
      existing.rateLimitedRequests = rateLimitedRequests;
      existing.unauthorizedRequests = unauthorizedRequests;
      existing.avgLatencyMs = avgLatency;
      existing.totalBandwidthIn = totalBandwidthIn;
      existing.totalBandwidthOut = totalBandwidthOut;
      existing.statusCodes = statusCodes;
      existing.methods = methods;
      existing.endpoints = endpoints;
      existing.consumers = consumers;
      existing.errors = errors;
      await this.analyticsRepo.save(existing);
    } else {
      const dailyAnalytics = this.analyticsRepo.create({
        gatewayId,
        organizationId,
        date: startOfDay,
        totalRequests,
        successfulRequests,
        failedRequests,
        rateLimitedRequests,
        unauthorizedRequests,
        avgLatencyMs: avgLatency,
        totalBandwidthIn,
        totalBandwidthOut,
        statusCodes,
        methods,
        endpoints,
        consumers,
        errors,
      });
      await this.analyticsRepo.save(dailyAnalytics);
    }

    this.logger.debug(`Aggregated daily analytics for gateway ${gatewayId} on ${date.toISOString().split('T')[0]}`);
  }

  // ==================== CLEANUP TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupOldLogs(): Promise<void> {
    const retentionDays = parseInt(process.env.API_GATEWAY_LOG_RETENTION_DAYS || '90', 10);
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    const result = await this.logRepo
      .createQueryBuilder()
      .delete()
      .from(ApiLogEntity)
      .where('timestamp < :cutoff', { cutoff: cutoffDate })
      .execute();

    this.logger.log(`Cleaned up ${result.affected || 0} logs older than ${retentionDays} days`);
  }

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async cleanupOldAnalytics(): Promise<void> {
    const retentionDays = parseInt(process.env.API_GATEWAY_ANALYTICS_RETENTION_DAYS || '365', 10);
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    cutoffDate.setHours(0, 0, 0, 0);

    const result = await this.analyticsRepo
      .createQueryBuilder()
      .delete()
      .from(ApiAnalyticsEntity)
      .where('date < :cutoff', { cutoff: cutoffDate })
      .execute();

    this.logger.log(`Cleaned up ${result.affected || 0} analytics records older than ${retentionDays} days`);
  }

  // ==================== HEALTH CHECKS ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkGatewayHealth(): Promise<void> {
    const gateways = await this.gatewayRepo.find({
      where: { status: GatewayStatus.ACTIVE },
    });

    for (const gateway of gateways) {
      const recentLogs = await this.logRepo.count({
        where: {
          gatewayId: gateway.id,
          timestamp: MoreThanOrEqual(new Date(Date.now() - 5 * 60 * 1000)),
        },
      });

      if (recentLogs === 0) {
        this.logger.warn(`Gateway ${gateway.id} (${gateway.name}) has no traffic in last 5 minutes`);
        this.eventEmitter.emit('api_gateway.no_traffic', {
          gatewayId: gateway.id,
          gatewayName: gateway.name,
          organizationId: gateway.organizationId,
        });
      }

      // Check error rate
      const recentErrors = await this.logRepo.count({
        where: {
          gatewayId: gateway.id,
          timestamp: MoreThanOrEqual(new Date(Date.now() - 5 * 60 * 1000)),
          statusCode: MoreThanOrEqual(500),
        },
      });

      const errorRate = recentLogs > 0 ? recentErrors / recentLogs : 0;
      if (errorRate > 0.1) { // 10% error rate threshold
        this.logger.error(`Gateway ${gateway.id} has high error rate: ${(errorRate * 100).toFixed(2)}%`);
        this.eventEmitter.emit('api_gateway.high_error_rate', {
          gatewayId: gateway.id,
          gatewayName: gateway.name,
          organizationId: gateway.organizationId,
          errorRate,
        });
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkRouteHealth(): Promise<void> {
    const routes = await this.routeRepo.find({
      where: { isActive: true },
      relations: ['gateway'],
    });

    for (const route of routes) {
      if (route.gateway.status !== GatewayStatus.ACTIVE) continue;

      const recentLogs = await this.logRepo.count({
        where: {
          routeId: route.id,
          timestamp: MoreThanOrEqual(new Date(Date.now() - 60 * 60 * 1000)),
        },
      });

      if (recentLogs === 0) {
        this.logger.warn(`Route ${route.id} (${route.path}) has no traffic in last hour`);
        this.eventEmitter.emit('api_gateway.route.no_traffic', {
          routeId: route.id,
          routePath: route.path,
          gatewayId: route.gatewayId,
        });
      }
    }
  }

  // ==================== RATE LIMIT RESET ====================

  @Cron(CronExpression.EVERY_MINUTE)
  async resetRateLimitWindows(): Promise<void> {
    // This would reset sliding window rate limits
    // Implementation depends on rate limiting strategy (Redis, in-memory, etc.)
    this.logger.debug('Checking rate limit windows...');
  }

  // ==================== SSL CERTIFICATE MONITORING ====================

  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async checkSslCertificates(): Promise<void> {
    const gateways = await this.gatewayRepo.find({
      where: { status: GatewayStatus.ACTIVE },
    });

    for (const gateway of gateways) {
      const sslConfig = gateway.ssl || {};
      const certificates = sslConfig.certificates || [];

      for (const cert of certificates) {
        if (cert.expiresAt) {
          const expiryDate = new Date(cert.expiresAt);
          const daysUntilExpiry = Math.ceil((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

          if (daysUntilExpiry <= 30) {
            this.logger.warn(`SSL certificate for gateway ${gateway.id} expires in ${daysUntilExpiry} days`);
            this.eventEmitter.emit('api_gateway.ssl_expiring', {
              gatewayId: gateway.id,
              gatewayName: gateway.name,
              organizationId: gateway.organizationId,
              daysUntilExpiry,
              certificate: cert,
            });
          }
        }
      }
    }
  }

  // ==================== SUBSCRIPTION EXPIRY ====================

  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async checkSubscriptionExpiry(): Promise<void> {
    // This would check for expiring subscriptions
    // Implementation would query subscriptions with expiresAt near current date
    this.logger.debug('Checking subscription expiry...');
  }

  // ==================== API KEY EXPIRY ====================

  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async checkApiKeyExpiry(): Promise<void> {
    // This would check for expiring API keys
    this.logger.debug('Checking API key expiry...');
  }
}