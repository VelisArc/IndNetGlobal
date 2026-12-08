import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  AutoMLExperiment,
  AutoMLTrial,
  AutoMLStatus,
  AutoMLTaskType,
} from '../entities/automl.entity';
import { AutoMLTrial as AutoMLTrialEntity } from '../entities/automl-trial.entity';
import {
  ExplainabilityMethod,
  ExplainabilityScope,
  ModelExplainabilityJob,
} from '../entities/model-explainability.entity';
import {
  ABTest,
  ABTestAssignment,
  ABTestMetric,
  ABTestStatus,
  ABTestType,
  ABTestVariant,
  StatisticalTest,
  TrafficAllocationStrategy,
} from '../entities/ab-testing.entity';
import {
  DistributedTrainingJob,
  DistributedTrainingStatus,
  DistributedTrainingStrategy,
} from '../entities/distributed-training.entity';
import { ClusterType, TrainingCluster } from '../entities/training-cluster.entity';
import { TrainingJob } from '../entities/training-job.entity';
import {
  FeatureStoreAdvanced,
  FeatureStoreStatus,
  FeatureStoreType,
} from '../entities/feature-store-advanced.entity';
import { FeatureView } from '../entities/feature-view.entity';
import { FeatureService } from '../entities/feature-service.entity';
import {
  AlertSeverity,
  MonitoringStatus,
  MonitoringType,
  ModelMonitoringJob,
} from '../entities/model-monitoring.entity';

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

export class ListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 25;
}

// ---------------------------------------------------------------------------
// AutoML
// ---------------------------------------------------------------------------

export class CreateAutoMLExperimentDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(AutoMLTaskType)
  taskType: AutoMLTaskType;

  @IsObject()
  dataset: AutoMLExperiment['dataset'];

  @IsOptional()
  @IsObject()
  searchSpace?: AutoMLExperiment['searchSpace'];

  @IsOptional()
  @IsObject()
  optimization?: AutoMLExperiment['optimization'];

  @IsOptional()
  @IsObject()
  constraints?: AutoMLExperiment['constraints'];

  @IsOptional()
  @IsObject()
  ensemble?: AutoMLExperiment['ensemble'];
}

export class UpdateAutoMLExperimentDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(AutoMLStatus)
  status?: AutoMLStatus;

  @IsOptional()
  @IsObject()
  searchSpace?: AutoMLExperiment['searchSpace'];

  @IsOptional()
  @IsObject()
  optimization?: AutoMLExperiment['optimization'];

  @IsOptional()
  @IsObject()
  constraints?: AutoMLExperiment['constraints'];
}

export class ListAutoMLExperimentsDto extends ListQueryDto {
  @IsOptional()
  @IsEnum(AutoMLStatus)
  status?: AutoMLStatus;

  @IsOptional()
  @IsEnum(AutoMLTaskType)
  taskType?: AutoMLTaskType;
}

export class RecordAutoMLTrialDto {
  @IsString()
  algorithm: string;

  @IsOptional()
  @IsObject()
  hyperparameters?: AutoMLTrialEntity['hyperparameters'];

  @IsOptional()
  @IsObject()
  metrics?: Record<string, number>;

  @IsOptional()
  @IsObject()
  validationMetrics?: Record<string, number>;

  @IsOptional()
  @IsObject()
  testMetrics?: Record<string, number>;

  @IsOptional()
  @IsString()
  modelPath?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  trainingTimeSeconds?: number;
}

export class UpdateAutoMLTrialDto {
  @IsOptional()
  status?: AutoMLTrial['status'];

  @IsOptional()
  @IsObject()
  metrics?: Record<string, number>;

  @IsOptional()
  @IsString()
  errorMessage?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  rank?: number;
}

// ---------------------------------------------------------------------------
// Model explainability
// ---------------------------------------------------------------------------

export class CreateExplainabilityJobDto {
  @IsUUID()
  modelId: string;

  @IsOptional()
  @IsUUID()
  modelVersionId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ExplainabilityMethod)
  method: ExplainabilityMethod;

  @IsEnum(ExplainabilityScope)
  scope: ExplainabilityScope;

  @IsOptional()
  @IsObject()
  config?: ModelExplainabilityJob['config'];

  @IsOptional()
  @IsObject()
  inputData?: ModelExplainabilityJob['inputData'];
}

export class CompleteExplainabilityJobDto {
  @IsObject()
  results: ModelExplainabilityJob['results'];

  @IsOptional()
  @IsObject()
  visualizations?: ModelExplainabilityJob['visualizations'];
}

export class ListExplainabilityJobsDto extends ListQueryDto {
  @IsOptional()
  @IsUUID()
  modelId?: string;

  @IsOptional()
  @IsEnum(ExplainabilityMethod)
  method?: ExplainabilityMethod;
}

// ---------------------------------------------------------------------------
// A/B testing
// ---------------------------------------------------------------------------

export class CreateABTestVariantDto {
  @IsString()
  variantId: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUUID()
  modelId?: string;

  @IsOptional()
  @IsUUID()
  modelVersionId?: string;

  @IsOptional()
  @IsObject()
  config?: ABTestVariant['config'];

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  trafficPercentage: number;

  @IsOptional()
  @IsBoolean()
  isControl?: boolean;
}

export class CreateABTestDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ABTestType)
  type: ABTestType;

  @IsOptional()
  @IsEnum(TrafficAllocationStrategy)
  allocationStrategy?: TrafficAllocationStrategy;

  @IsObject()
  targeting: ABTest['targeting'];

  @IsArray()
  @Type(() => CreateABTestVariantDto)
  @ValidateNested({ each: true })
  variants: CreateABTestVariantDto[];

  @IsObject()
  primaryMetric: ABTest['primaryMetric'];

  @IsOptional()
  @IsArray()
  secondaryMetrics?: ABTest['secondaryMetrics'];

  @IsObject()
  statisticalConfig: ABTest['statisticalConfig'];

  @IsOptional()
  @IsObject()
  stoppingRules?: ABTest['stoppingRules'];

  @IsOptional()
  @IsObject()
  segmentation?: ABTest['segmentation'];

  @IsOptional()
  @IsDateString()
  startDate?: string;
}

export class UpdateABTestDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ABTestStatus)
  status?: ABTestStatus;

  @IsOptional()
  @IsObject()
  stoppingRules?: ABTest['stoppingRules'];

  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class ListABTestsDto extends ListQueryDto {
  @IsOptional()
  @IsEnum(ABTestStatus)
  status?: ABTestStatus;

  @IsOptional()
  @IsEnum(ABTestType)
  type?: ABTestType;
}

export class AssignABTestUnitDto {
  @IsString()
  assignmentUnit: string;

  @IsString()
  assignmentValue: string;

  @IsOptional()
  @IsObject()
  context?: ABTestAssignment['context'];
}

export class RecordABTestMetricDto {
  @IsUUID()
  variantId: string;

  @IsString()
  metricName: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  @Type(() => Number)
  @IsNumber()
  value: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  events?: number;
}

export class StopABTestDto {
  @IsOptional()
  @IsString()
  winnerVariantId?: string;

  @IsOptional()
  @IsString()
  conclusion?: string;
}

// ---------------------------------------------------------------------------
// Distributed training
// ---------------------------------------------------------------------------

export class CreateTrainingClusterDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ClusterType)
  type: ClusterType;

  @IsOptional()
  @IsObject()
  config?: TrainingCluster['config'];

  @IsOptional()
  @IsObject()
  nodePools?: TrainingCluster['nodePools'];

  @IsOptional()
  @IsObject()
  networking?: TrainingCluster['networking'];

  @IsOptional()
  @IsObject()
  storage?: TrainingCluster['storage'];
}

export class CreateDistributedTrainingJobDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUUID()
  clusterId?: string;

  @IsEnum(DistributedTrainingStrategy)
  strategy: DistributedTrainingStrategy;

  @IsObject()
  model: DistributedTrainingJob['model'];

  @IsObject()
  dataset: DistributedTrainingJob['dataset'];

  @IsObject()
  trainingConfig: DistributedTrainingJob['trainingConfig'];

  @IsOptional()
  @IsObject()
  parallelism?: DistributedTrainingJob['parallelism'];

  @IsOptional()
  @IsObject()
  resources?: DistributedTrainingJob['resources'];

  @IsOptional()
  @IsObject()
  checkpointing?: DistributedTrainingJob['checkpointing'];

  @IsOptional()
  @IsObject()
  monitoring?: DistributedTrainingJob['monitoring'];

  @IsOptional()
  @IsObject()
  faultTolerance?: DistributedTrainingJob['faultTolerance'];
}

export class UpdateTrainingJobStatusDto {
  @IsEnum(DistributedTrainingStatus)
  status: DistributedTrainingStatus;

  @IsOptional()
  @IsObject()
  currentState?: DistributedTrainingJob['currentState'];

  @IsOptional()
  @IsObject()
  bestMetrics?: Record<string, number>;

  @IsOptional()
  @IsObject()
  finalMetrics?: Record<string, number>;

  @IsOptional()
  @IsString()
  errorMessage?: string;

  @IsOptional()
  @IsObject()
  errorDetails?: Record<string, any>;
}

export class ListTrainingJobsDto extends ListQueryDto {
  @IsOptional()
  @IsEnum(DistributedTrainingStatus)
  status?: DistributedTrainingStatus;

  @IsOptional()
  @IsUUID()
  clusterId?: string;
}

export class RegisterWorkerJobDto {
  @IsString()
  workerId: string;

  @Type(() => Number)
  @IsInt()
  rank: number;

  @Type(() => Number)
  @IsInt()
  localRank: number;

  @Type(() => Number)
  @IsInt()
  worldSize: number;

  @IsOptional()
  @IsObject()
  assignedNode?: TrainingJob['assignedNode'];
}

export class UpdateWorkerJobDto {
  @IsOptional()
  status?: TrainingJob['status'];

  @IsOptional()
  @IsObject()
  metrics?: TrainingJob['metrics'];

  @IsOptional()
  @IsString()
  errorMessage?: string;
}

// ---------------------------------------------------------------------------
// Feature store
// ---------------------------------------------------------------------------

export class CreateFeatureStoreDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(FeatureStoreType)
  type: FeatureStoreType;

  @IsObject()
  onlineStore: FeatureStoreAdvanced['onlineStore'];

  @IsObject()
  offlineStore: FeatureStoreAdvanced['offlineStore'];

  @IsOptional()
  @IsObject()
  registry?: FeatureStoreAdvanced['registry'];

  @IsOptional()
  @IsObject()
  compute?: FeatureStoreAdvanced['compute'];

  @IsOptional()
  @IsObject()
  accessControl?: FeatureStoreAdvanced['accessControl'];
}

export class CreateFeatureViewDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  entities: FeatureView['entities'];

  @IsArray()
  schema: FeatureView['schema'];

  @IsObject()
  source: FeatureView['source'];

  @IsOptional()
  @IsArray()
  transformations?: FeatureView['transformations'];

  @IsOptional()
  @IsObject()
  aggregation?: FeatureView['aggregation'];

  @IsOptional()
  @IsObject()
  onlineConfig?: FeatureView['onlineConfig'];

  @IsOptional()
  @IsObject()
  offlineConfig?: FeatureView['offlineConfig'];

  @IsOptional()
  @IsObject()
  tags?: Record<string, string>;
}

export class UpdateFeatureViewDto {
  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  transformations?: FeatureView['transformations'];

  @IsOptional()
  @IsArray()
  schema?: FeatureView['schema'];
}

export class CreateFeatureServiceDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsArray()
  features: FeatureService['features'];

  @IsOptional()
  @IsObject()
  loggingConfig?: FeatureService['loggingConfig'];
}

// ---------------------------------------------------------------------------
// Model monitoring
// ---------------------------------------------------------------------------

export class CreateModelMonitoringJobDto {
  @IsUUID()
  modelId: string;

  @IsOptional()
  @IsUUID()
  modelVersionId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(MonitoringType)
  monitoringType: MonitoringType;

  @IsObject()
  schedule: ModelMonitoringJob['schedule'];

  @IsObject()
  dataSource: ModelMonitoringJob['dataSource'];

  @IsArray()
  features: ModelMonitoringJob['features'];

  @IsOptional()
  @IsObject()
  target?: ModelMonitoringJob['target'];

  @IsOptional()
  @IsArray()
  performanceMetrics?: ModelMonitoringJob['performanceMetrics'];

  @IsOptional()
  @IsArray()
  dataQualityChecks?: ModelMonitoringJob['dataQualityChecks'];

  @IsOptional()
  @IsObject()
  segmentation?: ModelMonitoringJob['segmentation'];

  @IsOptional()
  @IsObject()
  alerting?: ModelMonitoringJob['alerting'];
}

export class RecordMonitoringRunDto {
  @IsObject()
  currentResults: ModelMonitoringJob['currentResults'];

  @IsOptional()
  @IsString()
  lastError?: string;
}

export class ListMonitoringJobsDto extends ListQueryDto {
  @IsOptional()
  @IsEnum(MonitoringStatus)
  status?: MonitoringStatus;

  @IsOptional()
  @IsEnum(MonitoringType)
  monitoringType?: MonitoringType;

  @IsOptional()
  @IsUUID()
  modelId?: string;
}

export class ListMonitoringAlertsDto extends ListQueryDto {
  @IsOptional()
  @IsUUID()
  monitoringJobId?: string;

  @IsOptional()
  @IsUUID()
  modelId?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  alertStatus?: string;

  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;
}

export class ResolveMonitoringAlertDto {
  @IsOptional()
  @IsString()
  resolutionNotes?: string;
}