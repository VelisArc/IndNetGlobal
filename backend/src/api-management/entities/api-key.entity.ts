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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ApiProduct } from './api-product.entity';
import { ApiSubscription } from './api-subscription.entity';

export enum ApiKeyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
  COMPROMISED = 'compromised',
}

export enum ApiKeyType {
  CLIENT = 'client', // Client application key
  SERVER = 'server', // Server-to-server key
  PERSONAL = 'personal', // Personal access token
  WEBHOOK = 'webhook', // Webhook signing key
  PARTNER = 'partner', // Partner integration key
}

@Entity('api_management_keys')
@Index(['organization_id', 'api_product_id'])
@Index(['organization_id', 'status'])
@Index(['key_hash'], { unique: true })
@Index(['prefix'], { unique: true })
@Index(['subscription_id'])
export class ApiKey {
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
  subscription_id: string;

  @ManyToOne(() => ApiSubscription, { nullable: true })
  @JoinColumn({ name: 'subscription_id' })
  subscription: ApiSubscription;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 20 })
  prefix: string; // e.g., 'sk_live_', 'pk_test_'

  @Column({ length: 64 })
  key_hash: string; // Hashed key (never store plaintext)

  @Column({ length: 20, nullable: true })
  last_four: string; // Last 4 chars for display

  @Column({
    type: 'enum',
    enum: ApiKeyType,
    default: ApiKeyType.CLIENT,
  })
  type: ApiKeyType;

  @Column({
    type: 'enum',
    enum: ApiKeyStatus,
    default: ApiKeyStatus.ACTIVE,
  })
  status: ApiKeyStatus;

  @Column({ nullable: true })
  created_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({ nullable: true })
  last_used_at: Date;

  @Column({ nullable: true })
  revoked_at: Date;

  @Column({ nullable: true })
  revoked_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'revoked_by' })
  revoker: User;

  @Column({ type: 'text', nullable: true })
  revocation_reason: string;

  @Column('simple-json', { nullable: true })
  scopes: string[]; // OAuth scopes or permission strings

  @Column('simple-json', { nullable: true })
  allowed_ips: string[];

  @Column('simple-json', { nullable: true })
  allowed_origins: string[]; // CORS origins

  @Column('simple-json', { nullable: true })
  rate_limit_override: { requests: number; window_seconds: number };

  @Column('simple-json', { nullable: true })
  quota_override: Record<string, number>;

  @Column('simple-json', { nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'bigint', default: 0 })
  total_requests: number;

  @Column({ type: 'bigint', default: 0 })
  total_errors: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  avg_response_time_ms: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
