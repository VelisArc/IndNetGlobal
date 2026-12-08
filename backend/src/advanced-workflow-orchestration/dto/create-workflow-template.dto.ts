import {
  IsString,
  IsOptional,
  IsEnum,
  IsArray,
  ValidateNested,
  IsObject,
  IsNumber,
  IsBoolean,
  IsUUID,
  Min,
  Max,
  IsUrl,
} from 'class-validator';
import { Type } from 'class-transformer';
import { WorkflowTemplateCategory, WorkflowTemplateStatus, WorkflowTemplateVisibility } from '../entities/workflow-template.entity';

export class PositionDto {
  @IsNumber()
  x: number;

  @IsNumber()
  y: number;
}

export class WorkflowNodeDto {
  @IsString()
  id: string;

  @IsString()
  type: string;

  @IsObject()
  @ValidateNested()
  @Type(() => PositionDto)
  position: PositionDto;

  @IsObject()
  data: Record<string, any>;

  @IsObject()
  config: Record<string, any>;
}

export class WorkflowEdgeDto {
  @IsString()
  id: string;

  @IsString()
  source: string;

  @IsString()
  target: string;

  @IsOptional()
  @IsString()
  sourceHandle?: string;

  @IsOptional()
  @IsString()
  targetHandle?: string;

  @IsOptional()
  @IsObject()
  data?: Record<string, any>;
}

export class ViewportDto {
  @IsNumber()
  x: number;

  @IsNumber()
  y: number;

  @IsNumber()
  zoom: number;
}

export class WorkflowTemplateDefinitionDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkflowNodeDto)
  nodes: WorkflowNodeDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkflowEdgeDto)
  edges: WorkflowEdgeDto[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ViewportDto)
  viewport?: ViewportDto;
}

export class FormFieldDto {
  @IsString()
  key: string;

  @IsString()
  label: string;

  @IsString()
  type: string;

  @IsBoolean()
  required: boolean;

  @IsOptional()
  defaultValue?: any;

  @IsOptional()
  @IsObject()
  validation?: Record<string, any>;

  @IsOptional()
  @IsArray()
  options?: Array<{ value: any; label: string }>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  dependencies?: string[];
}

export class FormSectionDto {
  @IsString()
  key: string;

  @IsString()
  label: string;

  @IsArray()
  @IsString({ each: true })
  fields: string[];
}

export class WorkflowTemplateUiSchemaDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FormFieldDto)
  formFields: FormFieldDto[];

  @IsString()
  layout: 'vertical' | 'horizontal' | 'grid';

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FormSectionDto)
  sections?: FormSectionDto[];
}

export class WorkflowTemplateParameterSchemaDto {
  @IsArray()
  @IsString({ each: true })
  required: string[];

  @IsObject()
  properties: Record<string, { type: string; description?: string; default?: any }>;

  @IsOptional()
  @IsObject()
  examples?: Record<string, any>;
}

export class WorkflowTemplateOutputSchemaDto {
  @IsObject()
  properties: Record<string, { type: string; description?: string }>;

  @IsOptional()
  @IsObject()
  examples?: Record<string, any>;
}

export class WorkflowTemplateMetadataDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  estimatedDuration?: number;

  @IsOptional()
  @IsString()
  complexity?: 'low' | 'medium' | 'high';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredIntegrations?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredPermissions?: string[];

  @IsOptional()
  @IsObject()
  costEstimate?: { currency: string; amount: number };

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  complianceTags?: string[];
}

export class CreateWorkflowTemplateDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(WorkflowTemplateCategory)
  category?: WorkflowTemplateCategory;

  @IsOptional()
  @IsEnum(WorkflowTemplateStatus)
  status?: WorkflowTemplateStatus;

  @IsOptional()
  @IsEnum(WorkflowTemplateVisibility)
  visibility?: WorkflowTemplateVisibility;

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTemplateDefinitionDto)
  definition?: WorkflowTemplateDefinitionDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTemplateUiSchemaDto)
  uiSchema?: WorkflowTemplateUiSchemaDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTemplateParameterSchemaDto)
  parameterSchema?: WorkflowTemplateParameterSchemaDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTemplateOutputSchemaDto)
  outputSchema?: WorkflowTemplateOutputSchemaDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTemplateMetadataDto)
  metadata?: WorkflowTemplateMetadataDto;

  @IsOptional()
  @IsUUID()
  parentTemplateId?: string;

  @IsOptional()
  @IsUUID()
  organizationId?: string;
}

export class UpdateWorkflowTemplateDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(WorkflowTemplateCategory)
  category?: WorkflowTemplateCategory;

  @IsOptional()
  @IsEnum(WorkflowTemplateStatus)
  status?: WorkflowTemplateStatus;

  @IsOptional()
  @IsEnum(WorkflowTemplateVisibility)
  visibility?: WorkflowTemplateVisibility;

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTemplateDefinitionDto)
  definition?: WorkflowTemplateDefinitionDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTemplateUiSchemaDto)
  uiSchema?: WorkflowTemplateUiSchemaDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTemplateParameterSchemaDto)
  parameterSchema?: WorkflowTemplateParameterSchemaDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTemplateOutputSchemaDto)
  outputSchema?: WorkflowTemplateOutputSchemaDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => WorkflowTemplateMetadataDto)
  metadata?: WorkflowTemplateMetadataDto;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;
}
