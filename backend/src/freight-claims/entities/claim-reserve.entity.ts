import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Append-only financial reserve recorded against a cargo claim. Every
 * adjustment keeps its own row so the adequacy history of the reserve can be
 * audited; rows are never updated or deleted.
 */
@Entity('fc_reserves')
@Check('CHK_fc_reserve_amount', 'amount >= 0')
@Check('CHK_fc_reserve_sequence', 'sequence_number > 0')
@Index('UQ_fc_reserve_number', ['organization_id', 'claim_id', 'reserve_number'], {
  unique: true,
})
@Index('IDX_fc_reserve_org_claim', ['organization_id', 'claim_id', 'sequence_number'])
@Index('IDX_fc_reserve_org_created', ['organization_id', 'created_at'])
export class ClaimReserve {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  claim_id: string;

  @Column({ length: 40 })
  reserve_number: string;

  @Column({ type: 'integer', default: 1 })
  sequence_number: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  amount: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  adequacy_pct: number;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'text', default: '' })
  reason: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}