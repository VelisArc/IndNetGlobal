import { IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsArray, IsDateString, MaxLength, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateComplianceRequirementDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsEnum(['iso', 'gdpr', 'sox', 'fda', 'hipaa', 'nist', 'other', 'custom'])
  regulation_type: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  regulation_reference?: string;

  @IsOptional()
  @IsObject()
  compliance_criteria?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  affected_processes?: string[];

  @IsOptional()
  @IsObject()
  evidence_requirements?: Record<string, unknown>;

  @IsOptional()
  @IsDateString()
  effective_date?: string;

  @IsOptional()
  @IsDateString()
  review_due_date?: string;
}