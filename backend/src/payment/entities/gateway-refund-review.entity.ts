import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('gateway_refund_reviews')
@Index('UQ_gateway_refund_review_event', ['event_fingerprint'], { unique: true })
@Index('IDX_gateway_refund_review_status', ['status', 'created_at'])
@Check('CHK_gateway_refund_review_status', "status IN ('open','reviewed')")
export class GatewayRefundReview {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 64 }) event_fingerprint: string;
  @Column({ type: 'varchar', length: 30 }) provider: string;
  @Column({ type: 'varchar', length: 100 }) provider_order_id: string;
  @Column({ type: 'varchar', length: 100 }) provider_payment_id: string;
  @Column({ type: 'varchar', length: 100 }) provider_refund_id: string;
  @Column({ type: 'varchar', length: 36, nullable: true }) local_refund_id: string | null;
  @Column({ type: 'varchar', length: 20 }) amount_minor: string;
  @Column({ type: 'varchar', length: 3 }) currency: string;
  @Column({ type: 'varchar', length: 20 }) outcome: 'processed' | 'failed';
  @Column({ type: 'varchar', length: 20 }) reason: 'unmatched' | 'conflict';
  @Column({ type: 'varchar', length: 20, default: 'open' }) status: 'open' | 'reviewed';
  @Column({ type: 'varchar', length: 100, nullable: true }) reviewed_by: string | null;
  @Column({ type: 'text', nullable: true }) review_evidence: string | null;
  @Column({ type: Date, nullable: true }) reviewed_at: Date | null;
  @CreateDateColumn() created_at: Date;
}
