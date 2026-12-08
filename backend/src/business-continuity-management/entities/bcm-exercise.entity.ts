import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { BcmPlan } from './bcm-plan.entity';

export enum BcmExerciseType {
  TABLETOP = 'tabletop',
  SIMULATION = 'simulation',
  FULL_SCALE = 'full_scale',
  TECHNICAL = 'technical',
}

export enum BcmExerciseStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

@Entity('bcm_exercises')
@Index(['organizationId', 'planId'])
@Index(['organizationId', 'status'])
export class BcmExercise {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  planId: string;

  @ManyToOne(() => BcmPlan, (p) => p.exercises, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'planId' })
  plan: BcmPlan;

  @Column({ type: 'enum', enum: BcmExerciseType, default: BcmExerciseType.TABLETOP })
  type: BcmExerciseType;

  @Column({ type: 'enum', enum: BcmExerciseStatus, default: BcmExerciseStatus.PLANNED })
  status: BcmExerciseStatus;

  @Column({ nullable: true })
  scheduledAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ type: 'int', default: 0 })
  durationMinutes: number;

  @Column({ type: 'jsonb', nullable: true })
  participants: string[];

  @Column({ type: 'jsonb', nullable: true })
  objectives: string[];

  @Column({ type: 'jsonb', nullable: true })
  results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  findings: any[];

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  successRate: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  score: number;

  @Column({ type: 'text', nullable: true })
  lessonsLearned: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
