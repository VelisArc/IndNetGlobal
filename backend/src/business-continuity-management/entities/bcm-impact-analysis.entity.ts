import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { BcmPlan } from './bcm-plan.entity';

export enum BcmCriticality {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export const BIA_IMPACT_WEIGHTS: Record<string, number> = {
  financial: 0.25,
  operational: 0.25,
  regulatory: 0.2,
  reputational: 0.15,
  safety: 0.15,
};

export const RTO_RPO_BY_CRITICALITY: Record<BcmCriticality, { rtoHours: number; rpoHours: number }> = {
  [BcmCriticality.CRITICAL]: { rtoHours: 4, rpoHours: 1 },
  [BcmCriticality.HIGH]: { rtoHours: 24, rpoHours: 4 },
  [BcmCriticality.MEDIUM]: { rtoHours: 72, rpoHours: 12 },
  [BcmCriticality.LOW]: { rtoHours: 168, rpoHours: 24 },
};

@Entity('bcm_impact_analyses')
@Index(['organizationId', 'planId'])
@Index(['organizationId', 'criticality'])
export class BcmImpactAnalysis {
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

  @ManyToOne(() => BcmPlan, (p) => p.impactAnalyses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'planId' })
  plan: BcmPlan;

  @Column()
  processName: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: BcmCriticality, default: BcmCriticality.MEDIUM })
  criticality: BcmCriticality;

  @Column({ type: 'jsonb', nullable: true })
  impactScores: Record<string, number>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  criticalityScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  biaScore: number;

  @Column({ type: 'int', default: 24 })
  rtoHours: number;

  @Column({ type: 'int', default: 4 })
  rpoHours: number;

  @Column({ type: 'int', default: 48 })
  maxTolerableDowntimeHours: number;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: string[];

  @Column({ type: 'jsonb', nullable: true })
  recoveryStrategies: string[];

  @Column({ type: 'text', nullable: true })
  owner: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
