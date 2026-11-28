import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { LLMService } from '../llm.service';
import { EmbeddingService } from '../embedding.service';
import { RAGService } from '../rag/rag.service';
import { AuditService } from '../../../audit/audit.service';
import { NotificationService } from '../../../notifications/services/notification.service';

export enum AutoMLTaskType {
  CLASSIFICATION = 'classification',
  REGRESSION = 'regression',
  TIME_SERIES = 'time_series',
  CLUSTERING = 'clustering',
  ANOMALY_DETECTION = 'anomaly_detection',
  RANKING = 'ranking',
  RECOMMENDATION = 'recommendation',
}

export enum AutoMLStatus {
  PENDING = 'pending',
  PREPROCESSING = 'preprocessing',
  FEATURE_ENGINEERING = 'feature_engineering',
  MODEL_SEARCH = 'model_search',
  HYPERPARAMETER_TUNING = 'hyperparameter_tuning',
  ENSEMBLE_BUILDING = 'ensemble_building',
  VALIDATION = 'validation',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum AutoMLMetric {
  ACCURACY = 'accuracy',
  F1_SCORE = 'f1_score',
  PRECISION = 'precision',
  RECALL = 'recall',
  ROC_AUC = 'roc_auc',
  PR_AUC = 'pr_auc',
  RMSE = 'rmse',
  MAE = 'mae',
  MAPE = 'mape',
  R2_SCORE = 'r2_score',
  SILHOUETTE = 'silhouette',
  NDCG = 'ndcg',
}

export interface AutoMLExperiment {
  id: string;
  organization_id: string;
  name: string;
  description: string;
  task_type: AutoMLTaskType;
  target_column: string;
  dataset_id: string;
  dataset_version: string;
  metric: AutoMLMetric;
  optimization_direction: 'maximize' | 'minimize';
  time_budget_seconds: number;
  max_models: number;
  max_ensemble_size: number;
  cv_folds: number;
  stratify: boolean;
  excluded_algorithms: string[];
  included_algorithms: string[];
  feature_engineering_config: FeatureEngineeringConfig;
  hpo_config: HPOConfig;
  ensemble_config: EnsembleConfig;
  validation_config: ValidationConfig;
  status: AutoMLStatus;
  progress: number;
  current_step: string;
  best_model_id?: string;
  best_score?: number;
  leaderboard: ModelLeaderboardEntry[];
  created_by: string;
  created_at: Date;
  started_at?: Date;
  completed_at?: Date;
  error_message?: string;
}

export interface FeatureEngineeringConfig {
  enabled: boolean;
  max_features: number;
  handle_missing: 'drop' | 'impute_mean' | 'impute_median' | 'impute_mode' | 'impute_knn' | 'flag';
  encode_categorical: 'onehot' | 'target' | 'frequency' | 'binary' | 'hashing' | 'leave_one_out';
  scale_numeric: 'standard' | 'minmax' | 'robust' | 'quantile' | 'none';
  generate_polynomial: boolean;
  polynomial_degree: number;
  generate_interactions: boolean;
  max_interactions: number;
  datetime_features: boolean;
  text_features: boolean;
  text_max_features: number;
  feature_selection: 'none' | 'variance' | 'correlation' | 'mutual_info' | 'model_based' | 'recursive';
  feature_selection_threshold: number;
  custom_transformers: CustomTransformer[];
}

export interface CustomTransformer {
  name: string;
  type: 'python' | 'sql' | 'javascript';
  code: string;
  input_columns: string[];
  output_columns: string[];
}

export interface HPOConfig {
  enabled: boolean;
  algorithm: 'random' | 'grid' | 'bayesian' | 'hyperband' | 'tpe' | 'cmaes';
  max_trials: number;
  max_parallel_trials: number;
  early_stopping: boolean;
  early_stopping_patience: number;
  early_stopping_min_delta: number;
  search_space: Record<string, Record<string, HyperparameterSpace>>;
  pruner: 'none' | 'median' | 'percentile' | 'hyperband' | 'sha';
  sampler: 'random' | 'tpe' | 'cmaes' | 'grid';
}

export interface HyperparameterSpace {
  type: 'categorical' | 'int' | 'float' | 'log_uniform' | 'uniform';
  values?: any[];
  min?: number;
  max?: number;
  step?: number;
  log?: boolean;
}

export interface EnsembleConfig {
  enabled: boolean;
  method: 'voting' | 'stacking' | 'blending' | 'bagging' | 'boosting';
  max_models: number;
  voting_type: 'hard' | 'soft';
  stacker_algorithm?: string;
  use_holdout: boolean;
  holdout_size: number;
  diversity_threshold: number;
}

export interface ValidationConfig {
  strategy: 'cv' | 'stratified_cv' | 'time_series_cv' | 'group_cv' | 'holdout';
  cv_folds: number;
  test_size: number;
  random_state: number;
  shuffle: boolean;
  group_column?: string;
  time_column?: string;
  gap?: number;
  max_train_size?: number;
}

export interface ModelLeaderboardEntry {
  rank: number;
  model_id: string;
  algorithm: string;
  hyperparameters: Record<string, any>;
  cv_scores: Record<string, number[]>;
  mean_score: number;
  std_score: number;
  training_time_seconds: number;
  prediction_time_ms: number;
  model_size_mb: number;
  feature_importance?: Record<string, number>;
  status: 'completed' | 'running' | 'failed' | 'pruned';
  error_message?: string;
}

export interface DatasetProfile {
  id: string;
  name: string;
  rows: number;
  columns: number;
  memory_mb: number;
  column_profiles: ColumnProfile[];
  missing_values_pct: number;
  duplicate_rows_pct: number;
  class_balance?: Record<string, number>;
  correlations: CorrelationPair[];
  target_analysis?: TargetAnalysis;
  recommended_task_type: AutoMLTaskType;
  recommended_metric: AutoMLMetric;
  data_quality_score: number;
  warnings: string[];
}

export interface AutoMLDatasetSummary {
  id: string;
  name: string;
  description?: string;
  rows: number;
  columns: number;
  memory_mb: number;
  column_names: string[];
  data_quality_score?: number;
  missing_values_pct?: number;
  duplicate_rows_pct?: number;
}

export interface ColumnProfile {
  name: string;
  dtype: 'numeric' | 'categorical' | 'datetime' | 'text' | 'boolean' | 'mixed';
  missing_pct: number;
  unique_count: number;
  unique_pct: number;
  cardinality: 'low' | 'medium' | 'high' | 'very_high';
  statistics?: NumericStatistics | CategoricalStatistics | DatetimeStatistics;
  outliers_pct?: number;
  skewness?: number;
  kurtosis?: number;
  recommended_encoding?: string;
  is_target?: boolean;
  is_id?: boolean;
  is_leakage?: boolean;
}

export interface NumericStatistics {
  mean: number;
  std: number;
  min: number;
  max: number;
  median: number;
  q25: number;
  q75: number;
  iqr: number;
}

export interface CategoricalStatistics {
  top_values: Array<{ value: string; count: number; percentage: number }>;
  entropy: number;
}

export interface DatetimeStatistics {
  min: string;
  max: string;
  range_days: number;
  frequency?: string;
  has_gaps: boolean;
}

export interface CorrelationPair {
  column1: string;
  column2: string;
  correlation: number;
  p_value: number;
  type: 'pearson' | 'spearman' | 'kendall' | 'cramers_v';
}

export interface TargetAnalysis {
  type: 'binary' | 'multiclass' | 'regression' | 'multilabel';
  class_distribution?: Record<string, number>;
  imbalance_ratio?: number;
  target_statistics?: NumericStatistics;
  recommended_metric: AutoMLMetric;
  baseline_score: number;
}

export interface FeatureImportanceResult {
  features: FeatureImportance[];
  method: 'permutation' | 'shap' | 'builtin' | 'gain' | 'split';
  aggregation: 'mean' | 'median' | 'max';
}

export interface FeatureImportance {
  feature: string;
  importance: number;
  std?: number;
  rank: number;
  category: 'original' | 'engineered' | 'interaction' | 'polynomial' | 'datetime' | 'text';
}

export interface ModelExplanation {
  model_id: string;
  global_explanation: FeatureImportanceResult;
  local_explanations: LocalExplanation[];
  shap_values?: number[][];
  interaction_effects?: InteractionEffect[];
  partial_dependence?: PartialDependence[];
  ice_curves?: ICECurve[];
}

export interface LocalExplanation {
  instance_id: string;
  prediction: number;
  features: Array<{ feature: string; value: any; contribution: number }>;
  base_value: number;
}

export interface InteractionEffect {
  feature1: string;
  feature2: string;
  interaction_strength: number;
  type: 'synergistic' | 'antagonistic' | 'independent';
}

export interface PartialDependence {
  feature: string;
  values: number[];
  predictions: number[];
  std?: number[];
}

export interface ICECurve {
  feature: string;
  instance_indices: number[];
  values: number[][];
  predictions: number[][];
}

export interface AutoMLPredictionRequest {
  organization_id?: string;
  experiment_id: string;
  model_id?: string;
  data: Record<string, any>[];
  return_probabilities: boolean;
  return_explanations: boolean;
  explanation_method?: 'shap' | 'lime' | 'integrated_gradients';
}

export interface AutoMLPredictionResponse {
  predictions: AutoMLPrediction[];
  model_id: string;
  model_version: string;
  latency_ms: number;
}

export interface AutoMLPrediction {
  index: number;
  prediction: any;
  probability?: Record<string, number>;
  confidence?: number;
  explanation?: LocalExplanation;
}

export interface CreateExperimentRequest {
  name: string;
  description?: string;
  task_type: AutoMLTaskType;
  target_column: string;
  dataset_id: string;
  dataset_version?: string;
  metric?: AutoMLMetric;
  optimization_direction?: 'maximize' | 'minimize';
  time_budget_seconds?: number;
  max_models?: number;
  max_ensemble_size?: number;
  cv_folds?: number;
  feature_engineering_config?: Partial<FeatureEngineeringConfig>;
  hpo_config?: Partial<HPOConfig>;
  ensemble_config?: Partial<EnsembleConfig>;
  validation_config?: Partial<ValidationConfig>;
}

@Injectable()
export class AutoMLService {
  private readonly logger = new Logger(AutoMLService.name);
  private activeExperiments: Map<string, NodeJS.Timeout> = new Map();

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly llmService: LLMService,
    private readonly embeddingService: EmbeddingService,
    private readonly ragService: RAGService,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  // ============================================================
  // Dataset Profiling
  // ============================================================

  async profileDataset(
    organizationId: string,
    datasetId: string,
    targetColumn?: string,
  ): Promise<DatasetProfile> {
    // Fetch dataset metadata and sample data
    const dataset = await this.getDataset(organizationId, datasetId);
    const sampleData = await this.getSampleData(organizationId, datasetId, 10000);
    if (sampleData.length === 0) {
      throw new BadRequestException('The selected dataset has no stored sample rows to profile');
    }

    // Analyze columns
    const columnProfiles = await this.analyzeColumns(sampleData, targetColumn);

    // Detect correlations
    const correlations = this.detectCorrelations(sampleData, columnProfiles);

    // Analyze target if provided
    let targetAnalysis: TargetAnalysis | undefined;
    if (targetColumn) {
      targetAnalysis = this.analyzeTarget(sampleData, targetColumn, columnProfiles);
    }

    // Determine recommended task type and metric
    const { taskType, metric } = this.recommendTaskAndMetric(
      columnProfiles,
      targetColumn,
      targetAnalysis,
    );

    // Calculate data quality score
    const dataQualityScore = this.calculateDataQualityScore(columnProfiles, sampleData.length);

    // Generate warnings
    const warnings = this.generateWarnings(columnProfiles, correlations, targetAnalysis);

    return {
      id: datasetId,
      name: dataset.name,
      rows: dataset.row_count,
      columns: dataset.column_count,
      memory_mb: dataset.size_bytes / (1024 * 1024),
      column_profiles: columnProfiles,
      missing_values_pct: columnProfiles.reduce((sum, c) => sum + c.missing_pct, 0) / columnProfiles.length,
      duplicate_rows_pct: this.calculateDuplicatePct(sampleData),
      correlations,
      target_analysis: targetAnalysis,
      recommended_task_type: taskType,
      recommended_metric: metric,
      data_quality_score: dataQualityScore,
      warnings,
    };
  }

  private async analyzeColumns(
    sampleData: Record<string, any>[],
    targetColumn?: string,
  ): Promise<ColumnProfile[]> {
    if (sampleData.length === 0) return [];

    const columns = Object.keys(sampleData[0]);
    const profiles: ColumnProfile[] = [];

    for (const col of columns) {
      const values = sampleData.map(row => row[col]).filter(v => v !== null && v !== undefined);
      const missingPct = (sampleData.length - values.length) / sampleData.length * 100;
      const uniqueCount = new Set(values).size;
      const uniquePct = uniqueCount / values.length * 100;

      // Determine dtype
      const dtype = this.inferDtype(values);

      let statistics: any;
      let outliersPct: number | undefined;
      let skewness: number | undefined;
      let kurtosis: number | undefined;
      let recommendedEncoding: string | undefined;

      if (dtype === 'numeric') {
        const nums = values.map(v => Number(v)).filter(v => !isNaN(v));
        statistics = this.calculateNumericStats(nums);
        outliersPct = this.detectOutliers(nums).length / nums.length * 100;
        skewness = this.calculateSkewness(nums);
        kurtosis = this.calculateKurtosis(nums);
      } else if (dtype === 'categorical') {
        statistics = this.calculateCategoricalStats(values);
        recommendedEncoding = uniquePct > 50 ? 'target' : uniqueCount > 20 ? 'frequency' : 'onehot';
      } else if (dtype === 'datetime') {
        statistics = this.calculateDatetimeStats(values);
      }

      // Check if ID column
      const isId = uniquePct > 99 && (col.toLowerCase().includes('id') || col.toLowerCase().includes('key'));

      // Check if target
      const isTarget = col === targetColumn;

      // Check for leakage (high correlation with target if target is numeric)
      let isLeakage = false;
      if (targetColumn && dtype === 'numeric' && !isTarget && !isId) {
        // Would check correlation with target
      }

      profiles.push({
        name: col,
        dtype,
        missing_pct: missingPct,
        unique_count: uniqueCount,
        unique_pct: uniquePct,
        cardinality: this.getCardinality(uniquePct),
        statistics,
        outliers_pct: outliersPct,
        skewness,
        kurtosis,
        recommended_encoding: recommendedEncoding,
        is_target: isTarget,
        is_id: isId,
        is_leakage: isLeakage,
      });
    }

    return profiles;
  }

  private inferDtype(values: any[]): ColumnProfile['dtype'] {
    if (values.length === 0) return 'mixed';

    const sample = values.slice(0, 100);
    let numericCount = 0;
    let datetimeCount = 0;
    let booleanCount = 0;

    for (const v of sample) {
      if (typeof v === 'number' || (!isNaN(Number(v)) && typeof v === 'string' && v.trim() !== '')) {
        numericCount++;
      } else if (this.isDatetime(v)) {
        datetimeCount++;
      } else if (typeof v === 'boolean' || v === 'true' || v === 'false' || v === '1' || v === '0') {
        booleanCount++;
      }
    }

    const total = sample.length;
    if (numericCount / total > 0.8) return 'numeric';
    if (datetimeCount / total > 0.8) return 'datetime';
    if (booleanCount / total > 0.8) return 'boolean';
    if (new Set(sample).size / total < 0.05) return 'categorical';
    if (sample.some(v => typeof v === 'string' && v.length > 50)) return 'text';
    return 'categorical';
  }

  private isDatetime(value: any): boolean {
    if (value instanceof Date) return true;
    if (typeof value !== 'string') return false;
    const date = new Date(value);
    return !isNaN(date.getTime()) && /^\d{4}-\d{2}-\d{2}/.test(value);
  }

  private calculateNumericStats(nums: number[]): NumericStatistics {
    const sorted = [...nums].sort((a, b) => a - b);
    const n = sorted.length;
    const mean = nums.reduce((a, b) => a + b, 0) / n;
    const std = Math.sqrt(nums.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / n);
    return {
      mean,
      std,
      min: sorted[0],
      max: sorted[n - 1],
      median: sorted[Math.floor(n / 2)],
      q25: sorted[Math.floor(n * 0.25)],
      q75: sorted[Math.floor(n * 0.75)],
      iqr: sorted[Math.floor(n * 0.75)] - sorted[Math.floor(n * 0.25)],
    };
  }

  private calculateCategoricalStats(values: any[]): CategoricalStatistics {
    const counts = new Map<string, number>();
    for (const v of values) {
      const key = String(v);
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    const sorted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([value, count]) => ({
        value,
        count,
        percentage: count / values.length * 100,
      }));

    // Calculate entropy
    let entropy = 0;
    for (const count of counts.values()) {
      const p = count / values.length;
      entropy -= p * Math.log2(p);
    }

    return { top_values: sorted, entropy };
  }

  private calculateDatetimeStats(values: any[]): DatetimeStatistics {
    const dates = values.map(v => new Date(v)).filter(d => !isNaN(d.getTime()));
    const times = dates.map(d => d.getTime()).sort((a, b) => a - b);
    return {
      min: new Date(times[0]).toISOString(),
      max: new Date(times[times.length - 1]).toISOString(),
      range_days: (times[times.length - 1] - times[0]) / (1000 * 60 * 60 * 24),
      has_gaps: true, // Would detect gaps
    };
  }

  private detectOutliers(nums: number[]): number[] {
    const sorted = [...nums].sort((a, b) => a - b);
    const q1 = sorted[Math.floor(sorted.length * 0.25)];
    const q3 = sorted[Math.floor(sorted.length * 0.75)];
    const iqr = q3 - q1;
    const lower = q1 - 1.5 * iqr;
    const upper = q3 + 1.5 * iqr;
    return nums.filter(v => v < lower || v > upper);
  }

  private calculateSkewness(nums: number[]): number {
    const n = nums.length;
    const mean = nums.reduce((a, b) => a + b, 0) / n;
    const std = Math.sqrt(nums.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / n);
    if (std === 0) return 0;
    return nums.reduce((sum, v) => sum + Math.pow((v - mean) / std, 3), 0) / n;
  }

  private calculateKurtosis(nums: number[]): number {
    const n = nums.length;
    const mean = nums.reduce((a, b) => a + b, 0) / n;
    const std = Math.sqrt(nums.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / n);
    if (std === 0) return 0;
    return nums.reduce((sum, v) => sum + Math.pow((v - mean) / std, 4), 0) / n - 3;
  }

  private getCardinality(uniquePct: number): ColumnProfile['cardinality'] {
    if (uniquePct < 1) return 'low';
    if (uniquePct < 10) return 'medium';
    if (uniquePct < 50) return 'high';
    return 'very_high';
  }

  private detectCorrelations(
    sampleData: Record<string, any>[],
    columnProfiles: ColumnProfile[],
  ): CorrelationPair[] {
    const correlations: CorrelationPair[] = [];
    const numericColumns = columnProfiles
      .filter(c => c.dtype === 'numeric' && !c.is_id && !c.is_target)
      .map(c => c.name);

    for (let i = 0; i < numericColumns.length; i++) {
      for (let j = i + 1; j < numericColumns.length; j++) {
        const col1 = numericColumns[i];
        const col2 = numericColumns[j];

        const vals1 = sampleData.map(r => Number(r[col1])).filter(v => !isNaN(v));
        const vals2 = sampleData.map(r => Number(r[col2])).filter(v => !isNaN(v));

        if (vals1.length > 10 && vals2.length > 10) {
          const corr = this.pearsonCorrelation(vals1, vals2);
          if (Math.abs(corr) > 0.5) {
            correlations.push({
              column1: col1,
              column2: col2,
              correlation: corr,
              p_value: 0.001, // Simplified
              type: 'pearson',
            });
          }
        }
      }
    }

    return correlations.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
  }

  private pearsonCorrelation(x: number[], y: number[]): number {
    const n = Math.min(x.length, y.length);
    const sumX = x.slice(0, n).reduce((a, b) => a + b, 0);
    const sumY = y.slice(0, n).reduce((a, b) => a + b, 0);
    const sumXY = x.slice(0, n).reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.slice(0, n).reduce((sum, xi) => sum + xi * xi, 0);
    const sumYY = y.slice(0, n).reduce((sum, yi) => sum + yi * yi, 0);

    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumXX - sumX * sumX) * (n * sumYY - sumY * sumY));
    return denominator === 0 ? 0 : numerator / denominator;
  }

  private analyzeTarget(
    sampleData: Record<string, any>[],
    targetColumn: string,
    columnProfiles: ColumnProfile[],
  ): TargetAnalysis {
    const targetProfile = columnProfiles.find(c => c.name === targetColumn);
    const values = sampleData.map(r => r[targetColumn]).filter(v => v !== null && v !== undefined);

    if (targetProfile?.dtype === 'numeric') {
      const nums = values.map(v => Number(v)).filter(v => !isNaN(v));
      const stats = this.calculateNumericStats(nums);
      return {
        type: 'regression',
        target_statistics: stats,
        recommended_metric: AutoMLMetric.RMSE,
        baseline_score: stats.std, // Baseline: predict mean
      };
    } else {
      const counts = new Map<string, number>();
      for (const v of values) {
        const key = String(v);
        counts.set(key, (counts.get(key) || 0) + 1);
      }

      const classDistribution = Object.fromEntries(counts);
      const maxClass = Math.max(...counts.values());
      const minClass = Math.min(...counts.values());
      const imbalanceRatio = maxClass / minClass;

      return {
        type: counts.size === 2 ? 'binary' : 'multiclass',
        class_distribution: classDistribution,
        imbalance_ratio: imbalanceRatio,
        recommended_metric: counts.size === 2 ? AutoMLMetric.ROC_AUC : AutoMLMetric.F1_SCORE,
        baseline_score: maxClass / values.length, // Baseline: predict majority class
      };
    }
  }

  private recommendTaskAndMetric(
    columnProfiles: ColumnProfile[],
    targetColumn?: string,
    targetAnalysis?: TargetAnalysis,
  ): { taskType: AutoMLTaskType; metric: AutoMLMetric } {
    if (!targetColumn) {
      return { taskType: AutoMLTaskType.CLASSIFICATION, metric: AutoMLMetric.F1_SCORE };
    }

    if (targetAnalysis) {
      if (targetAnalysis.type === 'regression') {
        return { taskType: AutoMLTaskType.REGRESSION, metric: AutoMLMetric.RMSE };
      } else if (targetAnalysis.type === 'binary') {
        return { taskType: AutoMLTaskType.CLASSIFICATION, metric: AutoMLMetric.ROC_AUC };
      } else {
        return { taskType: AutoMLTaskType.CLASSIFICATION, metric: AutoMLMetric.F1_SCORE };
      }
    }

    const targetProfile = columnProfiles.find(c => c.name === targetColumn);
    if (targetProfile?.dtype === 'numeric') {
      return { taskType: AutoMLTaskType.REGRESSION, metric: AutoMLMetric.RMSE };
    }
    return { taskType: AutoMLTaskType.CLASSIFICATION, metric: AutoMLMetric.F1_SCORE };
  }

  private calculateDataQualityScore(
    columnProfiles: ColumnProfile[],
    rowCount: number,
  ): number {
    let score = 100;

    // Penalize missing values
    const avgMissing = columnProfiles.reduce((sum, c) => sum + c.missing_pct, 0) / columnProfiles.length;
    score -= Math.min(avgMissing * 2, 30);

    // Penalize high cardinality categorical (potential IDs)
    const highCardCols = columnProfiles.filter(c => c.cardinality === 'very_high' && c.dtype === 'categorical');
    score -= highCardCols.length * 5;

    // Penalize low row count
    if (rowCount < 100) score -= 20;
    else if (rowCount < 1000) score -= 10;

    // Penalize constant columns
    const constantCols = columnProfiles.filter(c => c.unique_count <= 1);
    score -= constantCols.length * 10;

    return Math.max(0, Math.min(100, score));
  }

  private generateWarnings(
    columnProfiles: ColumnProfile[],
    correlations: CorrelationPair[],
    targetAnalysis?: TargetAnalysis,
  ): string[] {
    const warnings: string[] = [];

    // High missing values
    const highMissing = columnProfiles.filter(c => c.missing_pct > 50);
    if (highMissing.length > 0) {
      warnings.push(`${highMissing.length} columns have >50% missing values`);
    }

    // High cardinality
    const highCard = columnProfiles.filter(c => c.cardinality === 'very_high');
    if (highCard.length > 0) {
      warnings.push(`${highCard.length} columns have very high cardinality (potential ID columns)`);
    }

    // Multicollinearity
    const highCorr = correlations.filter(c => Math.abs(c.correlation) > 0.9);
    if (highCorr.length > 0) {
      warnings.push(`${highCorr.length} pairs of highly correlated features (|r| > 0.9)`);
    }

    // Class imbalance
    if (targetAnalysis?.imbalance_ratio && targetAnalysis.imbalance_ratio > 10) {
      warnings.push(`Severe class imbalance detected (ratio: ${targetAnalysis.imbalance_ratio.toFixed(1)}:1)`);
    }

    // Constant columns
    const constant = columnProfiles.filter(c => c.unique_count <= 1);
    if (constant.length > 0) {
      warnings.push(`${constant.length} constant columns detected`);
    }

    // Target leakage candidates
    const leakage = columnProfiles.filter(c => c.is_leakage);
    if (leakage.length > 0) {
      warnings.push(`${leakage.length} potential target leakage columns detected`);
    }

    return warnings;
  }

  private calculateDuplicatePct(sampleData: Record<string, any>[]): number {
    if (sampleData.length === 0) return 0;
    const uniqueRows = new Set(sampleData.map((row) => JSON.stringify(row))).size;
    return ((sampleData.length - uniqueRows) / sampleData.length) * 100;
  }

  async listDatasets(
    organizationId: string,
    page = 1,
    limit = 50,
  ): Promise<{ items: AutoMLDatasetSummary[]; total: number }> {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
    const offset = (safePage - 1) * safeLimit;
    const [items, countRows] = await Promise.all([
      this.ds.query(
        `SELECT id, name, description, row_count, columns, size_bytes, quality_metrics
         FROM bi_datasets
         WHERE organization_id = $1 AND status <> 'archived'
         ORDER BY created_at DESC
         LIMIT $2 OFFSET $3`,
        [organizationId, safeLimit, offset],
      ),
      this.ds.query(
        `SELECT COUNT(*)::int AS total FROM bi_datasets
         WHERE organization_id = $1 AND status <> 'archived'`,
        [organizationId],
      ),
    ]);

    return {
      items: items.map((dataset: any) => {
        const columns = Array.isArray(dataset.columns) ? dataset.columns : [];
        const quality = dataset.quality_metrics || {};
        const qualityValues = [
          quality.completeness,
          quality.uniqueness,
          quality.validity,
          quality.consistency,
          quality.timeliness,
          quality.accuracy,
        ].filter((value) => Number.isFinite(Number(value)));
        return {
          id: dataset.id,
          name: dataset.name,
          description: dataset.description || undefined,
          rows: Number(dataset.row_count) || 0,
          columns: columns.length,
          column_names: columns.map((column: any) => column.name).filter(Boolean),
          memory_mb: (Number(dataset.size_bytes) || 0) / (1024 * 1024),
          data_quality_score: qualityValues.length
            ? qualityValues.reduce((sum, value) => sum + Number(value), 0) / qualityValues.length
            : undefined,
          missing_values_pct: Number.isFinite(Number(quality.completeness))
            ? 100 - Number(quality.completeness)
            : undefined,
          duplicate_rows_pct: Number.isFinite(Number(quality.uniqueness))
            ? 100 - Number(quality.uniqueness)
            : undefined,
        };
      }),
      total: Number(countRows[0]?.total) || 0,
    };
  }

  // ============================================================
  // Experiment Management
  // ============================================================

  async createExperiment(
    organizationId: string,
    userId: string,
    request: CreateExperimentRequest,
  ): Promise<AutoMLExperiment> {
    const experiment: AutoMLExperiment = {
      id: `exp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      organization_id: organizationId,
      name: request.name,
      description: request.description || '',
      task_type: request.task_type,
      target_column: request.target_column,
      dataset_id: request.dataset_id,
      dataset_version: request.dataset_version || 'latest',
      metric: request.metric || AutoMLMetric.F1_SCORE,
      optimization_direction: request.optimization_direction || 'maximize',
      time_budget_seconds: request.time_budget_seconds || 3600,
      max_models: request.max_models || 50,
      max_ensemble_size: request.max_ensemble_size || 5,
      cv_folds: request.cv_folds || 5,
      stratify: true,
      excluded_algorithms: [],
      included_algorithms: [],
      feature_engineering_config: this.getDefaultFeatureEngineeringConfig(request.task_type),
      hpo_config: this.getDefaultHPOConfig(),
      ensemble_config: this.getDefaultEnsembleConfig(),
      validation_config: this.getDefaultValidationConfig(),
      status: AutoMLStatus.PENDING,
      progress: 0,
      current_step: 'initialized',
      leaderboard: [],
      created_by: userId,
      created_at: new Date(),
    };

    // Save to database
    await this.saveExperiment(experiment);

    await this.auditService.log({
      organization_id: organizationId,
      actor_id: userId,
      action: 'automl.experiment.create',
      resource_type: 'automl_experiment',
      resource_id: experiment.id,
      metadata: { name: experiment.name, task_type: experiment.task_type },
    });

    return experiment;
  }

  async startExperiment(organizationId: string, experimentId: string, userId: string): Promise<AutoMLExperiment> {
    const experiment = await this.getExperiment(organizationId, experimentId);
    if (experiment.status !== AutoMLStatus.PENDING) {
      throw new BadRequestException('Experiment already started or completed');
    }
    throw new ServiceUnavailableException('AutoML training is unavailable because no model-training runtime is configured.');
  }

  private async runExperiment(experiment: AutoMLExperiment, userId: string): Promise<void> {
    try {
      // Step 1: Preprocessing
      await this.updateExperimentProgress(experiment.id, AutoMLStatus.PREPROCESSING, 5, 'Loading and preprocessing data');
      const { trainData, testData, preprocessor } = await this.preprocessData(experiment);

      // Step 2: Feature Engineering
      await this.updateExperimentProgress(experiment.id, AutoMLStatus.FEATURE_ENGINEERING, 15, 'Engineering features');
      const { features, featureNames } = await this.engineerFeatures(trainData, experiment);

      // Step 3: Model Search
      await this.updateExperimentProgress(experiment.id, AutoMLStatus.MODEL_SEARCH, 30, 'Searching model space');
      const candidates = await this.searchModels(experiment, features, featureNames);

      // Step 4: Hyperparameter Optimization
      await this.updateExperimentProgress(experiment.id, AutoMLStatus.HYPERPARAMETER_TUNING, 55, 'Optimizing hyperparameters');
      const optimized = await this.optimizeHyperparameters(experiment, candidates, features);

      // Step 5: Ensemble Building
      await this.updateExperimentProgress(experiment.id, AutoMLStatus.ENSEMBLE_BUILDING, 75, 'Building ensembles');
      const ensembles = await this.buildEnsembles(experiment, optimized, features);

      // Step 6: Validation
      await this.updateExperimentProgress(experiment.id, AutoMLStatus.VALIDATION, 90, 'Final validation');
      const finalLeaderboard = await this.validateModels(experiment, ensembles, testData, preprocessor);

      // Complete
      experiment.status = AutoMLStatus.COMPLETED;
      experiment.progress = 100;
      experiment.current_step = 'completed';
      experiment.leaderboard = finalLeaderboard;
      experiment.best_model_id = finalLeaderboard[0]?.model_id;
      experiment.best_score = finalLeaderboard[0]?.mean_score;
      experiment.completed_at = new Date();
      await this.saveExperiment(experiment);

      // Notify
      await this.notificationService.sendNotification({
        organization_id: experiment.organization_id,
        user_ids: [userId],
        type: 'automl_experiment_completed',
        title: `AutoML Experiment Completed: ${experiment.name}`,
        message: `Best score: ${experiment.best_score?.toFixed(4)} using ${experiment.best_model_id}`,
        priority: 'normal',
        channels: ['in_app', 'email'],
      });

      await this.auditService.log({
        organization_id: experiment.organization_id,
        actor_id: userId,
        action: 'automl.experiment.complete',
        resource_type: 'automl_experiment',
        resource_id: experiment.id,
        metadata: { best_model: experiment.best_model_id, best_score: experiment.best_score },
      });
    } catch (error) {
      experiment.status = AutoMLStatus.FAILED;
      experiment.error_message = error.message;
      experiment.completed_at = new Date();
      await this.saveExperiment(experiment);
      throw error;
    }
  }

  private async preprocessData(experiment: AutoMLExperiment): Promise<{
    trainData: Record<string, any>[];
    testData: Record<string, any>[];
    preprocessor: any;
  }> {
    // Load full dataset
    const data = await this.getFullDataset(experiment.organization_id, experiment.dataset_id);

    // Split
    const splitIdx = Math.floor(data.length * (1 - experiment.validation_config.test_size));
    const trainData = data.slice(0, splitIdx);
    const testData = data.slice(splitIdx);

    // Build preprocessor based on config
    const preprocessor = this.buildPreprocessor(experiment.feature_engineering_config);

    return { trainData, testData, preprocessor };
  }

  private buildPreprocessor(config: FeatureEngineeringConfig): any {
    // Would return a fitted preprocessor pipeline
    return {
      config,
      fit: (data: Record<string, any>[]) => { /* fit logic */ },
      transform: (data: Record<string, any>[]) => { /* transform logic */ return data; },
    };
  }

  private async engineerFeatures(
    trainData: Record<string, any>[],
    experiment: AutoMLExperiment,
  ): Promise<{ features: number[][]; featureNames: string[] }> {
    const config = experiment.feature_engineering_config;
    if (!config.enabled) {
      // Basic encoding only
      return this.basicEncode(trainData, experiment.target_column);
    }

    // Apply feature engineering pipeline
    // This is simplified - in production would use a proper FE library
    let features = trainData;
    const featureNames: string[] = [];

    // Handle missing values
    features = this.handleMissingValues(features, config.handle_missing);

    // Encode categorical
    features = this.encodeCategorical(features, config.encode_categorical);

    // Scale numeric
    features = this.scaleNumeric(features, config.scale_numeric);

    // Generate polynomial features
    if (config.generate_polynomial) {
      features = this.generatePolynomialFeatures(features, config.polynomial_degree);
    }

    // Generate interactions
    if (config.generate_interactions) {
      features = this.generateInteractionFeatures(features, config.max_interactions);
    }

    // Datetime features
    if (config.datetime_features) {
      features = this.extractDatetimeFeatures(features);
    }

    // Text features
    if (config.text_features) {
      features = this.extractTextFeatures(features, config.text_max_features);
    }

    // Feature selection
    if (config.feature_selection !== 'none') {
      features = this.selectFeatures(features, config.feature_selection, config.feature_selection_threshold);
    }

    // Custom transformers
    for (const transformer of config.custom_transformers) {
      features = this.applyCustomTransformer(features, transformer);
    }

    // Convert to numeric matrix
    return this.toNumericMatrix(features, experiment.target_column);
  }

  private basicEncode(
    data: Record<string, any>[],
    targetColumn: string,
  ): { features: number[][]; featureNames: string[] } {
    // Simple one-hot encoding for categorical, pass-through for numeric
    const featureNames: string[] = [];
    const features: number[][] = [];

    // Determine column types from first row
    const sample = data[0];
    const columns = Object.keys(sample).filter(c => c !== targetColumn);

    for (const row of data) {
      const featureRow: number[] = [];
      for (const col of columns) {
        const val = row[col];
        if (typeof val === 'number') {
          featureRow.push(val);
          if (!featureNames.includes(col)) featureNames.push(col);
        } else if (typeof val === 'string') {
          // Simple hash encoding for demo
          const hash = this.simpleHash(val) / 1000000;
          featureRow.push(hash);
          if (!featureNames.includes(col)) featureNames.push(col);
        }
      }
      features.push(featureRow);
    }

    return { features, featureNames };
  }

  private simpleHash(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  private handleMissingValues(data: Record<string, any>[], strategy: string): Record<string, any>[] {
    // Simplified - would compute statistics per column
    return data.map(row => {
      const newRow = { ...row };
      for (const [key, value] of Object.entries(row)) {
        if (value === null || value === undefined || value === '') {
          switch (strategy) {
            case 'impute_mean':
            case 'impute_median':
              newRow[key] = 0; // Would use actual mean/median
              break;
            case 'impute_mode':
              newRow[key] = 'unknown';
              break;
            case 'flag':
              newRow[`${key}_was_missing`] = true;
              newRow[key] = 0;
              break;
            case 'drop':
              // Handled at row level
              break;
          }
        }
      }
      return newRow;
    });
  }

  private encodeCategorical(data: Record<string, any>[], method: string): Record<string, any>[] {
    // Simplified - would use proper encoders
    return data;
  }

  private scaleNumeric(data: Record<string, any>[], method: string): Record<string, any>[] {
    return data;
  }

  private generatePolynomialFeatures(data: Record<string, any>[], degree: number): Record<string, any>[] {
    return data;
  }

  private generateInteractionFeatures(data: Record<string, any>[], maxInteractions: number): Record<string, any>[] {
    return data;
  }

  private extractDatetimeFeatures(data: Record<string, any>[]): Record<string, any>[] {
    return data.map(row => {
      const newRow = { ...row };
      for (const [key, value] of Object.entries(row)) {
        if (value instanceof Date || (typeof value === 'string' && this.isDatetime(value))) {
          const date = new Date(value);
          newRow[`${key}_year`] = date.getFullYear();
          newRow[`${key}_month`] = date.getMonth() + 1;
          newRow[`${key}_day`] = date.getDate();
          newRow[`${key}_dayofweek`] = date.getDay();
          newRow[`${key}_quarter`] = Math.floor(date.getMonth() / 3) + 1;
          newRow[`${key}_is_weekend`] = date.getDay() === 0 || date.getDay() === 6 ? 1 : 0;
        }
      }
      return newRow;
    });
  }

  private extractTextFeatures(data: Record<string, any>[], maxFeatures: number): Record<string, any>[] {
    return data;
  }

  private selectFeatures(
    data: Record<string, any>[],
    method: string,
    threshold: number,
  ): Record<string, any>[] {
    return data;
  }

  private applyCustomTransformer(data: Record<string, any>[], transformer: CustomTransformer): Record<string, any>[] {
    // Would execute custom code safely
    return data;
  }

  private toNumericMatrix(
    data: Record<string, any>[],
    targetColumn: string,
  ): { features: number[][]; featureNames: string[] } {
    const columns = Object.keys(data[0]).filter(c => c !== targetColumn);
    const features = data.map(row => columns.map(col => Number(row[col]) || 0));
    return { features, featureNames: columns };
  }

  private async searchModels(
    experiment: AutoMLExperiment,
    features: number[][],
    featureNames: string[],
  ): Promise<Array<{ algorithm: string; model: any; score: number }>> {
    // Define algorithms to try based on task type
    const algorithms = this.getAlgorithmsForTask(experiment.task_type);

    const candidates: Array<{ algorithm: string; model: any; score: number }> = [];

    for (const algo of algorithms) {
      if (experiment.excluded_algorithms.includes(algo)) continue;
      if (experiment.included_algorithms.length > 0 && !experiment.included_algorithms.includes(algo)) continue;

      try {
        // Train base model with default params
        const model = await this.trainBaseModel(algo, features, experiment);
        const score = await this.crossValidate(model, features, experiment);

        candidates.push({ algorithm: algo, model, score });

        // Update leaderboard
        experiment.leaderboard.push({
          rank: 0,
          model_id: `model_${algo}_${Date.now()}`,
          algorithm: algo,
          hyperparameters: this.getDefaultParams(algo),
          cv_scores: { [experiment.metric]: [score] },
          mean_score: score,
          std_score: 0,
          training_time_seconds: 1,
          prediction_time_ms: 10,
          model_size_mb: 1,
          status: 'completed',
        });

        // Sort leaderboard
        experiment.leaderboard.sort((a, b) =>
          experiment.optimization_direction === 'maximize'
            ? b.mean_score - a.mean_score
            : a.mean_score - b.mean_score
        );
        experiment.leaderboard.forEach((e, i) => e.rank = i + 1);

        await this.saveExperiment(experiment);
      } catch (error) {
        this.logger.warn(`Algorithm ${algo} failed: ${error.message}`);
        experiment.leaderboard.push({
          rank: 0,
          model_id: `model_${algo}_failed`,
          algorithm: algo,
          hyperparameters: {},
          cv_scores: {},
          mean_score: 0,
          std_score: 0,
          training_time_seconds: 0,
          prediction_time_ms: 0,
          model_size_mb: 0,
          status: 'failed',
          error_message: error.message,
        });
      }
    }

    return candidates.sort((a, b) =>
      experiment.optimization_direction === 'maximize' ? b.score - a.score : a.score - b.score
    );
  }

  private getAlgorithmsForTask(taskType: AutoMLTaskType): string[] {
    switch (taskType) {
      case AutoMLTaskType.CLASSIFICATION:
        return [
          'logistic_regression',
          'random_forest',
          'xgboost',
          'lightgbm',
          'catboost',
          'gradient_boosting',
          'svm',
          'knn',
          'naive_bayes',
          'neural_network',
          'decision_tree',
          'extra_trees',
        ];
      case AutoMLTaskType.REGRESSION:
        return [
          'linear_regression',
          'ridge',
          'lasso',
          'elastic_net',
          'random_forest',
          'xgboost',
          'lightgbm',
          'catboost',
          'gradient_boosting',
          'svm',
          'knn',
          'neural_network',
          'decision_tree',
          'extra_trees',
          'bayesian_ridge',
        ];
      case AutoMLTaskType.TIME_SERIES:
        return [
          'prophet',
          'arima',
          'sarima',
          'ets',
          'theta',
          'lstm',
          'transformer',
          'xgboost_forecast',
          'lightgbm_forecast',
        ];
      case AutoMLTaskType.CLUSTERING:
        return [
          'kmeans',
          'dbscan',
          'hierarchical',
          'gaussian_mixture',
          'spectral',
          'affinity_propagation',
          'mean_shift',
        ];
      case AutoMLTaskType.ANOMALY_DETECTION:
        return [
          'isolation_forest',
          'local_outlier_factor',
          'one_class_svm',
          'elliptic_envelope',
          'autoencoder',
          'pca_anomaly',
        ];
      default:
        return ['random_forest', 'xgboost', 'lightgbm'];
    }
  }

  private getDefaultParams(algorithm: string): Record<string, any> {
    const defaults: Record<string, Record<string, any>> = {
      'random_forest': { n_estimators: 100, max_depth: 10, min_samples_split: 5 },
      'xgboost': { n_estimators: 100, max_depth: 6, learning_rate: 0.1, subsample: 0.8 },
      'lightgbm': { n_estimators: 100, max_depth: 6, learning_rate: 0.1, subsample: 0.8 },
      'catboost': { iterations: 100, depth: 6, learning_rate: 0.1 },
      'gradient_boosting': { n_estimators: 100, max_depth: 5, learning_rate: 0.1 },
      'logistic_regression': { C: 1.0, penalty: 'l2', solver: 'lbfgs' },
      'linear_regression': {},
      'ridge': { alpha: 1.0 },
      'lasso': { alpha: 0.1 },
      'svm': { C: 1.0, kernel: 'rbf' },
      'knn': { n_neighbors: 5 },
      'neural_network': { hidden_layer_sizes: [100, 50], max_iter: 200 },
      'isolation_forest': { n_estimators: 100, contamination: 0.1 },
      'kmeans': { n_clusters: 5 },
    };
    return defaults[algorithm] || {};
  }

  private async trainBaseModel(
    algorithm: string,
    features: number[][],
    experiment: AutoMLExperiment,
  ): Promise<any> {
    throw new ServiceUnavailableException(`AutoML training requires a configured model execution adapter for '${algorithm}'`);
  }

  private async crossValidate(
    model: any,
    features: number[][],
    experiment: AutoMLExperiment,
  ): Promise<number> {
    throw new ServiceUnavailableException('AutoML cross-validation requires a configured model execution adapter');
  }

  private async optimizeHyperparameters(
    experiment: AutoMLExperiment,
    candidates: Array<{ algorithm: string; model: any; score: number }>,
    features: number[][],
  ): Promise<Array<{ algorithm: string; model: any; bestParams: Record<string, any>; score: number }>> {
    const config = experiment.hpo_config;
    if (!config.enabled) {
      return candidates.map(c => ({
        algorithm: c.algorithm,
        model: c.model,
        bestParams: this.getDefaultParams(c.algorithm),
        score: c.score,
      }));
    }

    // Top N candidates for HPO
    const topCandidates = candidates.slice(0, Math.min(5, candidates.length));
    const optimized: Array<{ algorithm: string; model: any; bestParams: Record<string, any>; score: number }> = [];

    for (const candidate of topCandidates) {
      try {
        const searchSpace = config.search_space[candidate.algorithm] || this.getDefaultSearchSpace(candidate.algorithm);
        const bestParams = await this.runHPO(
          candidate.algorithm,
          features,
          experiment,
          searchSpace,
          config,
        );

        const score = await this.crossValidateWithParams(
          candidate.algorithm,
          bestParams,
          features,
          experiment,
        );

        optimized.push({
          algorithm: candidate.algorithm,
          model: candidate.model,
          bestParams,
          score,
        });

        // Update leaderboard
        const entry = experiment.leaderboard.find(e => e.algorithm === candidate.algorithm);
        if (entry) {
          entry.hyperparameters = bestParams;
          entry.mean_score = score;
          entry.hyperparameters = bestParams;
        }
      } catch (error) {
        this.logger.warn(`HPO failed for ${candidate.algorithm}: ${error.message}`);
        optimized.push({
          algorithm: candidate.algorithm,
          model: candidate.model,
          bestParams: this.getDefaultParams(candidate.algorithm),
          score: candidate.score,
        });
      }
    }

    // Sort by score
    optimized.sort((a, b) =>
      experiment.optimization_direction === 'maximize' ? b.score - a.score : a.score - b.score
    );

    return optimized;
  }

  private getDefaultSearchSpace(algorithm: string): Record<string, HyperparameterSpace> {
    const spaces: Record<string, Record<string, HyperparameterSpace>> = {
      'random_forest': {
        n_estimators: { type: 'int', min: 50, max: 500, step: 50 },
        max_depth: { type: 'int', min: 3, max: 20 },
        min_samples_split: { type: 'int', min: 2, max: 20 },
        min_samples_leaf: { type: 'int', min: 1, max: 10 },
      },
      'xgboost': {
        n_estimators: { type: 'int', min: 50, max: 500, step: 50 },
        max_depth: { type: 'int', min: 3, max: 12 },
        learning_rate: { type: 'log_uniform', min: 0.01, max: 0.3 },
        subsample: { type: 'uniform', min: 0.5, max: 1.0 },
        colsample_bytree: { type: 'uniform', min: 0.5, max: 1.0 },
        reg_alpha: { type: 'log_uniform', min: 1e-4, max: 10 },
        reg_lambda: { type: 'log_uniform', min: 1e-4, max: 10 },
      },
      'lightgbm': {
        n_estimators: { type: 'int', min: 50, max: 500, step: 50 },
        max_depth: { type: 'int', min: 3, max: 12 },
        learning_rate: { type: 'log_uniform', min: 0.01, max: 0.3 },
        num_leaves: { type: 'int', min: 10, max: 255 },
        subsample: { type: 'uniform', min: 0.5, max: 1.0 },
      },
    };
    return spaces[algorithm] || {};
  }

  private async runHPO(
    algorithm: string,
    features: number[][],
    experiment: AutoMLExperiment,
    searchSpace: Record<string, HyperparameterSpace>,
    config: HPOConfig,
  ): Promise<Record<string, any>> {
    // Simplified - would use Optuna, Hyperopt, or similar
    const bestParams = { ...this.getDefaultParams(algorithm) };

    // Random search for demo
    for (let i = 0; i < Math.min(config.max_trials, 20); i++) {
      const params: Record<string, any> = {};
      for (const [paramName, space] of Object.entries(searchSpace)) {
        params[paramName] = this.sampleParameter(space);
      }

      const score = await this.crossValidateWithParams(algorithm, params, features, experiment);

      if (
        (experiment.optimization_direction === 'maximize' && score > (bestParams as any)._score || 0) ||
        (experiment.optimization_direction === 'minimize' && score < (bestParams as any)._score || Infinity)
      ) {
        Object.assign(bestParams, params);
        (bestParams as any)._score = score;
      }
    }

    delete (bestParams as any)._score;
    return bestParams;
  }

  private sampleParameter(space: HyperparameterSpace): any {
    switch (space.type) {
      case 'categorical':
        return space.values[Math.floor(Math.random() * space.values.length)];
      case 'int':
        const intRange = space.max - space.min;
        const intSteps = Math.floor(intRange / (space.step || 1));
        return space.min + Math.floor(Math.random() * (intSteps + 1)) * (space.step || 1);
      case 'float':
        return space.min + Math.random() * (space.max - space.min);
      case 'log_uniform':
        return Math.exp(Math.log(space.min) + Math.random() * (Math.log(space.max) - Math.log(space.min)));
      case 'uniform':
        return space.min + Math.random() * (space.max - space.min);
      default:
        return space.values?.[0] || space.min;
    }
  }

  private async crossValidateWithParams(
    algorithm: string,
    params: Record<string, any>,
    features: number[][],
    experiment: AutoMLExperiment,
  ): Promise<number> {
    throw new ServiceUnavailableException(`AutoML evaluation for '${algorithm}' requires a configured model execution adapter`);
  }

  private async buildEnsembles(
    experiment: AutoMLExperiment,
    optimized: Array<{ algorithm: string; model: any; bestParams: Record<string, any>; score: number }>,
    features: number[][],
  ): Promise<Array<{ model: any; score: number; type: string }>> {
    const config = experiment.ensemble_config;
    if (!config.enabled || optimized.length < 2) {
      return optimized.map(o => ({ model: o.model, score: o.score, type: 'single' }));
    }

    // Take top models for ensemble
    const topModels = optimized.slice(0, config.max_models);

    // Build voting ensemble
    const votingEnsemble = {
      type: 'voting',
      models: topModels.map(m => m.model),
      voting: config.voting_type,
    };

    // Score ensemble
    const ensembleScore = await this.crossValidate(votingEnsemble, features, experiment);

    return [
      ...optimized.map(o => ({ model: o.model, score: o.score, type: 'single' })),
      { model: votingEnsemble, score: ensembleScore, type: 'voting' },
    ];
  }

  private async validateModels(
    experiment: AutoMLExperiment,
    ensembles: Array<{ model: any; score: number; type: string }>,
    testData: Record<string, any>[],
    preprocessor: any,
  ): Promise<ModelLeaderboardEntry[]> {
    // Final validation on holdout test set
    const finalLeaderboard: ModelLeaderboardEntry[] = [];

    for (const ensemble of ensembles) {
      // Evaluate on test set
      const testScore = ensemble.score; // Would compute actual test score

      finalLeaderboard.push({
        rank: 0,
        model_id: `final_${ensemble.type}_${Date.now()}`,
        algorithm: ensemble.type === 'single' ? 'single' : 'ensemble',
        hyperparameters: {},
        cv_scores: { [experiment.metric]: [testScore] },
        mean_score: testScore,
        std_score: 0,
        training_time_seconds: 1,
        prediction_time_ms: 10,
        model_size_mb: 1,
        status: 'completed',
      });
    }

    // Sort
    finalLeaderboard.sort((a, b) =>
      experiment.optimization_direction === 'maximize'
        ? b.mean_score - a.mean_score
        : a.mean_score - b.mean_score
    );
    finalLeaderboard.forEach((e, i) => e.rank = i + 1);

    return finalLeaderboard;
  }

  // ============================================================
  // Prediction & Explanation
  // ============================================================

  async predict(request: AutoMLPredictionRequest): Promise<AutoMLPredictionResponse> {
    throw new ServiceUnavailableException('AutoML prediction is unavailable because no serialized model inference runtime is configured.');
  }

  async explainModel(
    experimentId: string,
    modelId: string,
    organizationId: string,
  ): Promise<ModelExplanation> {
    throw new ServiceUnavailableException('AutoML explanations are unavailable because model inference and explanation runtimes are not configured.');
  }

  private async computeGlobalImportance(
    model: any,
    experiment: AutoMLExperiment,
  ): Promise<FeatureImportanceResult> {
    // Would compute permutation importance or SHAP
    return {
      features: [],
      method: 'permutation',
      aggregation: 'mean',
    };
  }

  private async computeSHAPValues(model: any, experiment: AutoMLExperiment): Promise<number[][]> {
    return [];
  }

  private async computeInteractions(
    model: any,
    experiment: AutoMLExperiment,
  ): Promise<InteractionEffect[]> {
    return [];
  }

  private async computePartialDependence(
    model: any,
    experiment: AutoMLExperiment,
  ): Promise<PartialDependence[]> {
    return [];
  }

  private async computeICECurves(model: any, experiment: AutoMLExperiment): Promise<ICECurve[]> {
    return [];
  }

  private async loadModel(experimentId: string, modelId?: string): Promise<any> {
    // Would load serialized model
    return { id: modelId || 'best', version: '1.0.0' };
  }

  private preprocessForPrediction(data: Record<string, any>[]): number[][] {
    return data.map(row => Object.values(row).map(v => Number(v) || 0));
  }

  private async runPrediction(
    model: any,
    data: number[][],
    returnProbabilities: boolean,
  ): Promise<Array<{ prediction: any; probability?: Record<string, number>; confidence?: number }>> {
    // Simplified
    return data.map(() => ({
      prediction: 1,
      probability: returnProbabilities ? { '0': 0.3, '1': 0.7 } : undefined,
      confidence: 0.85,
    }));
  }

  private async generateExplanations(
    model: any,
    data: number[][],
    method: string,
  ): Promise<LocalExplanation[]> {
    return data.map((_, i) => ({
      instance_id: `instance_${i}`,
      prediction: 1,
      features: [],
      base_value: 0.5,
    }));
  }

  // ============================================================
  // Helpers
  // ============================================================

  private getDefaultFeatureEngineeringConfig(taskType: AutoMLTaskType): FeatureEngineeringConfig {
    return {
      enabled: true,
      max_features: 1000,
      handle_missing: 'impute_median',
      encode_categorical: 'target',
      scale_numeric: 'standard',
      generate_polynomial: taskType !== AutoMLTaskType.TIME_SERIES,
      polynomial_degree: 2,
      generate_interactions: true,
      max_interactions: 50,
      datetime_features: true,
      text_features: true,
      text_max_features: 100,
      feature_selection: 'model_based',
      feature_selection_threshold: 0.01,
      custom_transformers: [],
    };
  }

  private getDefaultHPOConfig(): HPOConfig {
    return {
      enabled: true,
      algorithm: 'bayesian',
      max_trials: 50,
      max_parallel_trials: 4,
      early_stopping: true,
      early_stopping_patience: 10,
      early_stopping_min_delta: 0.001,
      search_space: {},
      pruner: 'median',
      sampler: 'tpe',
    };
  }

  private getDefaultEnsembleConfig(): EnsembleConfig {
    return {
      enabled: true,
      method: 'voting',
      max_models: 5,
      voting_type: 'soft',
      use_holdout: true,
      holdout_size: 0.2,
      diversity_threshold: 0.1,
    };
  }

  private getDefaultValidationConfig(): ValidationConfig {
    return {
      strategy: 'stratified_cv',
      cv_folds: 5,
      test_size: 0.2,
      random_state: 42,
      shuffle: true,
    };
  }

  private async saveExperiment(experiment: AutoMLExperiment): Promise<void> {
    // Save to database
    await this.ds.query(
      `INSERT INTO automl_experiments (id, organization_id, name, description, task_type, target_column,
       dataset_id, dataset_version, metric, optimization_direction, time_budget_seconds, max_models,
       max_ensemble_size, cv_folds, stratify, excluded_algorithms, included_algorithms,
       feature_engineering_config, hpo_config, ensemble_config, validation_config,
       status, progress, current_step, best_model_id, best_score, leaderboard,
       created_by, created_at, started_at, completed_at, error_message)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32)
       ON CONFLICT (id) DO UPDATE SET
       status = EXCLUDED.status, progress = EXCLUDED.progress, current_step = EXCLUDED.current_step,
       best_model_id = EXCLUDED.best_model_id, best_score = EXCLUDED.best_score,
       leaderboard = EXCLUDED.leaderboard, started_at = EXCLUDED.started_at,
       completed_at = EXCLUDED.completed_at, error_message = EXCLUDED.error_message`,
      [
        experiment.id,
        experiment.organization_id,
        experiment.name,
        experiment.description,
        experiment.task_type,
        experiment.target_column,
        experiment.dataset_id,
        experiment.dataset_version,
        experiment.metric,
        experiment.optimization_direction,
        experiment.time_budget_seconds,
        experiment.max_models,
        experiment.max_ensemble_size,
        experiment.cv_folds,
        experiment.stratify,
        JSON.stringify(experiment.excluded_algorithms),
        JSON.stringify(experiment.included_algorithms),
        JSON.stringify(experiment.feature_engineering_config),
        JSON.stringify(experiment.hpo_config),
        JSON.stringify(experiment.ensemble_config),
        JSON.stringify(experiment.validation_config),
        experiment.status,
        experiment.progress,
        experiment.current_step,
        experiment.best_model_id,
        experiment.best_score,
        JSON.stringify(experiment.leaderboard),
        experiment.created_by,
        experiment.created_at,
        experiment.started_at,
        experiment.completed_at,
        experiment.error_message,
      ],
    );
  }

  async getExperiment(organizationId: string, experimentId: string): Promise<AutoMLExperiment> {
    const result = await this.ds.query(
      `SELECT * FROM automl_experiments WHERE id = $1 AND organization_id = $2`,
      [experimentId, organizationId],
    );
    if (!result.length) throw new NotFoundException('Experiment not found');
    return this.mapExperiment(result[0]);
  }

  async listExperiments(
    organizationId: string,
    status?: AutoMLStatus,
    page = 1,
    limit = 20,
  ): Promise<{ items: AutoMLExperiment[]; total: number }> {
    let query = `SELECT * FROM automl_experiments WHERE organization_id = $1`;
    const params: any[] = [organizationId];

    if (status) {
      query += ` AND status = $2`;
      params.push(status);
    }

    query += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, (page - 1) * limit);

    const results = await this.ds.query(query, params);

    const countResult = await this.ds.query(
      `SELECT COUNT(*) FROM automl_experiments WHERE organization_id = $1 ${status ? 'AND status = $2' : ''}`,
      params.slice(0, status ? 2 : 1),
    );

    return {
      items: results.map(r => this.mapExperiment(r)),
      total: parseInt(countResult[0]?.count || '0'),
    };
  }

  private mapExperiment(row: any): AutoMLExperiment {
    return {
      ...row,
      excluded_algorithms: JSON.parse(row.excluded_algorithms || '[]'),
      included_algorithms: JSON.parse(row.included_algorithms || '[]'),
      feature_engineering_config: JSON.parse(row.feature_engineering_config || '{}'),
      hpo_config: JSON.parse(row.hpo_config || '{}'),
      ensemble_config: JSON.parse(row.ensemble_config || '{}'),
      validation_config: JSON.parse(row.validation_config || '{}'),
      leaderboard: JSON.parse(row.leaderboard || '[]'),
      created_at: new Date(row.created_at),
      started_at: row.started_at ? new Date(row.started_at) : undefined,
      completed_at: row.completed_at ? new Date(row.completed_at) : undefined,
    };
  }

  private async updateExperimentProgress(
    experimentId: string,
    status: AutoMLStatus,
    progress: number,
    currentStep: string,
  ): Promise<void> {
    await this.ds.query(
      `UPDATE automl_experiments SET status = $1, progress = $2, current_step = $3 WHERE id = $4`,
      [status, progress, currentStep, experimentId],
    );
  }

  private async getDataset(organizationId: string, datasetId: string): Promise<any> {
    const rows = await this.ds.query(
      `SELECT id, name, description, row_count, columns, size_bytes, sample_data
       FROM bi_datasets WHERE id = $1 AND organization_id = $2`,
      [datasetId, organizationId],
    );
    if (!rows.length) throw new NotFoundException('Dataset not found');
    const dataset = rows[0];
    return {
      ...dataset,
      row_count: Number(dataset.row_count) || 0,
      column_count: Array.isArray(dataset.columns) ? dataset.columns.length : 0,
      size_bytes: Number(dataset.size_bytes) || 0,
    };
  }

  private async getSampleData(organizationId: string, datasetId: string, limit: number): Promise<Record<string, any>[]> {
    const dataset = await this.getDataset(organizationId, datasetId);
    const sampleData = Array.isArray(dataset.sample_data) ? dataset.sample_data : [];
    return sampleData.slice(0, Math.max(1, limit));
  }

  private async getFullDataset(organizationId: string, datasetId: string): Promise<Record<string, any>[]> {
    // The BI dataset contract stores only a sample. Never imply that this is the full source table.
    const dataset = await this.getDataset(organizationId, datasetId);
    const sampleData = Array.isArray(dataset.sample_data) ? dataset.sample_data : [];
    if (sampleData.length === 0) {
      throw new BadRequestException('The selected dataset has no stored sample rows for training');
    }
    return sampleData;
  }
}
