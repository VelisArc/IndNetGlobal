import { Injectable, Logger, OnModuleInit, BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, MoreThan } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { ethers } from 'ethers';
import { randomUUID } from 'crypto';
import { BlockchainService } from './blockchain.service';
import {
  OracleDataFeed,
  OracleType,
  OracleStatus,
  DataSourceType,
  OracleValue,
  DataSourceConfig,
  OracleConfig,
  AggregationConfig,
} from './entities/oracle-data-feed.entity';

export interface PriceFeedData {
  symbol: string;
  price: number;
  change24h: number;
  volume24h: number;
  marketCap: number;
  timestamp: Date;
  source: string;
}

export interface CommodityPriceData {
  commodity: string;
  grade?: string;
  price: number;
  unit: string;
  currency: string;
  exchange: string;
  timestamp: Date;
  source: string;
}

export interface ExchangeRateData {
  from: string;
  to: string;
  rate: number;
  timestamp: Date;
  source: string;
}

export interface ShippingRateData {
  origin: string;
  destination: string;
  mode: 'sea' | 'air' | 'land' | 'rail';
  containerType?: string;
  weight?: number;
  volume?: number;
  rate: number;
  currency: string;
  transitDays: number;
  validUntil: Date;
  carrier: string;
  timestamp: Date;
}

export interface WeatherData {
  location: { lat: number; lng: number; name?: string };
  temperature: number;
  humidity: number;
  pressure: number;
  windSpeed: number;
  windDirection: number;
  precipitation: number;
  condition: string;
  forecast: WeatherForecast[];
  timestamp: Date;
}

export interface WeatherForecast {
  timestamp: Date;
  temperature: { min: number; max: number };
  humidity: number;
  precipitation: number;
  condition: string;
}

export interface CustomOracleJob {
  id: string;
  name: string;
  description: string;
  schedule: string; // Cron expression
  dataSource: DataSourceConfig;
  oracleConfig: OracleConfig;
  aggregationConfig: AggregationConfig;
  callbackUrl?: string;
  callbackSecret?: string;
  enabled: boolean;
  lastRun?: Date;
  nextRun?: Date;
  runCount: number;
  successCount: number;
  failureCount: number;
}

@Injectable()
export class OracleService implements OnModuleInit {
  private readonly logger = new Logger(OracleService.name);
  private jobs: Map<string, CustomOracleJob> = new Map();
  private providers: Map<string, any> = new Map();

  constructor(
    @InjectRepository(OracleDataFeed)
    private readonly oracleRepository: Repository<OracleDataFeed>,
    private readonly blockchainService: BlockchainService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    await this.loadOracleJobs();
    this.logger.log('Oracle Service initialized');
  }

  private async loadOracleJobs() {
    const feeds = await this.oracleRepository.find({
      where: { status: OracleStatus.ACTIVE },
    });

    for (const feed of feeds) {
      if (feed.dataSourceConfig && feed.aggregationConfig) {
        const job: CustomOracleJob = {
          id: feed.id,
          name: feed.name,
          description: feed.description || '',
          schedule: this.frequencyToCron(feed.updateFrequencySeconds),
          dataSource: feed.dataSourceConfig,
          oracleConfig: feed.oracleConfig || {},
          aggregationConfig: feed.aggregationConfig,
          enabled: true,
          runCount: feed.totalRequests,
          successCount: feed.successfulUpdates,
          failureCount: feed.failedUpdates,
        };
        this.jobs.set(feed.id, job);
      }
    }
  }

  private frequencyToCron(seconds: number): string {
    if (seconds <= 60) return `*/${seconds} * * * * *`;
    if (seconds <= 3600) return `0 */${Math.floor(seconds / 60)} * * * *`;
    if (seconds <= 86400) return `0 0 */${Math.floor(seconds / 3600)} * * *`;
    return `0 0 0 */${Math.floor(seconds / 86400)} * *`;
  }

  // Price Feeds
  async createPriceFeed(params: {
    organizationId: string;
    feedId: string;
    name: string;
    symbols: string[];
    sources: string[];
    updateFrequencySeconds: number;
    deviationThresholdBps: number;
    networkId: string;
    contractAddress?: string;
  }): Promise<OracleDataFeed> {
    const feed = this.oracleRepository.create({
      id: randomUUID(),
      organizationId: params.organizationId,
      oracleType: OracleType.PRICE_FEED,
      feedId: params.feedId,
      name: params.name,
      description: `Price feed for ${params.symbols.join(', ')}`,
      status: OracleStatus.ACTIVE,
      dataSourceType: DataSourceType.API,
      dataSourceConfig: {
        apiEndpoint: 'https://api.coingecko.com/api/v3/simple/price',
        queryParams: {
          ids: params.symbols.join(','),
          vs_currencies: 'usd,inr',
          include_24hr_change: 'true',
          include_24hr_vol: 'true',
          include_market_cap: 'true',
        },
      },
      oracleConfig: {
        oracleAddress: params.contractAddress,
        oracleNetwork: params.networkId,
      },
      aggregationConfig: {
        method: 'median',
        outlierRemoval: { enabled: true, method: 'z_score', threshold: 3, windowSize: 10 },
      },
      updateFrequencySeconds: params.updateFrequencySeconds,
      deviationThresholdBps: params.deviationThresholdBps,
      minAnswers: Math.max(1, Math.floor(params.sources.length * 0.5)),
      maxAnswers: params.sources.length,
    });

    const saved = await this.oracleRepository.save(feed);
    this.jobs.set(saved.id, this.createJobFromFeed(saved));
    return saved;
  }

  async getOracleFeeds(organizationId: string, oracleType?: OracleType): Promise<OracleDataFeed[]> {
    const where: any = { organizationId };
    if (oracleType) where.oracleType = oracleType;
    return this.oracleRepository.find({ where, order: { createdAt: 'DESC' } });
  }

  async getOracleFeed(id: string, organizationId: string): Promise<OracleDataFeed | null> {
    return this.oracleRepository.findOne({ where: { id, organizationId } });
  }

  async getCryptoPrices(symbols: string[], currencies: string[] = ['usd', 'inr']): Promise<PriceFeedData[]> {
    if (!Array.isArray(symbols) || symbols.length === 0 || symbols.length > 100 ||
        symbols.some((symbol) => typeof symbol !== 'string' || !/^[A-Z0-9._-]{1,20}$/i.test(symbol.trim()))) {
      throw new BadRequestException('Provide between one and 100 valid asset symbols');
    }
    if (!Array.isArray(currencies) || currencies.length === 0 || currencies.some((currency) => !/^[A-Z]{3,8}$/i.test(currency))) {
      throw new BadRequestException('Currency codes are invalid');
    }
    throw new ServiceUnavailableException('No cryptocurrency price provider is configured');
  }

  async getCommodityPrices(commodities: string[]): Promise<CommodityPriceData[]> {
    if (!Array.isArray(commodities) || commodities.length === 0 || commodities.length > 100 ||
        commodities.some((item) => typeof item !== 'string' || !item.trim())) {
      throw new BadRequestException('Provide between one and 100 commodity names');
    }
    throw new ServiceUnavailableException('No commodity price provider is configured');
  }

  async getExchangeRates(pairs: Array<{ from: string; to: string }>): Promise<ExchangeRateData[]> {
    if (!Array.isArray(pairs) || pairs.length === 0 || pairs.length > 100 || pairs.some((pair) =>
      !pair || !/^[A-Z]{3}$/i.test(pair.from) || !/^[A-Z]{3}$/i.test(pair.to))) {
      throw new BadRequestException('Provide between one and 100 valid currency pairs');
    }
    throw new ServiceUnavailableException('No exchange-rate provider is configured');
  }

  async getShippingRates(params: {
    origin: string;
    destination: string;
    mode: 'sea' | 'air' | 'land' | 'rail';
    containerType?: string;
    weight?: number;
    volume?: number;
  }): Promise<ShippingRateData[]> {
    if (!params?.origin?.trim() || !params?.destination?.trim() || !['sea', 'air', 'land', 'rail'].includes(params.mode)) {
      throw new BadRequestException('Shipping origin, destination, and a supported mode are required');
    }
    if ([params.weight, params.volume].some((value) => value !== undefined && (!Number.isFinite(Number(value)) || Number(value) < 0))) {
      throw new BadRequestException('Shipping weight and volume must be non-negative finite numbers');
    }
    throw new ServiceUnavailableException('No shipping-rate provider is configured');
  }

  async getWeatherData(location: { lat: number; lng: number; name?: string }): Promise<WeatherData> {
    const latitude = Number(location?.lat);
    const longitude = Number(location?.lng);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new BadRequestException('Weather coordinates are invalid');
    }
    throw new ServiceUnavailableException('No weather-data provider is configured');
  }

  // Custom Oracle Jobs
  async createCustomOracleJob(params: {
    organizationId: string;
    name: string;
    description: string;
    schedule: string;
    dataSource: DataSourceConfig;
    oracleConfig: OracleConfig;
    aggregationConfig: AggregationConfig;
    callbackUrl?: string;
    callbackSecret?: string;
  }): Promise<CustomOracleJob> {
    const feed = await this.createOracleFeed({
      organizationId: params.organizationId,
      oracleType: OracleType.CUSTOM,
      feedId: params.name.toLowerCase().replace(/\s+/g, '-'),
      name: params.name,
      description: params.description,
      dataSourceType: params.dataSource.apiEndpoint ? DataSourceType.API : DataSourceType.CUSTOM,
      dataSourceConfig: params.dataSource,
      oracleConfig: params.oracleConfig,
      aggregationConfig: params.aggregationConfig,
    });

    const job: CustomOracleJob = {
      id: feed.id,
      name: params.name,
      description: params.description,
      schedule: params.schedule,
      dataSource: params.dataSource,
      oracleConfig: params.oracleConfig,
      aggregationConfig: params.aggregationConfig,
      callbackUrl: params.callbackUrl,
      callbackSecret: params.callbackSecret,
      enabled: true,
      runCount: 0,
      successCount: 0,
      failureCount: 0,
    };

    this.jobs.set(job.id, job);
    return job;
  }

  async runOracleJob(jobId: string): Promise<{ success: boolean; value?: any; error?: string }> {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error(`Oracle job ${jobId} not found`);
    if (!job.enabled) throw new Error(`Oracle job ${jobId} is disabled`);

    job.lastRun = new Date();
    job.runCount++;

    try {
      const value = await this.fetchAndAggregate(job);

      // Update oracle feed
      await this.blockchainService.updateOracleValue(job.id, value);

      job.successCount++;
      job.nextRun = this.calculateNextRun(job.schedule);

      this.logger.log(`Oracle job ${job.name} completed successfully`);

      if (job.callbackUrl) {
        await this.sendCallback(job.callbackUrl, job.callbackSecret, { jobId, value, success: true });
      }

      return { success: true, value };
    } catch (error) {
      job.failureCount++;
      this.logger.error(`Oracle job ${job.name} failed: ${error.message}`);

      if (job.callbackUrl) {
        await this.sendCallback(job.callbackUrl, job.callbackSecret, { jobId, error: error.message, success: false });
      }

      return { success: false, error: error.message };
    }
  }

  private async fetchAndAggregate(job: CustomOracleJob): Promise<any> {
    const { dataSource, aggregationConfig } = job;

    if (dataSource.apiEndpoint) {
      // Fetch from API
      const response = await fetch(dataSource.apiEndpoint, {
        method: dataSource.queryParams ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...dataSource.headers,
        },
        body: dataSource.queryParams ? JSON.stringify(dataSource.queryParams) : undefined,
      });

      if (!response.ok) {
        throw new Error(`API request failed: ${response.statusText}`);
      }

      const data = await response.json();
      return this.aggregateValues([data], aggregationConfig);
    }

    if (dataSource.blockchainNetworkId && dataSource.contractAddress) {
      // Fetch from blockchain
      const provider = this.blockchainService.getProvider(dataSource.blockchainNetworkId);
      if (!provider) throw new Error('Blockchain provider not available');

      const contract = new ethers.Contract(
        dataSource.contractAddress,
        dataSource.abi || ['function latestAnswer() view returns (int256)'],
        provider
      );

      const result = await contract[dataSource.functionName || 'latestAnswer']();
      return this.aggregateValues([result.toString()], aggregationConfig);
    }

    if (dataSource.customCode) {
      // Execute custom code (sandboxed)
      // In production, use a secure sandbox like vm2 or isolated containers
      throw new Error('Custom code execution not implemented');
    }

    throw new Error('No valid data source configured');
  }

  private aggregateValues(values: any[], config: AggregationConfig): any {
    if (!values.length) return null;
    if (values.length === 1) return values[0];

    const numericValues = values.map(v => Number(v)).filter(v => !isNaN(v));
    if (!numericValues.length) return values[0];

    // Outlier removal
    if (config.outlierRemoval?.enabled) {
      const cleaned = this.removeOutliers(numericValues, config.outlierRemoval);
      if (cleaned.length) numericValues.push(...cleaned);
    }

    // Weighting
    if (config.weighting?.enabled && config.weighting.weights) {
      // Apply weights if provided
    }

    // Aggregation
    switch (config.method) {
      case 'median':
        return this.median(numericValues);
      case 'mean':
        return numericValues.reduce((a, b) => a + b, 0) / numericValues.length;
      case 'mode':
        return this.mode(numericValues);
      case 'trimmed_mean':
        return this.trimmedMean(numericValues, 0.1);
      case 'weighted_average':
        return numericValues.reduce((a, b) => a + b, 0) / numericValues.length;
      default:
        return this.median(numericValues);
    }
  }

  private removeOutliers(values: number[], config: any): number[] {
    const sorted = [...values].sort((a, b) => a - b);
    const q1 = sorted[Math.floor(sorted.length * 0.25)];
    const q3 = sorted[Math.floor(sorted.length * 0.75)];
    const iqr = q3 - q1;
    const lower = q1 - 1.5 * iqr;
    const upper = q3 + 1.5 * iqr;
    return sorted.filter(v => v >= lower && v <= upper);
  }

  private median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];
  }

  private mode(values: number[]): number {
    const freq = new Map<number, number>();
    for (const v of values) {
      freq.set(v, (freq.get(v) || 0) + 1);
    }
    let maxFreq = 0;
    let mode = values[0];
    for (const [v, f] of freq) {
      if (f > maxFreq) {
        maxFreq = f;
        mode = v;
      }
    }
    return mode;
  }

  private trimmedMean(values: number[], trim: number): number {
    const sorted = [...values].sort((a, b) => a - b);
    const trimCount = Math.floor(sorted.length * trim);
    const trimmed = sorted.slice(trimCount, -trimCount || sorted.length);
    return trimmed.reduce((a, b) => a + b, 0) / trimmed.length;
  }

  private calculateNextRun(cronExpression: string): Date {
    // Simplified - in production use a cron parser like cron-parser
    return new Date(Date.now() + 5 * 60 * 1000);
  }

  private async sendCallback(url: string, secret: string | undefined, payload: any): Promise<void> {
    try {
      await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(secret && { 'X-Callback-Secret': secret }),
        },
        body: JSON.stringify(payload),
      });
    } catch (error) {
      this.logger.warn(`Callback failed for ${url}: ${error.message}`);
    }
  }

  private createJobFromFeed(feed: OracleDataFeed): CustomOracleJob {
    return {
      id: feed.id,
      name: feed.name,
      description: feed.description || '',
      schedule: this.frequencyToCron(feed.updateFrequencySeconds),
      dataSource: feed.dataSourceConfig || {},
      oracleConfig: feed.oracleConfig || {},
      aggregationConfig: feed.aggregationConfig || { method: 'median' },
      enabled: feed.status === OracleStatus.ACTIVE,
      runCount: feed.totalRequests,
      successCount: feed.successfulUpdates,
      failureCount: feed.failedUpdates,
    };
  }

  private async createOracleFeed(params: any): Promise<OracleDataFeed> {
    const feed = this.oracleRepository.create({
      id: randomUUID(),
      ...params,
    } as OracleDataFeed);
    return this.oracleRepository.save(feed);
  }

  getOracleJobs(): CustomOracleJob[] {
    return Array.from(this.jobs.values());
  }

  getOracleJob(jobId: string): CustomOracleJob | undefined {
    return this.jobs.get(jobId);
  }

  async enableJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (job) {
      job.enabled = true;
      await this.oracleRepository.update(jobId, { status: OracleStatus.ACTIVE });
    }
  }

  async disableJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (job) {
      job.enabled = false;
      await this.oracleRepository.update(jobId, { status: OracleStatus.PAUSED });
    }
  }

  async deleteJob(jobId: string): Promise<void> {
    this.jobs.delete(jobId);
    await this.oracleRepository.delete(jobId);
  }

  // Scheduled execution
  @Cron(CronExpression.EVERY_MINUTE)
  async executeScheduledJobs() {
    for (const job of this.jobs.values()) {
      if (!job.enabled || !job.nextRun) continue;

      if (job.nextRun <= new Date()) {
        await this.runOracleJob(job.id);
      }
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updateOracleMetrics() {
    for (const job of this.jobs.values()) {
      const feed = await this.oracleRepository.findOne({ where: { id: job.id } });
      if (feed) {
        feed.totalRequests = job.runCount;
        feed.successfulUpdates = job.successCount;
        feed.failedUpdates = job.failureCount;
        feed.uptimePercentage = job.runCount > 0
          ? ((job.successCount / job.runCount) * 100).toFixed(2)
          : '100.00';
        await this.oracleRepository.save(feed);
      }
    }
  }
}
