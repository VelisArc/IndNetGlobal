import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Supplier } from './supplier.entity';

export enum QualificationType {
  INITIAL = 'initial',
  REQUALIFICATION = 'requalification',
  AUDIT = 'audit',
  CERTIFICATION = 'certification',
  CAPABILITY = 'capability',
  FINANCIAL = 'financial',
  ESG = 'esg',
  SECURITY = 'security',
  CUSTOM = 'custom',
}

export enum QualificationStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  CONDITIONAL = 'conditional',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

export enum QualificationResult {
  PASS = 'pass',
  PASS_WITH_CONDITIONS = 'pass_with_conditions',
  FAIL = 'fail',
  NOT_APPLICABLE = 'not_applicable',
}

@Entity('srm_qualifications')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'type'])
@Index(['supplier_id', 'status'])
export class SupplierQualification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  supplier_id: string;

  @ManyToOne(() => Supplier, s => s.qualifications)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({
    type: 'enum',
    enum: QualificationType,
  })
  type: QualificationType;

  @Column({ length: 300 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: QualificationStatus,
    default: QualificationStatus.NOT_STARTED,
  })
  status: QualificationStatus;

  @Column({ nullable: true })
  initiated_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'initiated_by' })
  initiator: User;

  @Column({ nullable: true })
  assessor_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assessor_id' })
  assessor: User;

  @Column({ nullable: true })
  approved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ nullable: true })
  initiated_at: Date;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ nullable: true })
  approved_at: Date;

  @Column({ nullable: true })
  expires_at: Date;

  @Column('simple-json')
  criteria: Array<{
    id: string;
    category: string;
    name: string;
    description: string;
    weight: number;
    requirement: string;
    evidence_required: string[];
    mandatory: boolean;
  }>;

  @Column('simple-json', { nullable: true })
  assessments: Array<{
    criteria_id: string;
    result: QualificationResult;
    score: number; // 0-100
    evidence: Array<{
      type: string;
      document_id?: string;
      description: string;
      url?: string;
    }>;
    findings: string;
    assessed_by: string;
    assessed_at: Date;
  }>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  overall_score: number;

  @Column({
    type: 'enum',
    enum: QualificationResult,
    default: QualificationResult.NOT_APPLICABLE,
  })
  result: QualificationResult;

  @Column('simple-json', { nullable: true })
  conditions: Array<{
    description: string;
    due_date: Date;
    status: 'pending' | 'in_progress' | 'met' | 'overdue';
    owner: string;
  }>;

  @Column('simple-json', { nullable: true })
  corrective_actions: Array<{
    id: string;
    criteria_id: string;
    action: string;
    owner: string;
    due_date: Date;
    status: 'open' | 'in_progress' | 'completed' | 'verified';
    verification_notes?: string;
  }>;

  @Column({ type: 'text', nullable: true })
  assessor_comments: string;

  @Column({ type: 'text', nullable: true })
  approver_comments: string;

  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ nullable: true })
  previous_qualification_id: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface QualificationCreateRequest {
  organization_id: string;
  supplier_id: string;
  type: QualificationType;
  name: string;
  description?: string;
  criteria: SupplierQualification['criteria'];
  initiated_by?: string;
  assessor_id?: string;
  expires_at?: Date;
}

export interface QualificationAssessmentRequest {
  qualification_id: string;
  assessments: SupplierQualification['assessments'];
  assessed_by: string;
}

export interface QualificationAssessmentSummary {
  qualification: SupplierQualification;
  summary: {
    total_criteria: number;
    passed: number;
    conditional: number;
    failed: number;
    not_applicable: number;
    compliance_rate: number;
  };
  recommendations: string[];
}
