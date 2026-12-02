import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type StripeAccountStatus = 'pending' | 'onboarding' | 'verified' | 'restricted' | 'disabled';
export type PayoutStatus = 'pending' | 'paid' | 'failed' | 'canceled';

@Entity('stripe_connect_accounts')
@Index(['organization_id'], { unique: true })
@Index(['stripe_account_id'], { unique: true })
export class StripeConnectAccount {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 100 }) stripe_account_id: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: StripeAccountStatus;

  @Column({ length: 50, default: 'express' }) type: string;

  @Column({ type: 'simple-json', default: '{}' }) capabilities: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' }) requirements: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' }) business_profile: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' }) settings: Record<string, any>;

  @Column({ nullable: true }) charges_enabled: boolean | null;

  @Column({ nullable: true }) payouts_enabled: boolean | null;

  @Column({ nullable: true }) details_submitted: boolean | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('stripe_payouts')
@Index(['organization_id'])
@Index(['organization_id', 'status'])
export class StripePayout {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 100 }) stripe_payout_id: string;

  @Column({ type: 'bigint' }) amount: number;

  @Column({ length: 10, default: 'INR' }) currency: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: PayoutStatus;

  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;

  @Column({ nullable: true }) arrived_at: Date | null;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('stripe_marketplace_transactions')
@Index(['organization_id'])
@Index(['organization_id', 'created_at'])
export class StripeMarketplaceTransaction {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ length: 36 }) organization_id: string;

  @Column({ length: 36, nullable: true }) order_id: string | null;

  @Column({ length: 100 }) stripe_payment_intent_id: string;

  @Column({ type: 'bigint' }) amount: number;

  @Column({ type: 'bigint' }) platform_fee: number;

  @Column({ type: 'bigint' }) seller_amount: number;

  @Column({ length: 10, default: 'INR' }) currency: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' }) status: 'pending' | 'succeeded' | 'failed' | 'refunded';

  @Column({ type: 'simple-json', default: '{}' }) metadata: Record<string, any>;

  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
