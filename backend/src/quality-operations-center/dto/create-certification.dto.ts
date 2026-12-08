import { IsUUID, IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsArray, IsDate, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCertificationDto {
  @IsOptional()
  @IsUUID()
  supplier_id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  supplier_name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  certification_name: string;

  @IsOptional()
  @IsEnum(['iso', 'ansi', 'asme', 'custom', 'other'])
  certification_type?: 'iso' | 'ansi' | 'asme' | 'custom' | 'other';

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  certificate_number: string;

  @IsOptional()
  @Type(() => Date)
  issue_date?: Date;

  @IsOptional()
  @Type(() => Date)
  expiry_date?: Date;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  issuing_authority?: string;

  @IsOptional()
  @IsObject()
  scope?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  scope_codes?: unknown[];

  @IsOptional()
  @IsObject()
  audit_results?: Record<string, unknown>;
}