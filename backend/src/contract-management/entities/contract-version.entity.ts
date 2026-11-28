import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToOne,
} from 'typeorm';
import { Contract } from './contract.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum VersionStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  SUPERSEDED = 'superseded',
}

@Entity('contract_versions')
@Index(['contractId', 'versionNumber'])
@Index(['contractId', 'status'])
export class ContractVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  versionNumber: number;

  @Column({ type: 'enum', enum: VersionStatus, default: VersionStatus.DRAFT })
  status: VersionStatus;

  @Column({ type: 'text', nullable: true })
  changeSummary: string;

  @Column({ type: 'jsonb', nullable: true })
  changes: {
    added?: Array<{ section: string; content: string }>;
    modified?: Array<{ section: string; oldContent: string; newContent: string }>;
    removed?: Array<{ section: string; content: string }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  fullContent: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  redlineContent: string;

  @Column({ type: 'jsonb', nullable: true })
  comparisonReport: {
    similarityScore: number;
    wordCountDiff: number;
    clauseChanges: number;
    riskScoreDiff: number;
  };

  @Column({ type: 'boolean', default: false })
  isMajorVersion: boolean;

  @ManyToOne(() => Contract, (contract) => contract.versions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date;

  @OneToOne(() => Contract, (contract) => contract.currentVersionEntity)
  @JoinColumn({ name: 'current_contract_id' })
  currentContract: Contract;
}