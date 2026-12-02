import { IsUUID, IsString, IsNotEmpty, IsOptional, IsEnum, IsObject, IsArray, IsNumber, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateRatingDto {
  @IsUUID()
  supplier_id: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  supplier_name: string;

  @IsUUID()
  category_id: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category_name: string;

  @IsNumber()
  score: number;

  @IsOptional()
  @IsNumber()
  max_score?: number;

  @IsOptional()
  @IsString()
  rating_period?: string;

  @IsOptional()
  @IsObject()
  factors?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  incidents?: unknown[];

  @IsOptional()
  @IsArray()
  improvements?: unknown[];

  @IsOptional()
  @IsEnum(['active', 'pending_review', 'review_due', 'suspended', 'closed'])
  status?: 'active' | 'pending_review' | 'review_due' | 'suspended' | 'closed';

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}