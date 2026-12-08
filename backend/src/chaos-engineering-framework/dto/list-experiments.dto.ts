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
import { ChaosExperimentType, ChaosExperimentStatus } from '../entities';

export class ListExperimentsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: ChaosExperimentType })
  @IsOptional()
  @IsEnum(ChaosExperimentType)
  experiment_type?: ChaosExperimentType;

  @ApiPropertyOptional({ enum: ChaosExperimentStatus })
  @IsOptional()
  @IsEnum(ChaosExperimentStatus)
  status?: ChaosExperimentStatus;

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
