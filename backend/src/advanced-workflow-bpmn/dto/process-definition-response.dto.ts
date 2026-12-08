import { ApiProperty } from '@nestjs/swagger';
import { BpmnProcessStatus, BpmnEngineType } from '../entities';

export class ProcessDefinitionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  process_key: string;

  @ApiProperty()
  version: string;

  @ApiProperty({ enum: BpmnEngineType })
  engine_type: BpmnEngineType;

  @ApiProperty({ enum: BpmnProcessStatus })
  status: BpmnProcessStatus;

  @ApiProperty()
  bpmn_xml: any;

  @ApiProperty({ type: 'array' })
  forms: any[];

  @ApiProperty()
  variables: any;

  @ApiProperty()
  event_config: any;

  @ApiProperty()
  instance_count: number;

  @ApiProperty()
  deployed_at: Date;

  @ApiProperty()
  deployment_id: string;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
