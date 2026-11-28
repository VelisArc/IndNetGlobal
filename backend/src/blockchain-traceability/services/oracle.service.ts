import { Injectable, Logger, OnModuleInit, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OracleEntity, OracleType, OracleStatus } from '../entities/oracle.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

export interface OracleDataPoint {
  feedId: string;
  value: any;
  timestamp: Date;
  blockNumber?: number;
  txHash?: string;
  roundId?: number;
  answeredBy?: string[];
}

@Injectable()
export class OracleService implements OnModuleInit {
  private readonly logger = new Logger(OracleService.name);
  private updateIntervals = new Map<string, NodeJS.Timeout>();

  constructor(
    @InjectRepository(OracleEntity)
    private readonly oracleRepo: Repository<OracleEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.startOracleUpdates();
    this.logger.log('Oracle service initialized');
  }

  private async startOracleUpdates(): Promise<void> {
    const oracles = await this.oracleRepo.find({
      where: { status: OracleStatus.ACTIVE },
    });

    for (const oracle of oracles) {
      this.scheduleOracleUpdates(oracle);
    }
  }

  private scheduleOracleUpdates(oracle: OracleEntity): void {
    if (!oracle.data_feeds || oracle.data_feeds.length === 0) return;

    for (const feed of oracle.data_feeds) {
      const intervalMs = feed.update_frequency_seconds * 1000;
      const key = `${oracle.id}:${feed.feed_id}`;

      // Clear existing interval
      if (this.updateIntervals.has(key)) {
        clearInterval(this.updateIntervals.get(key)!);
      }

      // Schedule new interval
      const interval = setInterval(async () => {
        await this.updateOracleFeed(oracle, feed);
      }, intervalMs);

      this.updateIntervals.set(key, interval);
    }
  }

  async updateOracleFeed(oracle: OracleEntity, feed: OracleEntity['data_feeds'][0]): Promise<OracleDataPoint | null> {
    try {
      let value: any;

      switch (oracle.configuration?.provider) {
        case 'chainlink':
          value = await this.fetchChainlinkFeed(oracle, feed);
          break;
        case 'band':
          value = await this.fetchBandFeed(oracle, feed);
          break;
        case 'api3':
          value = await this.fetchApi3Feed(oracle, feed);
          break;
        case 'internal':
          value = await this.fetchInternalFeed(oracle, feed);
          break;
        case 'custom':
        default:
          value = await this.fetchCustomFeed(oracle, feed);
          break;
      }

      if (value === null) return null;

      // Apply transformation if configured
      if (oracle.configuration?.transformation) {
        value = this.applyTransformation(value, oracle.configuration.transformation);
      }

      const dataPoint: OracleDataPoint = {
        feedId: feed.feed_id,
        value,
        timestamp: new Date(),
      };

      // Update oracle last_update
      oracle.last_update = {
        value: dataPoint.value,
        timestamp: dataPoint.timestamp,
      };

      // Update performance metrics
      oracle.performance_metrics = {
        ...oracle.performance_metrics,
        total_updates: (oracle.performance_metrics?.total_updates || 0) + 1,
        successful_updates: (oracle.performance_metrics?.successful_updates || 0) + 1,
        avg_response_time_ms: this.calculateAvgResponseTime(oracle.performance_metrics?.avg_response_time_ms || 0, 100),
        uptime_percentage: this.calculateUptime(oracle.performance_metrics),
      };

      await this.oracleRepo.save(oracle);

      this.eventEmitter.emit('blockchain.oracle.updated', {
        oracleId: oracle.id,
        feedId: feed.feed_id,
        value: dataPoint.value,
        timestamp: dataPoint.timestamp,
      });

      this.logger.debug(`Oracle ${oracle.name} feed ${feed.feed_id} updated: ${JSON.stringify(value)}`);
      return dataPoint;
    } catch (error) {
      this.logger.error(`Failed to update oracle ${oracle.name} feed ${feed.feed_id}: ${error.message}`);

      // Update error metrics
      oracle.performance_metrics = {
        ...oracle.performance_metrics,
        total_updates: (oracle.performance_metrics?.total_updates || 0) + 1,
        failed_updates: (oracle.performance_metrics?.failed_updates || 0) + 1,
        last_error: error.message,
        last_error_at: new Date(),
        uptime_percentage: this.calculateUptime(oracle.performance_metrics),
      };

      await this.oracleRepo.save(oracle);

      this.eventEmitter.emit('blockchain.oracle.error', {
        oracleId: oracle.id,
        feedId: feed.feed_id,
        error: error.message,
      });

      return null;
    }
  }

  private async fetchChainlinkFeed(oracle: OracleEntity, feed: any): Promise<any> {
    if (!oracle.aggregator_address || !oracle.network) {
      throw new BadRequestException('Chainlink feed requires a network and aggregator address');
    }
    throw new ServiceUnavailableException(`Chainlink adapter is not configured for feed ${feed.feed_id}`);
  }

  private async fetchBandFeed(_oracle: OracleEntity, feed: any): Promise<any> {
    throw new ServiceUnavailableException(`Band Protocol adapter is not configured for feed ${feed.feed_id}`);
  }

  private async fetchApi3Feed(_oracle: OracleEntity, feed: any): Promise<any> {
    throw new ServiceUnavailableException(`API3 adapter is not configured for feed ${feed.feed_id}`);
  }

  private async fetchInternalFeed(oracle: OracleEntity, feed: any): Promise<any> {
    // Fetch from internal APIs
    if (!oracle.configuration?.api_endpoint) {
      throw new BadRequestException('Internal oracle feeds require an api_endpoint');
    }
    throw new ServiceUnavailableException(`Internal API adapter is not configured for feed ${feed.feed_id}`);
  }

  private async fetchCustomFeed(_oracle: OracleEntity, feed: any): Promise<any> {
    throw new ServiceUnavailableException(`Custom oracle adapter is not configured for feed ${feed.feed_id}`);
  }

  private applyTransformation(value: any, transformation: OracleEntity['configuration']['transformation']): any {
    if (!transformation) return value;

    const numValue = typeof value === 'number' ? value : parseFloat(value);
    if (isNaN(numValue)) return value;

    switch (transformation.type) {
      case 'multiply':
        return numValue * (transformation.value || 1);
      case 'divide':
        if (!Number.isFinite(transformation.value) || transformation.value === 0) {
          throw new BadRequestException('Oracle divide transformation requires a finite non-zero divisor');
        }
        return numValue / transformation.value;
      case 'add':
        return numValue + (transformation.value || 0);
      case 'subtract':
        return numValue - (transformation.value || 0);
      case 'custom':
        // In real implementation, evaluate custom function
        return value;
      default:
        return value;
    }
  }

  private calculateAvgResponseTime(currentAvg: number, newSample: number): number {
    return (currentAvg + newSample) / 2;
  }

  private calculateUptime(metrics: OracleEntity['performance_metrics']): number {
    if (!metrics || metrics.total_updates === 0) return 100;
    return (metrics.successful_updates / metrics.total_updates) * 100;
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkOracleHealth(): Promise<void> {
    const oracles = await this.oracleRepo.find({
      where: { status: OracleStatus.ACTIVE },
    });

    for (const oracle of oracles) {
      await this.checkOracleStaleness(oracle);
      await this.checkOracleDeviation(oracle);
      await this.checkOracleErrorRate(oracle);
    }
  }

  private async checkOracleStaleness(oracle: OracleEntity): Promise<void> {
    if (!oracle.last_update?.timestamp) return;

    const stalenessThreshold = oracle.monitoring?.alert_thresholds?.staleness_seconds || 3600;
    const age = (Date.now() - new Date(oracle.last_update.timestamp).getTime()) / 1000;

    if (age > stalenessThreshold) {
      this.logger.warn(`Oracle ${oracle.name} data is stale (${age}s > ${stalenessThreshold}s)`);
      this.eventEmitter.emit('blockchain.oracle.stale', {
        oracleId: oracle.id,
        ageSeconds: age,
        threshold: stalenessThreshold,
      });
    }
  }

  private async checkOracleDeviation(oracle: OracleEntity): Promise<void> {
    // In real implementation, compare with other oracle sources
    // For now, skip
  }

  private async checkOracleErrorRate(oracle: OracleEntity): Promise<void> {
    const errorThreshold = oracle.monitoring?.alert_thresholds?.error_rate_percent || 10;
    const metrics = oracle.performance_metrics;

    if (metrics && metrics.total_updates > 10) {
      const errorRate = (metrics.failed_updates / metrics.total_updates) * 100;
      if (errorRate > errorThreshold) {
        this.logger.warn(`Oracle ${oracle.name} error rate high: ${errorRate.toFixed(1)}%`);
        this.eventEmitter.emit('blockchain.oracle.high_error_rate', {
          oracleId: oracle.id,
          errorRate,
          threshold: errorThreshold,
        });
      }
    }
  }

  async createOracle(organizationId: string, data: Partial<OracleEntity>): Promise<OracleEntity> {
    const oracle = this.oracleRepo.create({
      ...data,
      organization_id: organizationId,
      status: OracleStatus.ACTIVE,
      performance_metrics: {
        total_updates: 0,
        successful_updates: 0,
        failed_updates: 0,
        avg_response_time_ms: 0,
        uptime_percentage: 100,
      },
    } as OracleEntity);

    const saved = await this.oracleRepo.save(oracle);
    this.scheduleOracleUpdates(saved);
    return saved;
  }

  async getOracle(id: string, organizationId: string): Promise<OracleEntity | null> {
    return this.oracleRepo.findOne({ where: { id, organization_id: organizationId } });
  }

  async getOracles(
    organizationId: string,
    filters?: { type?: OracleType; status?: OracleStatus },
  ): Promise<OracleEntity[]> {
    const query = this.oracleRepo
      .createQueryBuilder('o')
      .where('o.organization_id = :organizationId', { organizationId });

    if (filters?.type) {
      query.andWhere('o.type = :type', { type: filters.type });
    }
    if (filters?.status) {
      query.andWhere('o.status = :status', { status: filters.status });
    }

    return query.orderBy('o.created_at', 'DESC').getMany();
  }

  async updateOracle(id: string, organizationId: string, data: Partial<OracleEntity>): Promise<OracleEntity> {
    const oracle = await this.getOracle(id, organizationId);
    if (!oracle) throw new Error(`Oracle ${id} not found`);

    Object.assign(oracle, data);
    const saved = await this.oracleRepo.save(oracle);

    // Reschedule if configuration changed
    if (data.data_feeds || data.configuration) {
      this.scheduleOracleUpdates(saved);
    }

    return saved;
  }

  async pauseOracle(id: string, organizationId: string): Promise<OracleEntity> {
    const oracle = await this.getOracle(id, organizationId);
    if (!oracle) throw new Error(`Oracle ${id} not found`);

    oracle.status = OracleStatus.PAUSED;

    // Clear intervals
    for (const feed of oracle.data_feeds || []) {
      const key = `${oracle.id}:${feed.feed_id}`;
      if (this.updateIntervals.has(key)) {
        clearInterval(this.updateIntervals.get(key)!);
        this.updateIntervals.delete(key);
      }
    }

    return this.oracleRepo.save(oracle);
  }

  async resumeOracle(id: string, organizationId: string): Promise<OracleEntity> {
    const oracle = await this.getOracle(id, organizationId);
    if (!oracle) throw new Error(`Oracle ${id} not found`);

    oracle.status = OracleStatus.ACTIVE;
    this.scheduleOracleUpdates(oracle);
    return this.oracleRepo.save(oracle);
  }

  async getOracleData(
    oracleId: string,
    feedId: string,
    organizationId: string,
  ): Promise<OracleDataPoint | null> {
    const oracle = await this.getOracle(oracleId, organizationId);
    if (!oracle || !oracle.last_update) return null;

    return {
      feedId: oracle.last_update.round_id?.toString() || feedId,
      value: oracle.last_update.value,
      timestamp: oracle.last_update.timestamp,
      blockNumber: oracle.last_update.block_number,
      txHash: oracle.last_update.tx_hash,
      roundId: oracle.last_update.round_id,
      answeredBy: oracle.last_update.answered_by,
    };
  }

  async getLatestPrices(network: string, organizationId: string): Promise<Record<string, any>> {
    const oracles = await this.getOracles(organizationId, {
      type: OracleType.PRICE_FEED,
      status: OracleStatus.ACTIVE,
    });
    const prices: Record<string, any> = {};

    for (const oracle of oracles) {
      if (oracle.network === network && oracle.last_update) {
        for (const feed of oracle.data_feeds || []) {
          prices[feed.feed_id] = oracle.last_update.value;
        }
      }
    }

    return prices;
  }
}
