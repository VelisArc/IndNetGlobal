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
import { SupplierLifecycle } from './supplier-lifecycle.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum QualificationStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  QUESTIONNAIRE_SUBMITTED = 'questionnaire_submitted',
  DOCUMENTS_SUBMITTED = 'documents_submitted',
  UNDER_REVIEW = 'under_review',
  AUDIT_SCHEDULED = 'audit_scheduled',
  AUDIT_COMPLETED = 'audit_completed',
  QUALIFIED = 'qualified',
  QUALIFIED_WITH_CONDITIONS = 'qualified_with_conditions',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

export enum QualificationType {
  INITIAL = 'initial',
  REQUALIFICATION = 'requalification',
  EXTENSION = 'extension',
  SCOPE_CHANGE = 'scope_change',
  INCIDENT_DRIVEN = 'incident_driven',
}

@Entity('supplier_qualifications')
@Index(['lifecycleId', 'status'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
export class SupplierQualification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  lifecycleId: string;

  @ManyToOne(() => SupplierLifecycle, (lifecycle) => lifecycle.qualifications)
  @JoinColumn({ name: 'lifecycleId' })
  lifecycle: SupplierLifecycle;

  @Column({ type: 'varchar', length: 50, default: QualificationType.INITIAL })
  type: QualificationType;

  @Column({ type: 'varchar', length: 50, default: QualificationStatus.NOT_STARTED })
  status: QualificationStatus;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: Date, nullable: true })
  initiatedDate: Date;

  @Column({ type: Date, nullable: true })
  targetCompletionDate: Date;

  @Column({ type: Date, nullable: true })
  actualCompletionDate: Date;

  @Column({ type: Date, nullable: true })
  expiryDate: Date;

  @Column({ type: 'simple-json', nullable: true })
  questionnaire: {
    templateId?: string;
    sections?: Array<{
      id: string;
      name: string;
      weight: number;
      questions: Array<{
        id: string;
        question: string;
        type: string;
        required: boolean;
        answer?: any;
        score?: number;
        maxScore: number;
        evidence?: string[];
      }>;
    }>;
    totalScore?: number;
    maxTotalScore?: number;
    percentageScore?: number;
    submittedAt?: string;
    submittedBy?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  documents: Array<{
    id: string;
    name: string;
    type: string;
    required: boolean;
    submitted: boolean;
    submittedAt?: string;
    documentId?: string;
    version?: string;
    expiryDate?: string;
    status: string;
    reviewerId?: string;
    reviewedAt?: string;
    comments?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  audit: {
    auditType?: string;
    auditStandard?: string;
    auditorId?: string;
    auditorName?: string;
    scheduledDate?: string;
    actualDate?: string;
    duration?: number;
    scope?: string[];
    findings?: Array<{
      id: string;
      category: string;
      severity: string;
      description: string;
      requirement: string;
      evidence: string[];
      correctiveAction?: string;
      dueDate?: string;
      status: string;
    }>;
    score?: number;
    maxScore?: number;
    percentageScore?: number;
    result?: string;
    reportId?: string;
    nextAuditDate?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  evaluation: {
    evaluatorId?: string;
    evaluatorName?: string;
    evaluatedAt?: string;
    criteria?: Array<{
      id: string;
      name: string;
      weight: number;
      score: number;
      maxScore: number;
      comments: string;
    }>;
    overallScore?: number;
    recommendation?: string;
    conditions?: string[];
    approvedBy?: string;
    approvedAt?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  conditions: Array<{
    id: string;
    description: string;
    severity: string;
    dueDate: string;
    responsibleParty: string;
    status: string;
    evidenceRequired: string[];
    verifiedAt?: string;
    verifiedBy?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  scope: {
    categories?: string[];
    regions?: string[];
    sites?: string[];
    products?: string[];
    services?: string[];
    exclusions?: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approvedById' })
  approvedBy: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;
}
