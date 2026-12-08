import {
  ApiPropertyOptional,
} from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsArray,
  IsEnum,
  IsObject,
} from 'class-validator';
import { BpmnProcessStatus, BpmnEngineType } from '../entities';

export class UpdateProcessDefinitionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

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
