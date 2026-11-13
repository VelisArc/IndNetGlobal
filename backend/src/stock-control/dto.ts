import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { STOCKTAKE_STATUSES } from './entities/stocktake.entity';
import type { StocktakeStatus } from './entities/stocktake.entity';

export class CreateStocktakeDto {
  @IsUUID() warehouse_id: string;
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;
  @IsOptional() @IsString() @MaxLength(4000) notes?: string;
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  item_ids?: string[];
}
export class VersionDto {
  @IsInt() @Min(1) version: number;
}
export class CountLineDto {
  @IsUUID() id: string;
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(99999999.9999)
  counted_quantity: number;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}
export class SaveCountsDto extends VersionDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique((line: CountLineDto) => line.id)
  @ValidateNested({ each: true })
  @Type(() => CountLineDto)
  lines: CountLineDto[];
}
export class DecisionDto extends VersionDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason: string;
}
export class RebaseDto extends VersionDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  line_ids: string[];
}
export class StocktakeQueryDto {
  @IsOptional() @IsIn(STOCKTAKE_STATUSES) status?: StocktakeStatus;
  @IsOptional() @IsUUID() warehouse_id?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 25;
}
export class PlanQueryDto {
  @IsOptional() @IsUUID() warehouse_id?: string;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(7) @Max(180) history_days =
    30;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(180) lead_days = 7;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(90) safety_days = 3;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(365) target_days = 30;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 50;
}
export class PageDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
}
