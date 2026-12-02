import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

const ENERGY_TYPES = [
  'electricity',
  'natural_gas',
  'diesel',
  'petrol',
  'coal',
  'solar',
  'wind',
  'biomass',
  'steam',
  'other',
];

export class CreateMeterDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsIn(ENERGY_TYPES)
  energy_type!: string;

  @IsString()
  @IsOptional()
  unit?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsBoolean()
  @IsOptional()
  is_renewable?: boolean;
}

export class RecordReadingDto {
  @IsDateString()
  period!: string;

  @IsNumber()
  @Min(0)
  consumption!: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  cost?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  emission_factor?: number;

  @IsInt()
  @Min(1)
  @Max(3)
  @IsOptional()
  scope?: number;

  @IsString()
  @IsOptional()
  source?: string;
}

export class CreateTargetDto {
  @IsString()
  code!: string;

  @IsString()
  name!: string;

  @IsDateString()
  baseline_period!: string;

  @IsNumber()
  @Min(0)
  baseline_value!: number;

  @IsNumber()
  @Min(0)
  target_value!: number;

  @IsInt()
  @Min(2000)
  @Max(2100)
  target_year!: number;
}