import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum OptimizationType {
  RIGHTSIZING = 'rightsizing',
  IDLE_RESOURCE = 'idle_resource',
  RESERVED_INSTANCE = 'reserved_instance',
  SPOT = 'spot',
  STORAGE_TIERING = 'storage_tiering',
  ORPHANED_VOLUME = 'orphaned_volume',
  AUTOSCALING = 'autoscaling',
  COMMITTED_USE = 'committed_use',
}

export enum OptimizationConfidence {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export enum OptimizationEffort {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
}

export enum OptimizationStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  IMPLEMENTED = 'implemented',
  DISMISSED = 'dismissed',
  EXPIRED = 'expired',
}

export const OPTIMIZATION_SAVINGS_RATIO: Record<OptimizationType, number> = {
  [OptimizationType.RIGHTSIZING]: 0.25,
  [OptimizationType.IDLE_RESOURCE]: 0.9,
  [OptimizationType.RESERVED_INSTANCE]: 0.3,
  [OptimizationType.SPOT]: 0.6,
  [OptimizationType.STORAGE_TIERING]: 0.4,
  [OptimizationType.ORPHANED_VOLUME]: 1.0,
  [OptimizationType.AUTOSCALING]: 0.2,
  [OptimizationType.COMMITTED_USE]: 0.35,
};

@Entity('cloud_optimization_recommendations')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'type'])
export class CloudOptimizationRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'enum', enum: OptimizationType })
  type: OptimizationType;

  @Column()
  resourceId: string;

  @Column()
  service: string;

  @Column({ nullable: true })
  region: string;

  @Column({ nullable: true })
  team: string;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  currentMonthlyCost: number;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  estimatedMonthlySavings: number;

  @Column({ type: 'enum', enum: OptimizationConfidence, default: OptimizationConfidence.MEDIUM })
  confidence: OptimizationConfidence;

  @Column({ type: 'enum', enum: OptimizationEffort, default: OptimizationEffort.MEDIUM })
  effort: OptimizationEffort;

  @Column({ type: 'enum', enum: OptimizationStatus, default: OptimizationStatus.OPEN })
  status: OptimizationStatus;

  @Column({ type: 'text' })
  rationale: string;

  @Column({ type: 'jsonb', nullable: true })
  action: Record<string, any>;

  @Column({ nullable: true })
  owner: string;

  @Column({ nullable: true })
  implementedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
