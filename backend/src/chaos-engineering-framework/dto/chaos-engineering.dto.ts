import {
  IsString,
  IsOptional,
  IsEnum,
  IsUUID,
  IsObject,
  ValidateNested,
  IsArray,
  IsNumber,
  Min,
  Max,
  IsBoolean,
  IsDate,
  IsInt,
  IsUrl,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ExperimentType,
  ExperimentStatus,
  BlastRadiusType,
  SafetyStatus,
  SteadyStateStatus,
} from '../entities/chaos-engineering.entity';

export class HypothesisDto {
  @ApiProperty()
  @IsString()
  statement: string;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => Object)
  steadyStateMetrics: Array<{
    name: string;
    query: string;
    threshold: number;
    operator: 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | 'neq';
    description: string;
  }>;

  @ApiProperty()
  @IsString()
  expectedBehavior: string;
}

export class BlastRadiusDto {
  @ApiProperty()
  @IsEnum(BlastRadiusType)
  type: BlastRadiusType;

  @ApiProperty()
  @IsString()
  target: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  percentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  instances?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  labels?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  namespaces?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  clusters?: string[];
}

export class ScheduleDto {
  @ApiProperty()
  @IsEnum(['once', 'recurring', 'continuous'])
  type: 'once' | 'recurring' | 'continuous';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cronExpression?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10080) // 1 week
  maxDurationMinutes?: number;
}

export class AbortConditionDto {
  @ApiProperty()
  @IsString()
  metric: string;

  @ApiProperty()
  @IsNumber()
  threshold: number;

  @ApiProperty()
  @IsEnum(['lt', 'lte', 'gt', 'gte', 'eq', 'neq'])
  operator: 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | 'neq';

  @ApiProperty()
  @IsInt()
  @Min(1)
  durationSeconds: number;
}

export class SafetyDto {
  @ApiProperty()
  @IsBoolean()
  autoAbort: boolean;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => AbortConditionDto)
  abortConditions: AbortConditionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  maxImpactPercentage?: number;

  @ApiProperty()
  @IsBoolean()
  requireApproval: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  rollbackPlan?: string;
}

export class SteadyStateDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(1440)
  durationMinutes: number;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => Object)
  metrics: Array<{
    name: string;
    query: string;
    expectedValue: number;
    tolerance: number;
  }>;
}

export class ExperimentMetadataDto {
  @ApiProperty()
  @IsString()
  owner: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  team?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  environment?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['tier_0', 'tier_1', 'tier_2', 'tier_3'])
  tier?: 'tier_0' | 'tier_1' | 'tier_2' | 'tier_3';

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['low', 'medium', 'high', 'critical'])
  businessImpact?: 'low' | 'medium' | 'high' | 'critical';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceLabels?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  documentationUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  runbookUrl?: string;
}

export class CreateExperimentDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ExperimentType })
  @IsEnum(ExperimentType)
  type: ExperimentType;

  @ApiProperty()
  @ValidateNested()
  @Type(() => HypothesisDto)
  hypothesis: HypothesisDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => BlastRadiusDto)
  blastRadius: BlastRadiusDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ScheduleDto)
  schedule?: ScheduleDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => SafetyDto)
  safety: SafetyDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => SteadyStateDto)
  steadyState: SteadyStateDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => ExperimentMetadataDto)
  metadata: ExperimentMetadataDto;
}

export class UpdateExperimentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ExperimentType })
  @IsOptional()
  @IsEnum(ExperimentType)
  type?: ExperimentType;

  @ApiPropertyOptional({ enum: ExperimentStatus })
  @IsOptional()
  @IsEnum(ExperimentStatus)
  status?: ExperimentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => HypothesisDto)
  hypothesis?: HypothesisDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => BlastRadiusDto)
  blastRadius?: BlastRadiusDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ScheduleDto)
  schedule?: ScheduleDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SafetyDto)
  safety?: SafetyDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => SteadyStateDto)
  steadyState?: SteadyStateDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ExperimentMetadataDto)
  metadata?: ExperimentMetadataDto;
}

export class RunExperimentDto {
  @ApiProperty()
  @IsUUID()
  experimentId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  blastRadiusOverride?: BlastRadiusDto;
}

export class GameDayObjectiveDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  successCriteria: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  experimentIds: string[];
}

export class GameDayParticipantDto {
  @ApiProperty()
  @IsString()
  userId: string;

  @ApiProperty()
  @IsString()
  userName: string;

  @ApiProperty()
  @IsEnum(['facilitator', 'observer', 'engineer', 'stakeholder'])
  role: 'facilitator' | 'observer' | 'engineer' | 'stakeholder';

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  responsibilities: string[];
}

export class GameDaySessionDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  startTime: string;

  @ApiProperty()
  @IsString()
  endTime: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  experimentIds: string[];

  @ApiProperty()
  @IsString()
  facilitatorId: string;
}

export class GameDayScheduleDto {
  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  startAt: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  endAt: Date;

  @ApiProperty()
  @IsString()
  timezone: string;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => GameDaySessionDto)
  sessions: GameDaySessionDto[];
}

export class CreateGameDayDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => GameDayObjectiveDto)
  objectives: GameDayObjectiveDto[];

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => GameDayParticipantDto)
  participants: GameDayParticipantDto[];

  @ApiProperty()
  @ValidateNested()
  @Type(() => GameDayScheduleDto)
  schedule: GameDayScheduleDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ExperimentMetadataDto)
  metadata?: ExperimentMetadataDto;
}

export class ChaosTargetConnectionDto {
  @ApiProperty()
  @IsEnum(['kubectl', 'ssh', 'aws', 'gcp', 'azure', 'api', 'custom'])
  type: 'kubectl' | 'ssh' | 'aws' | 'gcp' | 'azure' | 'api' | 'custom';

  @ApiProperty()
  @IsObject()
  config: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  credentialsRef?: string;
}

export class ChaosTargetCapabilitiesDto {
  @ApiProperty()
  @IsBoolean()
  networkLatency: boolean;

  @ApiProperty()
  @IsBoolean()
  networkPartition: boolean;

  @ApiProperty()
  @IsBoolean()
  packetLoss: boolean;

  @ApiProperty()
  @IsBoolean()
  bandwidthLimit: boolean;

  @ApiProperty()
  @IsBoolean()
  cpuStress: boolean;

  @ApiProperty()
  @IsBoolean()
  memoryStress: boolean;

  @ApiProperty()
  @IsBoolean()
  diskStress: boolean;

  @ApiProperty()
  @IsBoolean()
  diskFill: boolean;

  @ApiProperty()
  @IsBoolean()
  processKill: boolean;

  @ApiProperty()
  @IsBoolean()
  clockSkew: boolean;

  @ApiProperty()
  @IsBoolean()
  dnsFailure: boolean;

  @ApiProperty()
  @IsBoolean()
  customCommands: boolean;
}

export class CreateChaosTargetDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(['kubernetes', 'vm', 'bare_metal', 'serverless', 'database', 'cache', 'message_queue', 'api_gateway', 'load_balancer', 'custom'])
  type: string;

  @ApiProperty()
  @IsString()
  environment: string;

  @ApiProperty()
  @IsString()
  region: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cluster?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  namespace?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ChaosTargetConnectionDto)
  connection?: ChaosTargetConnectionDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ChaosTargetCapabilitiesDto)
  capabilities?: ChaosTargetCapabilitiesDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class SafetyRuleDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  condition: string;

  @ApiProperty()
  @IsNumber()
  threshold: number;

  @ApiProperty()
  @IsEnum(['lt', 'lte', 'gt', 'gte', 'eq', 'neq'])
  operator: 'lt' | 'lte' | 'gt' | 'gte' | 'eq' | 'neq';

  @ApiProperty()
  @IsEnum(['warning', 'critical'])
  severity: 'warning' | 'critical';

  @ApiProperty()
  @IsEnum(['alert', 'pause_experiment', 'abort_experiment', 'notify'])
  action: 'alert' | 'pause_experiment' | 'abort_experiment' | 'notify';

  @ApiProperty()
  @IsInt()
  @Min(1)
  durationSeconds: number;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  notificationChannels: string[];
}

export class CreateSafetyPolicyDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  environment: string;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => SafetyRuleDto)
  rules: SafetyRuleDto[];
}