import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ApiPlanType } from '../api-monetization-enums';

/**
 * A pricing plan for an API product defining price, rate limits, quota, and
 * included features.
 */
@Entity('api_plans')
@Index(['product_id'])
@Index(['product_id', 'type'])
@Index(['is_active'])
export class ApiPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'product_id', type: 'uuid' })
  product_id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ length: 100 })
  name: string;

  @Column({
    type: 'enum',
    enum: ApiPlanType,
  })
  type: ApiPlanType;

  @Column({ name: 'price', type: 'decimal', precision: 18, scale: 2 })
  price: number;

  @Column({ length: 10 })
  currency: string;

  @Column({ name: 'billing_interval', length: 50 })
  billing_interval: string;

  @Column({ name: 'rate_limit_per_minute', type: 'int', default: 60 })
  rate_limit_per_minute: number;

  @Column({ name: 'rate_limit_per_day', type: 'int', default: 1000 })
  rate_limit_per_day: number;

  @Column({ name: 'quota_per_month', type: 'int', default: 10000 })
  quota_per_month: number;

  @Column({ type: 'jsonb', nullable: true })
  features: Record<string, unknown>;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;
}
