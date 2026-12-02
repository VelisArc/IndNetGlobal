import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';

import { ModelEntity, ModelStatus } from '../entities/model.entity';
import { ModelVersionEntity, ModelVersionStatus } from '../entities/model-version.entity';
import { ModelDeploymentEntity, DeploymentStatus } from '../entities/model-deployment.entity';
import { ModelMetricsEntity, MetricType, MetricAggregation } from '../entities/model-metrics.entity';
import { ModelExperimentEntity } from '../entities/model-experiment.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { AuditService } from '../../audit/audit.service';

export interface ComparisonRequest {
  model_ids: string[];
  version_ids?: string[];
  deployment_ids?: string[];
  metric_names: string[];
  time_range: { from: Date; to: Date };
  aggregation?: MetricAggregation;
  statistical_test?: 'ttest' | 'mannwhitney' | 'wilcoxon' | 'bootstrap';
  confidence_level?: number;
}

export interface ComparisonResult {
  comparison_id: string;
  models: ModelComparison[];
  metric_comparisons: MetricComparison[];
  statistical_tests: StatisticalTest[];
  ranking: ModelRanking[];
  recommendation: ComparisonRecommendation;
  generated_at: Date;
  generated_by: string;
}

export interface ModelComparison {
  model_id: string;
  model_name: string;
  version_id?: string;
  version_tag?: string;
  deployment_id?: string;
  status: string;
  metrics: Record<string, MetricSummary>;
}

export interface MetricSummary {
  count: number;
  mean: number;
  median: number;
  std: number;
  min: number;
  max: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  p95: number;
  p99: number;
}

export interface MetricComparison {
  metric_name: string;
  metric_type: MetricType;
  models: Record<string, MetricSummary>;
  best_model_id: string;
  worst_model_id: string;
  difference: number;
  difference_percentage: number;
}

export interface StatisticalTest {
  metric_name: string;
  test_type: string;
  model_a_id: string;
  model_b_id: string;
  statistic: number;
  p_value: number;
  significant: boolean;
  confidence_level: number;
  effect_size: number;
  interpretation: string;
}

export interface ModelRanking {
  rank: number;
  model_id: string;
  model_name: string;
  composite_score: number;
  metric_scores: Record<string, number>;
}

export interface ComparisonRecommendation {
  recommended_model_id: string;
  reason: string;
  confidence: number;
  caveats: string[];
  next_steps: string[];
}

export interface BenchmarkConfig {
  name: string;
  description: string;
  dataset_id: string;
  dataset_version: string;
  metrics: string[];
  baseline_model_id: string;
  baseline_version_id: string;
  thresholds: Record<string, number>;
  organization_id: string;
}

export interface BenchmarkResult {
  benchmark_id: string;
  config: BenchmarkConfig;
  model_results: BenchmarkModelResult[];
  best_model_id: string;
  passed: boolean;
  generated_at: Date;
}

export interface BenchmarkModelResult {
  model_id: string;
  version_id: string;
  metrics: Record<string, number>;
  passed: boolean;
  score: number;
  details: Record<string, any>;
}

@Injectable()
export class ModelComparisonService {
  private readonly logger = new Logger(ModelComparisonService.name);

  constructor(
    @InjectRepository(ModelEntity)
    private readonly modelRepo: Repository<ModelEntity>,
    @InjectRepository(ModelVersionEntity)
    private readonly versionRepo: Repository<ModelVersionEntity>,
    @InjectRepository(ModelDeploymentEntity)
    private readonly deploymentRepo: Repository<ModelDeploymentEntity>,
    @InjectRepository(ModelMetricsEntity)
    private readonly metricsRepo: Repository<ModelMetricsEntity>,
    @InjectRepository(ModelExperimentEntity)
    private readonly experimentRepo: Repository<ModelExperimentEntity>,
    private readonly auditService: AuditService,
  ) {}

  async compareModels(
    organizationId: string,
    userId: string,
    request: ComparisonRequest
  ): Promise<ComparisonResult> {
    const comparisonId = `comp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Fetch models
    const models = await this.modelRepo.findByIds(request.model_ids);
    if (models.length !== request.model_ids.length) {
      throw new Error('Some models not found');
    }

    // Fetch versions if specified
    let versions: ModelVersionEntity[] = [];
    if (request.version_ids?.length) {
      versions = await this.versionRepo.findByIds(request.version_ids);
    } else {
      // Get latest validated version for each model
      for (const model of models) {
        const latest = await this.versionRepo.findOne({
          where: { model_id: model.id, status: ModelVersionStatus.VALIDATED },
          order: { version_number: 'DESC' },
        });
        if (latest) versions.push(latest);
      }
    }

    // Fetch deployments if specified
    let deployments: ModelDeploymentEntity[] = [];
    if (request.deployment_ids?.length) {
      deployments = await this.deploymentRepo.findByIds(request.deployment_ids);
    } else {
      // Get running deployments for each model
      for (const model of models) {
        const running = await this.deploymentRepo.find({
          where: { model_id: model.id, status: DeploymentStatus.RUNNING },
          order: { deployed_at: 'DESC' },
          take: 1,
        });
        if (running.length > 0) deployments.push(running[0]);
      }
    }

    // Get metrics for each model/deployment
    const modelComparisons: ModelComparison[] = [];
    const allMetrics: Record<string, Record<string, number[]>> = {};

    for (const model of models) {
      const version = versions.find(v => v.model_id === model.id);
      const deployment = deployments.find(d => d.model_id === model.id);

      const metricData: Record<string, number[]> = {};
      for (const metricName of request.metric_names) {
        const metrics = await this.getMetricValues(
          model.id,
          version?.id,
          deployment?.id,
          metricName,
          request.time_range,
          request.aggregation
        );
        metricData[metricName] = metrics;
        if (!allMetrics[metricName]) allMetrics[metricName] = {};
        allMetrics[metricName][model.id] = metrics;
      }

      const metricSummaries: Record<string, MetricSummary> = {};
      for (const [name, values] of Object.entries(metricData)) {
        metricSummaries[name] = this.calculateSummary(values);
      }

      modelComparisons.push({
        model_id: model.id,
        model_name: model.name,
        version_id: version?.id,
        version_tag: version?.version,
        deployment_id: deployment?.id,
        status: model.status,
        metrics: metricSummaries,
      });
    }

    // Compare metrics
    const metricComparisons: MetricComparison[] = [];
    for (const metricName of request.metric_names) {
      const comparison = this.compareMetric(metricName, allMetrics[metricName] || {});
      metricComparisons.push(comparison);
    }

    // Run statistical tests
    const statisticalTests: StatisticalTest[] = [];
    if (request.statistical_test && models.length >= 2) {
      for (const metricName of request.metric_names) {
        for (let i = 0; i < models.length - 1; i++) {
          for (let j = i + 1; j < models.length; j++) {
            const test = await this.runStatisticalTest(
              metricName,
              models[i].id,
              models[j].id,
              allMetrics[metricName]?.[models[i].id] || [],
              allMetrics[metricName]?.[models[j].id] || [],
              request.statistical_test,
              request.confidence_level || 0.95
            );
            statisticalTests.push(test);
          }
        }
      }
    }

    // Rank models
    const ranking = this.rankModels(modelComparisons, metricComparisons);

    // Generate recommendation
    const recommendation = this.generateRecommendation(ranking, metricComparisons, statisticalTests);

    const result: ComparisonResult = {
      comparison_id: comparisonId,
      models: modelComparisons,
      metric_comparisons: metricComparisons,
      statistical_tests: statisticalTests,
      ranking,
      recommendation,
      generated_at: new Date(),
      generated_by: userId,
    };

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'model_comparison_completed',
      resource_type: 'ai_model_comparison',
      resource_id: comparisonId,
      metadata: { model_ids: request.model_ids, metric_names: request.metric_names },
    });

    return result;
  }

  private async getMetricValues(
    modelId: string,
    versionId: string | undefined,
    deploymentId: string | undefined,
    metricName: string,
    timeRange: { from: Date; to: Date },
    aggregation?: MetricAggregation
  ): Promise<number[]> {
    const query = this.metricsRepo.createQueryBuilder('m')
      .where('m.model_id = :modelId', { modelId })
      .andWhere('m.metric_name = :metricName', { metricName })
      .andWhere('m.timestamp >= :from', { from: timeRange.from })
      .andWhere('m.timestamp <= :to', { to: timeRange.to });

    if (versionId) query.andWhere('m.version_id = :versionId', { versionId });
    if (deploymentId) query.andWhere('m.deployment_id = :deploymentId', { deploymentId });
    if (aggregation) query.andWhere('m.aggregation = :aggregation', { aggregation });

    const results = await query.orderBy('m.timestamp', 'ASC').getMany();
    return results.map(m => Number(m.value));
  }

  private calculateSummary(values: number[]): MetricSummary {
    if (values.length === 0) {
      return { count: 0, mean: 0, median: 0, std: 0, min: 0, max: 0, p25: 0, p50: 0, p75: 0, p90: 0, p95: 0, p99: 0 };
    }

    const sorted = [...values].sort((a, b) => a - b);
    const count = sorted.length;
    const mean = sorted.reduce((a, b) => a + b, 0) / count;
    const variance = sorted.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / count;
    const std = Math.sqrt(variance);

    const percentile = (p: number) => sorted[Math.min(count - 1, Math.floor(count * p))];

    return {
      count,
      mean,
      median: percentile(0.5),
      std,
      min: sorted[0],
      max: sorted[count - 1],
      p25: percentile(0.25),
      p50: percentile(0.5),
      p75: percentile(0.75),
      p90: percentile(0.9),
      p95: percentile(0.95),
      p99: percentile(0.99),
    };
  }

  private compareMetric(
    metricName: string,
    modelData: Record<string, number[]>
  ): MetricComparison {
    const summaries: Record<string, MetricSummary> = {};
    for (const [modelId, values] of Object.entries(modelData)) {
      summaries[modelId] = this.calculateSummary(values);
    }

    // Determine best/worst (higher is better for most metrics, but lower for latency/error)
    const isLowerBetter = metricName.toLowerCase().includes('latency') ||
                          metricName.toLowerCase().includes('error') ||
                          metricName.toLowerCase().includes('cost') ||
                          metricName.toLowerCase().includes('drift');

    const modelIds = Object.keys(summaries);
    let bestModelId = modelIds[0];
    let worstModelId = modelIds[0];

    for (const modelId of modelIds) {
      if (isLowerBetter) {
        if (summaries[modelId].mean < summaries[bestModelId].mean) bestModelId = modelId;
        if (summaries[modelId].mean > summaries[worstModelId].mean) worstModelId = modelId;
      } else {
        if (summaries[modelId].mean > summaries[bestModelId].mean) bestModelId = modelId;
        if (summaries[modelId].mean < summaries[worstModelId].mean) worstModelId = modelId;
      }
    }

    const best = summaries[bestModelId];
    const worst = summaries[worstModelId];
    const difference = best.mean - worst.mean;
    const differencePercentage = worst.mean !== 0 ? (difference / Math.abs(worst.mean)) * 100 : 0;

    return {
      metric_name: metricName,
      metric_type: MetricType.PERFORMANCE, // Would determine from metric
      models: summaries,
      best_model_id: bestModelId,
      worst_model_id: worstModelId,
      difference,
      difference_percentage: differencePercentage,
    };
  }

  private async runStatisticalTest(
    metricName: string,
    modelAId: string,
    modelBId: string,
    valuesA: number[],
    valuesB: number[],
    testType: string,
    confidenceLevel: number
  ): Promise<StatisticalTest> {
    // Simplified statistical tests - in production would use proper statistical library
    let statistic = 0;
    let pValue = 1;
    let effectSize = 0;

    const meanA = valuesA.reduce((a, b) => a + b, 0) / (valuesA.length || 1);
    const meanB = valuesB.reduce((a, b) => a + b, 0) / (valuesB.length || 1);
    const stdA = this.calculateStd(valuesA);
    const stdB = this.calculateStd(valuesB);

    switch (testType) {
      case 'ttest': {
        // Welch's t-test
        const nA = valuesA.length;
        const nB = valuesB.length;
        const se = Math.sqrt(stdA * stdA / nA + stdB * stdB / nB);
        statistic = se > 0 ? (meanA - meanB) / se : 0;
        const df = se > 0 ? Math.pow(stdA * stdA / nA + stdB * stdB / nB, 2) /
          (Math.pow(stdA * stdA / nA, 2) / (nA - 1) + Math.pow(stdB * stdB / nB, 2) / (nB - 1)) : 1;
        // Approximate p-value for two-tailed t-test
        pValue = 2 * (1 - this.tCDF(Math.abs(statistic), df));
        effectSize = se > 0 ? (meanA - meanB) / se : 0;
        break;
      }
      case 'mannwhitney': {
        // Mann-Whitney U test (simplified)
        const combined = [...valuesA.map(v => ({ v, g: 'A' })), ...valuesB.map(v => ({ v, g: 'B' }))];
        combined.sort((a, b) => a.v - b.v);
        let rankSumA = 0;
        for (let i = 0; i < combined.length; i++) {
          if (combined[i].g === 'A') rankSumA += i + 1;
        }
        const nA = valuesA.length;
        const nB = valuesB.length;
        const uA = rankSumA - nA * (nA + 1) / 2;
        const uB = nA * nB - uA;
        statistic = Math.min(uA, uB);
        const mu = nA * nB / 2;
        const sigma = Math.sqrt(nA * nB * (nA + nB + 1) / 12);
        pValue = 2 * (1 - this.normalCDF(Math.abs(statistic - mu) / sigma));
        effectSize = 2 * statistic / (nA * nB) - 1;
        break;
      }
      case 'bootstrap': {
        // Bootstrap test (simplified)
        const observedDiff = meanA - meanB;
        let extremeCount = 0;
        const iterations = 10000;
        const pooled = [...valuesA, ...valuesB];
        for (let i = 0; i < iterations; i++) {
          const shuffled = [...pooled].sort(() => Math.random() - 0.5);
          const sampleA = shuffled.slice(0, valuesA.length);
          const sampleB = shuffled.slice(valuesA.length);
          const diff = sampleA.reduce((a, b) => a + b, 0) / sampleA.length -
                       sampleB.reduce((a, b) => a + b, 0) / sampleB.length;
          if (Math.abs(diff) >= Math.abs(observedDiff)) extremeCount++;
        }
        pValue = extremeCount / iterations;
        statistic = observedDiff;
        effectSize = observedDiff / (stdA + stdB) * 2;
        break;
      }
    }

    const significant = pValue < (1 - confidenceLevel);
    const interpretation = significant
      ? `Statistically significant difference (p=${pValue.toFixed(4)})`
      : `No statistically significant difference (p=${pValue.toFixed(4)})`;

    return {
      metric_name: metricName,
      test_type: testType,
      model_a_id: modelAId,
      model_b_id: modelBId,
      statistic,
      p_value: pValue,
      significant,
      confidence_level: confidenceLevel,
      effect_size: effectSize,
      interpretation,
    };
  }

  private calculateStd(values: number[]): number {
    if (values.length < 2) return 0;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / (values.length - 1);
    return Math.sqrt(variance);
  }

  private tCDF(t: number, df: number): number {
    // Approximation of Student's t CDF
    if (df > 30) return this.normalCDF(t);
    const x = t / Math.sqrt(df);
    return 0.5 + 0.5 * this.erf(x / Math.sqrt(2));
  }

  private normalCDF(z: number): number {
    return 0.5 * (1 + this.erf(z / Math.sqrt(2)));
  }

  private erf(x: number): number {
    // Abramowitz and Stegun approximation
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

  private rankModels(
    models: ModelComparison[],
    metricComparisons: MetricComparison[]
  ): ModelRanking[] {
    // Calculate composite score for each model
    const scores: Record<string, { composite: number; metrics: Record<string, number> }> = {};

    for (const model of models) {
      let composite = 0;
      const metricScores: Record<string, number> = {};
      let weightSum = 0;

      for (const comparison of metricComparisons) {
        const summary = comparison.models[model.model_id];
        if (!summary || summary.count === 0) continue;

        // Normalize score (0-100)
        const isLowerBetter = comparison.metric_name.toLowerCase().includes('latency') ||
                              comparison.metric_name.toLowerCase().includes('error');
        const best = comparison.models[comparison.best_model_id];
        const worst = comparison.models[comparison.worst_model_id];

        let score = 50;
        if (best.mean !== worst.mean) {
          if (isLowerBetter) {
            score = 100 * (worst.mean - summary.mean) / (worst.mean - best.mean);
          } else {
            score = 100 * (summary.mean - worst.mean) / (best.mean - worst.mean);
          }
        }
        score = Math.max(0, Math.min(100, score));

        metricScores[comparison.metric_name] = score;
        composite += score;
        weightSum++;
      }

      scores[model.model_id] = {
        composite: weightSum > 0 ? composite / weightSum : 0,
        metrics: metricScores,
      };
    }

    // Sort by composite score
    const sortedModels = [...models].sort((a, b) =>
      (scores[b.model_id]?.composite || 0) - (scores[a.model_id]?.composite || 0)
    );

    return sortedModels.map((model, index) => ({
      rank: index + 1,
      model_id: model.model_id,
      model_name: model.model_name,
      composite_score: Math.round((scores[model.model_id]?.composite || 0) * 100) / 100,
      metric_scores: scores[model.model_id]?.metrics || {},
    }));
  }

  private generateRecommendation(
    ranking: ModelRanking[],
    metricComparisons: MetricComparison[],
    statisticalTests: StatisticalTest[]
  ): ComparisonRecommendation {
    if (ranking.length === 0) {
      return {
        recommended_model_id: '',
        reason: 'No models to compare',
        confidence: 0,
        caveats: ['No data available'],
        next_steps: ['Add models and metrics'],
      };
    }

    const topModel = ranking[0];
    const secondModel = ranking[1];

    // Check if top model is significantly better
    let confidence = 80;
    const significantTests = statisticalTests.filter(t =>
      (t.model_a_id === topModel.model_id || t.model_b_id === topModel.model_id) &&
      t.significant
    );

    if (significantTests.length > 0) {
      confidence = 95;
    } else if (topModel.composite_score - (secondModel?.composite_score || 0) < 5) {
      confidence = 60;
    }

    const caveats: string[] = [];
    if (confidence < 90) {
      caveats.push('Difference not statistically significant');
    }
    if (metricComparisons.some(m => m.difference_percentage < 5)) {
      caveats.push('Small practical difference in some metrics');
    }

    return {
      recommended_model_id: topModel.model_id,
      reason: `${topModel.model_name} has the highest composite score (${topModel.composite_score.toFixed(1)})`,
      confidence,
      caveats,
      next_steps: [
        'Run A/B test to validate in production',
        'Monitor for drift after deployment',
        'Set up automated retraining pipeline',
      ],
    };
  }

  async runBenchmark(
    organizationId: string,
    userId: string,
    config: BenchmarkConfig
  ): Promise<BenchmarkResult> {
    const benchmarkId = `bench_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Get candidate models (in production, would get from model registry)
    const candidateModels = await this.modelRepo.find({
      where: { organization_id: organizationId, status: ModelStatus.PRODUCTION },
    });

    const modelResults: BenchmarkModelResult[] = [];

    for (const model of candidateModels) {
      const latestVersion = await this.versionRepo.findOne({
        where: { model_id: model.id, status: ModelVersionStatus.VALIDATED },
        order: { version_number: 'DESC' },
      });

      if (!latestVersion) continue;

      const metrics: Record<string, number> = {};
      let passed = true;

      for (const metricName of config.metrics) {
        const threshold = config.thresholds[metricName];
        if (!threshold) continue;

        // Get metric from latest evaluation
        const value = latestVersion.evaluation_results?.metrics?.[metricName] || 0;
        metrics[metricName] = value;

        const isLowerBetter = metricName.toLowerCase().includes('latency') ||
                              metricName.toLowerCase().includes('error');
        if (isLowerBetter ? value > threshold : value < threshold) {
          passed = false;
        }
      }

      const score = Object.values(metrics).reduce((sum, v) => sum + v, 0) / Object.keys(metrics).length;

      modelResults.push({
        model_id: model.id,
        version_id: latestVersion.id,
        metrics,
        passed,
        score,
        details: { benchmark_config: config.name },
      });
    }

    // Sort by score
    modelResults.sort((a, b) => b.score - a.score);
    const bestModelId = modelResults[0]?.model_id || '';
    const benchmarkPassed = modelResults[0]?.passed || false;

    const result: BenchmarkResult = {
      benchmark_id: benchmarkId,
      config,
      model_results: modelResults,
      best_model_id: bestModelId,
      passed: benchmarkPassed,
      generated_at: new Date(),
    };

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'model_benchmark_completed',
      resource_type: 'ai_model_benchmark',
      resource_id: benchmarkId,
      metadata: { config_name: config.name, best_model: bestModelId },
    });

    return result;
  }
}