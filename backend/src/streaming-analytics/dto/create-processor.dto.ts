import {
  IsString,
  IsEnum,
  IsObject,
  IsArray,
  IsBoolean,
  IsOptional,
  IsNumber,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { StreamProcessorType, ProcessorStatus } from '../entities/stream-processor.entity';

class ConnectionConfigDto {
  @IsString()
  endpoint: string;

  @IsOptional()
  @IsNumber()
  port?: number;

  @IsOptional()
  @IsBoolean()
  tls_enabled?: boolean;
}

class TopicDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsNumber()
  partitions?: number;

  @IsOptional()
  @IsNumber()
  replication_factor?: number;

  @IsOptional()
  @IsNumber()
  retention_hours?: number;
}

class StreamProcessorRuleDto {
  @IsString()
  name: string;

  @IsString()
  type: 'filter' | 'transform' | 'join' | 'aggregate' | 'window' | 'enrichment' | 'enrich';

  @IsString()
  input_topic: string;

  @IsString()
  output_topic: string;

  @IsObject()
  config: Record<string, any>;

  @IsOptional()
  @IsNumber()
  parallelism?: number;
}

class AlertRuleDto {
  @IsString()
  name: string;

  @IsString()
  condition: string;

  @IsString()
  severity: 'info' | 'warning' | 'critical';

  @IsArray()
  actions: Array<{
    type: 'notification' | 'webhook' | 'dead_letter_queue' | 'correction';
    target: string;
    payload?: any;
  }>;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

class EventTimeConfigDto {
  @IsString()
  source_field: string;

  @IsString()
  timestamp_format: 'epoch' | 'iso8601' | 'regex';

  @IsNumber()
  out_of_orderness_tolerance_ms: number;

  @IsNumber()
  allowed_lateness_ms: number;
}

class WindowingConfigDto {
  @IsString()
  window_type: 'tumbling' | 'sliding' | 'session' | 'skip';

  @IsNumber()
  window_size_ms: number;

  @IsOptional()
  @IsNumber()
  slide_interval_ms?: number;

  @IsOptional()
  @IsString()
  key_field?: string;

  @IsOptional()
  @IsNumber()
  allowed_lateness_ms?: number;
}

export class CreateStreamProcessorDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(StreamProcessorType)
  processor_type: StreamProcessorType;

  @ValidateNested()
  @Type(() => ConnectionConfigDto)
  connection_config: ConnectionConfigDto;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TopicDto)
  topics: TopicDto[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StreamProcessorRuleDto)
  stream_processors: StreamProcessorRuleDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => EventTimeConfigDto)
  event_time_config?: EventTimeConfigDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WindowingConfigDto)
  windowing?: WindowingConfigDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AlertRuleDto)
  alert_rules?: AlertRuleDto[];

  @IsOptional()
  @IsObject()
  schema_validation?: {
    enabled: boolean;
    schema_id?: string;
    strict_mode: boolean;
  };

  @IsOptional()
  @IsObject()
  dead_letter_config?: {
    enabled: boolean;
    topic?: string;
    max_retries: number;
    retry_backoff_ms: number;
  };
}
