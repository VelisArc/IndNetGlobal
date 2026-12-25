import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type DisputeStatus =
  | 'open'
  | 'seller_responded'
  | 'under_review'
  | 'resolved'
  | 'rejected'
  | 'closed';

export type DisputeResolution =
  | 'refund'
  | 'replacement'
  | 'repair'
  | 'credit'
  | 'rejected'
  | 'other';

export interface DisputeMessage {
  id: string;
  author_user_id: string;
  author_org_id: string;
  author_role: 'buyer' | 'seller' | 'platform';
  message: string;
  created_at: string;
}

export interface DisputeProposal {
  id: string; revision: number; resolution: DisputeResolution; notes: string | null;
  proposed_by: string | null; created_at: string;
}

export type SettlementStatus = 'not_required' | 'pending' | 'submitted' | 'confirmed' | 'challenged';
export interface SettlementEvent {
  revision: number; action: 'submitted' | 'confirmed' | 'challenged' | 'changes_requested';
  actor_id: string; organization_id: string; reference: string | null; notes: string; created_at: string;
}

/**
 * Order-linked dispute raised by a buyer or seller. The order snapshot is kept
 * so later catalogue or profile edits cannot rewrite the case history.
 */
@Entity('disputes')
@Index(['order_id'])
@Index(['buyer_org_id', 'created_at'])
@Index(['seller_org_id', 'created_at'])
@Index(['status'])
@Index('IDX_dispute_settlement_status', ['settlement_status', 'updated_at'])
@Index('UQ_disputes_active_order', ['order_id'], { unique: true, where: `"status" IN ('open', 'seller_responded', 'under_review')` })
@Index('UQ_disputes_unfinished_order', ['order_id'], { unique: true,
  where: `"status" IN ('open', 'seller_responded', 'under_review') OR "settlement_status" IN ('pending', 'submitted', 'challenged')` })
export class Dispute {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 40, unique: true })
  dispute_number: string;

  @Column('uuid')
  order_id: string;

  @Column({ length: 40 })
  order_number: string;

  @Column({ length: 300 })
  product_name: string;

  @Column('decimal', { precision: 15, scale: 2, default: 0 })
  order_total: number;

  @Column({ length: 10, default: 'INR' })
  order_currency: string;

  @Column()
  buyer_org_id: string;

  @Column({ length: 200, nullable: true })
  buyer_name: string;

  @Column()
  seller_org_id: string;

  @Column({ length: 200, nullable: true })
  seller_name: string;

  @Column()
  raised_by_user_id: string;

  @Column({ length: 20 })
  raised_by_role: 'buyer' | 'seller';

  @Column({ length: 40 })
  reason: string;

  @Column({ type: 'text' })
  description: string;

  @Column('varchar', { length: 30, default: 'open' })
  status: DisputeStatus;

  @Column({ length: 30, nullable: true })
  proposed_resolution: DisputeResolution;

  @Column('uuid', { nullable: true })
  proposal_id: string | null;

  @Column({ type: 'integer', default: 0 })
  proposal_revision: number;

  @Column('uuid', { nullable: true })
  accepted_proposal_id: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  proposal_history: DisputeProposal[];

  @Column({ length: 30, default: 'not_required' })
  settlement_status: SettlementStatus;

  @Column({ type: 'integer', default: 0 })
  settlement_revision: number;

  @Column({ type: 'simple-json', default: '[]' })
  settlement_history: SettlementEvent[];

  @Column({ length: 30, nullable: true })
  resolution: DisputeResolution;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ nullable: true })
  resolved_by: string;

  // Portable date column: `timestamp` is not supported by better-sqlite3.
  @Column({ nullable: true })
  resolved_at: Date;

  @Column({ type: 'simple-json', default: '[]' })
  messages: DisputeMessage[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
