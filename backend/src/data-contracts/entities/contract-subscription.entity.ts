import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SUBSCRIPTION_STATUS = ['active', 'paused', 'revoked'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUS)[number];

/**
 * A consumer registering intent to depend on a contract. Subscriptions record the
 * minimum version they can tolerate so the provider knows who a breaking change
 * will hurt before it is published.
 */
@Entity('data_contract_subscriptions')
@Index('IDX_contract_subscription_org', ['organization_id', 'contract_id', 'status'])
export class ContractSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  contract_id: string;

  /** Consuming team or application name. */
  @Column({ length: 160 })
  consumer: string;

  @Column({ length: 500, nullable: true })
  purpose: string;

  /** Oldest version the consumer can handle. */
  @Column({ length: 24, default: '0.0.0' })
  min_version: string;

  @Column({ length: 20, default: 'active' })
  status: SubscriptionStatus;

  @Column({ length: 500, nullable: true })
  contact: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}