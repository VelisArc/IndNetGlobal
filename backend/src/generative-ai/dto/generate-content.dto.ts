import {
  IsString,
  IsOptional,
  IsUUID,
  IsObject,
  IsEnum,
  IsBoolean,
  IsArray,
  IsInt,
  Min,
  MinLength,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AiGenerationType } from '../entities/ai-generation.entity';

export class GenerateContentDto {
  @IsOptional()
  @IsUUID()
  template_id?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  prompt?: string;

  @IsOptional()
  @IsString()
  system_prompt?: string;

  @IsOptional()
  @IsObject()
  input_variables?: Record<string, any>;

  @IsOptional()
  @IsEnum(AiGenerationType)
  generation_type?: AiGenerationType;

  @IsOptional()
  @IsObject()
  model_config?: {
    provider: string;
    model: string;
    temperature?: number;
    max_tokens?: number;
    top_p?: number;
  };

  @IsOptional()
  @IsBoolean()
  stream?: boolean;

  @IsOptional()
  @IsObject()
  output_format?: {
    type: 'text' | 'markdown' | 'html' | 'pdf' | 'docx' | 'json' | 'structured';
    schema?: any;
    template?: string;
  };

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}

export class ExecuteChainDto {
  @IsUUID()
  chain_id: string;

  @IsOptional()
  @IsObject()
  input_variables?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  async?: boolean;

  @IsOptional()
  @IsObject()
  global_variables?: Record<string, any>;
}

export class CreateChainDto {
  @IsUUID()
  organization_id: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  is_system?: boolean;

  @IsOptional()
  @IsBoolean()
  allow_parallel?: boolean;

  @IsOptional()
  @IsObject()
  global_variables?: Record<string, any>;

  @IsOptional()
  @IsObject()
  chain_config?: {
    stop_on_error?: boolean;
    retry_failed_steps?: boolean;
    max_retries?: number;
    timeout_seconds?: number;
    pass_context?: boolean;
  };

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChainStepDto)
  steps: ChainStepDto[];
}

export class ChainStepDto {
  @IsInt()
  step_order: number;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  prompt_template: string;

  @IsOptional()
  @IsString()
  system_prompt?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChainStepVariableDto)
  variables?: ChainStepVariableDto[];

  @IsOptional()
  @IsObject()
  model_config?: {
    provider: string;
    model: string;
    temperature?: number;
    max_tokens?: number;
    top_p?: number;
  };

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OutputMappingDto)
  output_mapping?: OutputMappingDto[];

  @IsOptional()
  @IsObject()
  validation?: {
    required_fields?: string[];
    schema?: any;
    custom_rules?: Array<{ rule: string; error: string }>;
  };

  @IsOptional()
  @IsObject()
  condition?: {
    field: string;
    operator: 'equals' | 'not_equals' | 'contains' | 'not_contains' | 'gt' | 'lt' | 'gte' | 'lte' | 'exists' | 'not_exists';
    value: any;
    logic?: 'and' | 'or';
  };

  @IsOptional()
  @IsBoolean()
  is_optional?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  timeout_seconds?: number;

  @IsOptional()
  @IsObject()
  fallback?: {
    enabled: boolean;
    static_output?: any;
    alternative_step?: number;
  };
}

export class ChainStepVariableDto {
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

  @IsEnum(['input', 'previous_step', 'global', 'computed'])
  source: 'input' | 'previous_step' | 'global' | 'computed';

  @IsOptional()
  @IsInt()
  source_step?: number;

  @IsOptional()
  @IsString()
  source_field?: string;

  @IsOptional()
  @IsString()
  transform?: string;
}

export class OutputMappingDto {
  @IsString()
  source_field: string;

  @IsString()
  target_variable: string;

  @IsOptional()
  @IsString()
  transform?: string;
}