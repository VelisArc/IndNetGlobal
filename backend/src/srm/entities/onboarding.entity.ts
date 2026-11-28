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

export enum OnboardingStage {
  INITIATED = 'initiated',
  DOCUMENT_COLLECTION = 'document_collection',
  VERIFICATION = 'verification',
  QUALIFICATION = 'qualification',
  CONTRACT_NEGOTIATION = 'contract_negotiation',
  SYSTEM_SETUP = 'system_setup',
  TRAINING = 'training',
  GO_LIVE = 'go_live',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
  CANCELLED = 'cancelled',
}

export enum OnboardingTaskStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  BLOCKED = 'blocked',
  SKIPPED = 'skipped',
}

export enum OnboardingTaskType {
  DOCUMENT_UPLOAD = 'document_upload',
  FORM_COMPLETION = 'form_completion',
  APPROVAL = 'approval',
  SYSTEM_CONFIGURATION = 'system_configuration',
  TRAINING_SESSION = 'training_session',
  TEST_TRANSACTION = 'test_transaction',
  MEETING = 'meeting',
  CUSTOM = 'custom',
}

@Entity('srm_onboarding')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'stage'])
@Index(['supplier_id', 'stage'])
export class SupplierOnboarding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  supplier_id: string;

  @ManyToOne(() => Supplier, s => s.onboarding)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({
    type: 'enum',
    enum: OnboardingStage,
    default: OnboardingStage.INITIATED,
  })
  stage: OnboardingStage;

  @Column({ nullable: true })
  onboarding_manager_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'onboarding_manager_id' })
  onboardingManager: User;

  @Column({ nullable: true })
  supplier_contact_id: string;

  @Column({ type: 'date', nullable: true })
  target_go_live_date: Date;

  @Column({ nullable: true })
  actual_go_live_date: Date;

  @Column('simple-json')
  tasks: Array<{
    id: string;
    stage: OnboardingStage;
    type: OnboardingTaskType;
    name: string;
    description?: string;
    assignee: string; // user_id or 'supplier'
    assignee_type: 'internal' | 'supplier';
    status: OnboardingTaskStatus;
    priority: 'low' | 'medium' | 'high' | 'critical';
    due_date: Date;
    started_at?: Date;
    completed_at?: Date;
    dependencies: string[]; // task_ids
    deliverables: Array<{
      name: string;
      type: 'document' | 'approval' | 'configuration' | 'confirmation';
      required: boolean;
      submitted?: boolean;
      document_id?: string;
    }>;
    notes?: string;
  }>;

  @Column('simple-json', { nullable: true })
  milestones: Array<{
    name: string;
    description: string;
    target_date: Date;
    completed_date?: Date;
    status: 'pending' | 'achieved' | 'delayed';
    criteria: string[];
  }>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  progress: number; // 0-100

  @Column('simple-json', { nullable: true })
  documents: Array<{
    name: string;
    type: string;
    document_id: string;
    status: 'pending' | 'submitted' | 'approved' | 'rejected';
    submitted_at?: Date;
    reviewed_at?: Date;
    reviewed_by?: string;
  }>;

  @Column('simple-json', { nullable: true })
  communications: Array<{
    date: Date;
    type: 'email' | 'meeting' | 'call' | 'note';
    subject: string;
    participants: string[];
    summary: string;
    action_items: string[];
  }>;

  @Column({ type: 'text', nullable: true })
  blockers: string;

  @Column({ type: 'text', nullable: true })
  risks: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface OnboardingCreateRequest {
  organization_id: string;
  supplier_id: string;
  onboarding_manager_id?: string;
  supplier_contact_id?: string;
  target_go_live_date?: Date;
  template_id?: string; // Predefined onboarding template
}

export interface OnboardingTaskUpdateRequest {
  onboarding_id: string;
  task_id: string;
  status: OnboardingTaskStatus;
  deliverables?: SupplierOnboarding['tasks'][0]['deliverables'];
  notes?: string;
}

export interface OnboardingStageTransitionRequest {
  onboarding_id: string;
  new_stage: OnboardingStage;
  notes?: string;
}

export interface OnboardingResult {
  onboarding: SupplierOnboarding;
  next_tasks: SupplierOnboarding['tasks'];
  upcoming_milestones: SupplierOnboarding['milestones'];
  blockers: string[];
}
