import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SETTLEMENT_METHODS = [
  'full',
  'partial',
  'compromise',
  'write_off',
] as const;
export type SettlementMethod = (typeof SETTLEMENT_METHODS)[number];

/** An agreed settlement of a cargo claim by the carrier. */
@Entity('fc_settlements')
@Check(
  'CHK_fc_settlement_method',
  "method IN ('full','partial','compromise','write_off')",
)
@Check('CHK_fc_settlement_amount', 'settled_amount >= 0')
@Index('UQ_fc_settlement_number', ['organization_id', 'settlement_number'], {
  unique: true,
})
@Index('IDX_fc_settlement_org_claim', ['organization_id', 'claim_id', 'settlement_date'])
@Index('IDX_fc_settlement_org_date', ['organization_id', 'settlement_date'])
export class ClaimSettlement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  claim_id: string;

  @Column({ length: 40 })
  settlement_number: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  settled_amount: number;

  @Column({ type: Date, nullable: true })
  settlement_date: string | null;

  @Column({ type: 'varchar', length: 16, default: 'partial' })
  method: SettlementMethod;

  @Column({ length: 200, default: '' })
  authority: string;

  @Column({ length: 120, default: '' })
  reference: string;

  @Column({ length: 3, default: 'INR' })
  currency: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
