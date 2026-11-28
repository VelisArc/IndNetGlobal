import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { ApiProduct } from './api-product.entity';
import { ApiSubscription } from './api-subscription.entity';
import { ApiKey } from './api-key.entity';

export enum ApiUsageStatus {
  SUCCESS = 'success',
  ERROR = 'error',
  RATE_LIMITED = 'rate_limited',
  UNAUTHORIZED = 'unauthorized',
  FORBIDDEN = 'forbidden',
  NOT_FOUND = 'not_found',
  TIMEOUT = 'timeout',
  SERVER_ERROR = 'server_error',
}

@Entity('api_usage')
@Index(['organization_id', 'api_product_id'])
@Index(['organization_id', 'api_key_id'])
@Index(['organization_id', 'timestamp'])
@Index(['organization_id', 'status'])
@Index(['api_subscription_id', 'timestamp'])
export class ApiUsage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  api_product_id: string;

  @ManyToOne(() => ApiProduct)
  @JoinColumn({ name: 'api_product_id' })
  api_product: ApiProduct;

  @Column({ nullable: true })
  api_subscription_id: string;

  @ManyToOne(() => ApiSubscription, { nullable: true })
  @JoinColumn({ name: 'api_subscription_id' })
  api_subscription: ApiSubscription;

  @Column({ nullable: true })
  api_key_id: string;

  @ManyToOne(() => ApiKey, { nullable: true })
  @JoinColumn({ name: 'api_key_id' })
  api_key: ApiKey;

  @Column({ length: 10 })
  method: string; // GET, POST, PUT, DELETE, PATCH, etc;

  @Column({ length: 500 })
  path: string; // Request path

  @Column({ length: 100, nullable: true })
  endpoint: string; // Normalized endpoint pattern (e.g., /api/v1/users/:id)

  @Column({ type: 'int' })
  status_code: number; // HTTP status code

  @Column({
    type: 'enum',
    enum: ApiUsageStatus,
  })
  status: ApiUsageStatus;

  @Column({ type: 'bigint', default: 0 })
  request_size_bytes: number;

  @Column({ type: 'bigint', default: 0 })
  response_size_bytes: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  response_time_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  upstream_response_time_ms: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  gateway_processing_time_ms: number;

  @Column('simple-json', { nullable: true })
  request_headers: Record<string, string>;

  @Column('simple-json', { nullable: true })
  response_headers: Record<string, string>;

  @Column({ type: 'text', nullable: true })
  error_message: string;

  @Column('simple-json', { nullable: true })
  error_details: Record<string, any>;

  @Column({ length: 100, nullable: true })
  client_ip: string;

  @Column({ length: 500, nullable: true })
  user_agent: string;

  @Column({ length: 100, nullable: true })
  referer: string;

  @Column({ length: 100, nullable: true })
  country: string;

  @Column({ length: 100, nullable: true })
  region: string;

  @Column({ length: 100, nullable: true })
  city: string;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  timestamp: Date;
}