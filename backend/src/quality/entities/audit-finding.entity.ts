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
import { Audit } from './audit.entity';

export enum FindingSeverity {
  CRITICAL = 'critical',
  MAJOR = 'major',
  MINOR = 'minor',
  OBSERVATION = 'observation',
  OPPORTUNITY_FOR_IMPROVEMENT = 'opportunity_for_improvement',
}

export enum FindingStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  CORRECTIVE_ACTION_PLANNED = 'corrective_action_planned',
  CORRECTIVE_ACTION_IMPLEMENTED = 'corrective_action_implemented',
  VERIFIED = 'verified',
  CLOSED = 'closed',
}

@Entity('audit_findings')
@Index(['organization_id', 'finding_number'], { unique: true })
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'assigned_to_id'])
@Index(['audit_id'])
export class AuditFinding {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  finding_number: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: FindingSeverity,
  })
  severity: FindingSeverity;

  @Column({
    type: 'enum',
    enum: FindingStatus,
    default: FindingStatus.OPEN,
  })
  status: FindingStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  audit_id: string;

  @ManyToOne(() => Audit, (audit) => audit.findings, { nullable: true })
  @JoinColumn({ name: 'audit_id' })
  audit: Audit;

  @Column({ type: 'varchar', length: 255, nullable: true })
  clause_reference: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  requirement: string;

  @Column({ type: 'text', nullable: true })
  evidence: string;

  @Column({ type: 'text', nullable: true })
  root_cause: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'date', nullable: true })
  due_date: Date;

  @Column({ type: 'text', nullable: true })
  corrective_action_plan: string;

  @Column({ type: 'text', nullable: true })
  corrective_action_implemented: string;

  @Column({ type: 'timestamp', nullable: true })
  implemented_at: Date;

  @Column({ type: 'uuid', nullable: true })
  verified_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'verified_by_id' })
  verified_by: User;

  @Column({ type: 'timestamp', nullable: true })
  verified_at: Date;

  @Column({ type: 'text', nullable: true })
  verification_notes: string;

  @Column({ type: 'text', nullable: true })
  effectiveness_review: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get is_overdue(): boolean {
    if (this.status === FindingStatus.VERIFIED || this.status === FindingStatus.CLOSED) {
      return false;
    }
    return this.due_date && new Date(this.due_date) < new Date();
  }
}