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
import { OrganizationEntity } from '../../iam/entities/organization.entity';
import { ProcessModel } from './process-model.entity';
import { EventLifecycle } from './process-event.entity';

export enum InstanceStatus {
  RUNNING = 'running',
  COMPLETED = 'completed',
  TERMINATED = 'terminated',
  ABORTED = 'aborted',
  SUSPENDED = 'suspended',
  ERROR = 'error',
}

@Entity('process_instances')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'processModelId'])
@Index(['organizationId', 'caseId'], { unique: true })
@Index(['organizationId', 'startTime'])
@Index(['organizationId', 'endTime'])
export class ProcessInstance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => OrganizationEntity)
  @JoinColumn({ name: 'organization_id' })
  organization: OrganizationEntity;

  @Column({ type: 'uuid' })
  processModelId: string;

  @ManyToOne(() => ProcessModel)
  @JoinColumn({ name: 'process_model_id' })
  processModel: ProcessModel;

  @Column({ type: 'varchar', length: 255 })
  caseId: string;

  @Column({ type: 'varchar', length: 50, default: 'running' })
  status: InstanceStatus;

  @Column({ type: 'varchar', length: 255, nullable: true })
  variantId: string;

  @Column({ type: Date })
  startTime: Date;

  @Column({ type: Date, nullable: true })
  endTime: Date;

  @Column({ type: 'int', nullable: true })
  durationMs: number;

  @Column({ type: 'simple-json', nullable: true })
  attributes: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  trace: ProcessTraceEvent[];

  @Column({ type: 'simple-json', nullable: true })
  resourceUtilization: Record<string, number>;

  @Column({ type: 'float', nullable: true })
  conformanceScore: number;

  @Column({ type: 'simple-json', nullable: true })
  conformanceDetails: ConformanceDetails;

  @Column({ type: 'simple-json', nullable: true })
  performanceMetrics: PerformanceMetrics;

  @Column({ type: 'simple-json', nullable: true })
  deviations: Deviation[];

  @Column({ type: 'simple-json', nullable: true })
  customFields: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export interface ProcessTraceEvent {
  eventId: string;
  activity: string;
  timestamp: Date;
  resource?: string;
  role?: string;
  department?: string;
  cost?: number;
  duration?: number;
  lifecycle: EventLifecycle;
  attributes?: Record<string, any>;
}

export interface ConformanceDetails {
  fitness: number;
  precision: number;
  missingActivities: string[];
  extraActivities: string[];
  wrongOrder: OrderDeviation[];
  skippedActivities: string[];
  insertedActivities: string[];
  alignment: AlignmentStep[];
}

export interface OrderDeviation {
  expected: string[];
  actual: string[];
  position: number;
}

export interface AlignmentStep {
  modelMove: string | null;
  logMove: string | null;
  cost: number;
}

export interface PerformanceMetrics {
  totalDuration: number;
  activeDuration: number;
  waitingTime: number;
  processingTime: number;
  throughputTime: number;
  cycleTime: number;
  leadTime: number;
  touchTime: number;
  queueTime: number;
  reworkCount: number;
  reworkRate: number;
  handoverCount: number;
  activityCount: number;
  uniqueActivities: number;
  resourceCount: number;
  bottleneckActivities: BottleneckActivity[];
}

export interface BottleneckActivity {
  activity: string;
  avgDuration: number;
  maxDuration: number;
  frequency: number;
  impact: number;
}

export interface Deviation {
  type: 'skip' | 'insert' | 'reorder' | 'repeat' | 'substitute' | 'concurrent';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  expectedActivity?: string;
  actualActivity?: string;
  position: number;
  timestamp: Date;
  rootCause?: string;
  impact: number;
}