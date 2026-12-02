import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

@Entity('fx_gain_loss')
@Unique('UQ_fx_gain_loss_org_period_currency', [
  'organization_id',
  'currency',
  'accounting_period',
])
@Index('IDX_fx_gain_loss_org_period', ['organization_id', 'accounting_period'])
export class FxGainLoss {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 3 })
  currency: string;

  /** YYYY-MM accounting period. */
  @Column({ length: 7 })
  accounting_period: string;

  @Column({ type: 'decimal', precision: 20, scale: 4, default: 0 })
  realized_gain: number;

  @Column({ type: 'decimal', precision: 20, scale: 4, default: 0 })
  unrealized_gain: number;

  @Column({ type: 'text', default: '' })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
