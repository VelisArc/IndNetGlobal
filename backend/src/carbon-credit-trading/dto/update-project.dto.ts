import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsDate,
  IsDecimal,
  IsObject,
  IsArray,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CarbonProjectStatus,
} from '../entities';

export class UpdateProjectDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: CarbonProjectStatus })
  @IsOptional()
  @IsEnum(CarbonProjectStatus)
  status?: CarbonProjectStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  project_location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  start_date?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  end_date?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  estimated_annual_reduction?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  methodology?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  baseline_scenario?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  verification_reports?: any[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  monitoring_reports?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  registry_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  stakeholders?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  risk_assessment?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDecimal()
  @Type(() => Number)
  price_per_credit_usd?: number;
}
