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
} from 'class-validator';
import {
  DigitalTwinType,
  DigitalTwinStatus,
} from '../entities';

export class CreateTwinDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: DigitalTwinType })
  @IsEnum(DigitalTwinType)
  twin_type: DigitalTwinType;

  @ApiPropertyOptional({ enum: DigitalTwinStatus })
  @IsOptional()
  @IsEnum(DigitalTwinStatus)
  status?: DigitalTwinStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  model_schema?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  properties?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  simulation_config?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  telemetry_channels?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  physical_entity_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  physical_entity_type?: string;
}
