import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsArray,
  IsUUID,
  IsEnum,
  IsObject,
} from 'class-validator';
import { BpmnProcessStatus, BpmnEngineType } from '../entities';

export class CreateProcessDefinitionDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @IsString()
  process_key: string;

  @ApiProperty()
  @IsString()
  version: string;

  @ApiPropertyOptional({ enum: BpmnEngineType })
  @IsOptional()
  @IsEnum(BpmnEngineType)
  engine_type?: BpmnEngineType;

  @ApiPropertyOptional({ enum: BpmnProcessStatus })
  @IsOptional()
  @IsEnum(BpmnProcessStatus)
  status?: BpmnProcessStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  bpmn_xml?: any;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  forms?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  variables?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  event_config?: any;
}
