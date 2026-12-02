import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('fx_rates')
@Index('IDX_fx_rate_pair', ['base_currency', 'quote_currency'])
@Index('IDX_fx_rate_pair_effective', ['base_currency', 'quote_currency', 'effective_at'])
export class FxRate {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 3 }) base_currency: string;
  @Column({ length: 3 }) quote_currency: string;
  @Column({ type: 'numeric', precision: 14, scale: 6 }) rate: number;
  @Column({ length: 20, default: 'spot' }) rate_type: string;
  @Column({ length: 100, nullable: true }) source: string | null;
  @Column({ type: Date }) effective_at: Date;
  @Column({ nullable: true }) fetched_at: Date | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('fx_conversions')
@Index('IDX_fx_conversion_org_status', ['organization_id', 'status'])
@Index('IDX_fx_conversion_org_created', ['organization_id', 'created_at'])
export class FxConversion {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 3 }) from_currency: string;
  @Column({ length: 3 }) to_currency: string;
  @Column({ type: 'numeric', precision: 14, scale: 4 }) from_amount: number;
  @Column({ type: 'numeric', precision: 14, scale: 6 }) rate: number;
  @Column({ type: 'numeric', precision: 14, scale: 4 }) to_amount: number;
  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 }) fee_amount: number;
  @Column({ length: 3, default: 'INR' }) fee_currency: string;
  @Column({ length: 20, default: 'completed' }) status: string;
  @Column({ nullable: true }) reference: string | null;
  @Column({ nullable: true }) notes: string | null;
  @Column({ length: 36, nullable: true }) created_by: string | null;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('fx_gain_loss')
@Index('IDX_fx_gainloss_org_period', ['organization_id', 'accounting_period'])
@Index('IDX_fx_gainloss_org_created', ['organization_id', 'created_at'])
export class FxGainLoss {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 36 }) organization_id: string;
  @Column({ length: 3 }) currency: string;
  @Column({ length: 20 }) accounting_period: string;
  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 }) realized_gain: number;
  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 }) realized_loss: number;
  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 }) unrealized_gain: number;
  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 }) unrealized_loss: number;
  @Column({ type: Date }) period_start: Date;
  @Column({ type: Date }) period_end: Date;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}
