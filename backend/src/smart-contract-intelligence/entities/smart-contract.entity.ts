import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ContractType {
  TOKEN = 'token',
  NFT = 'nft',
  DEFI = 'defi',
  DAO = 'dao',
  MARKETPLACE = 'marketplace',
  SUPPLY_CHAIN = 'supply_chain',
  ESCROW = 'escrow',
  GOVERNANCE = 'governance',
  STAKING = 'staking',
  CUSTOM = 'custom',
}

export enum ContractStatus {
  DRAFT = 'draft',
  DEPLOYED = 'deployed',
  VERIFIED = 'verified',
  PAUSED = 'paused',
  DEPRECATED = 'deprecated',
  ARCHIVED = 'archived',
}

export enum AuditStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  PASSED = 'passed',
  FAILED = 'failed',
  REMEDIATION_REQUIRED = 'remediation_required',
}

export enum ContractRiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('smart_contracts')
@Index(['organization_id', 'status'])
@Index(['contract_type'])
@Index(['blockchain_network'])
@Index(['created_at'])
export class SmartContract {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  contract_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ContractType })
  contract_type: ContractType;

  @Column({ type: 'enum', enum: ContractStatus, default: ContractStatus.DRAFT })
  status: ContractStatus;

  @Column({ type: 'varchar', nullable: true })
  blockchain_network: string;

  @Column({ type: 'varchar', nullable: true })
  contract_address: string;

  @Column({ type: 'text', nullable: true })
  transaction_hash: string;

  @Column({ type: 'text', nullable: true })
  block_number: string;

  @Column({ type: 'text', nullable: true })
  source_code: string;

  @Column({ type: 'text', nullable: true })
  bytecode: string;

  @Column({ type: 'text', nullable: true })
  abi: string;

  @Column({ type: 'jsonb', default: {} })
  constructor_args: any;

  @Column({ type: 'jsonb', default: [] })
  functions: any[];

  @Column({ type: 'jsonb', default: [] })
  events: any[];

  @Column({ type: 'enum', enum: AuditStatus, default: AuditStatus.PENDING })
  audit_status: AuditStatus;

  @Column({ type: 'enum', enum: ContractRiskLevel, default: ContractRiskLevel.MEDIUM })
  risk_level: ContractRiskLevel;

  @Column({ type: 'jsonb', default: {} })
  audit_findings: any;

  @Column({ type: 'jsonb', default: {} })
  audit_report: any;

  @Column({ type: 'integer', default: 0 })
  total_transactions: number;

  @Column({ type: 'decimal', precision: 20, scale: 8, default: 0 })
  total_value_locked: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  deployed_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  verified_at: Date;

  @Column({ type: 'text', nullable: true })
  owner_address: string;

  @Column({ type: 'text', nullable: true })
  admin_address: string;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'text', nullable: true })
  documentation_url: string;

  @Column({ type: 'text', nullable: true })
  explorer_url: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('contract_audits')
@Index(['organization_id', 'contract_id'])
@Index(['audit_status'])
@Index(['created_at'])
export class ContractAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  contract_id: string;

  @Column({ type: 'uuid', nullable: true })
  auditor_id: string;

  @Column({ type: 'varchar' })
  audit_title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: AuditStatus, default: AuditStatus.PENDING })
  audit_status: AuditStatus;

  @Column({ type: 'jsonb', default: [] })
  findings: any[];

  @Column({ type: 'integer', default: 0 })
  critical_findings: number;

  @Column({ type: 'integer', default: 0 })
  high_findings: number;

  @Column({ type: 'integer', default: 0 })
  medium_findings: number;

  @Column({ type: 'integer', default: 0 })
  low_findings: number;

  @Column({ type: 'integer', default: 0 })
  informational_findings: number;

  @Column({ type: 'jsonb', default: {} })
  recommendations: any;

  @Column({ type: 'text', nullable: true })
  audit_report_url: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  security_score: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
