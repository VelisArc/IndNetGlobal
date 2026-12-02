import { IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsDateString, MaxLength, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCompliancePolicyDto {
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
  content: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  category: string;

  @IsOptional()
  @IsEnum(['draft', 'pending_review', 'approved', 'published', 'deprecated'])
  status?: 'draft' | 'pending_review' | 'approved' | 'published' | 'deprecated';

  @IsOptional()
  @IsDateString()
  effective_date?: string;

  @IsOptional()
  @IsDateString()
  review_due_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  version?: string;

  @IsOptional()
  @IsObject()
  approval_workflow?: Record<string, unknown>;
}