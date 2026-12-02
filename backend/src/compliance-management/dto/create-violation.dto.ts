import { IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsArray, IsDateString, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateComplianceViolationDto {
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

  @IsOptional()
  @IsEnum(['minor', 'moderate', 'major', 'critical'])
  severity?: 'minor' | 'moderate' | 'major' | 'critical';

  @IsOptional()
  @IsEnum(['open', 'investigating', 'mitigation', 'resolved', 'closed', 'dismissed'])
  status?: 'open' | 'investigating' | 'mitigation' | 'resolved' | 'closed' | 'dismissed';

  @IsOptional()
  @IsDateString()
  detected_date?: string;

  @IsOptional()
  @IsDateString()
  report_date?: string;

  @IsOptional()
  @IsString()
  reported_by_name?: string;

  @IsOptional()
  @IsObject()
  affected_areas?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  owner_name?: string;
}