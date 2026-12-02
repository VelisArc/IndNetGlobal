import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Durable receipt for Razorpay webhooks. The unique event id is the
 * idempotency key: a repeated delivery is acknowledged without running the
 * billing mutation twice, and a failed attempt removes its row so Razorpay's
 * retry can process it again;
 */
@Entity('razorpay_webhook_events')
export class RazorpayWebhookEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ length: 200 })
  event_id: string;

  @Column({ length: 80, nullable: true })
  event_type: string;

  @Column({ length: 200, nullable: true })
  order_id: string;

  @Column({ length: 200, nullable: true })
  payment_id: string;

  @Column({ length: 20, default: 'processing' })
  status: string;

  @Column({ type: 'text', nullable: true })
  error: string;

  @CreateDateColumn()
  received_at: Date;

  // Let the driver choose its native date type. A literal `timestamp` column
  // is rejected by better-sqlite3, which broke `USE_SQLITE=true` dev boots;
  @Column({ nullable: true })
  processed_at: Date;
}

