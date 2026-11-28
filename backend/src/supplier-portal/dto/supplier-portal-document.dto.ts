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
  IsDate,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PortalDocumentType,
  PortalDocumentStatus,
} from '../entities/supplier-portal-document.entity';

export class UploadDocumentDto {
  @ApiProperty()
  @IsUUID()
  supplierId: string;

  @ApiProperty({ enum: PortalDocumentType })
  @IsEnum(PortalDocumentType)
  type: PortalDocumentType;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fileName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  fileSize?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  checksum?: string;

  @ApiPropertyOptional({ enum: PortalDocumentStatus })
  @IsOptional()
  @IsEnum(PortalDocumentStatus)
  status?: PortalDocumentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    category?: string;
    confidentiality?: 'public' | 'internal' | 'confidential' | 'restricted';
    retentionPeriodYears?: number;
    expiryDate?: Date;
    renewalRequired?: boolean;
    customFields?: Record<string, any>;
  };
}

export class UpdateDocumentDto {
  @ApiPropertyOptional({ enum: PortalDocumentType })
  @IsOptional()
  @IsEnum(PortalDocumentType)
  type?: PortalDocumentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: PortalDocumentStatus })
  @IsOptional()
  @IsEnum(PortalDocumentStatus)
  status?: PortalDocumentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: {
    tags?: string[];
    category?: string;
    confidentiality?: 'public' | 'internal' | 'confidential' | 'restricted';
    retentionPeriodYears?: number;
    expiryDate?: Date;
    renewalRequired?: boolean;
    customFields?: Record<string, any>;
  };
}

export class DocumentQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: PortalDocumentType })
  @IsOptional()
  @IsEnum(PortalDocumentType)
  type?: PortalDocumentType;

  @ApiPropertyOptional({ enum: PortalDocumentStatus })
  @IsOptional()
  @IsEnum(PortalDocumentStatus)
  status?: PortalDocumentStatus;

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
  @IsString()
  confidentiality?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  expiringSoon?: boolean;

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
