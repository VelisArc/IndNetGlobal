import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ContractClause } from './contract-clause.entity';
import { ContractParty } from './contract-party.entity';
import { ContractMilestone } from './contract-milestone.entity';
import { ContractObligation } from './contract-obligation.entity';
import { ContractAmendment } from './contract-amendment.entity';
import { ContractRenewal } from './contract-renewal.entity';

export const CONTRACT_TYPES = [
  'purchase',
  'sales',
  'service',
  'lease',
  'partnership',
  'nda',
  'framework',
  'employment',
  'licensing',
  'maintenance',
] as const;

export const CONTRACT_STATUSES = [
  'draft',
  'under_review',
  'active',
  'expired',
  'terminated',
  'renewed',
  'suspended',
] as const;

export type ContractType = (typeof CONTRACT_TYPES)[number];
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

@Entity('clm_contracts')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'contract_number'], { unique: true })
@Index(['organization_id', 'expiry_date'])
export class Contract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'varchar', length: 80 })
  contract_number: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({
    type: 'varchar',
    length: 40,
    nullable: true,
  })
  type: ContractType | null;

  @Column({
    type: 'varchar',
    length: 30,
    default: 'draft',
  })
  status: ContractStatus;

  @Column({ type: 'varchar', length: 160, nullable: true })
  party_name: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  party_type: string | null;

  @Column({ type: Date, nullable: true })
  effective_date: Date | null;

  @Column({ type: Date, nullable: true })
  expiry_date: Date | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  value: number;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency: string;

  @Column({ type: 'text', default: '' })
  renewal_terms: string;

  @Column({ type: 'boolean', default: false })
  auto_renew: boolean;

  @Column({ type: 'int', default: 30 })
  notice_period_days: number;

  @Column({ type: 'int', default: 14 })
  renewal_alert_days: number;

  @Column({ type: 'text', nullable: true })
  signed_document_url: string | null;

  @Column({ type: Date, nullable: true })
  signed_at: Date | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  signed_by: string | null;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'uuid', nullable: true })
  parent_contract_id: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  created_by: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  updated_by: string | null;

  @Column({ type: 'text', default: '' })
  terms_and_conditions: string;

  @Column({ type: 'text', default: '' })
  internal_notes: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Contract, { nullable: true })
  @JoinColumn({ name: 'parent_contract_id' })
  parent_contract: Contract | null;

  @OneToMany(() => ContractClause, (clause) => clause.contract)
  clauses: ContractClause[];

  @OneToMany(() => ContractParty, (party) => party.contract)
  parties: ContractParty[];

  @OneToMany(() => ContractMilestone, (milestone) => milestone.contract)
  milestones: ContractMilestone[];

  @OneToMany(() => ContractObligation, (obligation) => obligation.contract)
  obligations: ContractObligation[];

  @OneToMany(() => ContractAmendment, (amendment) => amendment.contract)
  amendments: ContractAmendment[];

  @OneToMany(() => ContractRenewal, (renewal) => renewal.contract)
  renewals: ContractRenewal[];
}
