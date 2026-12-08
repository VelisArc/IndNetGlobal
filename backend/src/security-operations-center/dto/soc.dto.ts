import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  IsBoolean,
  IsObject,
  IsArray,
  ValidateNested,
  Min,
  Max,
  IsUUID,
  Length,
  ArrayMinSize,
  IsDate,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AlertSeverity,
  AlertStatus,
  AlertSource,
  IncidentStatus,
  IncidentSeverity,
  ThreatActorType,
  MitreTactic,
  PlaybookStatus,
  PlaybookTriggerType,
  ActionType,
} from '../entities/soc.entity';

export class AlertEntityDto {
  @ApiProperty()
  @IsString()
  type: 'ip' | 'domain' | 'url' | 'hash' | 'user' | 'host' | 'account' | 'asset' | 'vulnerability' | 'file' | 'process' | 'registry' | 'certificate' | 'custom';

  @ApiProperty()
  @IsString()
  value: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  riskScore?: number;
}

export class MitreActorDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsEnum(ThreatActorType)
  type: ThreatActorType;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidence: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  references?: string[];
}

export class IndicatorDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  value: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidence?: number;
}

export class ObservableDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  value: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;
}

export class CreateAlertDto {
  @ApiProperty()
  @IsString()
  @Length(1, 500)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(AlertSeverity)
  severity: AlertSeverity;

  @ApiProperty()
  @IsEnum(AlertSource)
  source: AlertSource;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sourceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ruleId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ruleName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => AlertEntityDto)
  @ArrayMinSize(1)
  entities: AlertEntityDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsEnum(MitreTactic, { each: true })
  mitreTactics?: MitreTactic[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  mitreTechniques?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => MitreActorDto)
  threatActors?: MitreActorDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => IndicatorDto)
  indicators?: IndicatorDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ObservableDto)
  observables?: ObservableDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rawEvent?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  enrichmentData?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  riskScore?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidence?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  firstSeenAt: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  lastSeenAt: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  count?: number = 1;
}

export class UpdateAlertDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resolution?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resolutionCategory?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  falsePositiveReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  suppressionReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  suppressedUntil?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  escalatedTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  incidentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class AlertListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(AlertSource)
  source?: AlertSource;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ruleId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  fromDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  toDate?: Date;
}

export class IncidentEntityDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  value: string;

  @ApiProperty()
  @IsString()
  role: 'source' | 'target' | 'pivot' | 'indicator' | 'actor' | 'infrastructure';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class KillChainPhaseDto {
  @ApiProperty()
  @IsString()
  phase: string;

  @ApiProperty()
  @IsString()
  status: 'not_started' | 'in_progress' | 'completed' | 'blocked';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  evidence?: string[];
}

export class ImpactAssessmentDto {
  @ApiProperty()
  @IsString()
  confidentiality: 'none' | 'low' | 'medium' | 'high';

  @ApiProperty()
  @IsString()
  integrity: 'none' | 'low' | 'medium' | 'high';

  @ApiProperty()
  @IsString()
  availability: 'none' | 'low' | 'medium' | 'high';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  financialImpactUsd?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  regulatoryImpact?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reputationalImpact?: 'none' | 'low' | 'medium' | 'high';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  affectedSystems?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  affectedUsers?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  dataExfiltrated?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dataExfiltratedVolume?: string;
}

export class ActionDto {
  @ApiProperty()
  @IsString()
  action: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  executedAt: Date;

  @ApiProperty()
  @IsString()
  executedBy: string;

  @ApiProperty()
  @IsString()
  status: 'planned' | 'in_progress' | 'completed' | 'failed';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  result?: string;
}

export class TimelineEventDto {
  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  timestamp: Date;

  @ApiProperty()
  @IsString()
  event: string;

  @ApiProperty()
  @IsString()
  actor: string;

  @ApiProperty()
  @IsObject()
  details: Record<string, any>;

  @ApiProperty()
  @IsBoolean()
  automated: boolean;
}

export class EvidenceDto {
  @ApiProperty()
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsString()
  location: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  hash?: string;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  collectedAt: Date;

  @ApiProperty()
  @IsString()
  collectedBy: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  chainOfCustody?: string[];
}

export class CreateIncidentDto {
  @ApiProperty()
  @IsString()
  @Length(1, 500)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(IncidentSeverity)
  severity: IncidentSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  alertIds?: string[];

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => IncidentEntityDto)
  @ArrayMinSize(1)
  entities: IncidentEntityDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsEnum(MitreTactic, { each: true })
  mitreTactics?: MitreTactic[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  mitreTechniques?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => MitreActorDto)
  threatActors?: MitreActorDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => KillChainPhaseDto)
  killChainPhases?: KillChainPhaseDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  attackVector?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  initialAccessMethod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ImpactAssessmentDto)
  impactAssessment?: ImpactAssessmentDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ActionDto)
  containmentActions?: ActionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ActionDto)
  eradicationActions?: ActionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ActionDto)
  recoveryActions?: ActionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => TimelineEventDto)
  timeline?: TimelineEventDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => EvidenceDto)
  evidence?: EvidenceDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  commanderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  targetResolutionAt?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class UpdateIncidentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(IncidentStatus)
  status?: IncidentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(IncidentSeverity)
  severity?: IncidentSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  commanderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ActionDto)
  containmentActions?: ActionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ActionDto)
  eradicationActions?: ActionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ActionDto)
  recoveryActions?: ActionDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => TimelineEventDto)
  timeline?: TimelineEventDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => EvidenceDto)
  evidence?: EvidenceDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  rootCause?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lessonsLearned?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  postIncidentReport?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  postIncidentReportUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class IncidentListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(IncidentStatus)
  status?: IncidentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(IncidentSeverity)
  severity?: IncidentSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assigneeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  fromDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  toDate?: Date;
}

export class PlaybookStepDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty()
  @IsEnum(ActionType)
  actionType: ActionType;

  @ApiProperty()
  @IsObject()
  actionConfig: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  condition?: string;

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  dependsOn: string[];

  @ApiProperty()
  @IsNumber()
  @Min(1)
  timeoutSeconds: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  retryPolicy?: {
    maxRetries: number;
    backoffSeconds: number;
    retryOn: string[];
  };

  @ApiProperty()
  @IsBoolean()
  continueOnFailure: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rollbackAction?: {
    actionType: ActionType;
    actionConfig: Record<string, any>;
  };

  @ApiProperty()
  @IsBoolean()
  approvalRequired: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  approvers?: string[];
}

export class PlaybookTriggerConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  alertFilters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  incidentFilters?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduleCron?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  webhookPath?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  apiEndpoint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  manualInputs?: Array<{ name: string; type: string; required: boolean; description: string }>;
}

export class CreatePlaybookDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(PlaybookTriggerType)
  triggerType: PlaybookTriggerType;

  @ApiProperty()
  @ValidateNested()
  @Type(() => PlaybookTriggerConfigDto)
  triggerConfig: PlaybookTriggerConfigDto;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => PlaybookStepDto)
  @ArrayMinSize(1)
  steps: PlaybookStepDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(60)
  globalTimeoutSeconds?: number = 3600;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  templateId?: string;
}

export class UpdatePlaybookDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(PlaybookStatus)
  status?: PlaybookStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PlaybookTriggerConfigDto)
  triggerConfig?: PlaybookTriggerConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => PlaybookStepDto)
  steps?: PlaybookStepDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(60)
  globalTimeoutSeconds?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class PlaybookListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(PlaybookStatus)
  status?: PlaybookStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(PlaybookTriggerType)
  triggerType?: PlaybookTriggerType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class ExecutePlaybookDto {
  @ApiProperty()
  @IsUUID()
  playbookId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  triggerData?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  alertId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  incidentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;
}

export class ThreatFeedConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  type: 'none' | 'api_key' | 'basic' | 'bearer' | 'oauth' | 'certificate';

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  credentials?: Record<string, any>;
}

export class CreateThreatFeedDto {
  @ApiProperty()
  @IsString()
  @Length(1, 255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  @Length(1, 50)
  type: string;

  @ApiProperty()
  @IsString()
  url: string;

  @ApiProperty()
  @IsString()
  @Length(1, 50)
  format: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ThreatFeedConfigDto)
  authConfig?: ThreatFeedConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduleCron?: string = '0 * * * *';

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidenceThreshold?: number = 0.5;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  severityMapping?: Record<string, string>;
}

export class ThreatFeedListQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class ThreatIndicatorDto {
  @ApiProperty()
  @IsString()
  @Length(1, 50)
  type: string;

  @ApiProperty()
  @IsString()
  value: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(AlertSeverity)
  severity: AlertSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidence?: number = 0.5;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsEnum(MitreTactic, { each: true })
  mitreTactics?: MitreTactic[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  mitreTechniques?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => MitreActorDto)
  threatActors?: MitreActorDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  killChainPhases?: string[];

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  firstSeenAt: Date;

  @ApiProperty()
  @IsDate()
  @Type(() => Date)
  lastSeenAt: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  expirationDate?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sourceReferences?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  enrichmentData?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isBlocklisted?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  blocklistReason?: string;
}

export class AlertResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  severity: AlertSeverity;

  @ApiProperty()
  status: AlertStatus;

  @ApiProperty()
  source: AlertSource;

  @ApiProperty()
  sourceId: string;

  @ApiProperty()
  ruleId: string;

  @ApiProperty()
  ruleName: string;

  @ApiProperty()
  correlationId: string;

  @ApiProperty()
  entities: Array<any>;

  @ApiProperty()
  mitreTactics: MitreTactic[];

  @ApiProperty()
  mitreTechniques: string[];

  @ApiProperty()
  threatActors: Array<any>;

  @ApiProperty()
  indicators: Array<any>;

  @ApiProperty()
  observables: Array<any>;

  @ApiProperty()
  rawEvent: Record<string, any>;

  @ApiProperty()
  enrichmentData: Record<string, any>;

  @ApiProperty()
  riskScore: number;

  @ApiProperty()
  confidence: number;

  @ApiProperty()
  assigneeId: string;

  @ApiProperty()
  assignedAt: Date;

  @ApiProperty()
  acknowledgedAt: Date;

  @ApiProperty()
  acknowledgedBy: string;

  @ApiProperty()
  triagedAt: Date;

  @ApiProperty()
  triagedBy: string;

  @ApiProperty()
  resolvedAt: Date;

  @ApiProperty()
  resolvedBy: string;

  @ApiProperty()
  resolution: string;

  @ApiProperty()
  resolutionCategory: string;

  @ApiProperty()
  falsePositiveReason: string;

  @ApiProperty()
  suppressionReason: string;

  @ApiProperty()
  suppressedUntil: Date;

  @ApiProperty()
  escalatedAt: Date;

  @ApiProperty()
  escalatedTo: string;

  @ApiProperty()
  incidentId: string;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  customFields: Record<string, any>;

  @ApiProperty()
  firstSeenAt: Date;

  @ApiProperty()
  lastSeenAt: Date;

  @ApiProperty()
  count: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  createdBy: string;
}

export class IncidentResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  severity: IncidentSeverity;

  @ApiProperty()
  status: IncidentStatus;

  @ApiProperty()
  correlationId: string;

  @ApiProperty()
  alertIds: string[];

  @ApiProperty()
  entities: Array<any>;

  @ApiProperty()
  mitreTactics: MitreTactic[];

  @ApiProperty()
  mitreTechniques: string[];

  @ApiProperty()
  threatActors: Array<any>;

  @ApiProperty()
  killChainPhases: Array<any>;

  @ApiProperty()
  attackVector: string;

  @ApiProperty()
  initialAccessMethod: string;

  @ApiProperty()
  impactAssessment: Record<string, any>;

  @ApiProperty()
  containmentActions: Array<any>;

  @ApiProperty()
  eradicationActions: Array<any>;

  @ApiProperty()
  recoveryActions: Array<any>;

  @ApiProperty()
  timeline: Array<any>;

  @ApiProperty()
  evidence: Array<any>;

  @ApiProperty()
  assigneeId: string;

  @ApiProperty()
  commanderId: string;

  @ApiProperty()
  teamMembers: Array<any>;

  @ApiProperty()
  slaBreachedAt: Date;

  @ApiProperty()
  targetResolutionAt: Date;

  @ApiProperty()
  actualResolutionAt: Date;

  @ApiProperty()
  closedAt: Date;

  @ApiProperty()
  closedBy: string;

  @ApiProperty()
  rootCause: string;

  @ApiProperty()
  lessonsLearned: string;

  @ApiProperty()
  postIncidentReport: string;

  @ApiProperty()
  postIncidentReportUrl: string;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  customFields: Record<string, any>;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  createdBy: string;
}

export class PlaybookResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  status: PlaybookStatus;

  @ApiProperty()
  triggerType: PlaybookTriggerType;

  @ApiProperty()
  triggerConfig: Record<string, any>;

  @ApiProperty()
  steps: Array<any>;

  @ApiProperty()
  variables: Record<string, any>;

  @ApiProperty()
  globalTimeoutSeconds: number;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  version: number;

  @ApiProperty()
  isTemplate: boolean;

  @ApiProperty()
  templateId: string;

  @ApiProperty()
  executionCount: number;

  @ApiProperty()
  successCount: number;

  @ApiProperty()
  failureCount: number;

  @ApiProperty()
  avgExecutionTimeSeconds: number;

  @ApiProperty()
  lastExecutedAt: Date;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty()
  publishedAt: Date;

  @ApiProperty()
  publishedBy: string;
}

export class PlaybookExecutionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  playbookId: string;

  @ApiProperty()
  triggerType: PlaybookTriggerType;

  @ApiProperty()
  triggerData: Record<string, any>;

  @ApiProperty()
  correlationId: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  currentStepId: string;

  @ApiProperty()
  stepResults: Record<string, any>;

  @ApiProperty()
  variables: Record<string, any>;

  @ApiProperty()
  errorMessage: string;

  @ApiProperty()
  errorStepId: string;

  @ApiProperty()
  startedAt: Date;

  @ApiProperty()
  completedAt: Date;

  @ApiProperty()
  durationSeconds: number;

  @ApiProperty()
  triggeredBy: string;

  @ApiProperty()
  triggerSource: string;

  @ApiProperty()
  alertId: string;

  @ApiProperty()
  incidentId: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ThreatFeedResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  type: string;

  @ApiProperty()
  url: string;

  @ApiProperty()
  format: string;

  @ApiProperty()
  authConfig: Record<string, any>;

  @ApiProperty()
  scheduleCron: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  lastFetchedAt: Date;

  @ApiProperty()
  lastSuccessAt: Date;

  @ApiProperty()
  lastError: string;

  @ApiProperty()
  indicatorsCount: number;

  @ApiProperty()
  newIndicatorsCount: number;

  @ApiProperty()
  updatedIndicatorsCount: number;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  confidenceThreshold: number;

  @ApiProperty()
  severityMapping: Record<string, any>;

  @ApiProperty()
  createdBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ThreatIndicatorResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organizationId: string;

  @ApiProperty()
  feedId: string;

  @ApiProperty()
  type: string;

  @ApiProperty()
  value: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  severity: AlertSeverity;

  @ApiProperty()
  confidence: number;

  @ApiProperty()
  tags: string[];

  @ApiProperty()
  mitreTactics: MitreTactic[];

  @ApiProperty()
  mitreTechniques: string[];

  @ApiProperty()
  threatActors: Array<any>;

  @ApiProperty()
  killChainPhases: string[];

  @ApiProperty()
  firstSeenAt: Date;

  @ApiProperty()
  lastSeenAt: Date;

  @ApiProperty()
  expirationDate: Date;

  @ApiProperty()
  sourceReferences: string[];

  @ApiProperty()
  relatedIndicators: Array<any>;

  @ApiProperty()
  enrichmentData: Record<string, any>;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  isBlocklisted: boolean;

  @ApiProperty()
  blocklistReason: string;

  @ApiProperty()
  blocklistedAt: Date;

  @ApiProperty()
  blocklistedBy: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}