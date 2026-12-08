import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ProtocolType {
  REST = 'rest',
  GRPC = 'grpc',
  GRAPHQL = 'graphql',
  SOAP = 'soap',
  WEBSOCKET = 'websocket',
  MQTT = 'mqtt',
  AMQP = 'amqp',
  KAFKA = 'kafka',
  EDI = 'edi',
  AS2 = 'as2',
  SFTP = 'sftp',
  CUSTOM = 'custom',
}

export enum AdapterStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  ERROR = 'error',
  DEPRECATED = 'deprecated',
}

export enum AuthenticationType {
  NONE = 'none',
  API_KEY = 'api_key',
  BASIC = 'basic',
  BEARER = 'bearer',
  OAUTH2 = 'oauth2',
  CERTIFICATE = 'certificate',
  HMAC = 'hmac',
}

export enum MessageFormat {
  JSON = 'json',
  XML = 'xml',
  PROTOBUF = 'protobuf',
  AVRO = 'avro',
  CSV = 'csv',
  TEXT = 'text',
  BINARY = 'binary',
}

@Entity('protocol_adapters')
@Index(['organization_id', 'status'])
@Index(['protocol_type'])
@Index(['created_at'])
export class ProtocolAdapter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  adapter_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ProtocolType })
  protocol_type: ProtocolType;

  @Column({ type: 'enum', enum: AdapterStatus, default: AdapterStatus.DRAFT })
  status: AdapterStatus;

  @Column({ type: 'text', nullable: true })
  endpoint_url: string;

  @Column({ type: 'integer', default: 443 })
  port: number;

  @Column({ type: 'enum', enum: AuthenticationType, default: AuthenticationType.NONE })
  authentication_type: AuthenticationType;

  @Column({ type: 'jsonb', default: {} })
  authentication_config: any;

  @Column({ type: 'enum', enum: MessageFormat, default: MessageFormat.JSON })
  message_format: MessageFormat;

  @Column({ type: 'jsonb', default: {} })
  request_schema: any;

  @Column({ type: 'jsonb', default: {} })
  response_schema: any;

  @Column({ type: 'jsonb', default: {} })
  headers: any;

  @Column({ type: 'jsonb', default: [] })
  query_parameters: any[];

  @Column({ type: 'jsonb', default: {} })
  error_handling_config: any;

  @Column({ type: 'jsonb', default: {} })
  retry_config: any;

  @Column({ type: 'jsonb', default: {} })
  rate_limit_config: any;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'text', nullable: true })
  owner_team: string;

  @Column({ type: 'text', nullable: true })
  documentation_url: string;

  @Column({ type: 'text', nullable: true })
  swagger_url: string;

  @Column({ type: 'integer', default: 0 })
  total_requests: number;

  @Column({ type: 'integer', default: 0 })
  successful_requests: number;

  @Column({ type: 'integer', default: 0 })
  failed_requests: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_response_time_ms: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  success_rate: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_request_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('adapter_invocations')
@Index(['organization_id', 'adapter_id'])
@Index(['success'])
@Index(['created_at'])
export class AdapterInvocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  adapter_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'varchar' })
  method: string;

  @Column({ type: 'text', nullable: true })
  path: string;

  @Column({ type: 'jsonb', default: {} })
  request_headers: any;

  @Column({ type: 'jsonb', default: {} })
  request_body: any;

  @Column({ type: 'jsonb', nullable: true })
  response_body: any;

  @Column({ type: 'integer', default: 0 })
  response_status_code: number;

  @Column({ type: 'integer', default: 0 })
  response_time_ms: number;

  @Column({ type: 'boolean', default: false })
  success: boolean;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @CreateDateColumn()
  created_at: Date;
}
