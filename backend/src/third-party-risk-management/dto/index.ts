import {
  IsString, IsOptional, IsEnum, IsInt, Min, Max, IsObject, IsArray,
  IsDateString, IsUUID, IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ThirdPartyCategory, ThirdPartyTier, ThirdPartyStatus } from '../entities/third-party.entity';
import { AssessmentType, AssessmentStatus } from '../entities/third-party-assessment.entity';
import { MonitoringEventType, MonitoringSeverity, MonitoringEventStatus } from '../entities/third-party-monitoring-event.entity';
import { RemediationPriority, RemediationStatus } from '../entities/third-party-remediation.entity';

export class CreateThirdPartyDto {
  @IsString() legalName: string;
  @IsOptional() @IsEnum(ThirdPartyCategory) category?: ThirdPartyCategory;
  @IsOptional() @IsEnum(ThirdPartyTier) tier?: ThirdPartyTier;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @Type(() => Number) @IsNumber() annualSpend?: number;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsString() contactEmail?: string;
  @IsOptional() @IsString() servicesDescription?: string;
  @IsOptional() @IsString() dataAccessLevel?: string;
}

export class UpdateThirdPartyDto {
  @IsOptional() @IsString() legalName?: string;
  @IsOptional() @IsEnum(ThirdPartyCategory) category?: ThirdPartyCategory;
  @IsOptional() @IsEnum(ThirdPartyTier) tier?: ThirdPartyTier;
  @IsOptional() @IsEnum(ThirdPartyStatus) status?: ThirdPartyStatus;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @Type(() => Number) @IsNumber() annualSpend?: number;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsString() contactEmail?: string;
  @IsOptional() @IsString() servicesDescription?: string;
  @IsOptional() @IsString() dataAccessLevel?: string;
}

export class ListThirdPartiesDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsEnum(ThirdPartyStatus) status?: ThirdPartyStatus;
  @IsOptional() @IsEnum(ThirdPartyTier) tier?: ThirdPartyTier;
  @IsOptional() @IsEnum(ThirdPartyCategory) category?: ThirdPartyCategory;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class TransitionStatusDto {
  @IsEnum(ThirdPartyStatus) status: ThirdPartyStatus;
}

export class AssignTierDto {
  @IsEnum(ThirdPartyTier) tier: ThirdPartyTier;
}

export class CreateAssessmentDto {
  @IsOptional() @IsEnum(AssessmentType) assessmentType?: AssessmentType;
  @IsOptional() @IsObject() dimensionScores?: Record<string, number>;
  @IsOptional() @IsArray() findings?: any[];
  @IsOptional() @IsString() assessor?: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsString() notes?: string;
}

export class UpdateAssessmentDto {
  @IsOptional() @IsEnum(AssessmentStatus) status?: AssessmentStatus;
  @IsOptional() @IsObject() dimensionScores?: Record<string, number>;
  @IsOptional() @IsArray() findings?: any[];
  @IsOptional() @IsString() assessor?: string;
  @IsOptional() @IsString() notes?: string;
}

export class IngestMonitoringEventDto {
  @IsEnum(MonitoringEventType) eventType: MonitoringEventType;
  @IsOptional() @IsEnum(MonitoringSeverity) severity?: MonitoringSeverity;
  @IsOptional() @IsString() source?: string;
  @IsString() title: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsDateString() eventDate?: string;
  @IsOptional() @IsObject() evidence?: Record<string, any>;
}

export class UpdateMonitoringEventDto {
  @IsOptional() @IsEnum(MonitoringEventStatus) status?: MonitoringEventStatus;
}

export class CreateRemediationDto {
  @IsOptional() @IsUUID() assessmentId?: string;
  @IsOptional() @IsUUID() monitoringEventId?: string;
  @IsString() action: string;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsEnum(RemediationPriority) priority?: RemediationPriority;
}

export class UpdateRemediationDto {
  @IsOptional() @IsString() action?: string;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsEnum(RemediationPriority) priority?: RemediationPriority;
  @IsOptional() @IsEnum(RemediationStatus) status?: RemediationStatus;
  @IsOptional() @IsString() verificationNotes?: string;
}
