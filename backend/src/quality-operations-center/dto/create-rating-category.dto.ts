import { IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsNumber, IsBoolean, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateRatingCategoryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsEnum(['quality', 'delivery', 'performance', 'compliance', 'cost', 'customer_satisfaction', 'innovation', 'sustainability'])
  category_type?: 'quality' | 'delivery' | 'performance' | 'compliance' | 'cost' | 'customer_satisfaction' | 'innovation' | 'sustainability';

  @IsOptional()
  @IsNumber()
  weight?: number;

  @IsOptional()
  @IsObject()
  scoring_rules?: Record<string, unknown>;

  @IsOptional()
  @IsNumber()
  sort_order?: number;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}