import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * One exported shipment inside a drawback claim. The drawback amount is always
 * computed server-side from the exported value and the applied rate; a client
 * can never inject a recovery figure.
 */
@Entity('db_lines')
@Check(
  'CHK_db_line_values',
  'exported_quantity >= 0 AND export_value >= 0 AND drawback_rate_pct >= 0 AND drawback_amount >= 0',
)
@Index('IDX_db_line_org_claim', ['organization_id', 'claim_id', 'export_date'])
@Index('IDX_db_line_org_entry', ['organization_id', 'entry_number'])
@Index('IDX_db_line_org_hts', ['organization_id', 'hts_code', 'export_date'])
export class DrawbackLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  claim_id: string;

  /** Customs entry (7501) number the exported goods were imported under. */
  @Column({ length: 60, default: '' })
  entry_number: string;

  @Column({ type: Date })
  export_date: string;

  @Column({ length: 20 })
  hts_code: string;

  @Column({ length: 240, default: '' })
  hts_description: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  exported_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  export_value: number;

  /** Drawback rate actually applied (99% of the Column 1 general duty rate). */
  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  drawback_rate_pct: number;

  /** export_value × drawback_rate_pct / 100, rounded to cents. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  drawback_amount: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
