import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type PaymentStatus = 'initiated' | 'completed' | 'failed' | 'refunded';

export type PaymentMethod = 'bank_transfer' | 'upi' | 'smart_contract' | 'stripe' | 'razorpay';

/**
 * A payment executed against an escrow agreement or milestone.
 */
@Entity('escrow_payments')
@Index(['organization_id', 'agreement_id'])
@Index(['organization_id', 'milestone_id'])
@Index(['organization_id', 'status'])
@Index(['created_at'])
export class EscrowPayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  agreement_id: string;

  @Column({ length: 100, nullable: true })
  milestone_id: string;

  @Column('decimal', { precision: 15, scale: 2 })
  amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ length: 30, default: 'initiated' })
  status: PaymentStatus;

  @Column({ length: 40, default: 'bank_transfer' })
  method: PaymentMethod;

  @Column({ length: 200, nullable: true })
  transaction_hash: string;

  @Column({ length: 200, nullable: true })
  reference: string;

  @Column({ type: Date, nullable: true })
  paid_at: Date;

  @Column({ type: 'text', nullable: true })
  failure_reason: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
