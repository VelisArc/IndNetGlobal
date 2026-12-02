import {
  IsString,
  IsOptional,
  IsEnum,
  IsBoolean,
  IsUUID,
  IsArray,
  ValidateNested,
  IsObject,
  IsNumber,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  AiTemplateType,
  AiTemplateStatus,
  AiModelProvider,
} from '../entities/ai-template.entity';

export class TemplateVariableDto {
  @IsString()
  name: string;

  @IsString()
  label: string;

  @IsEnum(['string', 'number', 'boolean', 'date', 'select', 'multiselect', 'textarea', 'json'])
  type: 'string' | 'number' | 'boolean' | 'date' | 'select' | 'multiselect' | 'textarea' | 'json';

  @IsBoolean()
  required: boolean;

  @IsOptional()
  default?: any;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @IsOptional()
  @IsString()
  validation?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  depends_on?: string;

  @IsOptional()
  conditional_value?: any;
}

export class ModelConfigDto {
  @IsEnum(AiModelProvider)
  provider: AiModelProvider;

  @IsString()
  model: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(2)
  temperature?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  max_tokens?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  top_p?: number;

  @IsOptional()
  @IsNumber()
  @Min(-2)
  @Max(2)
  frequency_penalty?: number;

  @IsOptional()
  @IsNumber()
  @Min(-2)
  @Max(2)
  presence_penalty?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  stop_sequences?: string[];
}

export class OutputFormatDto {
  @IsEnum(['text', 'markdown', 'html', 'pdf', 'docx', 'json', 'structured'])
  type: 'text' | 'markdown' | 'html' | 'pdf' | 'docx' | 'json' | 'structured';

  @IsOptional()
  @IsObject()
  schema?: any;

  @IsOptional()
  @IsString()
  template?: string;
}

export class ExampleDto {
  @IsObject()
  input: Record<string, any>;

  @IsString()
  output: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class ValidationRuleDto {
  @IsString()
  rule: string;

  @IsString()
  error_message: string;

  @IsEnum(['error', 'warning'])
  severity: 'error' | 'warning';
}

export class PostProcessingStepDto {
  @IsEnum(['replace', 'format', 'validate', 'transform', 'enrich'])
  type: 'replace' | 'format' | 'validate' | 'transform' | 'enrich';

  @IsObject()
  config: any;
}

export class PostProcessingDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PostProcessingStepDto)
  steps: PostProcessingStepDto[];
}

export class CreateAiTemplateDto {
  @IsUUID()
  organization_id: string;

  @IsEnum(AiTemplateType)
  template_type: AiTemplateType;

  @IsString()
  @Min(1)
  @Max(200)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(AiTemplateStatus)
  status?: AiTemplateStatus;

  @IsOptional()
  @IsBoolean()
  is_system?: boolean;

  @IsOptional()
  @IsBoolean()
  is_public?: boolean;

  @IsString()
  prompt_template: string;

  @IsOptional()
  @IsString()
  system_prompt?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TemplateVariableDto)
  variables?: TemplateVariableDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ModelConfigDto)
  model_config?: ModelConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => OutputFormatDto)
  output_format?: OutputFormatDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExampleDto)
  examples?: ExampleDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ValidationRuleDto)
  validation_rules?: ValidationRuleDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => PostProcessingDto)
  post_processing?: PostProcessingDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}