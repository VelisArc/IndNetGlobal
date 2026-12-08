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
  JourneyStatus,
  JourneyStepType,
  ChannelType,
  TriggerType,
  ActionType,
  ConditionOperator,
  ParticipantStatus,
} from '../entities/customer-journey.entity';

export class CreateJourneyDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  trigger?: Record<string, any>;

  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;

  @IsOptional()
  @IsObject()
  entryCriteria?: Record<string, any>;

  @IsOptional()
  @IsObject()
  exitCriteria?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  goals?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;

  @IsOptional()
  @IsUUID()
  templateId?: string;
}

export class UpdateJourneyDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(JourneyStatus)
  status?: JourneyStatus;

  @IsOptional()
  @IsObject()
  trigger?: Record<string, any>;

  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;

  @IsOptional()
  @IsObject()
  entryCriteria?: Record<string, any>;

  @IsOptional()
  @IsObject()
  exitCriteria?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  goals?: Record<string, any>[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class JourneyFilterDto {
  @IsOptional()
  @IsEnum(JourneyStatus)
  status?: JourneyStatus;

  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;

  @IsOptional()
  @IsUUID()
  templateId?: string;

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

export class CreateJourneyStepDto {
  @IsString()
  @Length(1, 100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(JourneyStepType)
  stepType: JourneyStepType;

  @IsNumber()
  @Min(0)
  orderIndex: number;

  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @IsOptional()
  @IsObject()
  actionConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  conditionConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  waitConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  splitConfig?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  connections?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  errorHandling?: Record<string, any>;
}

export class UpdateJourneyStepDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  orderIndex?: number;

  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @IsOptional()
  @IsObject()
  actionConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  conditionConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  waitConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  splitConfig?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  connections?: Record<string, any>[];

  @IsOptional()
  @IsObject()
  errorHandling?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ReorderStepsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  steps: { id: string; orderIndex: number }[];
}

export class AddParticipantDto {
  @IsUUID()
  contactId: string;

  @IsOptional()
  @IsString()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;

  @IsOptional()
  @IsObject()
  contactAttributes?: Record<string, any>;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;
}

export class BulkAddParticipantsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddParticipantDto)
  participants: AddParticipantDto[];
}

export class ParticipantFilterDto {
  @IsOptional()
  @IsEnum(ParticipantStatus)
  status?: ParticipantStatus;

  @IsOptional()
  @IsUUID()
  contactId?: string;

  @IsOptional()
  @IsUUID()
  currentStepId?: string;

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
  limit?: number = 50;

  @IsOptional()
  @IsString()
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString()
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}

export class UpdateParticipantDto {
  @IsOptional()
  @IsEnum(ParticipantStatus)
  status?: ParticipantStatus;

  @IsOptional()
  @IsUUID()
  currentStepId?: string;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsOptional()
  @IsString()
  exitReason?: string;
}

export class CreateTemplateDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  category?: string;

  @IsObject()
  journeyDefinition: Record<string, any>;

  @IsOptional()
  @IsObject()
  previewData?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  parameters?: Record<string, any>[];

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class UpdateTemplateDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  category?: string;

  @IsOptional()
  @IsObject()
  journeyDefinition?: Record<string, any>;

  @IsOptional()
  @IsObject()
  previewData?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  parameters?: Record<string, any>[];

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class TemplateFilterDto {
  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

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

export class CreateSegmentDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsObject()
  criteria: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isDynamic?: boolean;
}

export class UpdateSegmentDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  criteria?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isDynamic?: boolean;
}

export class CreateABTestDto {
  @IsString()
  @Length(1, 255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsUUID()
  journeyId: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  variants: Record<string, any>[];

  @IsOptional()
  @IsObject()
  trafficAllocation?: Record<string, number>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  goals?: Record<string, any>[];
}

export class UpdateABTestDto {
  @IsOptional()
  @IsString()
  @Length(1, 255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  trafficAllocation?: Record<string, number>;

  @IsOptional()
  @IsString()
  status?: string;
}

export class CreatePersonalizationRuleDto {
  @IsUUID()
  journeyId: string;

  @IsString()
  @Length(1, 100)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsObject()
  condition: Record<string, any>;

  @IsObject()
  personalization: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;
}

export class UpdatePersonalizationRuleDto {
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
  personalization?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priority?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AnalyticsFilterDto {
  @IsOptional()
  @Type(() => Date)
  startDate?: Date;

  @IsOptional()
  @Type(() => Date)
  endDate?: Date;

  @IsOptional()
  @IsUUID()
  journeyId?: string;
}

export class JourneyResultDto {
  id: string;
  name: string;
  status: JourneyStatus;
  version: number;
  stepsCount: number;
  participantsCount: number;
  createdBy: string;
  activatedAt?: Date;
  createdAt: Date;
}

export class JourneyStepResultDto {
  id: string;
  name: string;
  stepType: JourneyStepType;
  orderIndex: number;
  isActive: boolean;
}

export class ParticipantResultDto {
  id: string;
  contactId: string;
  contactEmail?: string;
  status: ParticipantStatus;
  currentStepId?: string;
  enteredAt?: Date;
  lastActivityAt?: Date;
  completedAt?: Date;
}

export class TemplateResultDto {
  id: string;
  name: string;
  category?: string;
  isPublic: boolean;
  isActive: boolean;
  usageCount: number;
  rating: number;
  createdAt: Date;
}

export class SegmentResultDto {
  id: string;
  name: string;
  isDynamic: boolean;
  estimatedSize: number;
  lastCalculatedAt?: Date;
  createdAt: Date;
}

export class ABTestResultDto {
  id: string;
  name: string;
  journeyId: string;
  status: string;
  variantsCount: number;
  startedAt?: Date;
  endedAt?: Date;
  createdAt: Date;
}