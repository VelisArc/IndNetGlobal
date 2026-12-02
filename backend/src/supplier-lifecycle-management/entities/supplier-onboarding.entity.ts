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

export enum OnboardingStatus {
  NOT_STARTED = 'not_started',
  PLANNING = 'planning',
  IN_PROGRESS = 'in_progress',
  DOCUMENT_COLLECTION = 'document_collection',
  SYSTEM_SETUP = 'system_setup',
  TRAINING = 'training',
  TESTING = 'testing',
  PILOT = 'pilot',
  GO_LIVE = 'go_live',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

export enum OnboardingPhase {
  PRE_ONBOARDING = 'pre_onboarding',
  DOCUMENTATION = 'documentation',
  TECHNICAL_SETUP = 'technical_setup',
  PROCESS_ALIGNMENT = 'process_alignment',
  TRAINING_CERTIFICATION = 'training_certification',
  PILOT_VALIDATION = 'pilot_validation',
  TRANSITION = 'transition',
  STEADY_STATE = 'steady_state',
}

@Entity('supplier_onboarding')
@Index(['lifecycleId', 'status'])
@Index(['organizationId', 'status'])
export class SupplierOnboarding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  lifecycleId: string;

  @ManyToOne(() => SupplierLifecycle, (lifecycle) => lifecycle.onboarding)
  @JoinColumn({ name: 'lifecycleId' })
  lifecycle: SupplierLifecycle;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50, default: OnboardingStatus.NOT_STARTED })
  status: OnboardingStatus;

  @Column({ type: 'varchar', length: 50, default: OnboardingPhase.PRE_ONBOARDING })
  currentPhase: OnboardingPhase;

  @Column({ type: Date, nullable: true })
  plannedStartDate: Date;

  @Column({ type: Date, nullable: true })
  plannedEndDate: Date;

  @Column({ type: Date, nullable: true })
  actualStartDate: Date;

  @Column({ type: Date, nullable: true })
  actualEndDate: Date;

  @Column({ type: 'simple-json', nullable: true })
  onboardingPlan: Array<{
    id: string;
    phase: string;
    name: string;
    description: string;
    startDate: string;
    endDate: string;
    ownerId: string;
    dependencies: string[];
    deliverables: string[];
    status: string;
    progress: number;
    gateCriteria: any[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  milestones: Array<{
    id: string;
    name: string;
    description: string;
    phase: string;
    plannedDate: string;
    actualDate?: string;
    status: string;
    ownerId: string;
    criteria: any[];
    evidence: string[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  documents: Array<{
    id: string;
    name: string;
    type: string;
    required: boolean;
    templateId?: string;
    submitted: boolean;
    submittedAt?: string;
    documentId?: string;
    version: string;
    reviewerId?: string;
    reviewedAt?: string;
    status: string;
    comments?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  systemSetup: {
    erpIntegration?: any;
    ediSetup?: any;
    portalAccess?: any;
    apiAccess?: any;
    securityConfiguration?: any;
    testResults?: any;
    goLiveChecklist?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  training: {
    modules?: Array<{
      id: string;
      name: string;
      type: string;
      audience: string[];
      status: string;
      completionRate: number;
      certifiedUsers: string[];
    }>;
    certifications?: Array<{
      id: string;
      name: string;
      issuedTo: string;
      issuedAt: string;
      expiresAt: string;
      certificateId: string;
    }>;
    materials?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  pilot: {
    scope?: string;
    duration?: number;
    startDate?: string;
    endDate?: string;
    metrics?: any[];
    results?: any;
    issues?: any[];
    goNoGoDecision?: string;
    decisionDate?: string;
    decidedBy?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  transition: {
    cutoverPlan?: any[];
    rollbackPlan?: any[];
    supportModel?: any;
    hypercarePeriod?: number;
    hypercareEndDate?: string;
    steadyStateCriteria?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  issues: Array<{
    id: string;
    title: string;
    description: string;
    severity: string;
    phase: string;
    reportedBy: string;
    reportedAt: string;
    assignedTo: string;
    status: string;
    resolution: string;
    resolvedAt: string;
    impact: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  risks: Array<{
    id: string;
    description: string;
    probability: string;
    impact: string;
    mitigation: string;
    ownerId: string;
    status: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  approvals: Array<{
    phase: string;
    name: string;
    approverId: string;
    status: string;
    approvedAt?: string;
    comments: string;
  }>;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @Column({ type: 'uuid', nullable: true })
  sponsorId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'sponsorId' })
  sponsor: User;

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
