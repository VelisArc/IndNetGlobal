import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsNumber,
  IsBoolean,
  IsObject,
  IsArray,
  ValidateNested,
  Min,
  Max,
  Length,
  IsDate,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ChaosExperimentType,
  ChaosExperimentStatus,
  ChaosTargetType,
  ChaosSeverity,
  GameDayStatus,
  GameDayPhase,
} from '../entities/chaos-engineering.entity';

export class CreateChaosExperimentDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ChaosExperimentType)
  experimentType: ChaosExperimentType;

  @IsEnum(ChaosTargetType)
  targetType: ChaosTargetType;

  @IsString()
  @Length(1, 255)
  targetId: string;

  @IsOptional()
  @IsString()
  @Length(1, 255)
  targetName?: string;

  @IsOptional()
  @IsObject()
  targetSelector?: Record<string, any>;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  blastRadius?: Record<string, any>;

  @IsOptional()
  @IsEnum(ChaosSeverity)
  severity?: ChaosSeverity;

  @IsOptional()
  @IsBoolean()
  isAutomated?: boolean;

  @IsOptional()
  @IsBoolean()
  requiresApproval?: boolean;

  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  @IsOptional()
  @IsString()
  cronSchedule?: string;

  @IsOptional()
  @Type(() => Date)
  scheduledAt?: Date;

  @IsOptional()
  @IsObject()
  steadyStateHypothesis?: Record<string, any>;

  @IsOptional()
  @IsObject()
  rollbackConditions?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  gameDayId?: string;
}

export class UpdateChaosExperimentDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ChaosExperimentStatus)
  status?: ChaosExperimentStatus;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  blastRadius?: Record<string, any>;

  @IsOptional()
  @IsEnum(ChaosSeverity)
  severity?: ChaosSeverity;

  @IsOptional()
  @IsBoolean()
  isAutomated?: boolean;

  @IsOptional()
  @IsBoolean()
  requiresApproval?: boolean;

  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  @IsOptional()
  @IsString()
  cronSchedule?: string;

  @IsOptional()
  @Type(() => Date)
  scheduledAt?: Date;

  @IsOptional()
  @IsObject()
  steadyStateHypothesis?: Record<string, any>;

  @IsOptional()
  @IsObject()
  rollbackConditions?: Record<string, any>;

  @IsOptional()
  @IsObject()
  results?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metrics?: Record<string, any>;

  @IsOptional()
  @IsArray()
  observations?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  findings?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  recommendations?: Record<string, any>[];

  @IsOptional()
  @IsString()
  errorMessage?: string;

  @IsOptional()
  @IsObject()
  errorDetails?: Record<string, any>;
}

export class ApproveChaosExperimentDto {
  @IsUUID()
  approvedBy: string;

  @IsOptional()
  @IsString()
  approvalNotes?: string;
}

export class TriggerChaosExperimentDto {
  @IsUUID()
  triggeredBy: string;

  @IsOptional()
  @IsBoolean()
  isManualTrigger?: boolean = true;

  @IsOptional()
  @IsObject()
  customParameters?: Record<string, any>;
}

export class ChaosExperimentFilterDto {
  @IsOptional()
  @IsEnum(ChaosExperimentStatus)
  status?: ChaosExperimentStatus;

  @IsOptional()
  @IsEnum(ChaosExperimentType)
  experimentType?: ChaosExperimentType;

  @IsOptional()
  @IsEnum(ChaosTargetType)
  targetType?: ChaosTargetType;

  @IsOptional()
  @IsString()
  targetId?: string;

  @IsOptional()
  @IsEnum(ChaosSeverity)
  severity?: ChaosSeverity;

  @IsOptional()
  @IsBoolean()
  isAutomated?: boolean;

  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  @IsOptional()
  @IsUUID()
  gameDayId?: string;

  @IsOptional()
  @IsUUID()
  createdBy?: string;

  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class CreateGameDayDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Date)
  scheduledAt?: Date;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  objectives?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  scenarios?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  participants?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  runbook?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  facilitatorId?: string;
}

export class UpdateGameDayDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(GameDayStatus)
  status?: GameDayStatus;

  @IsOptional()
  @IsEnum(GameDayPhase)
  currentPhase?: GameDayPhase;

  @IsOptional()
  @Type(() => Date)
  scheduledAt?: Date;

  @IsOptional()
  @Type(() => Date)
  startedAt?: Date;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  objectives?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  scenarios?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  participants?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  runbook?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  findings?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  actionItems?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  retrospective?: Record<string, any>;

  @IsOptional()
  @IsUUID()
  facilitatorId?: string;
}

export class GameDayFilterDto {
  @IsOptional()
  @IsEnum(GameDayStatus)
  status?: GameDayStatus;

  @IsOptional()
  @IsEnum(GameDayPhase)
  currentPhase?: GameDayPhase;

  @IsOptional()
  @IsUUID()
  createdBy?: string;

  @IsOptional()
  @IsUUID()
  facilitatorId?: string;

  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class AddGameDayExperimentDto {
  @IsUUID()
  experimentId: string;

  @IsNumber()
  @Min(0)
  sequenceOrder: number;

  @IsOptional()
  @IsObject()
  customParameters?: Record<string, any>;

  @IsOptional()
  @Type(() => Date)
  scheduledAt?: Date;
}

export class CreateEnvironmentDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @Length(1, 50)
  type: string;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  targets?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  safetyRules?: Record<string, any>[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isProduction?: boolean;
}

export class UpdateEnvironmentDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  configuration?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  targets?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  safetyRules?: Record<string, any>[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isProduction?: boolean;
}

export class CreateSafetyRuleDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @Length(1, 50)
  ruleType: string;

  @IsObject()
  condition: Record<string, any>;

  @IsObject()
  action: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;

  @IsOptional()
  @IsUUID()
  environmentId?: string;
}

export class UpdateSafetyRuleDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  condition?: Record<string, any>;

  @IsOptional()
  @IsObject()
  action?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;
}

export class SafetyRuleFilterDto {
  @IsOptional()
  @IsString()
  ruleType?: string;

  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @IsOptional()
  @IsUUID()
  environmentId?: string;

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

export class BlastRadiusAnalysisDto {
  @IsOptional()
  @IsUUID()
  experimentId?: string;

  @IsString()
  @Length(1, 100)
  targetType: string;

  @IsString()
  @Length(1, 255)
  targetId: string;
}

export class RecordMetricsDto {
  @IsUUID()
  experimentRunId: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  metrics: {
    metricName: string;
    metricType: string;
    value: number;
    unit?: string;
    labels?: Record<string, any>;
    timestamp: Date;
  }[];
}

export class ChaosExperimentResultDto {
  id: string;
  name: string;
  experimentType: ChaosExperimentType;
  status: ChaosExperimentStatus;
  targetType: ChaosTargetType;
  targetId: string;
  severity: ChaosSeverity;
  scheduledAt?: Date;
  startedAt?: Date;
  completedAt?: Date;
  durationSeconds: number;
  runCount: number;
  successCount: number;
  failureCount: number;
  createdAt: Date;
}

export class GameDayResultDto {
  id: string;
  name: string;
  status: GameDayStatus;
  currentPhase: GameDayPhase;
  scheduledAt?: Date;
  startedAt?: Date;
  completedAt?: Date;
  experimentsCount: number;
  completedExperimentsCount: number;
  findingsCount: number;
  actionItemsCount: number;
  createdAt: Date;
}

export class EnvironmentResultDto {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  isProduction: boolean;
  targetsCount: number;
  safetyRulesCount: number;
  createdAt: Date;
}