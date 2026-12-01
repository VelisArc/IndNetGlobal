import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type EscrowStatus = 'open' | 'funded' | 'partially_released' | 'released' | 'disputed' | 'refunded' | 'expired';

export type ReleaseTrigger = 'manual' | 'delivery_verified' | 'milestone_approved' | 'time_elapsed' | 'smart_contract';

/**
 * A programmable escrow agreement that holds funds until release conditions
 * are met. Conditions can be manual approval, milestone sign-off, time
 * elapsed, or IoT/GPS delivery verification — enabling trustless B2B
 * settlement without a third party holding custody.
 */
@Entity('escrow_agreements')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'po_id'])
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'agreement_number'], { unique: true })
@Index(['created_at'])
export class EscrowAgreement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100, unique: true })
  agreement_number: string;

  @Column({ length: 100, nullable: true })
  po_id: string;

  @Column({ length: 100, nullable: true })
  supplier_id: string;

  @Column({ length: 100, nullable: true })
  buyer_id: string;

  @Column('decimal', { precision: 15, scale: 2 })
  total_amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ length: 20, default: 'open' })
  status: EscrowStatus;

  /**
   * Release conditions, e.g. [{ trigger: "delivery_verified", milestone: "M1", amount: 1000 }].
   */
  @Column('simple-json')
  release_conditions: Record<string, any>[];

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  released_amount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  disputed_amount: number;

  @Column({ type: Date, nullable: true })
  funded_at: Date;

  @Column({ type: Date, nullable: true })
  released_at: Date;

  @Column({ type: Date, nullable: true })
  expires_at: Date;

  @Column({ length: 100, nullable: true })
  smart_contract_address: string;

  @Column({ length: 50, nullable: true })
  blockchain_network: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
