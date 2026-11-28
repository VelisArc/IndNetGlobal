import { IsString, IsOptional, IsEnum, IsDate, IsArray, ValidateNested, IsObject } from 'class-validator';
import { Type } from 'class-transformer';
import { VersionStatus } from '../entities/api-version.entity';

export class CreateVersionDto {
  @IsString()
  version: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  releaseDate?: Date;

  @IsOptional()
  @IsEnum(VersionStatus)
  status?: VersionStatus;

  @IsOptional()
  @IsString()
  changelog?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BreakingChangeDto)
  breakingChanges?: BreakingChangeDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FeatureDto)
  newFeatures?: FeatureDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BugFixDto)
  bugFixes?: BugFixDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeprecatedEndpointDto)
  deprecatedEndpoints?: DeprecatedEndpointDto[];

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  sunsetDate?: Date;

  @IsOptional()
  isDefault?: boolean;
}

export class BreakingChangeDto {
  @IsString()
  endpoint: string;

  @IsString()
  method: string;

  @IsEnum(['removed', 'modified', 'deprecated'])
  changeType: 'removed' | 'modified' | 'deprecated';

  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  migrationGuide?: string;
}

export class FeatureDto {
  @IsString()
  endpoint: string;

  @IsString()
  method: string;

  @IsString()
  description: string;
}

export class BugFixDto {
  @IsString()
  endpoint: string;

  @IsString()
  method: string;

  @IsString()
  description: string;
}

export class DeprecatedEndpointDto {
  @IsString()
  endpoint: string;

  @IsString()
  method: string;

  @IsString()
  sunsetDate: string;

  @IsOptional()
  @IsString()
  replacement?: string;
}

export class UpdateVersionDto {
  @IsOptional()
  @IsString()
  version?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  releaseDate?: Date;

  @IsOptional()
  @IsEnum(VersionStatus)
  status?: VersionStatus;

  @IsOptional()
  @IsString()
  changelog?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BreakingChangeDto)
  breakingChanges?: BreakingChangeDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FeatureDto)
  newFeatures?: FeatureDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BugFixDto)
  bugFixes?: BugFixDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeprecatedEndpointDto)
  deprecatedEndpoints?: DeprecatedEndpointDto[];

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  sunsetDate?: Date;

  @IsOptional()
  isDefault?: boolean;
}

export class VersionQueryDto {
  @IsOptional()
  @IsEnum(VersionStatus)
  status?: VersionStatus;
}

export class SetDefaultVersionDto {
  @IsString()
  versionId: string;
}

export class PublishVersionDto {
  @IsString()
  versionId: string;
}

export class DeprecateVersionDto {
  @IsString()
  versionId: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  sunsetDate?: Date;
}

export class SunsetVersionDto {
  @IsString()
  versionId: string;
}

export class CompareVersionsDto {
  @IsString()
  version1: string;

  @IsString()
  version2: string;
}

export class GenerateChangelogDto {
  @IsString()
  apiDefinitionId: string;

  @IsString()
  fromVersion: string;

  @IsString()
  toVersion: string;
}