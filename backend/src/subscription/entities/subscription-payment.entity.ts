import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Immutable evidence of a successfully applied subscription payment. */
@Entity('subscription_payments')
@Index('UQ_subscription_payment_provider_payment', ['provider', 'payment_id'], { unique: true })
@Index('UQ_subscription_payment_provider_order', ['provider', 'order_id'], { unique: true })
@Index('IDX_subscription_payment_org_created', ['organization_id', 'created_at', 'id'])
export class SubscriptionPayment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column() subscription_id: string;
  @Column({ length: 30 }) provider: 'razorpay' | 'payu';
  @Column({ length: 100 }) order_id: string;
  @Column({ length: 100 }) payment_id: string;
  @Column({ length: 50 }) plan_id: string;
  @Column({ length: 10 }) interval: 'monthly' | 'yearly';
  @Column('bigint', { transformer: { to: (value: number) => value, from: (value: string | number) => Number(value) } })
  amount_subunits: number;
  @Column({ length: 10 }) currency: string;
  @Column({ length: 10 }) period_start: string;
  @Column({ length: 10 }) period_end: string;
  @Column({ nullable: true }) actor_user_id: string | null;
  @CreateDateColumn() created_at: Date;
}
