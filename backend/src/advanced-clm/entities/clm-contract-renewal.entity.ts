import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ClmContract } from './clm-contract.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum RenewalType {
  AUTO = 'auto',
  MANUAL = 'manual',
  NEGOTIATED = 'negotiated',
  OPT_OUT = 'opt_out',
  EXTENSION = 'extension',
}

export enum RenewalStatus {
  UPCOMING = 'upcoming',
  IN_PROGRESS = 'in_progress',
  NEGOTIATING = 'negotiating',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXECUTED = 'executed',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
  OPTED_OUT = 'opted_out',
}

@Entity('clm_contract_renewals')
@Index(['contractId', 'status'])
@Index(['renewalDate'])
export class ClmContractRenewal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => ClmContract, (c) => c.renewals, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: ClmContract;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'simple-enum',
    enum: RenewalType,
    default: RenewalType.MANUAL,
  })
  type: RenewalType;

  @Column({
    type: 'simple-enum',
    enum: RenewalStatus,
    default: RenewalStatus.UPCOMING,
  })
  status: RenewalStatus;

  @Column({ type: Date })
  renewalDate: Date;

  @Column({ type: Date, nullable: true })
  noticeDate: Date;

  @Column({ type: Date, nullable: true })
  decisionDate: Date;

  @Column({ type: 'simple-json', default: '{}' })
  terms: {
    newTermMonths: number | null;
    newEffectiveDate: string | null;
    newExpirationDate: string | null;
    priceChangePercentage: number | null;
    newAnnualValue: number | null;
    currency: string | null;
    scopeChanges: string[];
    clauseModifications: string[];
    slaChanges: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  negotiation: {
    initiatedAt: string | null;
    initiatedBy: string | null;
    counterpartyContact: string | null;
    rounds: Array<{
      round: number;
      date: string;
      ourPosition: string;
      theirPosition: string;
      outcome: 'agreed' | 'pending' | 'disputed';
      concessions: string[];
    }>;
    status: 'not_started' | 'in_progress' | 'agreed' | 'deadlocked';
    agreedAt: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  approval: {
    required: boolean;
    approvers: Array<{
      userId: string;
      role: string;
      order: number;
      status: 'pending' | 'approved' | 'rejected';
      comment: string | null;
      decidedAt: string | null;
    }>;
    status: 'not_required' | 'pending' | 'approved' | 'rejected';
    decidedAt: string | null;
    decidedBy: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  newContract: {
    createNew: boolean;
    newContractId: string | null;
    templateId: string | null;
    carryOverClauses: string[];
    carryOverObligations: boolean;
    carryOverMilestones: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  notifications: {
    noticeSent: boolean;
    noticeSentAt: string | null;
    remindersSent: Array<{
      type: 'first' | 'second' | 'final';
      sentAt: string;
      channels: string[];
    }>;
    channels: string[];
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}