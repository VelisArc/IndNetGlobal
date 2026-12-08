import { IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsArray, IsUUID, IsNumber, IsDate, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCapaDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  ncr_id?: string;

  @IsOptional()
  @IsString()
  ncr_number?: string;

  @IsOptional()
  @IsEnum(['open', 'investigating', 'verification', 'validated', 'closed', 'cancelled'])
  status?: 'open' | 'investigating' | 'verification' | 'validated' | 'closed' | 'cancelled';

  @IsOptional()
  @IsEnum(['low', 'medium', 'high', 'critical'])
  priority?: 'low' | 'medium' | 'high' | 'critical';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  root_cause_analysis?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  corrective_action?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  preventive_action?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  long_term_corrective_action?: string;

  @IsOptional()
  @IsArray()
  implementation_steps?: unknown[];

  @IsOptional()
  @Type(() => Date)
  target_completion_date?: Date;

  @IsOptional()
  @IsArray()
  verification_methods?: unknown[];

  @IsOptional()
  @IsNumber()
  estimated_cost?: number;

  @IsOptional()
  @IsString()
  currency?: string;
}