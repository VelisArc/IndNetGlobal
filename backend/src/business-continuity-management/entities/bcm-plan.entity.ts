import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn, OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { BcmImpactAnalysis } from './bcm-impact-analysis.entity';
import { BcmExercise } from './bcm-exercise.entity';
import { BcmIncident } from './bcm-incident.entity';

export enum BcmPlanStatus {
  DRAFT = 'draft',
  ASSESSMENT = 'assessment',
  APPROVED = 'approved',
  ACTIVE = 'active',
  EXERCISE_DUE = 'exercise_due',
  UNDER_REVIEW = 'under_review',
  RETIRED = 'retired',
}

@Entity('bcm_plans')
@Index(['organizationId', 'status'])
export class BcmPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  planCode: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  scope: string;

  @Column({ type: 'enum', enum: BcmPlanStatus, default: BcmPlanStatus.DRAFT })
  @Index()
  status: BcmPlanStatus;

  @Column({ nullable: true })
  owner: string;

  @Column({ nullable: true })
  department: string;

  @Column({ nullable: true })
  approvedBy: string;

  @Column({ nullable: true })
  approvedAt: Date;

  @Column({ nullable: true })
  lastExercisedAt: Date;

  @Column({ nullable: true })
  nextExerciseDue: Date;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  healthScore: number;

  @Column({ default: false })
  archived: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => BcmImpactAnalysis, (i) => i.plan)
  impactAnalyses: BcmImpactAnalysis[];

  @OneToMany(() => BcmExercise, (e) => e.plan)
  exercises: BcmExercise[];

  @OneToMany(() => BcmIncident, (i) => i.plan)
  incidents: BcmIncident[];
}
