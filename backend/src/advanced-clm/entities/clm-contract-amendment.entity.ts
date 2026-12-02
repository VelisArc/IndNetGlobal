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

export enum AmendmentType {
  SCOPE_CHANGE = 'scope_change',
  PRICE_CHANGE = 'price_change',
  TERM_EXTENSION = 'term_extension',
  TERM_REDUCTION = 'term_reduction',
  PARTY_CHANGE = 'party_change',
  CLAUSE_MODIFICATION = 'clause_modification',
  CLAUSE_ADDITION = 'clause_addition',
  CLAUSE_REMOVAL = 'clause_removal',
  SLA_CHANGE = 'sla_change',
  PAYMENT_TERMS = 'payment_terms',
  DELIVERY_SCHEDULE = 'delivery_schedule',
  COMPLIANCE_UPDATE = 'compliance_update',
  CORRECTION = 'correction',
  NOVATION = 'novation',
  ASSIGNMENT = 'assignment',
  CUSTOM = 'custom',
}

export enum AmendmentStatus {
  DRAFT = 'draft',
  PROPOSED = 'proposed',
  UNDER_REVIEW = 'under_review',
  NEGOTIATING = 'negotiating',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXECUTED = 'executed',
  SUPERSEDED = 'superseded',
  CANCELLED = 'cancelled',
}

@Entity('clm_contract_amendments')
@Index(['contractId', 'status'])
@Index(['amendmentNumber'], { unique: true })
export class ClmContractAmendment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  contractId: string;

  @ManyToOne(() => ClmContract, (c) => c.amendments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: ClmContract;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 50, unique: true })
  amendmentNumber: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: AmendmentType,
    default: AmendmentType.CUSTOM,
  })
  type: AmendmentType;

  @Column({
    type: 'simple-enum',
    enum: AmendmentStatus,
    default: AmendmentStatus.DRAFT,
  })
  status: AmendmentStatus;

  @Column({ type: 'simple-json', default: '{}' })
  changes: {
    summary: string;
    detailedChanges: Array<{
      id: string;
      sectionReference: string;
      clauseId: string | null;
      changeType: 'modify' | 'add' | 'remove' | 'replace';
      originalText: string | null;
      newText: string | null;
      rationale: string;
      impact: 'low' | 'medium' | 'high';
      financialImpact: number | null;
    }>;
    redlineDocumentUrl: string | null;
    cleanDocumentUrl: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  financialImpact: {
    totalValueChange: number;
    currency: string;
    annualValueChange: number | null;
    paymentScheduleChanges: Array<{
      originalDueDate: string;
      newDueDate: string;
      originalAmount: number;
      newAmount: number;
      reason: string;
    }>;
    taxImplications: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  dates: {
    proposedDate: string | null;
    effectiveDate: string | null;
    executionDate: string | null;
    expiryDate: string | null;
  };

  @Column({ type: 'simple-json', default: '{}' })
  approval: {
    required: boolean;
    workflow: string | null;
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
  signatures: {
    required: boolean;
    parties: Array<{
      partyId: string;
      signatoryName: string;
      signatoryTitle: string;
      status: 'pending' | 'signed' | 'declined';
      signedAt: string | null;
      signatureUrl: string | null;
    }>;
    status: 'not_required' | 'pending' | 'partially_signed' | 'fully_signed';
    completedAt: string | null;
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