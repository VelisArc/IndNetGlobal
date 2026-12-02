import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CONTRACT_STATUS = [
  'draft',
  'under_review',
  'pending_approval',
  'active',
  'expired',
  'terminated',
  'renewed',
  'suspended',
] as const;
export type ContractStatus = (typeof CONTRACT_STATUS)[number];

export const CONTRACT_TYPE = [
  'purchase_agreement',
  'service_agreement',
  'master_service_agreement',
  'non_disclosure_agreement',
  'level_agreement',
  'framework_agreement',
  'lease_agreement',
  'maintenance_agreement',
  'licensing_agreement',
  'other',
] as const;
export type ContractType = (typeof CONTRACT_TYPE)[number];

export const CONTRACT_PARTY_ROLE = ['buyer', 'seller', 'service_provider', 'licensee', 'licensor'] as const;
export type ContractPartyRole = (typeof CONTRACT_PARTY_ROLE)[number];

export interface ContractParty {
  id: string;
  name: string;
  role: ContractPartyRole;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  address: string;
  tax_id: string;
}

export interface ContractMilestone {
  id: string;
  title: string;
  description: string;
  due_date: string;
  completed_date: string | null;
  status: 'pending' | 'completed' | 'overdue' | 'cancelled';
  owner: string;
}

export interface ContractObligation {
  id: string;
  title: string;
  description: string;
  due_date: string;
  status: 'pending' | 'fulfilled' | 'overdue' | 'waived';
  owner: string;
  evidence_url: string;
}

export interface ContractTerm {
  id: string;
  title: string;
  description: string;
  clause_type: string;
  value: string;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
}

export interface ContractRenewal {
  id: string;
  auto_renew: boolean;
  renewal_notice_days: number;
  renewal_term_months: number;
  renewal_price_change_percent: number;
  last_reviewed: string | null;
  next_review_due: string | null;
}

export interface ContractDocument {
  id: string;
  file_name: string;
  file_url: string;
  file_size: number;
  uploaded_at: string;
  uploaded_by: string;
}

@Entity('clm_contracts')
@Check(
  'CHK_clm_contract_status',
  "status IN ('draft','under_review','pending_approval','active','expired','terminated','renewed','suspended')",
)
@Check(
  'CHK_clm_contract_type',
  "type IN ('purchase_agreement','service_agreement','master_service_agreement','non_disclosure_agreement','level_agreement','framework_agreement','lease_agreement','maintenance_agreement','licensing_agreement','other')",
)
@Index('UQ_clm_contract_number', ['organization_id', 'contract_number'], { unique: true })
@Index('IDX_clm_contract_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_clm_contract_org_type', ['organization_id', 'type'])
@Index('IDX_clm_contract_expiry', ['organization_id', 'expires_at'])
export class ClmContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  contract_number: string;

  @Column({ length: 240, default: '' })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40, default: '' })
  type: ContractType;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: ContractStatus;

  @Column({ type: 'simple-json', default: '[]' })
  parties: ContractParty[];

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  total_value: number;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({ nullable: true })
  effective_date: Date | null;

  @Column({ nullable: true })
  expires_at: Date | null;

  @Column({ type: 'simple-json', default: '[]' })
  milestones: ContractMilestone[];

  @Column({ type: 'simple-json', default: '[]' })
  obligations: ContractObligation[];

  @Column({ type: 'simple-json', default: '[]' })
  terms: ContractTerm[];

  @Column({ type: 'simple-json', default: '{}' })
  renewal: ContractRenewal;

  @Column({ type: 'simple-json', default: '[]' })
  documents: ContractDocument[];

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'text', default: '' })
  internal_notes: string;

  @Column({ type: 'uuid', nullable: true })
  owner_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  approver_id: string | null;

  @Column({ nullable: true })
  approved_at: Date | null;

  @Column({ nullable: true })
  signed_at: Date | null;

  @Column({ nullable: true })
  terminated_at: Date | null;

  @Column({ type: 'text', default: '' })
  termination_reason: string;

  @Column({ type: 'boolean', default: false })
  is_auto_renew: boolean;

  @Column({ type: 'int', default: 30 })
  renewal_notice_days: number;

  @Column({ nullable: true })
  last_reviewed_at: Date | null;

  @Column({ nullable: true })
  next_review_due_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('clm_contract_versions')
@Index('IDX_clm_contract_version_org_contract', ['organization_id', 'contract_id'])
export class ClmContractVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ length: 20 })
  version_number: string;

  @Column({ type: 'text', default: '' })
  change_summary: string;

  @Column({ type: 'simple-json', default: '{}' })
  snapshot: Record<string, unknown>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('clm_contract_amendments')
@Index('IDX_clm_contract_amendment_org_contract', ['organization_id', 'contract_id'])
export class ClmContractAmendment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ length: 60 })
  amendment_number: string;

  @Column({ type: 'text', default: '' })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ length: 20, default: 'draft' })
  status: string;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  value_change: number;

  @Column({ nullable: true })
  effective_date: Date | null;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string | null;

  /** Actor who created the amendment (audit trail). */
  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ nullable: true })
  approved_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('clm_contract_alerts')
@Check(
  'CHK_clm_contract_alert_type',
  "type IN ('expiry','renewal','review','milestone','obligation','termination')",
)
@Check(
  'CHK_clm_contract_alert_severity',
  "severity IN ('low','medium','high','critical')",
)
@Index('IDX_clm_contract_alert_org_contract', ['organization_id', 'contract_id'])
@Index('IDX_clm_contract_alert_org_due', ['organization_id', 'due_at'])
export class ClmContractAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ length: 30, default: '' })
  type: string;

  @Column({ length: 20, default: '' })
  severity: string;

  @Column({ type: 'text', default: '' })
  title: string;

  @Column({ type: 'text', default: '' })
  message: string;

  @Column({ nullable: true })
  due_at: Date | null;

  @Column({ type: 'boolean', default: false })
  acknowledged: boolean;

  @Column({ type: 'boolean', default: false })
  resolved: boolean;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string | null;

  @Column({ nullable: true })
  acknowledged_at: Date | null;

  /** Actor who created the alert (audit trail). */
  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
