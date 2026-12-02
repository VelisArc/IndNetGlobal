import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ApiSubscriptionStatus } from '../api-monetization-enums';

/**
 * A subscription binds a consumer organization to an API product plan,
 * granting API keys and usage entitlements.
 */
@Entity('api_subscriptions')
@Index(['product_id'])
@Index(['plan_id'])
@Index(['organization_id', 'consumer_organization_id'])
@Index(['status'])
export class ApiSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'product_id', type: 'uuid' })
  product_id: string;

  @Column({ name: 'plan_id', type: 'uuid' })
  plan_id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'consumer_organization_id', type: 'uuid' })
  consumer_organization_id: string;

  @Column({
    type: 'enum',
    enum: ApiSubscriptionStatus,
    default: ApiSubscriptionStatus.ACTIVE,
  })
  status: ApiSubscriptionStatus;

  @Column({ name: 'api_key_id', type: 'uuid', nullable: true })
  api_key_id: string;

  @Column({ name: 'started_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  started_at: Date;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expires_at: Date;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
