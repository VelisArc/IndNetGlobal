import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsDecimal,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ModelStatus,
} from '../entities';

export class UpdateModelDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: ModelStatus })
  @IsOptional()
  @IsEnum(ModelStatus)
  status?: ModelStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  hyperparameters?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  feature_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  training_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  version?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  evaluation_metrics?: any;
}
