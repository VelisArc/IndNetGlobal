import { IsUUID, IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsArray, IsDateString } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateComplianceAssessmentDto {
  @IsUUID()
  compliance_requirement_id: string;

  @IsOptional()
  @IsEnum(['not_started', 'in_progress', 'completed', 'passed', 'failed', 'deferred'])
  status?: 'not_started' | 'in_progress' | 'completed' | 'passed' | 'failed' | 'deferred';

  @IsOptional()
  @IsEnum(['low', 'medium', 'high', 'critical'])
  risk_level?: 'low' | 'medium' | 'high' | 'critical';

  @IsOptional()
  @IsDateString()
  assessment_date?: string;

  @IsOptional()
  @IsDateString()
  due_date?: string;

  @IsOptional()
  @IsString()
  assessed_by_name?: string;

  @IsOptional()
  @IsObject()
  findings?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  evidence_documents?: unknown[];

  @IsOptional()
  @IsString()
  conclusion?: string;

  @IsOptional()
  @IsObject()
  corrective_actions?: Record<string, unknown>;
}