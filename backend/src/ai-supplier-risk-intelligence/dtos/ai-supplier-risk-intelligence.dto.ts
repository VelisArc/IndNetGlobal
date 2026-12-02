import {
  IsString,
  IsOptional,
  IsNumber,
  IsEnum,
  IsDate,
  IsUUID,
  IsArray,
  ValidateNested,
  IsObject,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  RiskDimension,
  RiskLevel,
  RiskSignalSource,
  RiskSignalType,
  AlertSeverity,
  AlertStatus,
  MitigationStatus,
  WatchlistStatus,
} from '../entities/ai-supplier-risk-intelligence.entity';

export class CreateRiskProfileDto {
  @IsUUID()
  supplierId: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  assessmentFrequencyDays?: number = 90;
}

export class UpdateRiskProfileDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  assessmentFrequencyDays?: number;
}

export class RiskProfileFiltersDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsEnum(RiskLevel)
  overallRiskLevel?: RiskLevel;

  @IsOptional()
  @IsEnum(RiskDimension)
  dimension?: RiskDimension;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  minRiskScore?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  maxRiskScore?: number;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  assessedAfter?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  assessedBefore?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class CreateRiskSignalDto {
  @IsUUID()
  supplierId: string;

  @IsEnum(RiskSignalType)
  signalType: RiskSignalType;

  @IsEnum(RiskSignalSource)
  source: RiskSignalSource;

  @IsOptional()
  @IsString()
  sourceReference?: string;

  @IsOptional()
  @IsString()
  sourceUrl?: string;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsEnum(RiskDimension)
  dimension: RiskDimension;

  @IsEnum(RiskLevel)
  severity: RiskLevel;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  confidence?: number = 50;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  impactScore?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  likelihoodScore?: number;

  @IsDate()
  @Type(() => Date)
  detectedAt: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  eventDate?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expiresAt?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  entities?: Array<{
    type: 'company' | 'person' | 'location' | 'product' | 'regulation';
    name: string;
    identifier?: string;
    role: string;
  }>;

  @IsOptional()
  @IsObject()
  geolocation?: {
    country?: string;
    region?: string;
    city?: string;
    lat?: number;
    lng?: number;
  };

  @IsOptional()
  @IsObject()
  financialImpact?: {
    estimatedMin?: number;
    estimatedMax?: number;
    currency?: string;
    timeframe?: string;
  };

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  relatedSignals?: string[];
}

export class RiskSignalFiltersDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsEnum(RiskSignalType)
  signalType?: RiskSignalType;

  @IsOptional()
  @IsEnum(RiskSignalSource)
  source?: RiskSignalSource;

  @IsOptional()
  @IsEnum(RiskDimension)
  dimension?: RiskDimension;

  @IsOptional()
  @IsEnum(RiskLevel)
  severity?: RiskLevel;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  detectedAfter?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  detectedBefore?: Date;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class CreateRiskModelDto {
  @IsString()
  name: string;

  @IsString()
  version: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(RiskDimension)
  dimension: RiskDimension;

  @IsString()
  modelType: string;

  @IsOptional()
  @IsString()
  framework?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  features: Array<{
    name: string;
    type: 'numeric' | 'categorical' | 'text' | 'temporal';
    source: string;
    weight: number;
    required: boolean;
  }>;

  @IsObject()
  hyperparameters: Record<string, any>;

  @IsObject()
  trainingConfig: {
    trainSplit: number;
    validationSplit: number;
    testSplit: number;
    targetMetric: string;
    crossValidationFolds: number;
  };

  @IsOptional()
  @IsObject()
  driftConfig?: {
    enabled: boolean;
    metrics: string[];
    thresholds: Record<string, number>;
    checkFrequency: string;
  };
}

export class TrainRiskModelDto {
  @IsUUID()
  modelId: string;

  @IsArray()
  trainingData: Array<Record<string, any>>;
}

export class CreateRiskAlertDto {
  @IsUUID()
  supplierId: string;

  @IsOptional()
  @IsUUID()
  riskProfileId?: string;

  @IsOptional()
  @IsUUID()
  triggerSignalId?: string;

  @IsString()
  alertType: string;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsEnum(RiskDimension)
  dimension: RiskDimension;

  @IsEnum(AlertSeverity)
  severity: AlertSeverity;

  @IsOptional()
  @IsNumber()
  @Min(-100)
  @Max(100)
  riskScoreDelta?: number;

  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  slaDueAt?: Date;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class UpdateRiskAlertDto {
  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @IsOptional()
  @IsUUID()
  acknowledgedById?: string;

  @IsOptional()
  @IsUUID()
  resolvedById?: string;

  @IsOptional()
  @IsString()
  resolutionNotes?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  escalationLevel?: number;

  @IsOptional()
  @IsUUID()
  escalatedToId?: string;
}

export class RiskAlertFiltersDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;

  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @IsOptional()
  @IsEnum(RiskDimension)
  dimension?: RiskDimension;

  @IsOptional()
  @IsUUID()
  assignedToId?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  createdAfter?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  createdBefore?: Date;

  @IsOptional()
  @IsBoolean()
  slaBreached?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class CreateMitigationPlanDto {
  @IsUUID()
  supplierId: string;

  @IsOptional()
  @IsUUID()
  riskProfileId?: string;

  @IsOptional()
  @IsUUID()
  alertId?: string;

  @IsEnum(RiskDimension)
  riskDimension: RiskDimension;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsString()
  objective: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  priority?: number = 3;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  estimatedRiskReduction?: number;

  @IsUUID()
  ownerId: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  assignees?: string[];

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startDate?: Date;

  @IsDate()
  @Type(() => Date)
  targetDate: Date;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  actions?: Array<{
    id: string;
    description: string;
    assigneeId: string;
    dueDate: Date;
    status: 'pending' | 'in_progress' | 'completed' | 'blocked';
    completedAt?: Date;
    evidence?: string[];
  }>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  milestones?: Array<{
    id: string;
    name: string;
    targetDate: Date;
    completedAt?: Date;
    status: 'pending' | 'completed';
  }>;

  @IsOptional()
  @IsNumber()
  budget?: number;

  @IsOptional()
  @IsString()
  currency?: string = 'INR';

  @IsOptional()
  @IsString()
  successCriteria?: string;
}

export class UpdateMitigationPlanDto {
  @IsOptional()
  @IsEnum(MitigationStatus)
  status?: MitigationStatus;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  priority?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  actualRiskReduction?: number;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  targetDate?: Date;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  actions?: Array<{
    id: string;
    description: string;
    assigneeId: string;
    dueDate: Date;
    status: 'pending' | 'in_progress' | 'completed' | 'blocked';
    completedAt?: Date;
    evidence?: string[];
  }>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  milestones?: Array<{
    id: string;
    name: string;
    targetDate: Date;
    completedAt?: Date;
    status: 'pending' | 'completed';
  }>;

  @IsOptional()
  @IsNumber()
  actualCost?: number;

  @IsOptional()
  @IsString()
  lessonsLearned?: string;
}

export class MitigationPlanFiltersDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsUUID()
  alertId?: string;

  @IsOptional()
  @IsEnum(RiskDimension)
  riskDimension?: RiskDimension;

  @IsOptional()
  @IsEnum(MitigationStatus)
  status?: MitigationStatus;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  targetDateBefore?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  targetDateAfter?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class CreateWatchlistDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsObject()
  criteria: {
    riskDimensions?: RiskDimension[];
    minRiskLevel?: RiskLevel;
    maxRiskLevel?: RiskLevel;
    signalTypes?: RiskSignalType[];
    geographies?: string[];
    industries?: string[];
    supplierTags?: string[];
    customFilters?: Record<string, any>;
  };

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  supplierIds?: string[];

  @IsOptional()
  @IsBoolean()
  autoAddSuppliers?: boolean = false;

  @IsOptional()
  @IsBoolean()
  notificationEnabled?: boolean = true;

  @IsOptional()
  @IsString()
  notificationFrequency?: string = 'immediate';

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  notificationRecipients?: string[];

  @IsOptional()
  @IsNumber()
  @Min(1)
  evaluationFrequencyHours?: number = 24;
}

export class UpdateWatchlistDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(WatchlistStatus)
  status?: WatchlistStatus;

  @IsOptional()
  @IsObject()
  criteria?: {
    riskDimensions?: RiskDimension[];
    minRiskLevel?: RiskLevel;
    maxRiskLevel?: RiskLevel;
    signalTypes?: RiskSignalType[];
    geographies?: string[];
    industries?: string[];
    supplierTags?: string[];
    customFilters?: Record<string, any>;
  };

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  supplierIds?: string[];

  @IsOptional()
  @IsBoolean()
  autoAddSuppliers?: boolean;

  @IsOptional()
  @IsBoolean()
  notificationEnabled?: boolean;

  @IsOptional()
  @IsString()
  notificationFrequency?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  notificationRecipients?: string[];

  @IsOptional()
  @IsNumber()
  @Min(1)
  evaluationFrequencyHours?: number;
}

export class WatchlistFiltersDto {
  @IsOptional()
  @IsEnum(WatchlistStatus)
  status?: WatchlistStatus;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class RiskAssessmentFiltersDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  assessedAfter?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  assessedBefore?: Date;

  @IsOptional()
  @IsString()
  assessmentType?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class PeerBenchmarkingFiltersDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsString()
  industry?: string;

  @IsOptional()
  @IsEnum(RiskDimension)
  dimension?: RiskDimension;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  benchmarkDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class BulkAssessSuppliersDto {
  @IsArray()
  @IsUUID('4', { each: true })
  supplierIds: string[];

  @IsOptional()
  @IsString()
  assessmentType?: string = 'bulk';

  @IsOptional()
  @IsUUID()
  triggeredBy?: string;
}

export class RiskHeatmapDto {
  @IsOptional()
  @IsEnum(RiskDimension)
  dimension?: RiskDimension;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  industries?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  geographies?: string[];
}

export class GenerateRiskReportDto {
  @IsUUID()
  supplierId: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  fromDate?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  toDate?: Date;

  @IsOptional()
  @IsArray()
  @IsEnum(RiskDimension, { each: true })
  dimensions?: RiskDimension[];

  @IsOptional()
  @IsBoolean()
  includeSignals?: boolean = true;

  @IsOptional()
  @IsBoolean()
  includeMitigationPlans?: boolean = true;

  @IsOptional()
  @IsBoolean()
  includeBenchmarking?: boolean = true;
}