import { IsString, IsOptional, IsEnum, IsNumber, IsUUID, Min, Max } from 'class-validator';
import { QuoteLineType } from '../entities/quote-line.entity';

export class UpdateQuoteLineDto {
  @IsOptional()
  @IsString()
  productName?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.001)
  quantity?: number;

  @IsOptional()
  @IsString()
  unitOfMeasure?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  listPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  costPrice?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercentage?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discountAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  taxRate?: number;

  @IsOptional()
  @IsUUID()
  configurationId?: string;

  @IsOptional()
  configurationData?: Record<string, any>;

  @IsOptional()
  isOptional?: boolean;

  @IsOptional()
  isRecurring?: boolean;

  @IsOptional()
  @IsString()
  recurrenceInterval?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  recurrenceCount?: number;

  @IsOptional()
  startDate?: Date;

  @IsOptional()
  endDate?: Date;
}