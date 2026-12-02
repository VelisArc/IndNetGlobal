import { IsString, IsOptional, IsEnum, IsObject, IsUUID, IsInt, Min, Max, IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { EventStreamType, EventSerializationFormat, EventStreamConnectorType } from '../entities/event-stream.entity';

export class CreateEventStreamDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(EventStreamType)
  streamType: EventStreamType;

  @IsOptional()
  @IsObject()
  connectionConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  clusterConfig?: Record<string, any>;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  partitionCount?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  replicationFactor?: number;

  @IsOptional()
  @IsObject()
  topicConfig?: Record<string, any>;

  @IsOptional()
  @IsEnum(EventSerializationFormat)
  defaultSerialization?: EventSerializationFormat;

  @IsOptional()
  @IsObject()
  schemaRegistryConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  retentionConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  compressionConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  securityConfig?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateEventStreamTopicDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  partitionCount?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  replicationFactor?: number;

  @IsOptional()
  @IsObject()
  topicConfig?: Record<string, any>;

  @IsOptional()
  @IsEnum(EventSerializationFormat)
  serializationFormat?: EventSerializationFormat;

  @IsOptional()
  @IsString()
  schemaId?: string;

  @IsOptional()
  @IsObject()
  schema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  retentionConfig?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateEventStreamSchemaDto {
  @IsEnum(EventSerializationFormat)
  format: EventSerializationFormat;

  @IsString()
  schemaDefinition: string;

  @IsOptional()
  @IsObject()
  parsedSchema?: Record<string, any>;

  @IsOptional()
  @IsObject()
  compatibility?: Record<string, any>;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateEventStreamConsumerGroupDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  subscribedTopics?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateEventStreamConnectorDto {
  @IsOptional()
  @IsUUID()
  streamId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(EventStreamConnectorType)
  connectorType: EventStreamConnectorType;

  @IsString()
  connectorClass: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, any>;

  @IsOptional()
  @IsObject()
  transformationConfig?: Record<string, any>;

  @IsOptional()
  @IsObject()
  errorConfig?: Record<string, any>;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  tasksMax?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}

export class CreateEventStreamProcessingJobDto {
  @IsOptional()
  @IsUUID()
  streamId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(['flink', 'ksql', 'spark', 'custom'])
  processingEngine: string;

  @IsOptional()
  @IsString()
  sqlQuery?: string;

  @IsOptional()
  @IsObject()
  jobConfig?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  inputTopics?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  outputTopics?: string[];

  @IsOptional()
  @IsObject()
  processingLogic?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}