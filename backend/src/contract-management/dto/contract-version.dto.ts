import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  ValidateNested,
  IsArray,
  IsBoolean,
  IsNumber,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VersionStatus } from '../entities/contract-version.entity';

export class ContractChangesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  added?: Array<{ section: string; content: string }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  modified?: Array<{ section: string; oldContent: string; newContent: string }>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  removed?: Array<{ section: string; content: string }>;
}

export class ComparisonReportDto {
  @ApiProperty()
  @IsNumber()
  similarityScore: number;

  @ApiProperty()
  @IsNumber()
  wordCountDiff: number;

  @ApiProperty()
  @IsNumber()
  clauseChanges: number;

  @ApiProperty()
  @IsNumber()
  riskScoreDiff: number;
}

export class CreateContractVersionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(VersionStatus)
  status?: VersionStatus;

  @ApiProperty()
  @IsString()
  changeSummary: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ContractChangesDto)
  changes?: ContractChangesDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  fullContent?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isMajorVersion?: boolean;
}

export class UpdateContractVersionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(VersionStatus)
  status?: VersionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  changeSummary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => ContractChangesDto)
  changes?: ContractChangesDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  fullContent?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isMajorVersion?: boolean;
}

export class ContractVersionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(VersionStatus)
  status?: VersionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isMajorVersion?: boolean;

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
  sortBy?: string = 'versionNumber';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc' = 'desc';
}

export class CompareVersionsDto {
  @ApiProperty()
  @IsUUID()
  versionAId: string;

  @ApiProperty()
  @IsUUID()
  versionBId: string;
}