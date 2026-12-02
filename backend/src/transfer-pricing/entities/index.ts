import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type TpMethod =
  | 'cup'
  | 'cost_plus'
  | 'resale_price'
  | 'tnmm'
  | 'profit_split';
export type StudyStatus = 'draft' | 'finalized';
export type ProvisionStatus = 'draft' | 'finalized';

/** A governed intercompany transfer-pricing policy. */
@Entity('tp_policies')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
export class TransferPricingPolicy {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 20, default: 'tnmm' })
  method!: TpMethod;

  @Column({ name: 'entity_from', length: 200 })
  entityFrom!: string;

  @Column({ name: 'entity_to', length: 200 })
  entityTo!: string;

  @Column({ length: 200, default: '' })
  product!: string;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A period arm's-length study for a policy with its interquartile range. */
@Entity('tp_studies')
@Index(['organizationId'])
@Index(['organizationId', 'policyId'])
@Index(['organizationId', 'period'])
export class TransferPricingStudy {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'policy_id', type: 'uuid' })
  policyId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ name: 'tested_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  testedValue!: number;

  @Column({ name: 'arm_low', type: 'decimal', precision: 18, scale: 2, default: 0 })
  armLow!: number;

  @Column({ name: 'arm_median', type: 'decimal', precision: 18, scale: 2, default: 0 })
  armMedian!: number;

  @Column({ name: 'arm_high', type: 'decimal', precision: 18, scale: 2, default: 0 })
  armHigh!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  adjustment!: number;

  @Column({ name: 'within_range', default: true })
  withinRange!: boolean;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: StudyStatus;

  @Column({ name: 'finalized_by', length: 100, nullable: true })
  finalizedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A period tax provision with current and deferred components. */
@Entity('tp_tax_provisions')
@Index(['organizationId'])
@Index(['organizationId', 'period'], { unique: true })
export class TaxProvision {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ length: 200, default: 'Group' })
  entity!: string;

  @Column({ name: 'pretax_income', type: 'decimal', precision: 18, scale: 2, default: 0 })
  pretaxIncome!: number;

  @Column({ name: 'statutory_rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  statutoryRatePct!: number;

  @Column({ name: 'current_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  currentTax!: number;

  @Column({ name: 'deferred_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  deferredTax!: number;

  @Column({ name: 'total_tax', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalTax!: number;

  @Column({ name: 'effective_rate_pct', type: 'decimal', precision: 9, scale: 4, default: 0 })
  effectiveRatePct!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: ProvisionStatus;

  @Column({ name: 'finalized_by', length: 100, nullable: true })
  finalizedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A single tax-rate reconciliation line item for a provision. */
@Entity('tp_reconciliation_items')
@Index(['organizationId'])
@Index(['organizationId', 'provisionId'])
export class TaxReconciliationItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'provision_id', type: 'uuid' })
  provisionId!: string;

  @Column({ length: 120 })
  category!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  amount!: number;

  @Column({ type: 'text', nullable: true })
  note?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}