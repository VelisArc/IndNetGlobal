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
import { Contract } from './contract.entity';

export enum AmendmentType {
  PRICE_CHANGE = 'price_change',
  TERM_EXTENSION = 'term_extension',
  TERM_REDUCTION = 'term_reduction',
  SCOPE_CHANGE = 'scope_change',
  PARTY_CHANGE = 'party_change',
  TERMS_CHANGE = 'terms_change',
  RENEWAL = 'renewal',
  TERMINATION = 'termination',
  OTHER = 'other',
}

export enum AmendmentStatus {
  DRAFT = 'draft',
  UNDER_REVIEW = 'under_review',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  EXECUTED = 'executed',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
}

@Entity('contract_amendments')
@Index(['organizationId', 'amendmentNumber'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['contractId'])
export class ContractAmendment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'amendment_number', type: 'varchar', length: 50 })
  @Index()
  amendmentNumber: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: AmendmentType,
  })
  type: AmendmentType;

  @Column({
    type: 'enum',
    enum: AmendmentStatus,
    default: AmendmentStatus.DRAFT,
  })
  status: AmendmentStatus;

  @Column({ name: 'contract_id', type: 'uuid' })
  @Index()
  contractId: string;

  @ManyToOne(() => Contract, (contract) => contract.amendments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;

  @Column({ name: 'effective_date', type: 'date' })
  effectiveDate: Date;

  @Column({ name: 'value_change', type: 'decimal', precision: 18, scale: 4, default: 0 })
  valueChange: number;

  @Column({ name: 'new_total_value', type: 'decimal', precision: 18, scale: 4, default: 0 })
  newTotalValue: number;

  @Column({ name: 'term_change_months', type: 'int', nullable: true })
  termChangeMonths: number;

  @Column({ name: 'new_expiration_date', type: 'date', nullable: true })
  newExpirationDate: Date;

  @Column({ name: 'changes_summary', type: 'text', nullable: true })
  changesSummary: string;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ name: 'modified_terms', type: 'jsonb', nullable: true })
  modifiedTerms: Record<string, { old_value: any; new_value: any }>;

  @Column({ name: 'approved_by_id', type: 'uuid', nullable: true })
  approvedById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @Column({ name: 'approved_at', type: 'timestamp', nullable: true })
  approvedAt: Date;

  @Column({ name: 'executed_by_id', type: 'uuid', nullable: true })
  executedById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'executed_by_id' })
  executedBy: User;

  @Column({ name: 'executed_at', type: 'timestamp', nullable: true })
  executedAt: Date;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'organization_id', type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  get changes(): Array<{ path: string; field?: string; oldValue: any; newValue: any }> {
    return (this.metadata?.changes as Array<{ path: string; field?: string; oldValue: any; newValue: any }>) ?? [];
  }

  set changes(value: Array<{ path: string; field?: string; oldValue: any; newValue: any }>) {
    this.metadata = { ...this.metadata, changes: value };
  }

  get version(): number {
    return Number(this.metadata?.version ?? 0);
  }

  set version(value: number) {
    this.metadata = { ...this.metadata, version: value };
  }

  get previousVersion(): number {
    return Number(this.metadata?.previousVersion ?? Math.max(0, this.version - 1));
  }

  set previousVersion(value: number) {
    this.metadata = { ...this.metadata, previousVersion: value };
  }
}
