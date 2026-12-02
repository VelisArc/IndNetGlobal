import {
  IsString,
  IsOptional,
  IsUUID,
  IsEnum,
  IsObject,
  IsArray,
  IsBoolean,
  IsDate,
  IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ClauseType,
  ClauseRisk,
  ObligationStatus,
} from '../entities/advanced-contract-intelligence.entity';

export class RequestAnalysisDto {
  @IsUUID()
  contract_id: string;

  @IsOptional()
  @IsString()
  contract_title?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateObligationDto {
  @IsUUID()
  contract_id: string;

  @IsOptional()
  @IsUUID()
  analysis_id?: string;

  @IsString()
  title: string;

  @IsString()
  description: string;

  @IsOptional()
  @IsString()
  obligor_party?: string;

  @IsOptional()
  @IsString()
  obligee_party?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  due_date?: Date;

  @IsOptional()
  @IsString()
  priority?: string;

  @IsOptional()
  @IsUUID()
  assigned_to_id?: string;

  @IsOptional()
  @IsBoolean()
  recurring?: boolean;

  @IsOptional()
  @IsString()
  recurrence_pattern?: string;

  @IsOptional()
  @IsNumber()
  financial_impact?: number;

  @IsOptional()
  @IsString()
  currency?: string;
}

export class UpdateObligationDto {
  @IsOptional()
  @IsEnum(ObligationStatus)
  status?: ObligationStatus;

  @IsOptional()
  @IsString()
  completion_notes?: string;

  @IsOptional()
  @IsArray()
  evidence?: Array<{ type: string; reference: string; date: string }>;

  @IsOptional()
  @IsUUID()
  assigned_to_id?: string;
}

export class RequestGenerationDto {
  @IsString()
  title: string;

  @IsString()
  requirements: string;

  @IsOptional()
  @IsString()
  template_type?: string;

  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  selected_clauses?: string[];
}

export class ReviewGenerationDto {
  @IsBoolean()
  approved: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class RequestComparisonDto {
  @IsUUID()
  contract_id: string;

  @IsString()
  title: string;

  @IsString()
  original_content: string;

  @IsString()
  revised_content: string;
}

export class CreateClauseDto {
  @IsString()
  name: string;

  @IsEnum(ClauseType)
  clause_type: ClauseType;

  @IsString()
  content: string;

  @IsOptional()
  @IsEnum(ClauseRisk)
  risk_level?: ClauseRisk;

  @IsOptional()
  @IsString()
  jurisdiction?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  variables?: string[];
}