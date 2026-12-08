import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsEnum,
  IsObject,
  IsArray,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  SimulationEngineType,
  SimulationEngineStatus,
  ExecutionMode,
} from '../entities';

export class CreateEngineDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: SimulationEngineType })
  @IsEnum(SimulationEngineType)
  engine_type: SimulationEngineType;

  @ApiPropertyOptional({ enum: SimulationEngineStatus })
  @IsOptional()
  @IsEnum(SimulationEngineStatus)
  status?: SimulationEngineStatus;

  @ApiPropertyOptional({ enum: ExecutionMode })
  @IsOptional()
  @IsEnum(ExecutionMode)
  execution_mode?: ExecutionMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  engine_config?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  resource_requirements?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  scaling_config?: any;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supported_model_types?: string[];

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  integrations?: any[];

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  max_concurrent_simulations?: number;
}
