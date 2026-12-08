import {
  ApiProperty,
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
  ModelType,
  ModelStatus,
} from '../entities';

export class CreateModelDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ModelType })
  @IsEnum(ModelType)
  model_type: ModelType;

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
}
