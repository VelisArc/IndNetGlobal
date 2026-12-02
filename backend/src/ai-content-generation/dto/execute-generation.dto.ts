import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsObject,
  IsNumber,
  ValidateNested,
  MaxLength,
  IsUUID,
  IsArray,
  IsEnum,
  ArrayMinLength,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum GenerationPriority {
  LOW = 'low',
  NORMAL = 'normal',
  HIGH = 'high',
  URGENT = 'urgent',
}

export class ExecuteGenerationDto {
  @IsString()
  @IsNotEmpty()
  prompt: string;

  @IsOptional()
  @IsUUID()
  generatorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  modelOverride?: string;

  @IsOptional()
  @IsNumber()
  temperatureOverride?: number;

  @IsOptional()
  @IsNumber()
  maxTokensOverride?: number;

  @IsOptional()
  @IsObject()
  context?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  referenceId?: string;

  @IsOptional()
  @IsEnum(GenerationPriority)
  priority?: GenerationPriority = GenerationPriority.NORMAL;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];
}