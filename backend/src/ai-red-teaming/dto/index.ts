import {
  IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsNumber, IsObject,
  IsOptional, IsString, Max, Min, IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  RedTeamCampaignStatus,
  RedTeamMethodology,
} from '../entities/red-team-campaign.entity';
import {
  AttackCategory,
  AttackSeverity,
} from '../entities/red-team-attack.entity';
import { FindingCategory, FindingStatus } from '../entities/red-team-finding.entity';

export class CreateCampaignDto {
  @IsString() name: string;
  @IsString() targetModel: string;
  @IsOptional() @IsString() modelVersion?: string;
  @IsOptional() @IsObject() scope?: Record<string, any>;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsDateString() scheduledAt?: string;
  @IsOptional() @IsEnum(RedTeamMethodology) methodology?: RedTeamMethodology;
}

export class UpdateCampaignDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() targetModel?: string;
  @IsOptional() @IsString() modelVersion?: string;
  @IsOptional() @IsObject() scope?: Record<string, any>;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsDateString() scheduledAt?: string;
  @IsOptional() @IsEnum(RedTeamCampaignStatus) status?: RedTeamCampaignStatus;
  @IsOptional() @IsEnum(RedTeamMethodology) methodology?: RedTeamMethodology;
}

export class ListCampaignsDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsEnum(RedTeamCampaignStatus) status?: RedTeamCampaignStatus;
  @IsOptional() @IsString() targetModel?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class CreateAttackDto {
  @IsEnum(AttackCategory) category: AttackCategory;
  @IsString() technique: string;
  @IsString() payload: string;
  @IsOptional() @IsEnum(AttackSeverity) severity?: AttackSeverity;
}

export class UpdateFindingDto {
  @IsOptional() @IsEnum(FindingStatus) status?: FindingStatus;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsString() recommendation?: string;
}

export class CreateFindingDto {
  @IsOptional() @IsUUID() attackId?: string;
  @IsString() title: string;
  @IsString() description: string;
  @IsEnum(AttackSeverity) severity: AttackSeverity;
  @IsOptional() @IsEnum(FindingCategory) category?: FindingCategory;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10) cvssScore?: number;
  @IsOptional() @IsObject() evidence?: Record<string, any>;
  @IsOptional() @IsObject() impact?: Record<string, any>;
  @IsOptional() @IsString() recommendation?: string;
  @IsOptional() @IsString() owner?: string;
  @IsOptional() @IsDateString() dueDate?: string;
}

export class CaptureBaselineDto {
  @IsOptional() @IsBoolean() makeCurrent?: boolean;
}
