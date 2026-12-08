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

export enum ProcessDiscoveryAlgorithm {
  ALPHA_PLUS_PLUS = 'alpha_plus_plus',
  HEURISTIC_MINER = 'heuristic_miner',
  INDUCTIVE_MINER = 'inductive_miner',
  FUZZY_MINER = 'fuzzy_miner',
  ILP_MINER = 'ilp_miner',
  DIVERGENCE_MINER = 'divergence_miner',
}

export enum AnalysisStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum ConformanceResult {
  CONFORMANT = 'conformant',
  NON_CONFORMANT = 'non_conformant',
  PARTIAL = 'partial',
}

export enum BottleneckSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('process_mining_analyses')
@Index(['organization_id', 'status'])
@Index(['discovery_algorithm'])
@Index(['created_at'])
export class ProcessMiningAnalysis {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  analysis_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ProcessDiscoveryAlgorithm })
  discovery_algorithm: ProcessDiscoveryAlgorithm;

  @Column({ type: 'enum', enum: AnalysisStatus, default: AnalysisStatus.PENDING })
  status: AnalysisStatus;

  @Column({ type: 'jsonb', default: {} })
  event_log_config: any;

  @Column({ type: 'jsonb', default: {} })
  case_attributes: any;

  @Column({ type: 'jsonb', default: [] })
  activity_attributes: any[];

  @Column({ type: 'jsonb', default: [] })
  timestamp_attributes: any[];

  @Column({ type: 'jsonb', default: {} })
  discovery_config: any;

  @Column({ type: 'jsonb', default: {} })
  process_model: any;

  @Column({ type: 'jsonb', default: {} })
  conformance_results: any;

  @Column({ type: 'jsonb', default: [] })
  bottlenecks: any[];

  @Column({ type: 'jsonb', default: [] })
  variants: any[];

  @Column({ type: 'integer', default: 0 })
  total_cases: number;

  @Column({ type: 'integer', default: 0 })
  total_events: number;

  @Column({ type: 'integer', default: 0 })
  total_activities: number;

  @Column({ type: 'integer', default: 0 })
  total_variants: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  average_case_duration: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  conformance_score: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  total_duration_ms: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  analysis_completed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('process_variants')
@Index(['organization_id', 'analysis_id'])
@Index(['variant_id'])
export class ProcessVariant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  analysis_id: string;

  @Column({ type: 'varchar' })
  variant_id: string;

  @Column({ type: 'jsonb', default: [] })
  activities: string[];

  @Column({ type: 'integer', default: 0 })
  case_count: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  percentage: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  average_duration: number;

  @Column({ type: 'jsonb', default: {} })
  performance_metrics: any;

  @Column({ type: 'text', nullable: true })
  description: string;

  @CreateDateColumn()
  created_at: Date;
}
