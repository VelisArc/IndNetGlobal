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

export enum ChaosExperimentType {
  LATENCY_INJECTION = 'latency_injection',
  SERVICE_KILL = 'service_kill',
  CPU_STRESS = 'cpu_stress',
  MEMORY_STRESS = 'memory_stress',
  NETWORK_PARTITION = 'network_partition',
  DISK_FILL = 'disk_fill',
  IO_STRESS = 'io_stress',
  CERTIFICATE_EXPIRY = 'certificate_expiry',
  DEPENDENCY_FAILURE = 'dependency_failure',
  AZURE_FAILURE = 'azure_failure',
}

export enum ChaosExperimentStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  RUNNING = 'running',
  COMPLETED = 'completed',
  ABORTED = 'aborted',
  FAILED = 'failed',
}

export enum ChaosExperimentSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('chaos_experiments')
@Index(['organization_id', 'status'])
@Index(['experiment_type'])
@Index(['severity'])
@Index(['created_at'])
export class ChaosExperiment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ChaosExperimentType })
  experiment_type: ChaosExperimentType;

  @Column({ type: 'enum', enum: ChaosExperimentStatus, default: ChaosExperimentStatus.DRAFT })
  status: ChaosExperimentStatus;

  @Column({ type: 'enum', enum: ChaosExperimentSeverity, default: ChaosExperimentSeverity.MEDIUM })
  severity: ChaosExperimentSeverity;

  @Column({ type: 'text', nullable: true })
  target_service: string;

  @Column({ type: 'text', nullable: true })
  target_environment: string;

  @Column({ type: 'jsonb', default: {} })
  parameters: any;

  @Column({ type: 'jsonb', default: {} })
  hypotheses: any;

  @Column({ type: 'jsonb', default: [] })
  blast_radius: any[];

  @Column({ type: 'jsonb', default: {} })
  rollback_config: any;

  @Column({ type: 'jsonb', default: {} })
  monitoring_config: any;

  @Column({ type: 'boolean', default: false })
  auto_rollback: boolean;

  @Column({ type: 'integer', default: 0 })
  max_duration_minutes: number;

  @Column({ type: 'integer', default: 0 })
  affected_instances: number;

  @Column({ type: 'jsonb', nullable: true })
  results: any;

  @Column({ type: 'boolean', default: false })
  passed: boolean;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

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

@Entity('chaos_experiment_runs')
@Index(['organization_id', 'experiment_id'])
@Index(['status'])
@Index(['started_at'])
export class ChaosExperimentRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  experiment_id: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by_id: string;

  @Column({ type: 'varchar', default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', default: {} })
  observed_metrics: any;

  @Column({ type: 'jsonb', default: {} })
  expected_metrics: any;

  @Column({ type: 'jsonb', default: [] })
  findings: any[];

  @Column({ type: 'boolean', default: false })
  resilience_passed: boolean;

  @Column({ type: 'text', nullable: true })
  failure_reason: string;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
