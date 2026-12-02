import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const LEVELS = ['I', 'II', 'III'];
const SEVERITIES = ['critical', 'major', 'minor'];

export class InspectionLotDto {
  @IsString()
  lot_ref!: string;

  @IsInt()
  @Min(1)
  lot_size!: number;
}

export class CreateInspectionDto {
  @IsString()
  code!: string;

  @IsString()
  item_ref!: string;

  @IsString()
  supplier_ref!: string;

  @IsIn(LEVELS)
  @IsOptional()
  inspection_level?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  aql_pct?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InspectionLotDto)
  lots!: InspectionLotDto[];

  @IsString()
  @IsOptional()
  notes?: string;
}

export class DefectDto {
  @IsString()
  category!: string;

  @IsIn(SEVERITIES)
  @IsOptional()
  severity?: string;

  @IsInt()
  @Min(1)
  count!: number;

  @IsString()
  @IsOptional()
  note?: string;
}

export class RecordInspectionDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DefectDto)
  defects!: DefectDto[];
}