import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export const CONTRACT_RENEWAL_STATUS = [
  'draft',
  'under_review',
  'quoted',
  'approved',
  'renewed',
  'expired',
  'cancelled',
  'auto_renewed',
] as const;
export type ContractRenewalStatus = (typeof CONTRACT_RENEWAL_STATUS)[number];

export const RENEWAL_TYPE = ['manual', 'auto', 'evergreen', 'fixed_term'] as const;
export type RenewalType = (typeof RENEWAL_TYPE)[number];

@Entity('contract_renewals')
@Index(['organization_id'])
@Index(['organization_id', 'renewal_status'])
@Index(['source_contract_id'])
@Index(['current_expiry_date'])
export class ContractRenewal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  source_contract_id: string | null;

  @Column({ length: 200 })
  contract_name: string;

  @Column({ length: 200, nullable: true })
  counter_party: string | null;

  @Column({ type: Date, nullable: true })
  current_expiry_date: Date | null;

  @Column({ type: Date, nullable: true })
  renewal_date: Date | null;

  @Column({ length: 30, default: 'manual' })
  renewal_type: RenewalType;

  @Column({ length: 30, default: 'draft' })
  renewal_status: ContractRenewalStatus;

  @Column({ type: 'int', nullable: true })
  notice_period_days: number | null;

  @Column({ type: 'decimal', precision: 14, scale: 2, nullable: true })
  current_value: number | null;

  @Column({ type: 'decimal', precision: 14, scale: 2, nullable: true })
  renewal_value: number | null;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'simple-json', default: '{}' })
  terms_changes: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  renewal_notes: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  notified_user_ids: string[];

  @Column({ type: 'uuid', nullable: true })
  approved_by: string | null;

  @Column({ type: Date, nullable: true })
  approved_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
