import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ClmContract } from './clm-contract.entity';
import { User } from '../../iam/entities/user.entity';

export enum VersionStatus {
  DRAFT = 'draft',
  IN_REVIEW = 'in_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  SUPERSEDED = 'superseded',
  ARCHIVED = 'archived',
}

@Entity('clm_contract_versions')
@Index(['contractId', 'versionNumber'], { unique: true })
@Index(['contractId', 'status'])
export class ClmContractVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => ClmContract, (c) => c.versions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: ClmContract;

  @Column({ type: 'int' })
  versionNumber: number;

  @Column({ length: 50 })
  versionLabel: string;

  @Column({
    type: 'simple-enum',
    enum: VersionStatus,
    default: VersionStatus.DRAFT,
  })
  status: VersionStatus;

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'simple-json', default: '{}' })
  structure: {
    sections: Array<{
      id: string;
      title: string;
      content: string;
      order: number;
      clauses: string[];
      metadata: Record<string, unknown>;
    }>;
    annexes: Array<{
      id: string;
      title: string;
      content: string;
      fileUrl: string | null;
    }>;
    definitions: Array<{ term: string; definition: string }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  changes: {
    changeType: 'new' | 'amendment' | 'renewal' | 'termination' | 'correction';
    summary: string;
    detailedChanges: Array<{
      sectionId: string;
      changeType: 'added' | 'modified' | 'removed' | 'moved';
      oldContent: string | null;
      newContent: string | null;
      reason: string;
    }>;
    redlineUrl: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  review: {
    reviewers: Array<{
      userId: string;
      role: string;
      status: 'pending' | 'in_progress' | 'completed' | 'skipped';
      startedAt: string | null;
      completedAt: string | null;
      comments: Array<{
        id: string;
        userId: string;
        sectionId: string;
        text: string;
        createdAt: string;
        resolved: boolean;
        resolvedAt: string | null;
        resolvedBy: string | null;
      }>;
    }>;
    dueDate: string | null;
    completedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  approval: {
    approvers: Array<{
      userId: string;
      role: string;
      order: number;
      status: 'pending' | 'approved' | 'rejected';
      comment: string | null;
      decidedAt: string | null;
    }>;
    requiredApprovals: number;
    status: 'pending' | 'approved' | 'rejected';
    decidedAt: string | null;
    decidedBy: string | null;
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @Column({ type: Date, nullable: true })
  approvedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}