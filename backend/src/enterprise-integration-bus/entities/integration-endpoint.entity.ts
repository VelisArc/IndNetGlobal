import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { IntegrationConnection } from './integration-connection.entity';
import { IntegrationEvent } from './integration-event.entity';

export enum EndpointProtocol {
  REST = 'REST',
  SOAP = 'SOAP',
  GRAPHQL = 'GRAPHQL',
  GRPC = 'GRPC',
  KAFKA = 'KAFKA',
  AMQP = 'AMQP',
  WEBSOCKET = 'WEBSOCKET',
  FILE_TRANSFER = 'FILE_TRANSFER',
  DATABASE = 'DATABASE',
  API_GATEWAY = 'API_GATEWAY',
}

export enum EndpointAuthMethod {
  API_KEY = 'API_KEY',
  OAUTH2 = 'OAUTH2',
  JWT = 'JWT',
  BASIC = 'BASIC',
  MUTUAL_TLS = 'MUTUAL_TLS',
  NONE = 'NONE',
}

export enum EndpointDirection {
  INCOMING = 'INCOMING',
  OUTGOING = 'OUTGOING',
  BIDIRECTIONAL = 'BIDIRECTIONAL',
}

@Entity('integration_endpoints')
@Index(['organization_id', 'name'])
@Index(['organization_id', 'protocol'])
@Index(['url', 'organization_id'])
export class IntegrationEndpoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: EndpointProtocol })
  protocol: EndpointProtocol;

  @Column({ type: 'enum', enum: EndpointDirection })
  direction: EndpointDirection;

  @Column({ type: 'enum', enum: EndpointAuthMethod })
  auth_method: EndpointAuthMethod;

  @Column({ type: 'varchar', length: 2048 })
  url: string;

  @Column({ type: 'jsonb', nullable: true })
  auth_config: {
    api_key?: string;
    api_key_header?: string;
    username?: string;
    password?: string;
    oauth2?: {
      token_url: string;
      client_id: string;
      client_secret: string;
      scopes: string[];
    };
    jwt?: {
      secret: string;
      issuer: string;
      audience: string;
      expires_in: number;
    };
    mTLS?: {
      client_cert: string;
      client_key: string;
      ca_cert: string;
    };
  };

  @Column({ type: 'jsonb', nullable: true })
  headers: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  query_params: Record<string, string>;

  @Column({ type: 'jsonb', nullable: true })
  request_config: {
    timeout_ms: number;
    retry_count: number;
    retry_delay_ms: number;
    batch_size: number;
    max_payload_size_kb: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  response_config: {
    format: 'json' | 'xml' | 'csv' | 'raw';
    transform_script?: string;
    field_mapping?: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  error_handling: {
    on_error: 'retry' | 'skip' | 'alert' | 'dead_letter';
    dead_letter_queue: string;
    alert_emails: string[];
    max_retries: number;
    retry_backoff_ms: number;
  };

  @Column({ type: 'simple-array', nullable: true })
  tags: string[];

  @Column({ default: 0 })
  success_count: number;

  @Column({ default: 0 })
  failure_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 3, nullable: true })
  avg_response_time_ms: number;

  @Column({ default: true })
  is_active: boolean;

  @Column({ default: 'draft' })
  status: 'draft' | 'testing' | 'active' | 'suspended' | 'error' | 'deprecated';

  @Column({ default: false })
  supports_encryption: boolean;

  @Column({ default: false })
  requires_acknowledgment: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  connection_id?: string;

  @Column({ type: 'simple-array', nullable: true })
  events: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  @Index()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Relations
  @OneToMany(() => IntegrationConnection, (conn) => conn.endpoint)
  connections: IntegrationConnection[];

  @OneToMany(() => IntegrationEvent, (event) => event.endpoint)
  events_history: IntegrationEvent[];
}
