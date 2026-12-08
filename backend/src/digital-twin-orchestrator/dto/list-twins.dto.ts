import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DigitalTwinType, DigitalTwinStatus } from '../entities';

export class ListTwinsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: DigitalTwinType })
  @IsOptional()
  @IsEnum(DigitalTwinType)
  twin_type?: DigitalTwinType;

  @ApiPropertyOptional({ enum: DigitalTwinStatus })
  @IsOptional()
  @IsEnum(DigitalTwinStatus)
  status?: DigitalTwinStatus;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;
}
