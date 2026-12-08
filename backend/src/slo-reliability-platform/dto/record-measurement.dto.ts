import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsISO8601, IsNumber, IsObject, IsOptional } from 'class-validator';

export class RecordMeasurementDto {
  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  measured_value: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  measured_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
