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
import { NonConformance } from './non-conformance.entity';

export enum CorrectiveActionType {
  CORRECTIVE = 'corrective',
  PREVENTIVE = 'preventive',
  IMMEDIATE = 'immediate',
}

export enum CorrectiveActionStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  VERIFIED = 'verified',
  CANCELLED = 'cancelled',
  OVERDUE = 'overdue',
}

@Entity('corrective_actions')
@Index(['organization_id', 'ca_number'], { unique: true })
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['organization_id', 'assigned_to_id'])
@Index(['organization_id', 'due_date'])
@Index(['non_conformance_id'])
export class CorrectiveAction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  ca_number: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: CorrectiveActionType,
    default: CorrectiveActionType.CORRECTIVE,
  })
  type: CorrectiveActionType;

  @Column({
    type: 'enum',
    enum: CorrectiveActionStatus,
    default: CorrectiveActionStatus.PLANNED,
  })
  status: CorrectiveActionStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  non_conformance_id: string;

  @ManyToOne(() => NonConformance, (nc) => nc.corrective_actions, { nullable: true })
  @JoinColumn({ name: 'non_conformance_id' })
  non_conformance: NonConformance;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  assigned_to_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  assigned_to: User;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'date' })
  @Index()
  due_date: Date;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  verified_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'verified_by_id' })
  verified_by: User;

  @Column({ type: 'timestamp', nullable: true })
  verified_at: Date;

  @Column({ type: 'text', nullable: true })
  action_plan: string;

  @Column({ type: 'text', nullable: true })
  implementation_details: string;

  @Column({ type: 'text', nullable: true })
  verification_method: string;

  @Column({ type: 'text', nullable: true })
  verification_results: string;

  @Column({ type: 'text', nullable: true })
  effectiveness_review: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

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
    if (this.status === CorrectiveActionStatus.COMPLETED || this.status === CorrectiveActionStatus.VERIFIED || this.status === CorrectiveActionStatus.CANCELLED) {
      return false;
    }
    return new Date(this.due_date) < new Date();
  }

  get days_overdue(): number {
    if (!this.is_overdue) return 0;
    const diffTime = new Date().getTime() - new Date(this.due_date).getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
}