import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const FX_RATE_TYPES = ['manual', 'market', 'contract'] as const;
export type FxRateType = (typeof FX_RATE_TYPES)[number];

@Entity('fx_rates')
@Index('UQ_fx_rates_org_pair', ['organization_id', 'base_currency', 'quote_currency'], {
  unique: true,
})
@Index('IDX_fx_rates_org_pair', ['organization_id', 'base_currency', 'quote_currency'])
@Check('CHK_fx_rates_positive', 'rate > 0')
@Check('CHK_fx_rates_type', "rate_type IN ('manual','market','contract')")
export class FxRate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 3 })
  base_currency: string;

  @Column({ length: 3 })
  quote_currency: string;

  @Column({ type: 'decimal', precision: 20, scale: 8 })
  rate: number;

  @Column({ type: 'varchar', length: 16, default: 'manual' })
  rate_type: FxRateType;

  @Column({ length: 120, default: '' })
  source: string;

  @Column({ type: Date, nullable: true })
  effective_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
