import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const VIOLATION_TYPE = [
  'schema_mismatch',
  'missing_field',
  'unexpected_field',
  'type_mismatch',
  'freshness_breach',
  'volume_breach',
  'deprecated_field',
] as const;
export type ViolationType = (typeof VIOLATION_TYPE)[number];

export const VIOLATION_SEVERITY = ['info', 'warning', 'critical'] as const;
export type ViolationSeverity = (typeof VIOLATION_SEVERITY)[number];

export const VIOLATION_STATUS = ['open', 'acknowledged', 'resolved', 'ignored'] as const;
export type ViolationStatus = (typeof VIOLATION_STATUS)[number];

@Entity('data_contract_violations')
@Index('IDX_contract_violation_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_contract_violation_org_contract', ['organization_id', 'contract_id'])
export class ContractViolation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  contract_id: string;

  @Column({ length: 24, nullable: true })
  version: string;

  @Column({ length: 24, nullable: true })
  subscription_id: string;

  @Column({ length: 24, default: 'schema_mismatch' })
  violation_type: ViolationType;

  @Column({ length: 10, default: 'warning' })
  severity: ViolationSeverity;

  @Column({ length: 20, default: 'open' })
  status: ViolationStatus;

  @Column({ length: 160, nullable: true })
  field_path: string;

  @Column({ type: 'text', nullable: true })
  details: string;

  /** The payload sample or metric that triggered the violation. */
  @Column({ type: 'simple-json', default: '{}' })
  evidence: Record<string, unknown>;

  @Column({ type: Date, nullable: true })
  observed_at: Date;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ length: 120, nullable: true })
  resolved_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}