import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { GatewayOrderEntity } from './index';

export type GatewayRefundStatus = 'processing' | 'pending' | 'processed' | 'failed' | 'review_required';

@Entity('payment_gateway_refunds')
@Index('UQ_gateway_refund_request', ['gateway_order_id', 'request_id'], { unique: true })
@Index('IDX_gateway_refund_org_order', ['organization_id', 'gateway_order_id'])
@Check('CHK_gateway_refund_amount', 'amount > 0')
@Check('CHK_gateway_refund_status', "status IN ('processing','pending','processed','failed','review_required')")
export class GatewayRefund {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 100 }) organization_id: string;
  @Column({ type: 'uuid' }) gateway_order_id: string;
  @ManyToOne(() => GatewayOrderEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'gateway_order_id' }) gatewayOrder: GatewayOrderEntity;
  @Column({ type: 'varchar', length: 36 }) request_id: string;
  @Column('decimal', { precision: 15, scale: 2 }) amount: number;
  @Column({ type: 'varchar', length: 10 }) currency: string;
  @Column({ type: 'varchar', length: 50 }) provider: string;
  @Column({ type: 'varchar', length: 30 }) status: GatewayRefundStatus;
  @Column({ type: 'text' }) reason: string;
  @Column({ type: 'varchar', length: 200, nullable: true }) provider_refund_id: string | null;
  @Column({ type: 'varchar', length: 100, nullable: true }) created_by: string | null;
  @Column({ type: 'varchar', length: 100, nullable: true }) reconciled_by: string | null;
  @Column({ type: 'text', nullable: true }) reconciliation_evidence: string | null;
  @Column({ type: Date, nullable: true }) reconciled_at: Date | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
