import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ApiKeyStatus } from '../api-monetization-enums';

/**
 * An API key authenticates a consumer's calls to a subscribed product. Keys
 * carry scopes, rate limits, and an optional expiration.
 */
@Entity('api_keys')
@Index(['subscription_id'])
@Index(['organization_id', 'status'])
@Index({ name: 'idx_api_keys_key_prefix', columns: ['key_prefix'], unique: true })
export class ApiKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'subscription_id', type: 'uuid' })
  subscription_id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ name: 'key_hash', length: 255 })
  key_hash: string;

  @Column({ name: 'key_prefix', length: 20 })
  key_prefix: string;

  @Column({ name: 'scopes', type: 'jsonb', nullable: true })
  scopes: string[];

  @Column({
    type: 'enum',
    enum: ApiKeyStatus,
    default: ApiKeyStatus.ACTIVE,
  })
  status: ApiKeyStatus;

  @Column({ name: 'rate_limit_per_minute', type: 'int', default: 60 })
  rate_limit_per_minute: number;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expires_at: Date;

  @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
  last_used_at: Date;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
