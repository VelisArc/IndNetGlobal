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
import { CarbonProjectEntity } from './carbon-project.entity';

export enum VerificationType {
  VALIDATION = 'validation', // Initial project validation
  VERIFICATION = 'verification', // Periodic verification
  MONITORING = 'monitoring', // Ongoing monitoring
  RE_VERIFICATION = 're_verification', // Re-verification after suspension
}

export enum VerificationStatus {
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  WITHDRAWN = 'withdrawn',
}

export enum VerificationStandard {
  VCS = 'vcs',
  GOLD_STANDARD = 'gold_standard',
  CDM = 'cdm',
  CAR = 'car',
  ACR = 'acr',
  CUSTOM = 'custom',
}

@Entity('carbon_verifications')
@Index(['project_id', 'status'])
@Index(['verification_body', 'status'])
@Index(['period_start', 'period_end'])
export class VerificationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  project_id: string;

  @ManyToOne(() => CarbonProjectEntity, (p) => p.verifications, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: CarbonProjectEntity;

  @Column({
    type: 'enum',
    enum: VerificationType,
  })
  type: VerificationType;

  @Column({ length: 100 })
  verification_body: string; // VVB - Validation/Verification Body

  @Column({ length: 100, nullable: true })
  verification_body_accreditation: string;

  @Column({
    type: 'enum',
    enum: VerificationStandard,
  })
  standard: VerificationStandard;

  @Column({
    type: 'enum',
    enum: VerificationStatus,
    default: VerificationStatus.SCHEDULED,
  })
  status: VerificationStatus;

  @Column({ nullable: true })
  period_start: Date;

  @Column({ nullable: true })
  period_end: Date;

  @Column({ nullable: true })
  scheduled_at: Date;

  @Column({ nullable: true })
  started_at: Date;

  @Column({ nullable: true })
  completed_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  scope: {
    ghg_assertion: string;
    monitoring_plan: string;
    data_management: string;
    internal_audit: boolean;
    site_visit_required: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  findings: Array<{
    type: 'major' | 'minor' | 'observation' | 'clarification';
    description: string;
    requirement: string;
    status: 'open' | 'closed' | 'accepted';
    corrective_action?: string;
    due_date?: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  verified_emissions: {
    baseline_tco2e: number;
    project_tco2e: number;
    leakage_tco2e: number;
    net_reductions_tco2e: number;
    uncertainty_percent: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  credits_issued: {
    vintage: number;
    quantity_tco2e: number;
    serial_number_range: { start: string; end: string };
    issuance_date: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  documents: Array<{
    type: 'verification_report' | 'monitoring_report' | 'site_visit_photos' | 'data_sheets' | 'other';
    document_id: string;
    name: string;
    url: string;
    hash: string;
  }>;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}