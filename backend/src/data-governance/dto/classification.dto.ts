import { IsString, IsOptional, IsEnum, IsNumber, IsUUID, IsBoolean, IsArray, ValidateNested, IsObject, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ClassificationLevel, ClassificationCategory } from '../entities/data-classification.entity';

export class CreateClassificationDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(ClassificationLevel)
  level: ClassificationLevel;

  @IsEnum(ClassificationCategory)
  category: ClassificationCategory;

  @IsString()
  systemName: string;

  @IsString()
  entityName: string;

  @IsOptional()
  @IsString()
  fieldName?: string;

  @IsOptional()
  @IsString()
  dataType?: string;

  @IsOptional()
  @IsString()
  piiType?: string;

  @IsOptional()
  @IsBoolean()
  containsPii?: boolean;

  @IsOptional()
  @IsBoolean()
  containsPhi?: boolean;

  @IsOptional()
  @IsBoolean()
  containsPci?: boolean;

  @IsOptional()
  @IsBoolean()
  containsCredentials?: boolean;

  @IsOptional()
  @IsNumber()
  retentionPeriodDays?: number;

  @IsOptional()
  @IsBoolean()
  encryptionRequired?: boolean;

  @IsOptional()
  @IsBoolean()
  maskingRequired?: boolean;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AccessRestrictionsDto)
  accessRestrictions?: AccessRestrictionsDto;

  @IsOptional()
  @IsString()
  handlingInstructions?: string;

  @IsOptional()
  @IsString()
  disposalInstructions?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SharingRestrictionsDto)
  sharingRestrictions?: SharingRestrictionsDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceTags?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  riskScore?: number;

  @IsOptional()
  @IsString()
  businessCriticality?: string;

  @IsOptional()
  @IsUUID()
  dataOwnerId?: string;

  @IsOptional()
  @IsUUID()
  dataStewardId?: string;
}

export class AccessRestrictionsDto {
  @IsArray()
  @IsString({ each: true })
  allowedRoles: string[];

  @IsArray()
  @IsString({ each: true })
  deniedRoles: string[];

  @IsBoolean()
  requiresApproval: boolean;

  @IsOptional()
  @IsUUID()
  approvalWorkflowId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  geographicRestrictions?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => TimeRestrictionsDto)
  timeRestrictions?: TimeRestrictionsDto;
}

export class TimeRestrictionsDto {
  @IsString()
  start: string;

  @IsString()
  end: string;

  @IsString()
  timezone: string;
}

export class SharingRestrictionsDto {
  @IsEnum(['allowed', 'restricted', 'prohibited'])
  internalSharing: 'allowed' | 'restricted' | 'prohibited';

  @IsEnum(['allowed', 'restricted', 'prohibited'])
  externalSharing: 'allowed' | 'restricted' | 'prohibited';

  @IsBoolean()
  requiresAgreement: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedRecipients?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  prohibitedRecipients?: string[];
}

export class UpdateClassificationDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(ClassificationLevel)
  level?: ClassificationLevel;

  @IsOptional()
  @IsEnum(ClassificationCategory)
  category?: ClassificationCategory;

  @IsOptional()
  @IsString()
  systemName?: string;

  @IsOptional()
  @IsString()
  entityName?: string;

  @IsOptional()
  @IsString()
  fieldName?: string;

  @IsOptional()
  @IsString()
  dataType?: string;

  @IsOptional()
  @IsString()
  piiType?: string;

  @IsOptional()
  @IsBoolean()
  containsPii?: boolean;

  @IsOptional()
  @IsBoolean()
  containsPhi?: boolean;

  @IsOptional()
  @IsBoolean()
  containsPci?: boolean;

  @IsOptional()
  @IsBoolean()
  containsCredentials?: boolean;

  @IsOptional()
  @IsNumber()
  retentionPeriodDays?: number;

  @IsOptional()
  @IsBoolean()
  encryptionRequired?: boolean;

  @IsOptional()
  @IsBoolean()
  maskingRequired?: boolean;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AccessRestrictionsDto)
  accessRestrictions?: AccessRestrictionsDto;

  @IsOptional()
  @IsString()
  handlingInstructions?: string;

  @IsOptional()
  @IsString()
  disposalInstructions?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SharingRestrictionsDto)
  sharingRestrictions?: SharingRestrictionsDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceTags?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  riskScore?: number;

  @IsOptional()
  @IsString()
  businessCriticality?: string;

  @IsOptional()
  @IsUUID()
  dataOwnerId?: string;

  @IsOptional()
  @IsUUID()
  dataStewardId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ClassifyDataDto {
  @IsString()
  systemName: string;

  @IsString()
  entityName: string;

  @IsOptional()
  @IsString()
  fieldName?: string;

  @IsOptional()
  @IsString()
  dataType?: string;

  @IsArray()
  sampleValues: any[];

  @IsOptional()
  @IsUUID()
  existingClassificationId?: string;
}

export class BulkClassifyDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ClassifyDataDto)
  items: ClassifyDataDto[];
}

export class ClassificationQueryDto {
  @IsOptional()
  @IsEnum(ClassificationLevel)
  level?: ClassificationLevel;

  @IsOptional()
  @IsEnum(ClassificationCategory)
  category?: ClassificationCategory;

  @IsOptional()
  @IsString()
  systemName?: string;

  @IsOptional()
  @IsString()
  entityName?: string;

  @IsOptional()
  @IsBoolean()
  containsPii?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
