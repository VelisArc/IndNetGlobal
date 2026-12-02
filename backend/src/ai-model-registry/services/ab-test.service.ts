import { Injectable, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { ModelEntity } from '../entities/model.entity';
import { ModelVersionEntity, ModelVersionStatus } from '../entities/model-version.entity';
import { ModelDeploymentEntity, DeploymentStatus, DeploymentTarget, DeploymentStrategy } from '../entities/model-deployment.entity';
import { ModelMetricsEntity, MetricType } from '../entities/model-metrics.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ModelRegistryEventEmitter } from '../events/model-registry.events';
import { AuditService } from '../../audit/audit.service';
import { DomainEventsService } from '../../events/domain-events.service';

export interface ABTestConfig {
  name: string;
  description: string;
  organization_id: string;
  model_a_id: string;
  version_a_id: string;
  model_b_id: string;
  version_b_id: string;
  traffic_split: number; // Percentage for model B (0-100)
  metrics: ABTestMetricConfig[];
  duration_days: number;
  min_sample_size: number;
  confidence_level: number; // 0-1
  minimum_detectable_effect: number; // Relative MDE
  segmentation?: ABSegmentConfig[];
  auto_stop: boolean;
  auto_stop_rules: AutoStopRule[];
  created_by: string;
}

export interface ABTestMetricConfig {
  name: string;
  type: MetricType;
  direction: 'increase' | 'decrease'; // Desired direction
  is_primary: boolean;
  baseline_value?: number;
}

export interface ABSegmentConfig {
  name: string;
  filter: Record<string, any>; // e.g., { country: 'US', tier: 'premium' }
  traffic_split_override?: number;
}

export interface AutoStopRule {
  type: 'significance' | 'futility' | 'harm' | 'sample_size' | 'duration';
  config: Record<string, any>;
}

export interface ABTest {
  id: string;
  config: ABTestConfig;
  status: 'draft' | 'running' | 'paused' | 'completed' | 'stopped' | 'failed';
  deployments: {
    model_a: string; // deployment id
    model_b: string; // deployment id
  };
  results: ABTestResults;
  segments: ABSegmentResults[];
  started_at?: Date;
  stopped_at?: Date;
  completed_at?: Date;
  created_at: Date;
  updated_at: Date;
}

export interface ABTestResults {
  model_a: ABTestVariantResults;
  model_b: ABTestVariantResults;
  comparison: ABTestComparison;
  conclusion: 'A_wins' | 'B_wins' | 'inconclusive' | 'no_difference';
  confidence: number;
  p_value: number;
}

export interface ABTestVariantResults {
  model_id: string;
  version_id: string;
  deployment_id: string;
  sample_size: number;
  conversions: number;
  conversion_rate: number;
  metrics: Record<string, ABTestMetricResult>;
}

export interface ABTestMetricResult {
  name: string;
  value: number;
  std_error: number;
  confidence_interval: [number, number];
}

export interface ABTestComparison {
  absolute_difference: number;
  relative_difference: number;
  confidence_interval: [number, number];
  p_value: number;
  significant: boolean;
  power: number;
}

export interface ABSegmentResults {
  segment_name: string;
  model_a: ABTestVariantResults;
  model_b: ABTestVariantResults;
  comparison: ABTestComparison;
  conclusion: 'A_wins' | 'B_wins' | 'inconclusive' | 'no_difference';
}

export interface ABTestSummary {
  total_tests: number;
  running: number;
  completed: number;
  stopped: number;
  a_wins: number;
  b_wins: number;
  inconclusive: number;
}

@Injectable()
export class AbTestService {
  private readonly logger = new Logger(AbTestService.name);
  private readonly tests: Map<string, ABTest> = new Map();
  private readonly testMetricsCache: Map<string, Map<string, number[]>> = new Map();

  constructor(
    @InjectRepository(ModelEntity)
    private readonly modelRepo: Repository<ModelEntity>,
    @InjectRepository(ModelVersionEntity)
    private readonly versionRepo: Repository<ModelVersionEntity>,
    @InjectRepository(ModelDeploymentEntity)
    private readonly deploymentRepo: Repository<ModelDeploymentEntity>,
    @InjectRepository(ModelMetricsEntity)
    private readonly metricsRepo: Repository<ModelMetricsEntity>,
    private readonly eventEmitter: EventEmitter2,
    private readonly registryEvents: ModelRegistryEventEmitter,
    private readonly auditService: AuditService,
    private readonly domainEvents: DomainEventsService,
  ) {}

  async createTest(config: ABTestConfig): Promise<ABTest> {
    // Validate models and versions exist
    const [modelA, modelB, versionA, versionB] = await Promise.all([
      this.modelRepo.findOne({ where: { id: config.model_a_id, organization_id: config.organization_id } }),
      this.modelRepo.findOne({ where: { id: config.model_b_id, organization_id: config.organization_id } }),
      this.versionRepo.findOne({ where: { id: config.version_a_id, model_id: config.model_a_id } }),
      this.versionRepo.findOne({ where: { id: config.version_b_id, model_id: config.model_b_id } }),
    ]);

    if (!modelA || !modelB) {
      throw new BadRequestException('One or both models not found');
    }
    if (!versionA || !versionB) {
      throw new BadRequestException('One or both versions not found');
    }
    if (versionA.status !== ModelVersionStatus.VALIDATED || versionB.status !== ModelVersionStatus.VALIDATED) {
      throw new BadRequestException('Both versions must be validated');
    }

    if (config.traffic_split < 0 || config.traffic_split > 100) {
      throw new BadRequestException('Traffic split must be between 0 and 100');
    }

    if (!config.metrics.some(m => m.is_primary)) {
      throw new BadRequestException('At least one primary metric required');
    }

    const testId = `abtest_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const test: ABTest = {
      id: testId,
      config,
      status: 'draft',
      deployments: { model_a: '', model_b: '' },
      results: this.getEmptyResults(config),
      segments: [],
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.tests.set(testId, test);
    this.testMetricsCache.set(testId, new Map());

    await this.auditService.log({
      organization_id: config.organization_id,
      userId: config.created_by,
      action: 'ab_test_created',
      resource_type: 'ab_test',
      resource_id: testId,
      metadata: { name: config.name, model_a: config.model_a_id, model_b: config.model_b_id },
    });

    return test;
  }

  async startTest(testId: string, userId: string): Promise<ABTest> {
    const test = this.tests.get(testId);
    if (!test) {
      throw new NotFoundException('A/B test not found');
    }
    if (test.status !== 'draft') {
      throw new BadRequestException(`Cannot start test with status: ${test.status}`);
    }

    // Create deployments for both variants
    const [deploymentA, deploymentB] = await Promise.all([
      this.createVariantDeployment(test.config.model_a_id, test.config.version_a_id, 'A', test.config.organization_id, userId),
      this.createVariantDeployment(test.config.model_b_id, test.config.version_b_id, 'B', test.config.organization_id, userId),
    ]);

    test.deployments = { model_a: deploymentA.id, model_b: deploymentB.id };
    test.status = 'running';
    test.started_at = new Date();
    test.updated_at = new Date();

    // Configure traffic splitting (in production, would configure load balancer / service mesh)
    await this.configureTrafficSplit(deploymentA.id, deploymentB.id, test.config.traffic_split);

    await this.auditService.log({
      organization_id: test.config.organization_id,
      userId,
      action: 'ab_test_started',
      resource_type: 'ab_test',
      resource_id: testId,
      metadata: { deployment_a: deploymentA.id, deployment_b: deploymentB.id },
    });

    // Start monitoring
    this.monitorTest(testId);

    return test;
  }

  private async createVariantDeployment(
    modelId: string,
    versionId: string,
    variant: 'A' | 'B',
    organizationId: string,
    userId: string
  ): Promise<ModelDeploymentEntity> {
    const model = await this.modelRepo.findOneOrFail({ where: { id: modelId } });

    const deploymentEntity = this.deploymentRepo.create({
      organization_id: organizationId,
      model_id: modelId,
      version_id: versionId,
      name: `${model.name}-abtest-${variant}-${Date.now()}`,
      status: DeploymentStatus.PENDING,
      target: DeploymentTarget.KUBERNETES,
      strategy: DeploymentStrategy.ROLLING,
      configuration: {
        replicas: 2,
        min_replicas: 1,
        max_replicas: 5,
        ab_test_variant: variant,
      },
      created_by: userId,
      tags: ['ab-test', `variant-${variant.toLowerCase()}`],
    });
    const deployment = await this.deploymentRepo.save(deploymentEntity);

    // Simulate deployment
    deployment.status = DeploymentStatus.RUNNING;
    deployment.deployed_at = new Date();
    deployment.endpoint_url = `https://abtest-${variant.toLowerCase()}.example.com/models/${modelId}`;
    await this.deploymentRepo.save(deployment);

    return deployment;
  }

  private async configureTrafficSplit(deploymentAId: string, deploymentBId: string, splitB: number): Promise<void> {
    const deploymentA = await this.deploymentRepo.findOneOrFail({ where: { id: deploymentAId } });
    const deploymentB = await this.deploymentRepo.findOneOrFail({ where: { id: deploymentBId } });

    deploymentA.configuration.traffic_split = {
      [deploymentA.version_id]: 100 - splitB,
      [deploymentB.version_id]: splitB,
    };
    deploymentB.configuration.traffic_split = {
      [deploymentA.version_id]: 100 - splitB,
      [deploymentB.version_id]: splitB,
    };

    await Promise.all([
      this.deploymentRepo.save(deploymentA),
      this.deploymentRepo.save(deploymentB),
    ]);
  }

  private getEmptyResults(config: ABTestConfig): ABTestResults {
    const primaryMetric = config.metrics.find(m => m.is_primary)?.name || config.metrics[0]?.name;

    return {
      model_a: {
        model_id: config.model_a_id,
        version_id: config.version_a_id,
        deployment_id: '',
        sample_size: 0,
        conversions: 0,
        conversion_rate: 0,
        metrics: {},
      },
      model_b: {
        model_id: config.model_b_id,
        version_id: config.version_b_id,
        deployment_id: '',
        sample_size: 0,
        conversions: 0,
        conversion_rate: 0,
        metrics: {},
      },
      comparison: {
        absolute_difference: 0,
        relative_difference: 0,
        confidence_interval: [0, 0],
        p_value: 1,
        significant: false,
        power: 0,
      },
      conclusion: 'inconclusive',
      confidence: 0,
      p_value: 1,
    };
  }

  private async monitorTest(testId: string): Promise<void> {
    const test = this.tests.get(testId);
    if (!test || test.status !== 'running') return;

    try {
      // Collect metrics
      await this.collectTestMetrics(testId);

      // Analyze results
      await this.analyzeTest(testId);

      // Check auto-stop rules
      await this.checkAutoStopRules(testId);

      // Schedule next check
      setTimeout(() => this.monitorTest(testId), 60000); // Every minute
    } catch (error) {
      this.logger.error(`Monitoring failed for test ${testId}`, error);
      test.status = 'failed';
      test.updated_at = new Date();
    }
  }

  private async collectTestMetrics(testId: string): Promise<void> {
    const test = this.tests.get(testId);
    if (!test) return;

    const { model_a, model_b } = test.deployments;
    const metricsConfig = test.config.metrics;

    for (const metricConfig of metricsConfig) {
      // Get metrics for both variants
      const [metricsA, metricsB] = await Promise.all([
        this.getDeploymentMetrics(model_a, metricConfig.name, test.started_at!),
        this.getDeploymentMetrics(model_b, metricConfig.name, test.started_at!),
      ]);

      // Cache for analysis
      const cache = this.testMetricsCache.get(testId)!;
      cache.set(`${model_a}_${metricConfig.name}`, metricsA);
      cache.set(`${model_b}_${metricConfig.name}`, metricsB);
    }
  }

  private async getDeploymentMetrics(
    deploymentId: string,
    metricName: string,
    from: Date
  ): Promise<number[]> {
    const metrics = await this.metricsRepo.find({
      where: {
        deployment_id: deploymentId,
        metric_name: metricName,
        timestamp: Between(from, new Date()),
      },
      order: { timestamp: 'ASC' },
    });
    return metrics.map(m => Number(m.value));
  }

  private async analyzeTest(testId: string): Promise<void> {
    const test = this.tests.get(testId);
    if (!test) return;

    const cache = this.testMetricsCache.get(testId)!;
    const primaryMetric = test.config.metrics.find(m => m.is_primary);

    if (!primaryMetric) return;

    const metricsA = cache.get(`${test.deployments.model_a}_${primaryMetric.name}`) || [];
    const metricsB = cache.get(`${test.deployments.model_b}_${primaryMetric.name}`) || [];

    if (metricsA.length < test.config.min_sample_size || metricsB.length < test.config.min_sample_size) {
      return; // Not enough data yet
    }

    // Calculate results for primary metric
    const resultsA = this.calculateVariantResults(test.config.model_a_id, test.config.version_a_id, test.deployments.model_a, metricsA, test.config.metrics);
    const resultsB = this.calculateVariantResults(test.config.model_b_id, test.config.version_b_id, test.deployments.model_b, metricsB, test.config.metrics);

    // Compare
    const comparison = this.compareVariants(resultsA, resultsB, primaryMetric.name, primaryMetric.direction);

    test.results = {
      model_a: resultsA,
      model_b: resultsB,
      comparison,
      conclusion: this.determineConclusion(comparison, test.config.confidence_level),
      confidence: test.config.confidence_level,
      p_value: comparison.p_value,
    };

    // Analyze segments
    test.segments = await this.analyzeSegments(test);

    test.updated_at = new Date();
  }

  private calculateVariantResults(
    modelId: string,
    versionId: string,
    deploymentId: string,
    primaryMetrics: number[],
    allMetricsConfig: ABTestMetricConfig[]
  ): ABTestVariantResults {
    const sampleSize = primaryMetrics.length;
    const conversions = primaryMetrics.filter(v => v > 0).length; // Simplified
    const conversionRate = sampleSize > 0 ? conversions / sampleSize : 0;

    const metrics: Record<string, ABTestMetricResult> = {};

    for (const metricConfig of allMetricsConfig) {
      // In production, would get actual metrics from cache
      const values = primaryMetrics; // Simplified
      const mean = values.reduce((a, b) => a + b, 0) / (values.length || 1);
      const std = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / (values.length || 1));
      const se = std / Math.sqrt(values.length || 1);
      const z = 1.96; // 95% CI
      const ci: [number, number] = [mean - z * se, mean + z * se];

      metrics[metricConfig.name] = {
        name: metricConfig.name,
        value: mean,
        std_error: se,
        confidence_interval: ci,
      };
    }

    return {
      model_id: modelId,
      version_id: versionId,
      deployment_id: deploymentId,
      sample_size: sampleSize,
      conversions,
      conversion_rate: conversionRate,
      metrics,
    };
  }

  private compareVariants(
    resultsA: ABTestVariantResults,
    resultsB: ABTestVariantResults,
    primaryMetricName: string,
    direction: 'increase' | 'decrease'
  ): ABTestComparison {
    const metricA = resultsA.metrics[primaryMetricName];
    const metricB = resultsB.metrics[primaryMetricName];

    if (!metricA || !metricB) {
      return {
        absolute_difference: 0,
        relative_difference: 0,
        confidence_interval: [0, 0],
        p_value: 1,
        significant: false,
        power: 0,
      };
    }

    const diff = metricB.value - metricA.value;
    const relDiff = metricA.value !== 0 ? diff / Math.abs(metricA.value) : 0;

    // Pooled standard error for difference
    const seDiff = Math.sqrt(metricA.std_error ** 2 + metricB.std_error ** 2);
    const z = 1.96;
    const ci: [number, number] = [diff - z * seDiff, diff + z * seDiff];

    // Z-test for difference
    const zScore = seDiff > 0 ? diff / seDiff : 0;
    const pValue = 2 * (1 - this.normalCDF(Math.abs(zScore)));

    // Power calculation (simplified)
    const effectSize = seDiff > 0 ? diff / seDiff : 0;
    const power = this.calculatePower(effectSize, resultsA.sample_size + resultsB.sample_size);

    return {
      absolute_difference: diff,
      relative_difference: relDiff,
      confidence_interval: ci,
      p_value: pValue,
      significant: pValue < 0.05,
      power,
    };
  }

  private determineConclusion(
    comparison: ABTestComparison,
    confidenceLevel: number
  ): ABTestResults['conclusion'] {
    const alpha = 1 - confidenceLevel;

    if (!comparison.significant) {
      return 'inconclusive';
    }

    if (comparison.absolute_difference > 0) {
      return 'B_wins';
    } else if (comparison.absolute_difference < 0) {
      return 'A_wins';
    }

    return 'no_difference';
  }

  private async analyzeSegments(test: ABTest): Promise<ABSegmentResults[]> {
    if (!test.config.segmentation?.length) return [];

    const results: ABSegmentResults[] = [];

    for (const segment of test.config.segmentation) {
      // In production, would filter metrics by segment
      // For now, return mock segment results
      const primaryMetric = test.config.metrics.find(m => m.is_primary);
      if (!primaryMetric) continue;

      const metricsA = this.testMetricsCache.get(test.id)!.get(`${test.deployments.model_a}_${primaryMetric.name}`) || [];
      const metricsB = this.testMetricsCache.get(test.id)!.get(`${test.deployments.model_b}_${primaryMetric.name}`) || [];

      const resultsA = this.calculateVariantResults(
        test.config.model_a_id, test.config.version_a_id, test.deployments.model_a,
        metricsA.slice(0, Math.floor(metricsA.length * 0.3)), test.config.metrics
      );
      const resultsB = this.calculateVariantResults(
        test.config.model_b_id, test.config.version_b_id, test.deployments.model_b,
        metricsB.slice(0, Math.floor(metricsB.length * 0.3)), test.config.metrics
      );

      const comparison = this.compareVariants(resultsA, resultsB, primaryMetric.name, primaryMetric.direction);

      results.push({
        segment_name: segment.name,
        model_a: resultsA,
        model_b: resultsB,
        comparison,
        conclusion: this.determineConclusion(comparison, test.config.confidence_level),
      });
    }

    return results;
  }

  private async checkAutoStopRules(testId: string): Promise<void> {
    const test = this.tests.get(testId);
    if (!test || !test.config.auto_stop) return;

    for (const rule of test.config.auto_stop_rules) {
      let shouldStop = false;
      let reason = '';

      switch (rule.type) {
        case 'significance': {
          // Stop if significant result reached
          if (test.results.comparison.significant && test.results.comparison.power > (rule.config.min_power || 0.8)) {
            shouldStop = true;
            reason = 'Statistical significance reached with adequate power';
          }
          break;
        }
        case 'futility': {
          // Stop if unlikely to reach significance
          const remainingTime = test.config.duration_days * 24 * 60 * 60 * 1000 - (Date.now() - test.started_at!.getTime());
          const projectedSampleSize = test.results.model_a.sample_size * (1 + remainingTime / (Date.now() - test.started_at!.getTime()));
          if (projectedSampleSize > rule.config.max_sample_size && !test.results.comparison.significant) {
            shouldStop = true;
            reason = 'Futility: unlikely to reach significance with remaining time';
          }
          break;
        }
        case 'harm': {
          // Stop if variant B is significantly worse
          if (test.results.comparison.significant && test.results.comparison.absolute_difference < 0) {
            const harmThreshold = rule.config.threshold || -0.1;
            if (test.results.comparison.relative_difference < harmThreshold) {
              shouldStop = true;
              reason = `Harm detected: ${(test.results.comparison.relative_difference * 100).toFixed(1)}% degradation`;
            }
          }
          break;
        }
        case 'sample_size': {
          if (test.results.model_a.sample_size >= test.config.min_sample_size &&
              test.results.model_b.sample_size >= test.config.min_sample_size) {
            shouldStop = true;
            reason = 'Minimum sample size reached';
          }
          break;
        }
        case 'duration': {
          const elapsed = Date.now() - test.started_at!.getTime();
          if (elapsed >= test.config.duration_days * 24 * 60 * 60 * 1000) {
            shouldStop = true;
            reason = 'Test duration completed';
          }
          break;
        }
      }

      if (shouldStop) {
        await this.stopTest(testId, 'system', reason);
        break;
      }
    }
  }

  async stopTest(testId: string, userId: string, reason: string): Promise<ABTest> {
    const test = this.tests.get(testId);
    if (!test) {
      throw new NotFoundException('A/B test not found');
    }
    if (test.status !== 'running') {
      throw new BadRequestException(`Cannot stop test with status: ${test.status}`);
    }

    test.status = 'stopped';
    test.stopped_at = new Date();
    test.completed_at = new Date();
    test.updated_at = new Date();

    // Stop deployments
    await Promise.all([
      this.stopDeployment(test.deployments.model_a),
      this.stopDeployment(test.deployments.model_b),
    ]);

    // Emit completion event
    this.registryEvents.emitABTestCompleted({
      testId,
      modelAId: test.config.model_a_id,
      modelBId: test.config.model_b_id,
      organizationId: test.config.organization_id,
      winner: test.results.conclusion === 'A_wins' ? 'A' : test.results.conclusion === 'B_wins' ? 'B' : 'inconclusive',
      confidence: test.results.confidence,
      metrics: {
        conversion_rate: {
          a: test.results.model_a.conversion_rate,
          b: test.results.model_b.conversion_rate,
        },
      },
    });

    await this.auditService.log({
      organization_id: test.config.organization_id,
      userId,
      action: 'ab_test_stopped',
      resource_type: 'ab_test',
      resource_id: testId,
      metadata: { reason, conclusion: test.results.conclusion },
    });

    return test;
  }

  async pauseTest(testId: string, userId: string): Promise<ABTest> {
    const test = this.tests.get(testId);
    if (!test) {
      throw new NotFoundException('A/B test not found');
    }
    if (test.status !== 'running') {
      throw new BadRequestException(`Cannot pause test with status: ${test.status}`);
    }

    test.status = 'paused';
    test.updated_at = new Date();

    return test;
  }

  async resumeTest(testId: string, userId: string): Promise<ABTest> {
    const test = this.tests.get(testId);
    if (!test) {
      throw new NotFoundException('A/B test not found');
    }
    if (test.status !== 'paused') {
      throw new BadRequestException(`Cannot resume test with status: ${test.status}`);
    }

    test.status = 'running';
    test.updated_at = new Date();

    // Resume monitoring
    this.monitorTest(testId);

    return test;
  }

  private async stopDeployment(deploymentId: string): Promise<void> {
    const deployment = await this.deploymentRepo.findOne({ where: { id: deploymentId } });
    if (deployment) {
      deployment.status = DeploymentStatus.STOPPED;
      deployment.stopped_at = new Date();
      await this.deploymentRepo.save(deployment);
    }
  }

  async getTest(testId: string): Promise<ABTest | undefined> {
    return this.tests.get(testId);
  }

  async listTests(
    organizationId: string,
    filters: { status?: ABTest['status']; model_id?: string; limit?: number } = {}
  ): Promise<ABTest[]> {
    let tests = Array.from(this.tests.values()).filter(t => t.config.organization_id === organizationId);

    if (filters.status) {
      tests = tests.filter(t => t.status === filters.status);
    }
    if (filters.model_id) {
      tests = tests.filter(t => t.config.model_a_id === filters.model_id || t.config.model_b_id === filters.model_id);
    }

    tests.sort((a, b) => b.created_at.getTime() - a.created_at.getTime());

    return filters.limit ? tests.slice(0, filters.limit) : tests;
  }

  async getTestSummary(organizationId: string): Promise<ABTestSummary> {
    const tests = Array.from(this.tests.values()).filter(t => t.config.organization_id === organizationId);

    return {
      total_tests: tests.length,
      running: tests.filter(t => t.status === 'running').length,
      completed: tests.filter(t => t.status === 'completed').length,
      stopped: tests.filter(t => t.status === 'stopped').length,
      a_wins: tests.filter(t => t.results.conclusion === 'A_wins').length,
      b_wins: tests.filter(t => t.results.conclusion === 'B_wins').length,
      inconclusive: tests.filter(t => t.results.conclusion === 'inconclusive').length,
    };
  }

  // Statistical helper functions
  private normalCDF(z: number): number {
    return 0.5 * (1 + this.erf(z / Math.sqrt(2)));
  }

  private erf(x: number): number {
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const p = 0.3275911;

    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    const t = 1 / (1 + p * x);
    const y = 1 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-x * x);
    return sign * y;
  }

  private calculatePower(effectSize: number, sampleSize: number): number {
    // Simplified power calculation
    const zAlpha = 1.96;
    const zBeta = effectSize * Math.sqrt(sampleSize / 4) - zAlpha;
    return this.normalCDF(zBeta);
  }

  @Cron(CronExpression.EVERY_HOUR)
  async cleanupCompletedTests(): Promise<void> {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    for (const [id, test] of this.tests.entries()) {
      if (test.completed_at && test.completed_at < cutoff && ['completed', 'stopped', 'failed'].includes(test.status)) {
        this.tests.delete(id);
        this.testMetricsCache.delete(id);
      }
    }
  }
}