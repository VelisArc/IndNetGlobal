import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Admin-defined subscription plan. The three platform plans (free, premium,
 * enterprise) remain code-level defaults; every additional plan is persisted
 * here so plan CRUD survives process restarts and multi-instance deploys;
 */
@Entity('subscription_plans')
export class SubscriptionPlan {
  @PrimaryColumn({ length: 50 })
  id: string;

  @Column({ length: 200 })
  name: string;

  @Column('decimal', { precision: 12, scale: 2, default: 0 })
  price: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'varchar', length: 20, default: 'monthly' })
  interval: 'monthly' | 'yearly';

  @Column({ type: 'simple-json', nullable: true })
  features: string[];

  @Column({ type: 'simple-json', nullable: true })
  limits: Record<string, any>;

  @Column({ default: true })
  is_active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

