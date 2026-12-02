import { IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsArray, IsUUID, IsNumber, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateMeasurementDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  sku: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  item_name: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  lot_number?: string;

  @IsOptional()
  @IsUUID()
  inspection_id?: string;

  @IsOptional()
  @IsUUID()
  ncr_id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  feature_name: string;

  @IsNumber()
  measured_value: number;

  @IsOptional()
  @IsNumber()
  specification_min?: number;

  @IsOptional()
  @IsNumber()
  specification_max?: number;

  @IsOptional()
  @IsNumber()
  tolerance?: number;

  @IsOptional()
  @IsEnum(['within', 'outside_lower', 'outside_upper', 'out_of_spec', 'inconclusive'])
  result_status?: 'within' | 'outside_lower' | 'outside_upper' | 'out_of_spec' | 'inconclusive';

  @IsOptional()
  @IsEnum(['pass', 'fail', 'conditional', 'requires_review'])
  disposition?: 'pass' | 'fail' | 'conditional' | 'requires_review';

  @IsOptional()
  @Type(() => Date)
  measurement_date?: Date;

  @IsOptional()
  @IsEnum(['manual', 'automated', 'visual', 'instrument', 'calculated'])
  measurement_method?: 'manual' | 'automated' | 'visual' | 'instrument' | 'calculated';

  @IsOptional()
  @IsString()
  instrument_id?: string;

  @IsOptional()
  @IsString()
  operator_name?: string;

  @IsOptional()
  @IsUUID()
  operator_id?: string;

  @IsOptional()
  @IsObject()
  measurement_conditions?: Record<string, unknown>;
}