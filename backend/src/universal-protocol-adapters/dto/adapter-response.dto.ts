import { ApiProperty } from '@nestjs/swagger';
import {
  ProtocolType,
  AdapterStatus,
  AuthenticationType,
  MessageFormat,
} from '../entities';

export class AdapterResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  organization_id: string;

  @ApiProperty()
  created_by_id: string;

  @ApiProperty()
  adapter_name: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ enum: ProtocolType })
  protocol_type: ProtocolType;

  @ApiProperty({ enum: AdapterStatus })
  status: AdapterStatus;

  @ApiProperty()
  endpoint_url: string;

  @ApiProperty()
  port: number;

  @ApiProperty({ enum: AuthenticationType })
  authentication_type: AuthenticationType;

  @ApiProperty()
  authentication_config: any;

  @ApiProperty({ enum: MessageFormat })
  message_format: MessageFormat;

  @ApiProperty()
  request_schema: any;

  @ApiProperty()
  response_schema: any;

  @ApiProperty()
  headers: any;

  @ApiProperty({ type: 'array' })
  query_parameters: any[];

  @ApiProperty()
  error_handling_config: any;

  @ApiProperty()
  retry_config: any;

  @ApiProperty()
  rate_limit_config: any;

  @ApiProperty({ type: [String] })
  tags: string[];

  @ApiProperty()
  owner_team: string;

  @ApiProperty()
  documentation_url: string;

  @ApiProperty()
  swagger_url: string;

  @ApiProperty()
  total_requests: number;

  @ApiProperty()
  successful_requests: number;

  @ApiProperty()
  failed_requests: number;

  @ApiProperty()
  avg_response_time_ms: number;

  @ApiProperty()
  success_rate: number;

  @ApiProperty()
  last_request_at: Date;

  @ApiProperty()
  created_at: Date;

  @ApiProperty()
  updated_at: Date;
}
