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
  IsEmail,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PortalUserStatus,
  PortalUserRole,
} from '../entities/supplier-portal-user.entity';

export class PortalUserPermissionsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modules?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  actions?: Record<string, string[]>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  dataAccess?: Record<string, any>;
}

export class PortalUserPreferencesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dateFormat?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  notifications?: {
    email: boolean;
    push: boolean;
    sms: boolean;
    inApp: boolean;
    categories: Record<string, boolean>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  dashboard?: {
    layout?: string;
    widgets?: string[];
  };
}

export class CreatePortalUserDto {
  @ApiProperty()
  @IsString()
  firstName: string;

  @ApiProperty()
  @IsString()
  lastName: string;

  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ enum: PortalUserRole })
  @IsOptional()
  @IsEnum(PortalUserRole)
  role?: PortalUserRole;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PortalUserPermissionsDto)
  permissions?: PortalUserPermissionsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PortalUserPreferencesDto)
  preferences?: PortalUserPreferencesDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    externalId?: string;
    sourceSystem?: string;
    customFields?: Record<string, any>;
  };

  @ApiProperty()
  @IsUUID()
  supplierId: string;
}

export class UpdatePortalUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ enum: PortalUserStatus })
  @IsOptional()
  @IsEnum(PortalUserStatus)
  status?: PortalUserStatus;

  @ApiPropertyOptional({ enum: PortalUserRole })
  @IsOptional()
  @IsEnum(PortalUserRole)
  role?: PortalUserRole;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PortalUserPermissionsDto)
  permissions?: PortalUserPermissionsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PortalUserPreferencesDto)
  preferences?: PortalUserPreferencesDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    externalId?: string;
    sourceSystem?: string;
    customFields?: Record<string, any>;
  };
}

export class PortalUserQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: PortalUserStatus })
  @IsOptional()
  @IsEnum(PortalUserStatus)
  status?: PortalUserStatus;

  @ApiPropertyOptional({ enum: PortalUserRole })
  @IsOptional()
  @IsEnum(PortalUserRole)
  role?: PortalUserRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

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