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

export enum HttpMethod {
  GET = 'GET',
  POST = 'POST',
  PUT = 'PUT',
  PATCH = 'PATCH',
  DELETE = 'DELETE',
  HEAD = 'HEAD',
  OPTIONS = 'OPTIONS',
}

export enum EndpointType {
  EXTERNAL = 'external', // Call external API
  INTERNAL = 'internal', // Expose internal API
  WEBHOOK = 'webhook', // Receive webhook
}

@Entity('api_endpoints')
@Index(['integration_id', 'path'])
@Index(['method', 'path'])
@Index(['organization_id', 'is_active'])
export class ApiEndpointEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  integration_id: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: HttpMethod,
  })
  method: HttpMethod;

  @Column({ type: 'varchar', length: 500 })
  path: string;

  @Column({
    type: 'enum',
    enum: EndpointType,
    default: EndpointType.EXTERNAL,
  })
  endpoint_type: EndpointType;

  @Column({ type: 'jsonb', default: {} })
  request_schema: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  response_schema: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  query_params: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  path_params: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  headers: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  auth_config: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  rate_limit: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  caching: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  transformation: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  call_count: number;

  @Column({ type: 'int', default: 0 })
  error_count: number;

  @Column({ type: 'timestamp', nullable: true })
  last_called_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => IntegrationEntity, (integration) => integration.api_endpoints)
  @JoinColumn({ name: 'integration_id' })
  integration: IntegrationEntity;
}
