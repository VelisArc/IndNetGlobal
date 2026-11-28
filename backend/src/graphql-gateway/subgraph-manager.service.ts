import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { randomUUID } from 'crypto';
import { SubgraphConfig, SubgraphHealth } from './interfaces';
import { Subgraph, SubgraphStatus } from './entities/subgraph.entity';
import { OperationType, SubgraphMetric } from './entities/subgraph-metric.entity';

@Injectable()
export class SubgraphManagerService implements OnModuleInit {
  private readonly logger = new Logger(SubgraphManagerService.name);
  private subgraphCache: Map<string, SubgraphConfig> = new Map();
  private healthCache: Map<string, SubgraphHealth> = new Map();
  private circuitBreakers: Map<string, CircuitBreakerState> = new Map();

  constructor(
    @InjectRepository(Subgraph)
    private readonly subgraphRepository: Repository<Subgraph>,
    @InjectRepository(SubgraphMetric)
    private readonly metricRepository: Repository<SubgraphMetric>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    await this.loadSubgraphs();
    this.logger.log(`Subgraph Manager initialized with ${this.subgraphCache.size} subgraphs`);
  }

  private async loadSubgraphs() {
    const subgraphs = await this.subgraphRepository.find({
      where: { status: In([SubgraphStatus.ACTIVE, SubgraphStatus.DEGRADED]) },
    });

    for (const subgraph of subgraphs) {
      const config: SubgraphConfig = {
        name: subgraph.name,
        url: subgraph.url,
        routingUrl: subgraph.routingUrl,
        schema: subgraph.schema,
        healthCheckUrl: subgraph.healthCheckUrl || `${subgraph.url}/health`,
        headers: subgraph.headers || {},
        timeout: subgraph.timeout || 30000,
        retryAttempts: subgraph.retryAttempts || 3,
        circuitBreaker: subgraph.circuitBreaker || {
          enabled: true,
          threshold: 5,
          timeout: 60000,
          resetTimeout: 300000,
        },
      };

      this.subgraphCache.set(subgraph.name, config);
      this.circuitBreakers.set(subgraph.name, {
        state: 'closed',
        failures: 0,
        lastFailure: null,
        nextAttempt: null,
      });
    }
  }

  async getActiveSubgraphs(): Promise<SubgraphConfig[]> {
    return Array.from(this.subgraphCache.values()).filter(s =>
      this.isCircuitClosed(s.name)
    );
  }

  async getAllSubgraphs(): Promise<SubgraphConfig[]> {
    return Array.from(this.subgraphCache.values());
  }

  async getSubgraph(name: string): Promise<SubgraphConfig | null> {
    return this.subgraphCache.get(name) || null;
  }

  async registerSubgraph(config: SubgraphConfig): Promise<Subgraph> {
    // Check if already exists
    const existing = await this.subgraphRepository.findOne({
      where: { name: config.name },
    });

    let subgraph: Subgraph;
    if (existing) {
      existing.url = config.url;
      existing.routingUrl = config.routingUrl;
      existing.schema = config.schema;
      existing.healthCheckUrl = config.healthCheckUrl;
      existing.headers = config.headers;
      existing.timeout = config.timeout;
      existing.retryAttempts = config.retryAttempts;
      existing.circuitBreaker = config.circuitBreaker;
      existing.status = SubgraphStatus.ACTIVE;
      subgraph = existing;
    } else {
      subgraph = this.subgraphRepository.create({
        id: randomUUID(),
        name: config.name,
        url: config.url,
        routingUrl: config.routingUrl,
        schema: config.schema,
        healthCheckUrl: config.healthCheckUrl,
        headers: config.headers,
        timeout: config.timeout,
        retryAttempts: config.retryAttempts,
        circuitBreaker: config.circuitBreaker,
        status: SubgraphStatus.ACTIVE,
      });
    }

    const saved = await this.subgraphRepository.save(subgraph);

    // Update cache
    this.subgraphCache.set(config.name, config);
    this.circuitBreakers.set(config.name, {
      state: 'closed',
      failures: 0,
      lastFailure: null,
      nextAttempt: null,
    });

    this.eventEmitter.emit('subgraph.registered', { name: config.name });
    this.logger.log(`Registered subgraph: ${config.name}`);

    return saved;
  }

  async updateSubgraph(name: string, updates: Partial<SubgraphConfig>): Promise<Subgraph | null> {
    const config = this.subgraphCache.get(name);
    if (!config) return null;

    const updatedConfig = { ...config, ...updates };
    this.subgraphCache.set(name, updatedConfig);

    await this.subgraphRepository.update({ name }, {
      url: updatedConfig.url,
      routingUrl: updatedConfig.routingUrl,
      schema: updatedConfig.schema,
      healthCheckUrl: updatedConfig.healthCheckUrl,
      headers: updatedConfig.headers,
      timeout: updatedConfig.timeout,
      retryAttempts: updatedConfig.retryAttempts,
      circuitBreaker: updatedConfig.circuitBreaker,
    });

    this.eventEmitter.emit('subgraph.updated', { name, updates });
    return this.subgraphRepository.findOne({ where: { name } });
  }

  async unregisterSubgraph(name: string): Promise<void> {
    await this.subgraphRepository.update({ name }, { status: SubgraphStatus.INACTIVE });
    this.subgraphCache.delete(name);
    this.circuitBreakers.delete(name);
    this.healthCache.delete(name);

    this.eventEmitter.emit('subgraph.unregistered', { name });
    this.logger.log(`Unregistered subgraph: ${name}`);
  }

  async updateSchema(name: string, schema: string): Promise<void> {
    await this.subgraphRepository.update({ name }, { schema });
    const config = this.subgraphCache.get(name);
    if (config) {
      config.schema = schema;
    }
    this.eventEmitter.emit('subgraph.schema_updated', { name });
  }

  async updateHealth(name: string, health: Partial<SubgraphHealth>): Promise<void> {
    const current = this.healthCache.get(name) || {
      name,
      status: 'unknown',
      latency: 0,
      lastCheck: new Date(),
    };

    this.healthCache.set(name, { ...current, ...health });

    // Update circuit breaker
    const breaker = this.circuitBreakers.get(name);
    if (breaker && health.status === 'unhealthy') {
      breaker.failures++;
      breaker.lastFailure = new Date();

      if (breaker.failures >= 5) { // threshold
        breaker.state = 'open';
        breaker.nextAttempt = new Date(Date.now() + 60000); // 1 minute
        this.logger.warn(`Circuit breaker opened for subgraph: ${name}`);
      }
    } else if (breaker && health.status === 'healthy') {
      breaker.failures = 0;
      breaker.state = 'closed';
    }

    // Update subgraph status in DB
    if (health.status === 'unhealthy') {
      await this.subgraphRepository.update({ name }, { status: SubgraphStatus.DEGRADED });
    } else if (health.status === 'healthy') {
      await this.subgraphRepository.update({ name }, { status: SubgraphStatus.ACTIVE });
    }

    this.eventEmitter.emit('subgraph.health_changed', { name, health: this.healthCache.get(name) });
  }

  private isCircuitClosed(name: string): boolean {
    const breaker = this.circuitBreakers.get(name);
    if (!breaker) return true;

    if (breaker.state === 'open') {
      if (breaker.nextAttempt && breaker.nextAttempt <= new Date()) {
        breaker.state = 'half-open';
        return true;
      }
      return false;
    }
    return true;
  }

  async recordMetric(name: string, metric: {
    latency: number;
    success: boolean;
    operationType: 'query' | 'mutation' | 'subscription';
    error?: string;
  }): Promise<void> {
    const metricEntity = this.metricRepository.create({
      id: randomUUID(),
      subgraphName: name,
      latency: metric.latency,
      success: metric.success,
      operationType: metric.operationType as OperationType,
      error: metric.error,
    });
    await this.metricRepository.save(metricEntity);

    // Update circuit breaker on failure
    if (!metric.success) {
      const breaker = this.circuitBreakers.get(name);
      if (breaker) {
        breaker.failures++;
        breaker.lastFailure = new Date();
      }
    }
  }

  async getMetrics(name: string, from: Date, to: Date): Promise<{
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageLatency: number;
    p50Latency: number;
    p95Latency: number;
    p99Latency: number;
    errorRate: number;
    requestsPerMinute: number;
  }> {
    const metrics = await this.metricRepository
      .createQueryBuilder('m')
      .where('m.subgraphName = :name', { name })
      .andWhere('m.timestamp BETWEEN :from AND :to', { from, to })
      .getMany();

    if (metrics.length === 0) {
      return {
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        averageLatency: 0,
        p50Latency: 0,
        p95Latency: 0,
        p99Latency: 0,
        errorRate: 0,
        requestsPerMinute: 0,
      };
    }

    const latencies = metrics.map(m => m.latency).sort((a, b) => a - b);
    const successful = metrics.filter(m => m.success).length;
    const failed = metrics.filter(m => !m.success).length;

    return {
      totalRequests: metrics.length,
      successfulRequests: successful,
      failedRequests: failed,
      averageLatency: latencies.reduce((a, b) => a + b, 0) / latencies.length,
      p50Latency: latencies[Math.floor(latencies.length * 0.5)],
      p95Latency: latencies[Math.floor(latencies.length * 0.95)],
      p99Latency: latencies[Math.floor(latencies.length * 0.99)],
      errorRate: failed / metrics.length,
      requestsPerMinute: metrics.length / ((to.getTime() - from.getTime()) / 60000),
    };
  }

  async getHealth(name: string): Promise<SubgraphHealth | null> {
    return this.healthCache.get(name) || null;
  }

  async getAllHealth(): Promise<SubgraphHealth[]> {
    return Array.from(this.healthCache.values());
  }

  @Cron(CronExpression.EVERY_30_SECONDS)
  async checkAllHealth() {
    for (const [name, config] of this.subgraphCache) {
      if (!this.isCircuitClosed(name)) continue;

      const start = Date.now();
      try {
        const response = await fetch(config.healthCheckUrl || `${config.url}/health`, {
          method: 'GET',
          signal: AbortSignal.timeout(config.timeout || 5000),
        });
        const latency = Date.now() - start;

        if (response.ok) {
          await this.updateHealth(name, {
            status: 'healthy',
            latency,
            lastCheck: new Date(),
            details: await response.json().catch(() => ({})),
          });
        } else {
          await this.updateHealth(name, {
            status: 'degraded',
            latency,
            lastCheck: new Date(),
            error: `HTTP ${response.status}`,
          });
        }
      } catch (error) {
        const latency = Date.now() - start;
        await this.updateHealth(name, {
          status: 'unhealthy',
          latency,
          lastCheck: new Date(),
          error: error.message,
        });
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupOldMetrics() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    await this.metricRepository.delete({
      timestamp: { $lt: thirtyDaysAgo } as any,
    });
  }

  async getSubgraphStats(): Promise<{
    total: number;
    active: number;
    degraded: number;
    unhealthy: number;
    inactive: number;
  }> {
    const all = await this.subgraphRepository.find();
    return {
      total: all.length,
      active: all.filter(s => s.status === 'active').length,
      degraded: all.filter(s => s.status === 'degraded').length,
      unhealthy: all.filter(s => s.status === 'unhealthy').length,
      inactive: all.filter(s => s.status === 'inactive').length,
    };
  }
}

interface CircuitBreakerState {
  state: 'closed' | 'open' | 'half-open';
  failures: number;
  lastFailure: Date | null;
  nextAttempt: Date | null;
}
