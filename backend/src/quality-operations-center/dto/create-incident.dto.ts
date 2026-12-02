import { IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsArray, IsNumber, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateIncidentDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsEnum(['minor', 'medium', 'major', 'critical'])
  severity?: 'minor' | 'medium' | 'major' | 'critical';

  @IsOptional()
  @IsEnum(['quality', 'safety', 'compliance', 'environmental', 'other'])
  category?: 'quality' | 'safety' | 'compliance' | 'environmental' | 'other';

  @IsOptional()
  @IsObject()
  incident_location?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  affected_products?: unknown[];

  @IsOptional()
  @IsNumber()
  estimated_loss?: number;

  @IsOptional()
  @IsString()
  currency?: string;
}