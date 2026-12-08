import { IsString, IsOptional, IsEnum, IsUUID, IsObject, ValidateNested, IsArray, IsNumber, Min, Max, IsBoolean, IsDate, IsInt, IsUrl } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DocumentType,
  DocumentStatus,
  ProcessingStage,
  ExtractionMethod,
  ValidationStatus,
} from '../entities/intelligent-document.entity';

export class DocumentFileInfoDto {
  @ApiProperty()
  @IsString()
  originalName: string;

  @ApiProperty()
  @IsString()
  mimeType: string;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  size: number;

  @ApiProperty()
  @IsString()
  hash: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  pages?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  dimensions?: { width: number; height: number };

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  encoding?: string;
}

export class DocumentStorageDto {
  @ApiProperty()
  @IsEnum(['s3', 'gcs', 'azure', 'local'])
  provider: 's3' | 'gcs' | 'azure' | 'local';

  @ApiProperty()
  @IsString()
  bucket: string;

  @ApiProperty()
  @IsString()
  key: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  region?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  cdnUrl?: string;
}

export class DocumentMetadataDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(['low', 'normal', 'high', 'urgent'])
  priority?: 'low' | 'normal' | 'high' | 'urgent';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  projectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  businessUnit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceLabels?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  retentionDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customFields?: Record<string, any>;
}

export class CreateDocumentDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DocumentType })
  @IsEnum(DocumentType)
  type: DocumentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sourceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => DocumentFileInfoDto)
  fileInfo: DocumentFileInfoDto;

  @ApiProperty()
  @ValidateNested()
  @Type(() => DocumentStorageDto)
  storage: DocumentStorageDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DocumentMetadataDto)
  metadata?: DocumentMetadataDto;
}

export class DocumentProcessingConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  ocr?: {
    engine: 'tesseract' | 'aws_textract' | 'google_vision' | 'azure_form_recognizer' | 'custom';
    language: string;
    options?: Record<string, any>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  classification?: {
    model: string;
    threshold: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  extraction?: {
    method: ExtractionMethod;
    modelVersion: string;
    fields: Array<{
      name: string;
      type: string;
      required: boolean;
      description?: string;
    }>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  validation?: {
    rules: Array<{
      name: string;
      type: 'required' | 'format' | 'range' | 'cross_field' | 'business_logic' | 'external_lookup';
      field?: string;
      parameters: Record<string, any>;
    }>;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  enrichment?: {
    lookups: Array<{
      field: string;
      source: string;
    }>;
    entityLinking: boolean;
    nlpAnalysis: boolean;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  routing?: {
    destination: string;
    destinationType: 'system' | 'queue' | 'webhook' | 'email' | 'api' | 'human_review';
    rules?: Array<{
      condition: string;
      destination: string;
      priority: number;
    }>;
  };
}

export class ProcessDocumentDto {
  @ApiProperty()
  @IsUUID()
  documentId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => DocumentProcessingConfigDto)
  config?: DocumentProcessingConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  pipelineId?: string;
}

export class ExtractionFieldDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsObject()
  value: any;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidence: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  bbox?: number[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @ApiProperty()
  @IsEnum(['string', 'number', 'date', 'currency', 'percentage', 'boolean', 'array', 'object'])
  dataType: 'string' | 'number' | 'date' | 'currency' | 'percentage' | 'boolean' | 'array' | 'object';

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ValidationStatus)
  validationStatus?: ValidationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  validationError?: string;
}

export class ValidationRuleDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsEnum(['required', 'format', 'range', 'cross_field', 'business_logic', 'external_lookup'])
  type: 'required' | 'format' | 'range' | 'cross_field' | 'business_logic' | 'external_lookup';

  @ApiProperty()
  @IsEnum(ValidationStatus)
  status: ValidationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  message?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  field?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  expectedValue?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  actualValue?: any;
}

export class AnnotationDto {
  @ApiProperty()
  @IsUUID()
  documentId: string;

  @ApiProperty()
  @IsString()
  annotatorId: string;

  @ApiProperty()
  @IsString()
  annotatorName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @ApiProperty()
  @ValidateNested()
  @Type(() => Object)
  annotation: {
    type: 'highlight' | 'rectangle' | 'polygon' | 'text' | 'sticky_note' | 'stamp' | 'signature' | 'redaction';
    bbox: [number, number, number, number];
    color?: string;
    text?: string;
    metadata?: Record<string, any>;
  };
}

export class PipelineStageConfigDto {
  @ApiProperty()
  @IsEnum(ProcessingStage)
  name: ProcessingStage;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsObject()
  configuration: Record<string, any>;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(3600)
  timeoutSeconds: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  retryPolicy?: {
    maxRetries: number;
    backoffMultiplier: number;
    maxBackoffSeconds: number;
  };

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  fallbackStage?: string;
}

export class PipelineTriggerDto {
  @ApiProperty()
  @IsArray()
  @IsEnum(DocumentType, { each: true })
  documentTypes: DocumentType[];

  @ApiProperty()
  @IsArray()
  @IsString({ each: true })
  sources: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadataFilters?: Record<string, any>;
}

export class PipelineRoutingDto {
  @ApiProperty()
  @IsString()
  defaultDestination: string;

  @ApiProperty()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => Object)
  rules: Array<{
    condition: string;
    destination: string;
    priority: number;
  }>;
}

export class CreatePipelineDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @ValidateNested({ each: true })
  @Type(() => PipelineStageConfigDto)
  stages: PipelineStageConfigDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PipelineTriggerDto)
  triggers?: PipelineTriggerDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => PipelineRoutingDto)
  routing?: PipelineRoutingDto;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => Object)
  metadata?: Record<string, any>;
}

export class BatchProcessingDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsUUID()
  pipelineId: string;

  @ApiProperty()
  @IsArray()
  @IsUUID('4', { each: true })
  documentIds: string[];
}

export class DocumentQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(DocumentType)
  type?: DocumentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(DocumentStatus)
  status?: DocumentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  correlationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  from?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  to?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  offset?: number = 0;
}

export class ModelTrainingDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsEnum(DocumentType)
  documentType: DocumentType;

  @ApiProperty()
  @IsEnum(['layoutlm', 'donut', 'tesseract', 'custom_llm', 'template', 'hybrid'])
  modelType: string;

  @ApiProperty()
  @ValidateNested()
  @Type(() => Object)
  configuration: Record<string, any>;
}