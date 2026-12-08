import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsNumber, IsObject, IsOptional, Min } from 'class-validator';

export class RecordSloMeasurementDto {
  @ApiProperty({ example: 99.95 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  measured_value: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  measured_at?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
