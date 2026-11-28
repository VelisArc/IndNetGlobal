import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { IntegrationEntity } from './integration.entity';

export enum ConnectorType {
  REST = 'rest',
  SOAP = 'soap',
  GRAPHQL = 'graphql',
  GRPC = 'grpc',
  DATABASE = 'database',
  FILE = 'file',
  MESSAGE_QUEUE = 'message_queue',
  EDI = 'edi',
  CUSTOM = 'custom',
}

export enum ConnectorStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  BETA = 'beta',
}

export enum AuthType {
  NONE = 'none',
  API_KEY = 'api_key',
  BASIC = 'basic',
  BEARER = 'bearer',
  OAUTH2 = 'oauth2',
  JWT = 'jwt',
  CERTIFICATE = 'certificate',
  CUSTOM = 'custom',
}

@Entity('connectors')
@Index(['type', 'status'])
@Index(['organization_id', 'status'])
@Index(['slug', 'version'])
export class ConnectorEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  integration_id: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  slug: string;

  @Column({ type: 'varchar', length: 20 })
  version: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ConnectorType,
    default: ConnectorType.REST,
  })
  type: ConnectorType;

  @Column({
    type: 'enum',
    enum: ConnectorStatus,
    default: ConnectorStatus.ACTIVE,
  })
  status: ConnectorStatus;

  @Column({ type: 'jsonb', default: {} })
  base_config: Record<string, any>;

  @Column({
    type: 'enum',
    enum: AuthType,
    default: AuthType.NONE,
  })
  auth_type: AuthType;

  @Column({ type: 'jsonb', default: {} })
  auth_config: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  endpoints: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  schemas: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  rate_limits: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  retry_policy: Record<string, any>;

  @Column({ type: 'boolean', default: false })
  is_official: boolean;

  @Column({ type: 'boolean', default: false })
  is_custom: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'int', default: 0 })
  install_count: number;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 0 })
  rating: number;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => IntegrationEntity, (integration) => integration.connectors)
  @JoinColumn({ name: 'integration_id' })
  integration: IntegrationEntity;
}
